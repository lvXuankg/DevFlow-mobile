import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthAlertModal } from '@/components/auth/auth-alert-modal';
import { DawnHeroArtwork } from '@/components/illustrations';
import { AppStatusBar } from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { translate } from '@/i18n';
import { authFlowApi } from '@/lib/auth-api';
import { useConsumedDeepLinkSecret } from '@/lib/deep-links';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryClient } from '@/lib/query-client';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { FONT_FAMILIES, RADIUS, SPACING, useDevFlowTheme } from '@/theme';

type InviteErrorState =
  | { kind: 'invalid'; message: string }
  | { kind: 'expired'; message: string }
  | { kind: 'email_mismatch'; message: string };

function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) {
    return '';
  }

  const diffMs = expiresMs - nowMs;
  if (diffMs <= 0) {
    return translate('auth.invite.expiredMeta');
  }

  const totalMinutes = Math.max(1, Math.floor(diffMs / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0) {
    return translate('auth.invite.expiresHoursMinutes', { hours, minutes });
  }
  return translate('auth.invite.expiresMinutes', { minutes });
}

function resolveRoleLabel(role: string): string {
  switch (role.toUpperCase()) {
    case 'OWNER':
      return translate('auth.invite.roleOwner');
    case 'ADMIN':
      return translate('auth.invite.roleAdmin');
    case 'VIEWER':
      return translate('auth.invite.roleViewer');
    default:
      return translate('auth.invite.roleMember');
  }
}

export default function InviteRoute() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const { tokenKey } = useLocalSearchParams<{ tokenKey?: string }>();
  const normalizedTokenKey =
    typeof tokenKey === 'string' && tokenKey.length > 0 ? tokenKey : undefined;

  const consumedSecret = useConsumedDeepLinkSecret(normalizedTokenKey);
  const pendingStoreToken = usePendingAuthFlowStore(
    (state) => state.pendingInviteToken,
  );
  const token = consumedSecret ?? pendingStoreToken;
  const [settledKey, setSettledKey] = useState<string | undefined>(undefined);
  const [dismissedPreviewError, setDismissedPreviewError] =
    useState<unknown>(null);

  const [accepting, setAccepting] = useState(false);
  const [acceptErrorState, setAcceptErrorState] =
    useState<InviteErrorState | null>(null);
  const [transientError, setTransientError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [rateLimitState, setRateLimitState] = useState<{
    visible: boolean;
    retryAfterSeconds?: number;
  }>({ visible: false });

  const mountedRef = useRef(true);
  const autoAcceptedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!normalizedTokenKey) {
      return;
    }

    let active = true;
    queueMicrotask(() => {
      queueMicrotask(() => {
        if (active) {
          setSettledKey(normalizedTokenKey);
        }
      });
    });

    return () => {
      active = false;
    };
  }, [normalizedTokenKey]);

  useEffect(() => {
    if (consumedSecret) {
      // Keep invite token strictly in RAM (never AsyncStorage or SecureStore).
      usePendingAuthFlowStore.getState().setPendingInviteToken(consumedSecret);
    }
  }, [consumedSecret]);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => {
      clearInterval(intervalId);
    };
  }, []);

  const isResolvingToken =
    Boolean(normalizedTokenKey) &&
    token === null &&
    settledKey !== normalizedTokenKey;

  const previewQuery = useQuery({
    queryKey: queryKeys.auth.invitationPreview(token ?? ''),
    queryFn: ({ signal }) => authFlowApi.getInvitationPreview(token!, signal),
    enabled: Boolean(token),
    retry: false,
  });

  const previewRateLimited =
    previewQuery.error instanceof ApiError &&
    (previewQuery.error.status === 429 ||
      previewQuery.error.code === 'RATE_LIMIT_EXCEEDED');
  const showRateLimitModal =
    rateLimitState.visible ||
    (previewRateLimited && dismissedPreviewError !== previewQuery.error);
  const rateLimitRetryAfter = rateLimitState.visible
    ? rateLimitState.retryAfterSeconds
    : previewQuery.error instanceof ApiError
      ? previewQuery.error.problem?.retryAfterSeconds
      : undefined;

  const previewErrorState: InviteErrorState | null = (() => {
    const err = previewQuery.error;
    if (!(err instanceof ApiError)) {
      return null;
    }
    if (err.code === 'INVITATION_EXPIRED' || err.status === 410) {
      return {
        kind: 'expired',
        message: getErrorMessage(err) ?? t('auth.invite.invalidBody'),
      };
    }
    if (err.code === 'INVITATION_INVALID' || err.status === 400) {
      return {
        kind: 'invalid',
        message: getErrorMessage(err) ?? t('auth.invite.invalidBody'),
      };
    }
    return null;
  })();

  const handleAccept = useCallback(async () => {
    if (!token || accepting) {
      return;
    }

    setTransientError(null);
    setAcceptErrorState(null);
    setAccepting(true);

    try {
      const workspace = await authFlowApi.acceptInvitation({ token });

      usePendingAuthFlowStore.getState().consumePendingInviteToken();
      usePendingAuthFlowStore.getState().setPostLoginRedirect(null);
      useWorkspaceStore.getState().setActiveWorkspace(workspace.id);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.workspaces.all,
      });

      if (!mountedRef.current) {
        return;
      }

      router.replace('/(tabs)/inbox');
    } catch (error) {
      if (!mountedRef.current) {
        return;
      }

      if (error instanceof ApiError) {
        if (error.status === 429 || error.code === 'RATE_LIMIT_EXCEEDED') {
          setRateLimitState({
            visible: true,
            retryAfterSeconds: error.problem?.retryAfterSeconds,
          });
          return;
        }

        if (error.code === 'INVITATION_EXPIRED' || error.status === 410) {
          setAcceptErrorState({
            kind: 'expired',
            message: getErrorMessage(error) ?? t('auth.invite.invalidBody'),
          });
          return;
        }

        if (error.code === 'INVITATION_INVALID' || error.status === 400) {
          setAcceptErrorState({
            kind: 'invalid',
            message: getErrorMessage(error) ?? t('auth.invite.invalidBody'),
          });
          return;
        }

        if (
          error.code === 'INVITATION_EMAIL_MISMATCH' ||
          error.status === 403
        ) {
          setAcceptErrorState({
            kind: 'email_mismatch',
            message: getErrorMessage(error) ?? t('auth.invite.emailMismatchBody'),
          });
          return;
        }
      }

      setTransientError(getErrorMessage(error));
    } finally {
      if (mountedRef.current) {
        setAccepting(false);
      }
    }
  }, [accepting, router, t, token]);

  // If the user explicitly came back from login/register after viewing 52:822,
  // auto-accept once without losing the valid token or bypassing error states.
  useEffect(() => {
    if (!isAuthenticated || !token || previewErrorState || acceptErrorState) {
      return;
    }

    const pendingStore = usePendingAuthFlowStore.getState();
    if (
      pendingStore.postLoginRedirect === '/(auth)/invite' &&
      autoAcceptedTokenRef.current !== token
    ) {
      autoAcceptedTokenRef.current = token;
      pendingStore.setPostLoginRedirect(null);
      void handleAccept();
    }
  }, [isAuthenticated, token, previewErrorState, acceptErrorState, handleAccept]);

  const handleGoToAuth = (target: '/(auth)/login' | '/(auth)/register') => {
    if (token) {
      usePendingAuthFlowStore.getState().setPendingInviteToken(token);
    }
    usePendingAuthFlowStore.getState().setPostLoginRedirect('/(auth)/invite');
    router.push(target);
  };

  const handleSwitchAccount = async () => {
    const tokenToPreserve = token;
    await useAuthStore.getState().switchAccount();
    if (tokenToPreserve) {
      // switchAccount() clears pendingAuthFlowStore; re-stash the invite token in RAM.
      usePendingAuthFlowStore.getState().setPendingInviteToken(tokenToPreserve);
      usePendingAuthFlowStore.getState().setPostLoginRedirect('/(auth)/invite');
    }
    router.replace('/(auth)/login');
  };

  const handleDecline = () => {
    usePendingAuthFlowStore.getState().consumePendingInviteToken();
    usePendingAuthFlowStore.getState().setPostLoginRedirect(null);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(isAuthenticated ? '/(tabs)/inbox' : '/(auth)/login');
    }
  };

  const terminalError =
    acceptErrorState ??
    previewErrorState ??
    (!isResolvingToken && !token
      ? { kind: 'invalid' as const, message: t('auth.invite.invalidBody') }
      : null);

  const preview = previewQuery.data;
  const remainingLabel = preview
    ? formatRemainingTime(preview.expiresAt, nowMs)
    : '';
  const metaLine = preview
    ? remainingLabel
      ? t('auth.invite.invitedByWithExpiry', {
          inviter: preview.inviterName,
          remaining: remainingLabel,
        })
      : t('auth.invite.invitedBy', { inviter: preview.inviterName })
    : t('auth.invite.subtitle');

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: effectiveTopInset + SPACING['2xl'],
            paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING['2xl'],
          },
        ]}>
        {isResolvingToken ? (
          <View testID="invite-loading-view" style={styles.centerBlock}>
            <ActivityIndicator size="small" color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="muted">
              {t('auth.invite.loadingPreview')}
            </AppText>
          </View>
        ) : terminalError ? (
          <View testID="invite-error-view" style={styles.centerBlock}>
            <View
              style={[
                styles.stateIconBox,
                { backgroundColor: colors.dangerBg },
              ]}>
              <Icon name="AlertCircle" size={33} color={colors.dangerFg} />
            </View>

            <AppText
              variant="displayMedium"
              tone="primary"
              align="center"
              style={styles.secondaryTitle}>
              {t('auth.invite.heading')}
            </AppText>

            <View
              accessibilityRole="alert"
              testID="invite-error-card"
              style={[
                styles.errorCard,
                { backgroundColor: colors.dangerBg },
              ]}>
              <AppText variant="cardTitle" tone="danger" align="center">
                {terminalError.kind === 'email_mismatch'
                  ? t('auth.invite.emailMismatchTitle')
                  : t('auth.invite.invalidTitle')}
              </AppText>
              <AppText
                variant="bodySmall"
                tone="secondary"
                align="center"
                style={styles.cardBody}>
                {terminalError.message}
              </AppText>
            </View>

            {terminalError.kind === 'email_mismatch' ? (
              <View style={styles.fullWidthActions}>
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  label={t('auth.invite.switchAccountAction')}
                  onPress={() => {
                    void handleSwitchAccount();
                  }}
                  testID="invite-switch-account-button"
                  style={styles.secondaryActionButton}
                />
                <Button
                  variant="ghost"
                  size="md"
                  fullWidth
                  label={t('common.close')}
                  onPress={handleDecline}
                  testID="invite-close-button"
                />
              </View>
            ) : (
              <View style={styles.fullWidthActions}>
                <Button
                  variant="secondary"
                  size="lg"
                  fullWidth
                  label={
                    isAuthenticated
                      ? t('common.back')
                      : t('auth.invite.signInAction')
                  }
                  onPress={() => {
                    if (isAuthenticated) {
                      router.replace('/(tabs)/inbox');
                    } else {
                      router.replace('/(auth)/login');
                    }
                  }}
                  testID="invite-error-action-button"
                  style={styles.secondaryActionButton}
                />
              </View>
            )}
          </View>
        ) : !isAuthenticated ? (
          <View testID="invite-unauth-view" style={styles.centerBlock}>
            <View
              style={[
                styles.stateIconBox,
                { backgroundColor: colors.brandPrimarySubtle },
              ]}>
              <Icon name="Users" size={33} color={colors.brandPrimary} />
            </View>

            <AppText
              variant="displayMedium"
              tone="primary"
              align="center"
              style={styles.secondaryTitle}>
              {t('auth.invite.heading')}
            </AppText>

            <View
              style={[
                styles.unauthCard,
                { backgroundColor: colors.bgSurfaceElevated },
              ]}>
              <Badge
                tone="info"
                size="sm"
                dot
                label={t('auth.invite.unauthBadge')}
                testID="invite-unauth-badge"
              />
              {preview ? (
                <AppText variant="cardTitle" tone="primary" align="center">
                  {preview.workspaceName}
                </AppText>
              ) : null}
              <AppText
                variant="bodySmall"
                tone="secondary"
                align="center"
                style={styles.unauthHint}>
                {t('auth.invite.unauthHint')}
              </AppText>

              <View style={styles.inlineButtonRow}>
                <Button
                  variant="primary"
                  size="sm"
                  label={t('auth.invite.signInAction')}
                  onPress={() => handleGoToAuth('/(auth)/login')}
                  testID="invite-login-button"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  label={t('auth.invite.createAccountAction')}
                  onPress={() => handleGoToAuth('/(auth)/register')}
                  testID="invite-register-button"
                />
              </View>
            </View>
          </View>
        ) : (
          <View testID="invite-valid-view" style={styles.validBlock}>
            <AppText
              variant="displayLarge"
              tone="primary"
              align="center"
              style={styles.validTitle}>
              {t('auth.invite.heading')}
            </AppText>

            <View
              style={[
                styles.validCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <DawnHeroArtwork
                width="100%"
                height={100}
                borderRadius={19}
                preserveAspectRatio="xMidYMid slice"
                testID="invite-dawn-artwork"
              />

              <View style={styles.validInfoBlock}>
                {previewQuery.isPending ? (
                  <View style={styles.previewLoadingRow}>
                    <ActivityIndicator
                      size="small"
                      color={colors.brandPrimary}
                    />
                    <AppText variant="bodySmall" tone="muted">
                      {t('auth.invite.loadingPreview')}
                    </AppText>
                  </View>
                ) : preview ? (
                  <View style={styles.workspaceRow}>
                    <AppText
                      variant="displayMedium"
                      tone="primary"
                      numberOfLines={2}
                      style={styles.workspaceName}>
                      {preview.workspaceName}
                    </AppText>
                    <Badge
                      tone="violet"
                      size="sm"
                      dot
                      label={resolveRoleLabel(preview.role)}
                      testID="invite-role-badge"
                    />
                  </View>
                ) : null}

                <AppText
                  variant="bodySmall"
                  tone="secondary"
                  style={styles.metaText}
                  testID="invite-meta-text">
                  {metaLine}
                </AppText>
              </View>

              {transientError ? (
                <View
                  accessibilityRole="alert"
                  testID="invite-transient-error"
                  style={[
                    styles.transientError,
                    { backgroundColor: colors.dangerBg },
                  ]}>
                  <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
                  <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
                    {transientError}
                  </AppText>
                </View>
              ) : null}

              <Button
                variant="primary"
                size="lg"
                fullWidth
                leftIcon="CheckCircle"
                label={t('auth.invite.joinShort')}
                loading={accepting}
                onPress={() => {
                  void handleAccept();
                }}
                testID="invite-accept-button"
                style={styles.primaryButton}
              />
            </View>

            <Button
              variant="ghost"
              size="md"
              label={t('auth.invite.declineAction')}
              onPress={handleDecline}
              testID="invite-decline-button"
              style={styles.declineButton}
            />
          </View>
        )}
      </ScrollView>

      <AuthAlertModal
        visible={showRateLimitModal}
        mode="rate_limit"
        retryAfterSeconds={rateLimitRetryAfter}
        onRetry={() => {
          setRateLimitState({ visible: false });
          if (previewRateLimited) {
            setDismissedPreviewError(previewQuery.error);
            void previewQuery.refetch();
          } else {
            void handleAccept();
          }
        }}
        onClose={() => {
          setRateLimitState({ visible: false });
          if (previewRateLimited) {
            setDismissedPreviewError(previewQuery.error);
          }
        }}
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
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING['2xl'],
  },
  centerBlock: {
    alignItems: 'center',
    gap: 18,
  },
  validBlock: {
    gap: SPACING['2xl'],
  },
  validTitle: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 26,
    lineHeight: 34,
  },
  secondaryTitle: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 23,
    lineHeight: 32,
  },
  stateIconBox: {
    width: 69,
    height: 69,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  validCard: {
    width: '100%',
    borderRadius: 21,
    borderWidth: 1,
    paddingHorizontal: 17,
    paddingVertical: SPACING.lg,
    gap: SPACING.lg,
  },
  validInfoBlock: {
    gap: 6,
  },
  previewLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  workspaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  workspaceName: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 21,
    lineHeight: 27,
    flexShrink: 1,
  },
  metaText: {
    fontSize: 14,
    lineHeight: 20,
  },
  unauthCard: {
    width: '100%',
    borderRadius: 18,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 18,
    alignItems: 'center',
    gap: 10,
  },
  unauthHint: {
    fontSize: 14,
    lineHeight: 20,
  },
  inlineButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  errorCard: {
    width: '100%',
    borderRadius: 18,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 18,
    gap: 8,
  },
  cardBody: {
    lineHeight: 20,
  },
  transientError: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: 8,
  },
  fullWidthActions: {
    width: '100%',
    gap: SPACING.sm,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: RADIUS.lg,
  },
  secondaryActionButton: {
    minHeight: 49,
    borderRadius: RADIUS.lg,
  },
  declineButton: {
    alignSelf: 'center',
  },
});
