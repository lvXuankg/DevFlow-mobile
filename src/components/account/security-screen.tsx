import { useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalDialogShell, TopAppBar } from '@/components/molecules';
import { AppText, Badge, Button, Icon, ToggleSwitch } from '@/components/ui';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import {
  SESSIONS_API_ENABLED,
  accountApi,
  accountQueryKeys,
  isAccountEndpointUnavailableError,
} from '@/lib/account-api';
import { promptBiometricVerification } from '@/lib/biometric-lock';
import { getErrorMessage } from '@/lib/error-messages';
import { queryClient } from '@/lib/query-client';
import { useSecurityStore } from '@/stores/security-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  AUTO_LOCK_TIMEOUT_KEYS,
  type AutoLockTimeoutKey,
  type SessionSummary,
} from '@/types/account';

export function SecurityScreen() {
  const { colors, shadows } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const copy = useWorkspaceAccountCopy();

  const biometricEnabled = useSecurityStore((state) => state.biometricEnabled);
  const autoLockTimeout = useSecurityStore((state) => state.autoLockTimeout);
  const requireBiometricForSecrets = useSecurityStore(
    (state) => state.requireBiometricForSecrets,
  );
  const isHydrated = useSecurityStore((state) => state.isHydrated);
  const hydrate = useSecurityStore((state) => state.hydrate);
  const setBiometricEnabled = useSecurityStore((state) => state.setBiometricEnabled);
  const setAutoLockTimeout = useSecurityStore((state) => state.setAutoLockTimeout);
  const setRequireBiometricForSecrets = useSecurityStore(
    (state) => state.setRequireBiometricForSecrets,
  );

  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmSignOutOthers, setConfirmSignOutOthers] = useState(false);
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (!isHydrated) {
      void hydrate();
    }
  }, [isHydrated, hydrate]);

  const sessionsQuery = useQuery({
    queryKey: accountQueryKeys.sessions,
    queryFn: ({ signal }) => accountApi.listSessions({ limit: 20 }, signal),
    enabled: SESSIONS_API_ENABLED,
    retry: false,
  });

  const sessionsUnavailable =
    !SESSIONS_API_ENABLED ||
    (sessionsQuery.isError && isAccountEndpointUnavailableError(sessionsQuery.error));

  const sessions: SessionSummary[] = sessionsUnavailable
    ? [
        {
          sessionId: 'local-current-device',
          startedAt: new Date().toISOString(),
          lastIssuedAt: new Date().toISOString(),
          deviceLabel: copy.security.localDeviceLabel,
          current: true,
        },
      ]
    : (sessionsQuery.data?.sessions ?? []);

  const otherSessions = sessions.filter((s) => s.current !== true);

  const handleToggleBiometric = async (next: boolean) => {
    setFeedback(null);
    if (next) {
      const check = await promptBiometricVerification(
        copy.common.biometricPromptSecret,
        copy.common.cancel,
      );
      if (!check.ok) {
        setFeedback({
          tone: 'danger',
          text:
            check.reason === 'unavailable' || check.reason === 'not_enrolled'
              ? copy.common.biometricUnavailable
              : copy.common.biometricFailed,
        });
        return;
      }
    }
    await setBiometricEnabled(next);
  };

  const handleRevokeSession = async (session: SessionSummary) => {
    setRevokingId(session.sessionId);
    setFeedback(null);
    try {
      await accountApi.revokeSession(session.sessionId);
      setFeedback({ tone: 'success', text: copy.security.revokedSessionToast });
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.sessions });
    } catch (error) {
      setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? copy.common.retry });
    } finally {
      setRevokingId(null);
    }
  };

  const handleSignOutOthers = async () => {
    setSigningOutOthers(true);
    setFeedback(null);
    try {
      const result = await accountApi.revokeAllOtherSessions(sessions);
      setConfirmSignOutOthers(false);
      setFeedback({
        tone: result.failedCount > 0 ? 'danger' : 'success',
        text: copy.security.revokedOthersToast(result.revokedCount),
      });
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.sessions });
    } catch (error) {
      setConfirmSignOutOthers(false);
      setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? copy.common.retry });
    } finally {
      setSigningOutOthers(false);
    }
  };

  const timeoutLabel = (key: AutoLockTimeoutKey) => {
    switch (key) {
      case 'immediately':
        return copy.security.autoLockImmediately;
      case '1m':
        return copy.security.autoLock1m;
      case '5m':
        return copy.security.autoLock5m;
      case '15m':
        return copy.security.autoLock15m;
    }
  };

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.security.title}
        onBack={() => router.back()}
        testID="security-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        refreshControl={
          <RefreshControl
            refreshing={sessionsQuery.isRefetching}
            onRefresh={() => {
              void sessionsQuery.refetch();
            }}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        {feedback ? (
          <View
            testID="security-feedback-banner"
            style={[
              styles.noticeBox,
              {
                backgroundColor:
                  feedback.tone === 'success' ? colors.successBg : colors.dangerBg,
                borderColor:
                  feedback.tone === 'success' ? colors.successFg : colors.dangerFg,
              },
            ]}>
            <AppText
              variant="bodySmall"
              color={feedback.tone === 'success' ? colors.successFg : colors.dangerFg}>
              {feedback.text}
            </AppText>
          </View>
        ) : null}

        <View
          testID="security-app-lock-card"
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <View style={styles.rowInline}>
            <Icon name="ScanFace" size={18} color={colors.brandPrimary} />
            <AppText variant="headingSmall" tone="primary">
              {copy.security.appLockTitle}
            </AppText>
          </View>

          <View style={styles.toggleRow}>
            <View style={styles.flexOne}>
              <AppText variant="cardTitle" tone="primary">
                {copy.security.biometricToggleTitle}
              </AppText>
              <AppText variant="microCaption" tone="muted">
                {copy.security.biometricToggleSub}
              </AppText>
            </View>
            <ToggleSwitch
              value={biometricEnabled}
              onValueChange={(next) => {
                void handleToggleBiometric(next);
              }}
              accessibilityLabel={copy.security.biometricToggleTitle}
              testID="security-biometric-toggle"
            />
          </View>

          <View style={styles.timeoutBlock}>
            <AppText variant="labelSmall" tone="secondary">
              {copy.security.autoLockLabel}
            </AppText>
            <View style={styles.chipWrap}>
              {AUTO_LOCK_TIMEOUT_KEYS.map((key) => {
                const selected = autoLockTimeout === key;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      void setAutoLockTimeout(key);
                    }}
                    testID={`security-autolock-${key}`}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected
                          ? colors.brandPrimarySubtle
                          : colors.bgSurfaceElevated,
                        borderColor: selected
                          ? colors.brandPrimary
                          : colors.borderSubtle,
                      },
                    ]}>
                    <AppText
                      variant="labelSmall"
                      color={selected ? colors.brandPrimary : colors.textSecondary}>
                      {timeoutLabel(key)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View
            style={[
              styles.toggleRow,
              { borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: SPACING.md },
            ]}>
            <View style={styles.flexOne}>
              <AppText variant="cardTitle" tone="primary">
                {copy.security.protectSecretsTitle}
              </AppText>
              <AppText variant="microCaption" tone="muted">
                {copy.security.protectSecretsSub}
              </AppText>
            </View>
            <ToggleSwitch
              value={requireBiometricForSecrets}
              onValueChange={(next) => {
                void setRequireBiometricForSecrets(next);
              }}
              accessibilityLabel={copy.security.protectSecretsTitle}
              testID="security-protect-secrets-toggle"
            />
          </View>
        </View>

        <View
          testID="security-sessions-card"
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <View style={styles.rowInline}>
            <Icon name="ShieldCheck" size={18} color={colors.brandPrimary} />
            <AppText variant="headingSmall" tone="primary">
              {copy.security.sessionsTitle}
            </AppText>
          </View>

          {sessionsUnavailable ? (
            <View
              testID="security-sessions-fallback-note"
              style={[
                styles.noticeBox,
                { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
              ]}>
              <AppText variant="bodySmall" color={colors.infoFg}>
                {copy.security.sessionsFallbackNote}
              </AppText>
            </View>
          ) : null}

          {sessionsQuery.isPending && !sessionsUnavailable ? (
            <ActivityIndicator color={colors.brandPrimary} />
          ) : sessionsQuery.isError && !sessionsUnavailable ? (
            <AppText selectable variant="bodySmall" tone="danger">
              {getErrorMessage(sessionsQuery.error)}
            </AppText>
          ) : (
            <View style={styles.sessionsList}>
              {sessions.map((session, index) => {
                const isCurrent = session.current === true;
                return (
                  <View
                    key={session.sessionId}
                    testID={`security-session-${session.sessionId}`}
                    style={[
                      styles.sessionRow,
                      index < sessions.length - 1
                        ? { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }
                        : null,
                    ]}>
                    <View style={styles.flexOne}>
                      <View style={styles.rowInline}>
                        <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                          {session.deviceLabel || copy.security.localDeviceLabel}
                        </AppText>
                        {isCurrent ? (
                          <Badge
                            label={copy.security.thisDeviceBadge}
                            tone="success"
                            size="sm"
                          />
                        ) : null}
                      </View>
                      <AppText variant="microCaption" tone="muted">
                        {sessionsUnavailable
                          ? copy.security.localDeviceSub
                          : new Date(session.lastIssuedAt).toLocaleString()}
                      </AppText>
                    </View>
                    {!isCurrent && !sessionsUnavailable ? (
                      <Button
                        label={copy.security.revokeSessionCta}
                        variant="danger"
                        size="sm"
                        loading={revokingId === session.sessionId}
                        onPress={() => {
                          void handleRevokeSession(session);
                        }}
                        testID={`security-revoke-${session.sessionId}`}
                      />
                    ) : null}
                  </View>
                );
              })}
            </View>
          )}

          {otherSessions.length > 0 && !sessionsUnavailable ? (
            <Button
              label={copy.security.signOutOthersCta}
              variant="danger"
              size="md"
              fullWidth
              onPress={() => setConfirmSignOutOthers(true)}
              testID="security-sign-out-others-button"
            />
          ) : null}
        </View>

        <View style={styles.footerMeta} testID="security-footer-meta">
          <AppText variant="microCaption" tone="muted">
            {copy.security.appVersionLabel(appVersion)}
          </AppText>
          <View style={styles.rowInline}>
            <Icon name="Lock" size={14} color={colors.successFg} />
            <AppText variant="microCaption" tone="success">
              {copy.security.tlsStatusLabel}
            </AppText>
          </View>
        </View>
      </ScrollView>

      <ModalDialogShell
        visible={confirmSignOutOthers}
        onCancel={() => setConfirmSignOutOthers(false)}
        onConfirm={() => {
          void handleSignOutOthers();
        }}
        title={copy.security.signOutOthersConfirmTitle}
        body={copy.security.signOutOthersConfirmBody}
        tone="danger"
        cancelLabel={copy.common.cancel}
        confirmLabel={copy.security.signOutOthersCta}
        confirmLoading={signingOutOthers}
        testID="security-sign-out-others-dialog"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  timeoutBlock: {
    gap: SPACING.xs,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
  noticeBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  sessionsList: {
    gap: SPACING.sm,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  footerMeta: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: SPACING.sm,
  },
});
