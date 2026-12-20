import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Icon } from '@/components/ui';
import { getErrorMessage } from '@/lib/error-messages';
import { notificationApi } from '@/lib/notification-api';
import { queryKeys } from '@/lib/query-keys';
import { useNotificationSnoozeStore } from '@/stores/notification-snooze-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { MuteScope, NotificationPreferences } from '@/types/notifications';

const DEFAULT_QUIET_HOURS_END = '08:00';
const HH_MM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseHhMm(value: string | null | undefined): { hour: number; minute: number } | null {
  if (typeof value !== 'string') {
    return null;
  }
  const match = HH_MM_REGEX.exec(value.trim());
  if (!match) {
    return null;
  }
  return {
    hour: Number.parseInt(match[1], 10),
    minute: Number.parseInt(match[2], 10),
  };
}

export function resolveQuietHoursEnd(value: string | null | undefined): string {
  return parseHhMm(value) ? value!.trim() : DEFAULT_QUIET_HOURS_END;
}

export function formatClockHhMm(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function computeTomorrowPresetDate(
  quietHoursEnd: string | null | undefined,
  nowMs: number = Date.now(),
): Date {
  const resolved = resolveQuietHoursEnd(quietHoursEnd);
  const parsed = parseHhMm(resolved) ?? { hour: 8, minute: 0 };
  const target = new Date(nowMs);
  target.setDate(target.getDate() + 1);
  target.setHours(parsed.hour, parsed.minute, 0, 0);
  return target;
}

function isSameLocalCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export interface SnoozeMuteTarget {
  /** Notification ID for per-item snoozing. */
  notificationId?: string | null;
  workspaceId?: string | null;
  workspaceName?: string | null;
  taskId?: string | null;
  taskKey?: string | null;
  boardId?: string | null;
  boardName?: string | null;
}

export interface SnoozeMuteSheetProps {
  visible: boolean;
  onClose: () => void;
  target: SnoozeMuteTarget | null;
  /** Dynamic backend `preferences.quietHoursEnd` (`HH:mm`), falling back to `'08:00'`. */
  quietHoursEnd?: string | null;
  /** Optional current preferences record used to persist global `snoozeUntil` via `PUT /preferences`. */
  preferences?: NotificationPreferences | null;
  /** When true, applies preset to global `PUT /preferences` even if `notificationId` is set. */
  applyGlobalPreferences?: boolean;
  onSnoozed?: (untilIso: string, displayTime: string) => void;
  onMuted?: (scope: MuteScope, targetId: string, label: string) => void;
  testID?: string;
}

type PendingAction = 'preset-1h' | 'preset-4h' | 'preset-tomorrow' | 'clear-snooze' | 'mute-task' | 'mute-scope' | null;

export function SnoozeMuteSheet(props: SnoozeMuteSheetProps) {
  const { visible, target } = props;
  const resetKey = `${visible ? 'open' : 'closed'}:${target?.notificationId ?? ''}:${target?.taskId ?? ''}:${target?.workspaceId ?? ''}`;
  return <SnoozeMuteSheetBody key={resetKey} {...props} />;
}

function SnoozeMuteSheetBody({
  visible,
  onClose,
  target,
  quietHoursEnd,
  preferences,
  applyGlobalPreferences = false,
  onSnoozed,
  onMuted,
  testID = 'snooze-mute-sheet',
}: SnoozeMuteSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const isEn = (i18n.resolvedLanguage ?? i18n.language ?? 'vi').startsWith('en');

  const snoozeItem = useNotificationSnoozeStore((state) => state.snoozeItem);
  const clearItemSnooze = useNotificationSnoozeStore((state) => state.clearItemSnooze);
  const setGlobalSnoozeUntil = useNotificationSnoozeStore((state) => state.setGlobalSnoozeUntil);
  const globalSnoozeUntil = useNotificationSnoozeStore((state) => state.globalSnoozeUntil);
  const snoozedById = useNotificationSnoozeStore((state) => state.snoozedById);

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [referenceNowMs] = useState(() => Date.now());

  const resolvedWakeTime = resolveQuietHoursEnd(quietHoursEnd ?? preferences?.quietHoursEnd);

  const presets = useMemo(() => {
    const nowDate = new Date(referenceNowMs);
    const oneHourDate = new Date(referenceNowMs + 60 * 60_000);
    const fourHoursDate = new Date(referenceNowMs + 4 * 60 * 60_000);
    const tomorrowDate = computeTomorrowPresetDate(resolvedWakeTime, referenceNowMs);

    const fourHourClock = formatClockHhMm(fourHoursDate);
    const fourHourLabel = isSameLocalCalendarDay(nowDate, fourHoursDate)
      ? t('inbox.snoozeModal.presetTodayEvening', { time: fourHourClock })
      : t('inbox.snoozeModal.presetTomorrowMorning', { time: fourHourClock });

    return [
      {
        key: 'preset-1h' as const,
        label: t('inbox.snoozeModal.presetOneHour'),
        accessibilityLabel: t('inbox.snoozeModal.presetOneHour'),
        date: oneHourDate,
        displayTime: formatClockHhMm(oneHourDate),
      },
      {
        key: 'preset-4h' as const,
        label: fourHourLabel,
        accessibilityLabel: isEn ? `In 4 hours (${fourHourClock})` : `4 giờ nữa (${fourHourClock})`,
        date: fourHoursDate,
        displayTime: fourHourClock,
      },
      {
        key: 'preset-tomorrow' as const,
        label: t('inbox.snoozeModal.presetTomorrowMorning', { time: resolvedWakeTime }),
        accessibilityLabel: t('inbox.snoozeModal.presetTomorrowMorning', { time: resolvedWakeTime }),
        date: tomorrowDate,
        displayTime: resolvedWakeTime,
      },
    ];
  }, [isEn, referenceNowMs, resolvedWakeTime, t]);

  const itemSnoozeKey = target?.notificationId ?? target?.taskId ?? null;
  const hasActiveSnooze = Boolean(
    (itemSnoozeKey && snoozedById[itemSnoozeKey] && Date.parse(snoozedById[itemSnoozeKey]) > referenceNowMs) ||
      (globalSnoozeUntil && Date.parse(globalSnoozeUntil) > referenceNowMs),
  );

  const canMuteTask = Boolean(target?.workspaceId && target?.taskId);
  const canMuteContainer = Boolean(target?.workspaceId);
  const containerScope: MuteScope =
    target?.boardId && !target?.workspaceName && target?.boardName ? 'BOARD' : 'WORKSPACE';
  const containerTargetId =
    containerScope === 'BOARD' ? target?.boardId ?? '' : target?.workspaceId ?? '';
  const containerLabel =
    containerScope === 'BOARD'
      ? target?.boardName ?? t('board.title')
      : target?.workspaceName ?? t('inbox.triage.filterWorkspaceLabel');

  const handleApplySnooze = async (
    key: 'preset-1h' | 'preset-4h' | 'preset-tomorrow',
    date: Date,
    displayTime: string,
  ) => {
    setErrorMessage(null);
    setFeedbackMessage(null);
    const untilIso = date.toISOString();
    const useGlobal = Boolean(applyGlobalPreferences || !target?.notificationId);

    setPendingAction(key);
    try {
      if (useGlobal && preferences) {
        const updated = await notificationApi.updateNotificationPreferences({
          version: preferences.version,
          zoneId: preferences.zoneId,
          digestTime: preferences.digestTime,
          channels: preferences.channels,
          pushEnabled: preferences.pushEnabled,
          quietHoursEnabled: preferences.quietHoursEnabled,
          quietHoursStart: preferences.quietHoursStart,
          quietHoursEnd: preferences.quietHoursEnd,
          criticalBypassEnabled: preferences.criticalBypassEnabled,
          snoozeUntil: untilIso,
          clearSnooze: false,
        });
        queryClient.setQueryData(queryKeys.notifications.preferences(), updated);
        setGlobalSnoozeUntil(updated.snoozeUntil ?? untilIso);
      } else if (target?.notificationId) {
        snoozeItem(target.notificationId, untilIso);
      } else if (target?.taskId) {
        snoozeItem(target.taskId, untilIso);
      } else {
        setGlobalSnoozeUntil(untilIso);
      }

      setFeedbackMessage(t('inbox.snoozeModal.snoozeApplied', { time: displayTime }));
      onSnoozed?.(untilIso, displayTime);
      onClose();
    } catch (error) {
      setErrorMessage(getErrorMessage(error) ?? t('inbox.preferences.saveError'));
    } finally {
      setPendingAction(null);
    }
  };

  const handleClearSnooze = async () => {
    setErrorMessage(null);
    setFeedbackMessage(null);
    setPendingAction('clear-snooze');
    try {
      if (preferences && (applyGlobalPreferences || !target?.notificationId)) {
        const updated = await notificationApi.updateNotificationPreferences({
          version: preferences.version,
          zoneId: preferences.zoneId,
          digestTime: preferences.digestTime,
          channels: preferences.channels,
          pushEnabled: preferences.pushEnabled,
          quietHoursEnabled: preferences.quietHoursEnabled,
          quietHoursStart: preferences.quietHoursStart,
          quietHoursEnd: preferences.quietHoursEnd,
          criticalBypassEnabled: preferences.criticalBypassEnabled,
          snoozeUntil: null,
          clearSnooze: true,
        });
        queryClient.setQueryData(queryKeys.notifications.preferences(), updated);
        setGlobalSnoozeUntil(null);
      } else if (itemSnoozeKey) {
        clearItemSnooze(itemSnoozeKey);
      } else {
        setGlobalSnoozeUntil(null);
      }
      onClose();
    } catch (error) {
      setErrorMessage(getErrorMessage(error) ?? t('inbox.preferences.saveError'));
    } finally {
      setPendingAction(null);
    }
  };

  const handleMute = async (
    actionKey: 'mute-task' | 'mute-scope',
    scope: MuteScope,
    targetId: string,
    label: string,
  ) => {
    if (!target?.workspaceId || !targetId) {
      return;
    }
    setErrorMessage(null);
    setFeedbackMessage(null);
    setPendingAction(actionKey);
    try {
      await notificationApi.setMute({
        workspaceId: target.workspaceId,
        scope,
        targetId,
        muted: true,
      });
      await queryClient.invalidateQueries({ queryKey: ['notifications', 'mutes'] });
      const msg = t('inbox.snoozeModal.muteApplied', { target: label });
      setFeedbackMessage(msg);
      onMuted?.(scope, targetId, label);
    } catch (error) {
      setErrorMessage(getErrorMessage(error) ?? t('inbox.preferences.saveError'));
    } finally {
      setPendingAction(null);
    }
  };

  const isBusy = pendingAction !== null;

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={t('inbox.snoozeModal.title')}
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      testID={testID}>
      <View style={styles.section}>
        <AppText variant="cardTitle" tone="primary" style={styles.sectionTitle}>
          {t('inbox.snoozeModal.snoozeHeading')}
        </AppText>

        <View style={styles.chipsWrap}>
          {presets.map((preset) => {
            const loading = pendingAction === preset.key;
            return (
              <Pressable
                key={preset.key}
                accessibilityRole="button"
                accessibilityLabel={preset.accessibilityLabel}
                accessibilityState={{ disabled: isBusy, busy: loading }}
                disabled={isBusy}
                onPress={() => void handleApplySnooze(preset.key, preset.date, preset.displayTime)}
                testID={`${testID}-${preset.key}`}
                style={({ pressed }) => [
                  styles.presetChip,
                  {
                    backgroundColor: pressed
                      ? colors.bgSurfaceInteractive
                      : colors.bgSurfaceElevated,
                    borderColor: colors.borderStrong,
                    opacity: isBusy && !loading ? 0.55 : 1,
                  },
                ]}>
                {loading ? (
                  <ActivityIndicator size="small" color={colors.brandPrimary} />
                ) : (
                  <Icon name="Clock" size={16} color={colors.textSecondary} />
                )}
                <AppText variant="bodySmall" tone="primary" numberOfLines={1}>
                  {preset.label}
                </AppText>
              </Pressable>
            );
          })}

          {hasActiveSnooze ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('inbox.snoozeModal.clearSnooze')}
              disabled={isBusy}
              onPress={() => void handleClearSnooze()}
              testID={`${testID}-clear-snooze`}
              style={({ pressed }) => [
                styles.presetChip,
                {
                  backgroundColor: pressed ? colors.dangerBg : colors.bgSurfaceElevated,
                  borderColor: colors.dangerFg,
                  opacity: isBusy && pendingAction !== 'clear-snooze' ? 0.55 : 1,
                },
              ]}>
              <Icon name="X" size={16} color={colors.dangerFg} />
              <AppText variant="bodySmall" tone="danger" numberOfLines={1}>
                {t('inbox.snoozeModal.clearSnooze')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>

      {canMuteTask || canMuteContainer ? (
        <View style={styles.section}>
          <AppText variant="cardTitle" tone="primary" style={styles.sectionTitle}>
            {t('inbox.snoozeModal.muteHeading')}
          </AppText>

          <View style={styles.muteList}>
            {canMuteTask && target?.taskId ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('inbox.snoozeModal.muteTaskRow', {
                  taskKey: target.taskKey ?? target.taskId,
                })}
                disabled={isBusy}
                onPress={() =>
                  void handleMute(
                    'mute-task',
                    'TASK',
                    target.taskId!,
                    target.taskKey ?? target.taskId!,
                  )
                }
                testID={`${testID}-mute-task`}
                style={({ pressed }) => [
                  styles.muteRow,
                  {
                    borderBottomColor: colors.borderSubtle,
                    backgroundColor: pressed ? colors.bgSurfaceElevated : 'transparent',
                  },
                ]}>
                <AppText variant="bodyMedium" tone="primary" style={styles.flexOne}>
                  {t('inbox.snoozeModal.muteTaskRow', {
                    taskKey: target.taskKey ?? target.taskId,
                  })}
                </AppText>
                {pendingAction === 'mute-task' ? (
                  <ActivityIndicator size="small" color={colors.brandPrimary} />
                ) : (
                  <Icon name="ChevronRight" size={16} color={colors.textMuted} />
                )}
              </Pressable>
            ) : null}

            {canMuteContainer && containerTargetId ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('inbox.snoozeModal.muteWorkspaceRow', {
                  workspaceName: containerLabel,
                })}
                disabled={isBusy}
                onPress={() =>
                  void handleMute('mute-scope', containerScope, containerTargetId, containerLabel)
                }
                testID={`${testID}-mute-workspace`}
                style={({ pressed }) => [
                  styles.muteRow,
                  {
                    borderBottomColor: colors.borderSubtle,
                    backgroundColor: pressed ? colors.bgSurfaceElevated : 'transparent',
                  },
                ]}>
                <AppText variant="bodyMedium" tone="primary" style={styles.flexOne}>
                  {t('inbox.snoozeModal.muteWorkspaceRow', {
                    workspaceName: containerLabel,
                  })}
                </AppText>
                {pendingAction === 'mute-scope' ? (
                  <ActivityIndicator size="small" color={colors.brandPrimary} />
                ) : (
                  <Icon name="ChevronRight" size={16} color={colors.textMuted} />
                )}
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {feedbackMessage ? (
        <View
          accessibilityLiveRegion="polite"
          testID={`${testID}-feedback`}
          style={[styles.banner, { backgroundColor: colors.successBg }]}>
          <Icon name="Check" size={16} color={colors.successFg} />
          <AppText variant="bodySmall" tone="success" style={styles.flexOne}>
            {feedbackMessage}
          </AppText>
        </View>
      ) : null}

      {errorMessage ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[styles.banner, { backgroundColor: colors.dangerBg }]}>
          <Icon name="AlertTriangle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {errorMessage}
          </AppText>
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 16,
    lineHeight: 22,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  presetChip: {
    minHeight: 43,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  muteList: {
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  muteRow: {
    minHeight: 48,
    paddingVertical: 13,
    paddingHorizontal: SPACING.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  banner: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
});
