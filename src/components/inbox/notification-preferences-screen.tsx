import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { BottomSheetShell, TopAppBar } from '@/components/molecules';
import { AppText, Button, Icon, ToggleSwitch } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { formatDateTime } from '@/i18n/formatters';
import { getErrorMessage } from '@/lib/error-messages';
import { notificationApi } from '@/lib/notification-api';
import { isApiError } from '@/lib/problem-detail';
import {
  getPushPermissionStatus,
  openNotificationSettings,
  requestPushPermissionAndRegister,
  unregisterCurrentPushDevice,
  type PushPermissionStatus,
} from '@/lib/push-notifications';
import { queryKeys } from '@/lib/query-keys';
import { useLocaleStore } from '@/stores/locale-store';
import { useNotificationSnoozeStore } from '@/stores/notification-snooze-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type {
  DigestPreviewResponse,
  EmailMode,
  NotificationCategory,
  NotificationMuteResponse,
  NotificationPreferences,
} from '@/types/notifications';

/**
 * Exact 5 backend notification preference categories (`@Size(min=5,max=5)`).
 * Never add or remove a category key.
 */
const NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = [
  'MENTION',
  'COMMENT',
  'ASSIGNMENT',
  'CI_FAILURE',
  'DEADLINE_RISK',
];

const EMAIL_MODES: readonly EmailMode[] = ['OFF', 'IMMEDIATE', 'DAILY'];

const QUIET_HOUR_PRESETS: readonly string[] = [
  '20:00',
  '21:00',
  '22:00',
  '23:00',
  '00:00',
  '06:00',
  '07:00',
  '08:00',
  '09:00',
];

function stepTimeHour(hhmm: string, deltaMinutes: number): string {
  const [rawH, rawM] = hhmm.split(':');
  const h = Number.parseInt(rawH ?? '0', 10);
  const m = Number.parseInt(rawM ?? '0', 10);
  const safeH = Number.isFinite(h) ? h : 0;
  const safeM = Number.isFinite(m) ? m : 0;
  const total = (((safeH * 60 + safeM + deltaMinutes) % 1440) + 1440) % 1440;
  const nextH = String(Math.floor(total / 60)).padStart(2, '0');
  const nextM = String(total % 60).padStart(2, '0');
  return `${nextH}:${nextM}`;
}

function shortEntityLabel(targetId: string): string {
  if (targetId.length <= 12) {
    return targetId;
  }
  return `${targetId.slice(0, 8)}…`;
}

export interface NotificationPreferencesContentProps {
  workspaceId?: string | null;
  testID?: string;
}

export function NotificationPreferencesContent({
  workspaceId,
  testID = 'notification-preferences',
}: NotificationPreferencesContentProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const queryClient = useQueryClient();
  const setGlobalSnoozeUntil = useNotificationSnoozeStore(
    (state) => state.setGlobalSnoozeUntil,
  );

  const [optimisticDraft, setOptimisticDraft] =
    useState<NotificationPreferences | null>(null);
  const [permissionStatus, setPermissionStatus] =
    useState<PushPermissionStatus>('undetermined');
  const [pushNotice, setPushNotice] = useState<string | null>(null);
  const [quietHoursError, setQuietHoursError] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictVisible, setConflictVisible] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTimeEditor, setActiveTimeEditor] = useState<
    'start' | 'end' | 'digest' | null
  >(null);

  const [digestPreview, setDigestPreview] = useState<DigestPreviewResponse | null>(
    null,
  );
  const [digestSheetVisible, setDigestSheetVisible] = useState(false);
  const [digestLoading, setDigestLoading] = useState(false);
  const [digestError, setDigestError] = useState<string | null>(null);

  const preferencesQuery = useQuery({
    queryKey: queryKeys.notifications.preferences(),
    queryFn: ({ signal }) => notificationApi.getNotificationPreferences(signal),
  });

  const devicesQuery = useQuery({
    queryKey: queryKeys.notifications.devices(),
    queryFn: ({ signal }) => notificationApi.getDevices(signal),
  });

  const mutesQuery = useQuery({
    queryKey: queryKeys.notifications.mutes(workspaceId ?? null),
    queryFn: ({ signal }) => notificationApi.getMutes(workspaceId ?? undefined, signal),
  });

  useEffect(() => {
    if (preferencesQuery.data) {
      setGlobalSnoozeUntil(preferencesQuery.data.snoozeUntil ?? null);
    }
  }, [preferencesQuery.data, setGlobalSnoozeUntil]);

  const draft = optimisticDraft ?? preferencesQuery.data ?? null;

  useEffect(() => {
    let mounted = true;
    void getPushPermissionStatus().then((status) => {
      if (mounted) {
        setPermissionStatus(status);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const commitPreferences = useCallback(
    async (nextPrefs: NotificationPreferences) => {
      const previous = draft ?? preferencesQuery.data;
      if (!previous) {
        return;
      }

      setSaveError(null);
      setSaveFeedback(null);
      setQuietHoursError(null);
      setConflictVisible(false);

      if (
        nextPrefs.quietHoursEnabled &&
        nextPrefs.quietHoursStart === nextPrefs.quietHoursEnd
      ) {
        setQuietHoursError(t('inbox.preferences.quietHoursSameTimeError'));
        return;
      }

      // Optimistic update
      setOptimisticDraft(nextPrefs);
      queryClient.setQueryData(queryKeys.notifications.preferences(), nextPrefs);
      setIsSaving(true);

      try {
        const updated = await notificationApi.updateNotificationPreferences({
          version: previous.version,
          zoneId: nextPrefs.zoneId,
          digestTime: nextPrefs.digestTime,
          channels: nextPrefs.channels,
          pushEnabled: nextPrefs.pushEnabled,
          quietHoursEnabled: nextPrefs.quietHoursEnabled,
          quietHoursStart: nextPrefs.quietHoursStart,
          quietHoursEnd: nextPrefs.quietHoursEnd,
          criticalBypassEnabled: nextPrefs.criticalBypassEnabled,
          snoozeUntil: nextPrefs.snoozeUntil,
        });
        queryClient.setQueryData(queryKeys.notifications.preferences(), updated);
        setOptimisticDraft(null);
        setGlobalSnoozeUntil(updated.snoozeUntil ?? null);
        setSaveFeedback(t('inbox.preferences.saveSuccess'));
      } catch (error) {
        // Immediate rollback to previous state
        queryClient.setQueryData(queryKeys.notifications.preferences(), previous);
        setOptimisticDraft(null);

        if (
          isApiError(error) &&
          (error.status === 409 || error.code === 'NOTIFICATION_PREFERENCES_CONFLICT')
        ) {
          setConflictVisible(true);
          void preferencesQuery.refetch();
        } else {
          setSaveError(getErrorMessage(error) ?? t('inbox.preferences.saveError'));
        }
      } finally {
        setIsSaving(false);
      }
    },
    [draft, preferencesQuery, queryClient, setGlobalSnoozeUntil, t],
  );

  const handleToggleMasterPush = async (nextEnabled: boolean) => {
    if (!draft) {
      return;
    }
    setPushNotice(null);

    if (nextEnabled) {
      const result = await requestPushPermissionAndRegister();
      if (result.status === 'denied') {
        setPermissionStatus('denied');
        return;
      }
      if (result.status === 'unsupported') {
        setPermissionStatus('unsupported');
        setPushNotice(t('inbox.preferences.expoGoPushNotice'));
      } else {
        setPermissionStatus('granted');
        void devicesQuery.refetch();
      }
      await commitPreferences({ ...draft, pushEnabled: true });
      return;
    }

    await unregisterCurrentPushDevice();
    void devicesQuery.refetch();
    await commitPreferences({ ...draft, pushEnabled: false });
  };

  const handleToggleCategoryInApp = (category: NotificationCategory, nextValue: boolean) => {
    if (!draft) {
      return;
    }
    void commitPreferences({
      ...draft,
      channels: {
        ...draft.channels,
        [category]: {
          ...draft.channels[category],
          inApp: nextValue,
        },
      },
    });
  };

  const handleChangeCategoryEmail = (category: NotificationCategory, mode: EmailMode) => {
    if (!draft || draft.channels[category].email === mode) {
      return;
    }
    void commitPreferences({
      ...draft,
      channels: {
        ...draft.channels,
        [category]: {
          ...draft.channels[category],
          email: mode,
        },
      },
    });
  };

  const handleUnmute = async (mute: NotificationMuteResponse) => {
    const mutesKey = queryKeys.notifications.mutes(workspaceId ?? null);
    const previous = queryClient.getQueryData<NotificationMuteResponse[]>(mutesKey);
    queryClient.setQueryData<NotificationMuteResponse[]>(mutesKey, (current) =>
      (current ?? []).filter(
        (entry) =>
          !(
            entry.workspaceId === mute.workspaceId &&
            entry.scope === mute.scope &&
            entry.targetId === mute.targetId
          ),
      ),
    );
    setSaveError(null);
    try {
      await notificationApi.setMute({
        workspaceId: mute.workspaceId,
        scope: mute.scope,
        targetId: mute.targetId,
        muted: false,
      });
      await queryClient.invalidateQueries({ queryKey: ['notifications', 'mutes'] });
    } catch (error) {
      if (previous) {
        queryClient.setQueryData(mutesKey, previous);
      }
      setSaveError(getErrorMessage(error) ?? t('inbox.preferences.saveError'));
    }
  };

  const handleLoadDigestPreview = async () => {
    setDigestError(null);
    setDigestLoading(true);
    setDigestSheetVisible(true);
    try {
      const preview = await notificationApi.getDigestPreview();
      setDigestPreview(preview);
    } catch (error) {
      setDigestError(getErrorMessage(error) ?? t('errors.unknown'));
    } finally {
      setDigestLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    setConflictVisible(false);
    setSaveError(null);
    try {
      await Promise.allSettled([
        preferencesQuery.refetch(),
        devicesQuery.refetch(),
        mutesQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  if (preferencesQuery.isLoading && !draft) {
    return (
      <View testID={`${testID}-loading`} style={styles.loadingState}>
        <ActivityIndicator size="small" color={colors.brandPrimary} />
      </View>
    );
  }

  if (preferencesQuery.isError && !draft) {
    return (
      <View testID={`${testID}-error`} style={styles.errorState}>
        <Icon name="AlertTriangle" size={24} color={colors.dangerFg} />
        <AppText variant="bodySmall" tone="muted" align="center">
          {getErrorMessage(preferencesQuery.error) ?? t('inbox.preferences.saveError')}
        </AppText>
        <Button
          label={t('common.retry')}
          variant="secondary"
          size="sm"
          onPress={() => void handleRefresh()}
          testID={`${testID}-retry`}
        />
      </View>
    );
  }

  if (!draft) {
    return null;
  }

  const devices = devicesQuery.data ?? [];
  const primaryDeviceName = devices[0]?.deviceName ?? null;
  const masterPushSubtitle = !draft.pushEnabled
    ? t('inbox.preferences.masterPushDisabled')
    : primaryDeviceName
      ? t('inbox.preferences.masterPushEnabledDevice', {
          device:
            devices.length > 1
              ? `${primaryDeviceName} (+${devices.length - 1})`
              : primaryDeviceName,
        })
      : t('inbox.preferences.masterPushEnabled');

  const timezoneDisplay =
    draft.zoneId === 'Asia/Ho_Chi_Minh'
      ? t('inbox.preferences.vietnamTimezone')
      : t('inbox.preferences.timezoneLabel', { zoneId: draft.zoneId });

  const openSystemSettingsLabel = t('inbox.preferences.openSystemSettings');

  const mutes = mutesQuery.data ?? [];

  return (
    <>
      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.brandPrimary}
          />
        }>
        {conflictVisible ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-conflict-banner`}
            style={[styles.bannerCard, { backgroundColor: colors.warningBg }]}>
            <View style={styles.bannerHeader}>
              <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
              <AppText variant="cardTitle" tone="warning" style={styles.flexOne}>
                {t('inbox.preferences.conflictTitle')}
              </AppText>
            </View>
            <AppText variant="bodySmall" tone="warning">
              {t('inbox.preferences.conflictBody')}
            </AppText>
            <Button
              label={t('inbox.preferences.conflictReloadAction')}
              variant="secondary"
              size="sm"
              onPress={() => {
                setConflictVisible(false);
                void preferencesQuery.refetch();
              }}
              testID={`${testID}-conflict-reload`}
            />
          </View>
        ) : null}

        {saveError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-save-error`}
            style={[styles.inlineBanner, { backgroundColor: colors.dangerBg }]}>
            <Icon name="AlertTriangle" size={15} color={colors.dangerFg} />
            <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
              {saveError}
            </AppText>
          </View>
        ) : null}

        {saveFeedback && !saveError && !conflictVisible ? (
          <View
            accessibilityLiveRegion="polite"
            testID={`${testID}-save-feedback`}
            style={[styles.inlineBanner, { backgroundColor: colors.successBg }]}>
            <Icon name="Check" size={15} color={colors.successFg} />
            <AppText variant="bodySmall" tone="success" style={styles.flexOne}>
              {saveFeedback}
            </AppText>
          </View>
        ) : null}

        {/* Master Push Card */}
        <View style={styles.masterPushRow}>
          <View style={styles.flexOne}>
            <AppText variant="taskCardTitle" tone="primary">
              {t('inbox.preferences.masterPushTitle')}
            </AppText>
            <AppText
              variant="microCaption"
              tone={draft.pushEnabled ? 'success' : 'muted'}>
              {masterPushSubtitle}
            </AppText>
          </View>
          <ToggleSwitch
            value={draft.pushEnabled}
            onValueChange={(next) => void handleToggleMasterPush(next)}
            disabled={isSaving}
            accessibilityLabel={t('inbox.preferences.masterPushTitle')}
            testID={`${testID}-master-push-toggle`}
          />
        </View>

        {permissionStatus === 'denied' ? (
          <View
            testID={`${testID}-permission-denied-banner`}
            style={[styles.bannerCard, { backgroundColor: colors.warningBg }]}>
            <View style={styles.bannerHeader}>
              <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
              <AppText variant="cardTitle" tone="warning" style={styles.flexOne}>
                {t('inbox.preferences.permissionDeniedTitle')}
              </AppText>
            </View>
            <AppText variant="bodySmall" tone="warning">
              {t('inbox.preferences.permissionDeniedBody')}
            </AppText>
            <Button
              label={openSystemSettingsLabel}
              variant="secondary"
              size="sm"
              leftIcon="ExternalLink"
              onPress={() => void openNotificationSettings()}
              testID={`${testID}-open-settings`}
            />
          </View>
        ) : null}

        {pushNotice ? (
          <View
            testID={`${testID}-expo-go-notice`}
            style={[styles.inlineBanner, { backgroundColor: colors.infoBg }]}>
            <Icon name="Bell" size={15} color={colors.infoFg} />
            <AppText variant="bodySmall" tone="info" style={styles.flexOne}>
              {pushNotice}
            </AppText>
          </View>
        ) : null}

        {/* Quiet Hours (DND) Card */}
        <View
          testID={`${testID}-quiet-hours-card`}
          style={[styles.card, { backgroundColor: colors.bgSurface }]}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.cardTitleGroup}>
              <Icon name="Moon" size={16} color={colors.brandViolet} />
              <AppText variant="taskCardTitle" tone="primary">
                {t('inbox.preferences.quietHoursCardTitle')}
              </AppText>
            </View>
            <ToggleSwitch
              value={draft.quietHoursEnabled}
              onValueChange={(next) =>
                void commitPreferences({ ...draft, quietHoursEnabled: next })
              }
              disabled={isSaving}
              accessibilityLabel={t('inbox.preferences.quietHoursCardTitle')}
              testID={`${testID}-quiet-hours-toggle`}
            />
          </View>

          <View style={styles.scheduleMetaRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('inbox.preferences.quietHoursStartLabel')}
              onPress={() =>
                setActiveTimeEditor((curr) => (curr === 'start' ? null : 'start'))
              }
              testID={`${testID}-quiet-start-button`}
              style={[
                styles.scheduleChip,
                { backgroundColor: colors.brandPrimarySubtle },
              ]}>
              <AppText variant="labelSmall" tone="brand">
                {t('inbox.preferences.quietHoursStartLabel')}: {draft.quietHoursStart}
              </AppText>
            </Pressable>

            <AppText variant="labelSmall" tone="muted">
              →
            </AppText>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('inbox.preferences.quietHoursEndLabel')}
              onPress={() =>
                setActiveTimeEditor((curr) => (curr === 'end' ? null : 'end'))
              }
              testID={`${testID}-quiet-end-button`}
              style={[
                styles.scheduleChip,
                { backgroundColor: colors.brandPrimarySubtle },
              ]}>
              <AppText variant="labelSmall" tone="brand">
                {t('inbox.preferences.quietHoursEndLabel')}: {draft.quietHoursEnd}
              </AppText>
            </Pressable>
          </View>

          {activeTimeEditor === 'start' || activeTimeEditor === 'end' ? (
            <View
              testID={`${testID}-time-picker`}
              style={[
                styles.timePickerBox,
                { backgroundColor: colors.bgSurfaceElevated },
              ]}>
              <View style={styles.stepperRow}>
                <Button
                  label="-30p"
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    const current =
                      activeTimeEditor === 'start'
                        ? draft.quietHoursStart
                        : draft.quietHoursEnd;
                    const next = stepTimeHour(current, -30);
                    void commitPreferences({
                      ...draft,
                      ...(activeTimeEditor === 'start'
                        ? { quietHoursStart: next }
                        : { quietHoursEnd: next }),
                    });
                  }}
                />
                <AppText variant="monoKey" tone="primary">
                  {activeTimeEditor === 'start'
                    ? draft.quietHoursStart
                    : draft.quietHoursEnd}
                </AppText>
                <Button
                  label="+30p"
                  variant="secondary"
                  size="sm"
                  onPress={() => {
                    const current =
                      activeTimeEditor === 'start'
                        ? draft.quietHoursStart
                        : draft.quietHoursEnd;
                    const next = stepTimeHour(current, 30);
                    void commitPreferences({
                      ...draft,
                      ...(activeTimeEditor === 'start'
                        ? { quietHoursStart: next }
                        : { quietHoursEnd: next }),
                    });
                  }}
                />
              </View>

              <View style={styles.presetGrid}>
                {QUIET_HOUR_PRESETS.map((preset) => (
                  <Pressable
                    key={preset}
                    accessibilityRole="button"
                    onPress={() => {
                      void commitPreferences({
                        ...draft,
                        ...(activeTimeEditor === 'start'
                          ? { quietHoursStart: preset }
                          : { quietHoursEnd: preset }),
                      });
                    }}
                    testID={`${testID}-time-preset-${preset}`}
                    style={[
                      styles.timePresetChip,
                      {
                        backgroundColor: colors.bgSurfaceInteractive,
                      },
                    ]}>
                    <AppText variant="microCaption" tone="primary">
                      {preset}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {quietHoursError ? (
            <AppText
              variant="bodySmall"
              tone="danger"
              testID={`${testID}-quiet-hours-error`}>
              {quietHoursError}
            </AppText>
          ) : null}

          <AppText variant="bodySmall" tone="muted">
            {timezoneDisplay}
          </AppText>

          <View
            style={[
              styles.bypassRow,
              { borderTopColor: colors.borderSubtle },
            ]}>
            <AppText variant="bodySmall" tone="secondary" style={styles.flexOne}>
              {t('inbox.preferences.criticalBypassLabel')}
            </AppText>
            <ToggleSwitch
              value={draft.criticalBypassEnabled}
              onValueChange={(next) =>
                void commitPreferences({ ...draft, criticalBypassEnabled: next })
              }
              disabled={isSaving}
              accessibilityLabel={t('inbox.preferences.criticalBypassLabel')}
              testID={`${testID}-critical-bypass-toggle`}
            />
          </View>
        </View>

        {/* Exact 5 Backend Notification Categories */}
        <View
          testID={`${testID}-categories-card`}
          style={[styles.card, { backgroundColor: colors.bgSurface }]}>
          <AppText variant="labelSmall" tone="muted">
            {t('inbox.preferences.categoriesTitle')}
          </AppText>

          {NOTIFICATION_CATEGORIES.map((category, index) => {
            const pref = draft.channels[category];
            const isLast = index === NOTIFICATION_CATEGORIES.length - 1;
            return (
              <View
                key={category}
                testID={`${testID}-category-${category}`}
                style={[
                  styles.categoryRow,
                  !isLast
                    ? {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.borderSubtle,
                      }
                    : null,
                ]}>
                <View style={styles.categoryTopRow}>
                  <View style={styles.flexOne}>
                    <AppText variant="bodyMedium" tone="primary">
                      {t(`inbox.preferences.categories.${category}.label`)}
                    </AppText>
                    <AppText variant="microCaption" tone="muted">
                      {t(`inbox.preferences.categories.${category}.description`)}
                    </AppText>
                  </View>
                  <ToggleSwitch
                    value={pref.inApp}
                    onValueChange={(next) => handleToggleCategoryInApp(category, next)}
                    disabled={isSaving}
                    accessibilityLabel={`${t(`inbox.preferences.categories.${category}.label`)} - ${t('inbox.preferences.inAppChannel')}`}
                    testID={`${testID}-inapp-${category}`}
                  />
                </View>

                <View style={styles.emailModeRow}>
                  <AppText variant="microCaption" tone="muted">
                    {t('inbox.preferences.emailChannel')}:
                  </AppText>
                  <View style={styles.emailSegmented}>
                    {EMAIL_MODES.map((mode) => {
                      const active = pref.email === mode;
                      return (
                        <Pressable
                          key={mode}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => handleChangeCategoryEmail(category, mode)}
                          testID={`${testID}-email-${category}-${mode}`}
                          style={[
                            styles.emailModeChip,
                            {
                              backgroundColor: active
                                ? colors.brandPrimarySubtle
                                : colors.bgSurfaceElevated,
                              borderColor: active
                                ? colors.brandPrimary
                                : colors.borderSubtle,
                            },
                          ]}>
                          <AppText
                            variant="microCaption"
                            tone={active ? 'brand' : 'secondary'}
                            numberOfLines={1}>
                            {t(`inbox.preferences.emailModes.${mode}`)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>
            );
          })}

          <View
            style={[
              styles.digestRow,
              { borderTopColor: colors.borderSubtle },
            ]}>
            <Pressable
              accessibilityRole="button"
              onPress={() =>
                setActiveTimeEditor((curr) => (curr === 'digest' ? null : 'digest'))
              }
              testID={`${testID}-digest-time-button`}
              style={styles.flexOne}>
              <AppText variant="bodySmall" tone="secondary">
                {t('inbox.preferences.digestTimeLabel', { time: draft.digestTime })}
              </AppText>
            </Pressable>

            <Button
              label={t('inbox.preferences.digestPreviewAction')}
              variant="secondary"
              size="sm"
              onPress={() => void handleLoadDigestPreview()}
              testID={`${testID}-digest-preview-button`}
            />
          </View>

          {activeTimeEditor === 'digest' ? (
            <View
              style={[
                styles.timePickerBox,
                { backgroundColor: colors.bgSurfaceElevated },
              ]}>
              <View style={styles.stepperRow}>
                <Button
                  label="-1h"
                  variant="secondary"
                  size="sm"
                  onPress={() =>
                    void commitPreferences({
                      ...draft,
                      digestTime: stepTimeHour(draft.digestTime, -60),
                    })
                  }
                />
                <AppText variant="monoKey" tone="primary">
                  {draft.digestTime}
                </AppText>
                <Button
                  label="+1h"
                  variant="secondary"
                  size="sm"
                  onPress={() =>
                    void commitPreferences({
                      ...draft,
                      digestTime: stepTimeHour(draft.digestTime, 60),
                    })
                  }
                />
              </View>
            </View>
          ) : null}
        </View>

        {/* Muted Entities (`Đang tắt tiếng`) */}
        <View
          testID={`${testID}-muted-card`}
          style={[styles.card, { backgroundColor: colors.bgSurface }]}>
          <AppText variant="labelSmall" tone="muted">
            {t('inbox.preferences.mutedTitle')}
          </AppText>

          {mutes.length === 0 ? (
            <AppText variant="bodySmall" tone="muted">
              {t('inbox.preferences.mutedEmpty')}
            </AppText>
          ) : (
            <View style={styles.mutedWrap}>
              {mutes.map((mute) => {
                const label =
                  mute.scope === 'TASK'
                    ? t('inbox.preferences.mutedTaskChip', {
                        label: shortEntityLabel(mute.targetId),
                      })
                    : mute.scope === 'BOARD'
                      ? t('inbox.preferences.mutedBoardChip', {
                          label: shortEntityLabel(mute.targetId),
                        })
                      : t('inbox.preferences.mutedWorkspaceChip', {
                          label: shortEntityLabel(mute.targetId),
                        });
                return (
                  <Pressable
                    key={`${mute.workspaceId}:${mute.scope}:${mute.targetId}`}
                    accessibilityRole="button"
                    accessibilityLabel={t('inbox.preferences.unmuteA11y', { label })}
                    hitSlop={6}
                    onPress={() => void handleUnmute(mute)}
                    testID={`${testID}-unmute-${mute.scope}-${mute.targetId}`}
                    style={({ pressed }) => [
                      styles.mutedChip,
                      {
                        backgroundColor: colors.bgSurfaceInteractive,
                        opacity: pressed ? 0.72 : 1,
                      },
                    ]}>
                    <AppText variant="microCaption" tone="secondary" numberOfLines={1}>
                      {label}
                    </AppText>
                    <Icon name="X" size={12} color={colors.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* Digest Preview Sheet */}
      <BottomSheetShell
        visible={digestSheetVisible}
        onClose={() => setDigestSheetVisible(false)}
        title={t('inbox.preferences.digestPreviewTitle')}
        surfaceVariant="surface"
        closeAccessibilityLabel={t('common.close')}
        testID={`${testID}-digest-sheet`}>
        {digestLoading ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="small" color={colors.brandPrimary} />
          </View>
        ) : digestError ? (
          <AppText variant="bodySmall" tone="danger">
            {digestError}
          </AppText>
        ) : digestPreview ? (
          <View style={styles.digestBody}>
            <AppText variant="bodySmall" tone="secondary">
              {t('inbox.preferences.digestPreviewCount', {
                count: digestPreview.total,
                time: formatDateTime(digestPreview.scheduledAt, locale),
              })}
            </AppText>
            {digestPreview.items.length === 0 ? (
              <AppText variant="bodySmall" tone="muted">
                {t('inbox.preferences.digestPreviewEmpty')}
              </AppText>
            ) : (
              digestPreview.items.map((item, idx) => (
                <View
                  key={`${item.category}-${item.occurredAt}-${idx}`}
                  style={[
                    styles.digestItemRow,
                    { backgroundColor: colors.bgSurfaceElevated },
                  ]}>
                  <AppText variant="labelSmall" tone="primary">
                    {t(`inbox.preferences.categories.${item.category}.label`)}
                  </AppText>
                  <AppText variant="microCaption" tone="muted">
                    {item.occurredAt}
                  </AppText>
                </View>
              ))
            )}
            {digestPreview.truncated ? (
              <AppText variant="microCaption" tone="muted">
                {t('inbox.preferences.digestPreviewTruncated')}
              </AppText>
            ) : null}
          </View>
        ) : null}
      </BottomSheetShell>
    </>
  );
}

export interface NotificationPreferencesScreenProps {
  onBack?: () => void;
  workspaceId?: string | null;
}

export function NotificationPreferencesScreen({
  onBack,
  workspaceId,
}: NotificationPreferencesScreenProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('inbox.preferences.title')}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
        rightActions={[]}
        testID="preferences-top-bar"
      />
      <NotificationPreferencesContent workspaceId={workspaceId} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 96,
    gap: SPACING.md,
  },
  loadingState: {
    paddingVertical: SPACING['2xl'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorState: {
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  masterPushRow: {
    paddingHorizontal: SPACING.xs,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  bannerCard: {
    borderRadius: 16,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  bannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  inlineBanner: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  card: {
    borderRadius: 18,
    padding: SPACING.lg,
    gap: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  scheduleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  scheduleChip: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.micro,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timePickerBox: {
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  timePresetChip: {
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: RADIUS.micro,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bypassRow: {
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  categoryRow: {
    paddingVertical: 10,
    gap: SPACING.sm,
  },
  categoryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  emailModeRow: {
    gap: 6,
  },
  emailSegmented: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  emailModeChip: {
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: RADIUS.micro,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digestRow: {
    paddingTop: SPACING.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  mutedWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  mutedChip: {
    minHeight: 30,
    paddingHorizontal: 10,
    borderRadius: RADIUS.micro,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  digestBody: {
    gap: SPACING.sm,
  },
  digestItemRow: {
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 2,
  },
});
