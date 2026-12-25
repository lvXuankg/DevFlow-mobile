import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthAlertModal } from '@/components/auth/auth-alert-modal';
import { AppStatusBar } from '@/components/molecules';
import { AppText, Badge, BrandMark, Button, Icon } from '@/components/ui';
import { authFlowApi } from '@/lib/auth-api';
import {
  consumeDeepLinkSecret,
  parseDeepLink,
  useConsumedDeepLinkSecret,
} from '@/lib/deep-links';
import { getErrorMessage } from '@/lib/error-messages';
import { generatePkceChallenge, verifyOAuthState } from '@/lib/pkce';
import { consumePostLoginHref } from '@/lib/post-login-redirect';
import { ApiError } from '@/lib/problem-detail';
import { queryClient } from '@/lib/query-client';
import { queryKeys } from '@/lib/query-keys';
import { isAllowedGitHubAuthorizeUrl } from '@/lib/url-allowlist';
import { useAuthStore } from '@/stores/auth-store';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { FONT_FAMILIES, RADIUS, SPACING, useDevFlowTheme } from '@/theme';

const GITHUB_OAUTH_REDIRECT_URI = 'devflow://oauth/github/callback' as const;

type OAuthViewState =
  | { kind: 'connecting' }
  | { kind: 'link_required' }
  | { kind: 'cancelled'; message: string }
  | { kind: 'unavailable'; message: string };

function AnimatedProgressDots({ color }: { color: string }) {
  const [dots] = useState(() => [
    new Animated.Value(0.35),
    new Animated.Value(0.35),
    new Animated.Value(0.35),
  ]);

  useEffect(() => {
    const animations = dots.map((anim, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * 160),
          Animated.timing(anim, {
            toValue: 1,
            duration: 360,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0.35,
            duration: 360,
            useNativeDriver: true,
          }),
          Animated.delay((2 - index) * 160),
        ]),
      ),
    );

    animations.forEach((animation) => animation.start());
    return () => {
      animations.forEach((animation) => animation.stop());
    };
  }, [dots]);

  return (
    <View
      accessible={false}
      testID="oauth-github-progress-dots"
      style={styles.dotsRow}>
      {dots.map((opacity, index) => (
        <Animated.View
          key={index}
          style={[styles.dot, { backgroundColor: color, opacity }]}
        />
      ))}
    </View>
  );
}

export default function OAuthGithubRoute() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const params = useLocalSearchParams<{
    codeKey?: string;
    stateKey?: string;
    error?: string;
  }>();

  const codeKey =
    typeof params.codeKey === 'string' && params.codeKey.length > 0
      ? params.codeKey
      : undefined;
  const stateKey =
    typeof params.stateKey === 'string' && params.stateKey.length > 0
      ? params.stateKey
      : undefined;
  const errorParam =
    typeof params.error === 'string' && params.error.length > 0
      ? params.error
      : undefined;

  const consumedCode = useConsumedDeepLinkSecret(codeKey);
  const consumedState = useConsumedDeepLinkSecret(stateKey);

  const hasCallbackParams = Boolean(codeKey || stateKey || errorParam);
  const callbackKeyToken = `${codeKey ?? ''}:${stateKey ?? ''}:${errorParam ?? ''}`;
  const [settledCallbackKey, setSettledCallbackKey] = useState<string | null>(
    null,
  );

  const [viewState, setViewState] = useState<OAuthViewState>({
    kind: 'connecting',
  });
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [rateLimitState, setRateLimitState] = useState<{
    visible: boolean;
    retryAfterSeconds?: number;
  }>({ visible: false });

  const mountedRef = useRef(true);
  const startedRunRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!hasCallbackParams) {
      return;
    }

    let active = true;
    // Wait until useConsumedDeepLinkSecret microtasks resolve for codeKey/stateKey.
    queueMicrotask(() => {
      queueMicrotask(() => {
        if (active) {
          setSettledCallbackKey(callbackKeyToken);
        }
      });
    });

    return () => {
      active = false;
    };
  }, [hasCallbackParams, callbackKeyToken]);

  const mapOAuthErrorToView = useCallback(
    (code: string): OAuthViewState => {
      switch (code) {
        case 'GITHUB_ACCOUNT_LINK_REQUIRED':
          return { kind: 'link_required' };
        case 'OAUTH_PROVIDER_UNAVAILABLE':
          return {
            kind: 'unavailable',
            message: t('auth.oauthGithub.unavailableBody'),
          };
        case 'OAUTH_CANCELLED':
          return {
            kind: 'cancelled',
            message: t('auth.oauthGithub.cancelledBody'),
          };
        case 'OAUTH_STATE_INVALID':
          return {
            kind: 'cancelled',
            message: t('auth.oauthGithub.stateMismatchBody'),
          };
        case 'GITHUB_EMAIL_UNVERIFIED':
          return {
            kind: 'cancelled',
            message: t('auth.oauthGithub.emailUnverifiedBody'),
          };
        case 'EMAIL_DOMAIN_REJECTED':
          return {
            kind: 'cancelled',
            message: t('auth.oauthGithub.domainRejectedBody'),
          };
        case 'GITHUB_IDENTITY_IN_USE':
          return {
            kind: 'cancelled',
            message: t('auth.oauthGithub.identityInUseBody'),
          };
        default: {
          const fallback = getErrorMessage(
            new ApiError(code, 400, { status: 400, code }),
          );
          return {
            kind: 'cancelled',
            message: fallback ?? t('auth.oauthGithub.cancelledBody'),
          };
        }
      }
    },
    [t],
  );

  const exchangeAndComplete = useCallback(
    async (code: string, codeVerifier: string) => {
      try {
        const session = await authFlowApi.mobileOAuthExchange({
          code,
          codeVerifier,
        });

        const outcome = await useAuthStore.getState().completeSignIn(session);
        if (outcome === 'mfa_required') {
          if (mountedRef.current) {
            router.replace('/(auth)/mfa');
          }
          return;
        }

        await queryClient.invalidateQueries({
          queryKey: queryKeys.workspaces.all,
        });

        if (!mountedRef.current) {
          return;
        }

        router.replace(consumePostLoginHref());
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
            setViewState({
              kind: 'cancelled',
              message:
                getErrorMessage(error) ?? t('auth.oauthGithub.cancelledBody'),
            });
            return;
          }

          if (
            error.status === 503 ||
            error.code === 'OAUTH_PROVIDER_UNAVAILABLE'
          ) {
            setViewState({
              kind: 'unavailable',
              message: t('auth.oauthGithub.unavailableBody'),
            });
            return;
          }

          if (error.code === 'GITHUB_ACCOUNT_LINK_REQUIRED') {
            setViewState({ kind: 'link_required' });
            return;
          }
        }

        setViewState({
          kind: 'cancelled',
          message: getErrorMessage(error) ?? t('auth.oauthGithub.cancelledBody'),
        });
      }
    },
    [router, t],
  );

  const startPkceFlow = useCallback(async () => {
    if (!mountedRef.current) {
      return;
    }

    setViewState({ kind: 'connecting' });
    setShowLinkModal(false);

    try {
      const challenge = await generatePkceChallenge();

      // Store PKCE verifier strictly in RAM; never persist to disk or URL.
      usePendingAuthFlowStore.getState().setPendingOAuth({
        codeVerifier: challenge.codeVerifier,
        state: challenge.state,
        startedAt: Date.now(),
      });

      const { authorizationUrl } = await authFlowApi.mobileOAuthAuthorize({
        codeChallenge: challenge.codeChallenge,
        codeChallengeMethod: 'S256',
        redirectUri: GITHUB_OAUTH_REDIRECT_URI,
        state: challenge.state,
      });

      if (!mountedRef.current) {
        usePendingAuthFlowStore.getState().consumePendingOAuth();
        return;
      }

      if (!isAllowedGitHubAuthorizeUrl(authorizationUrl)) {
        usePendingAuthFlowStore.getState().consumePendingOAuth();
        setViewState({
          kind: 'cancelled',
          message: t('auth.oauthGithub.stateMismatchBody'),
        });
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(
        authorizationUrl,
        GITHUB_OAUTH_REDIRECT_URI,
      );

      if (!mountedRef.current) {
        usePendingAuthFlowStore.getState().consumePendingOAuth();
        return;
      }

      if (result.type !== 'success' || !result.url) {
        usePendingAuthFlowStore.getState().consumePendingOAuth();
        setViewState({
          kind: 'cancelled',
          message: t('auth.oauthGithub.cancelledBody'),
        });
        return;
      }

      const parsed = parseDeepLink(result.url);
      const pending = usePendingAuthFlowStore.getState().consumePendingOAuth();

      if (!parsed || parsed.kind !== 'oauth-github') {
        setViewState({
          kind: 'cancelled',
          message: t('auth.oauthGithub.stateMismatchBody'),
        });
        return;
      }

      const returnedCode = consumeDeepLinkSecret(parsed.codeKey);
      const returnedState = consumeDeepLinkSecret(parsed.stateKey);

      if (parsed.error) {
        setViewState(mapOAuthErrorToView(parsed.error));
        return;
      }

      if (!pending || !verifyOAuthState(returnedState, pending.state)) {
        setViewState({
          kind: 'cancelled',
          message: t('auth.oauthGithub.stateMismatchBody'),
        });
        return;
      }

      if (!returnedCode) {
        setViewState({
          kind: 'cancelled',
          message: t('auth.oauthGithub.cancelledBody'),
        });
        return;
      }

      await exchangeAndComplete(returnedCode, pending.codeVerifier);
    } catch (error) {
      usePendingAuthFlowStore.getState().consumePendingOAuth();

      if (!mountedRef.current) {
        return;
      }

      if (error instanceof ApiError) {
        if (error.status === 429 || error.code === 'RATE_LIMIT_EXCEEDED') {
          setRateLimitState({
            visible: true,
            retryAfterSeconds: error.problem?.retryAfterSeconds,
          });
          setViewState({
            kind: 'cancelled',
            message:
              getErrorMessage(error) ?? t('auth.oauthGithub.cancelledBody'),
          });
          return;
        }

        if (error.status === 404) {
          setViewState({
            kind: 'unavailable',
            message: t('auth.oauthGithub.disabled'),
          });
          return;
        }

        if (
          error.status === 503 ||
          error.code === 'OAUTH_PROVIDER_UNAVAILABLE'
        ) {
          setViewState({
            kind: 'unavailable',
            message: t('auth.oauthGithub.unavailableBody'),
          });
          return;
        }
      }

      setViewState({
        kind: 'unavailable',
        message: getErrorMessage(error) ?? t('auth.oauthGithub.unavailableBody'),
      });
    }
  }, [exchangeAndComplete, mapOAuthErrorToView, t]);

  useEffect(() => {
    if (hasCallbackParams) {
      if (settledCallbackKey !== callbackKeyToken) {
        return;
      }
      if (startedRunRef.current === `cb:${callbackKeyToken}`) {
        return;
      }
      startedRunRef.current = `cb:${callbackKeyToken}`;

      const pending = usePendingAuthFlowStore.getState().consumePendingOAuth();

      if (errorParam) {
        const nextView = mapOAuthErrorToView(errorParam);
        queueMicrotask(() => {
          if (mountedRef.current) {
            setViewState(nextView);
          }
        });
        return;
      }

      if (!pending || !verifyOAuthState(consumedState, pending.state)) {
        queueMicrotask(() => {
          if (mountedRef.current) {
            setViewState({
              kind: 'cancelled',
              message: t('auth.oauthGithub.stateMismatchBody'),
            });
          }
        });
        return;
      }

      if (!consumedCode) {
        queueMicrotask(() => {
          if (mountedRef.current) {
            setViewState({
              kind: 'cancelled',
              message: t('auth.oauthGithub.cancelledBody'),
            });
          }
        });
        return;
      }

      queueMicrotask(() => {
        if (mountedRef.current) {
          void exchangeAndComplete(consumedCode, pending.codeVerifier);
        }
      });
      return;
    }

    if (startedRunRef.current === 'pkce') {
      return;
    }
    startedRunRef.current = 'pkce';
    queueMicrotask(() => {
      if (mountedRef.current) {
        void startPkceFlow();
      }
    });
  }, [
    hasCallbackParams,
    settledCallbackKey,
    callbackKeyToken,
    errorParam,
    consumedCode,
    consumedState,
    mapOAuthErrorToView,
    exchangeAndComplete,
    startPkceFlow,
    t,
  ]);

  const handleCancel = () => {
    usePendingAuthFlowStore.getState().consumePendingOAuth();
    router.replace('/(auth)/login');
  };

  const handleRetry = () => {
    startedRunRef.current = 'pkce-retry';
    void startPkceFlow();
  };

  const handleUsePassword = () => {
    usePendingAuthFlowStore.getState().consumePendingOAuth();
    router.replace('/(auth)/login');
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: effectiveTopInset + SPACING['3xl'],
            paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING['2xl'],
          },
        ]}>
        {viewState.kind === 'connecting' ? (
          <View
            testID="oauth-github-connecting-view"
            style={styles.centerBlock}>
            <View style={styles.connectorRow}>
              <View style={styles.brandScaleWrap}>
                <BrandMark size="lg" />
              </View>
              <Icon name="ArrowRight" size={27} color={colors.textMuted} />
              <Icon name="GitHub" size={49} color={colors.textPrimary} />
            </View>

            <View style={styles.titleBlock}>
              <AppText
                variant="displayMedium"
                tone="primary"
                align="center"
                style={styles.connectingTitle}>
                {t('auth.oauthGithub.connectingTitle')}
              </AppText>
              <AppText variant="bodySmall" tone="muted" align="center">
                {t('auth.oauthGithub.connectingSubtitle')}
              </AppText>
            </View>

            <AnimatedProgressDots color={colors.brandPrimary} />

            <View style={styles.actionsBlock}>
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                leftIcon="GitHub"
                label={t('auth.oauthGithub.retryWithGithub')}
                onPress={handleRetry}
                testID="oauth-github-retry-button"
                style={styles.actionButton}
              />
              <Button
                variant="ghost"
                size="md"
                fullWidth
                label={t('auth.oauthGithub.cancelAction')}
                onPress={handleCancel}
                testID="oauth-github-cancel-button"
              />
            </View>
          </View>
        ) : null}

        {viewState.kind === 'link_required' ? (
          <View
            testID="oauth-github-link-required-view"
            style={styles.centerBlock}>
            <View
              style={[
                styles.stateIconBox,
                { backgroundColor: colors.warningBg },
              ]}>
              <Icon name="GitHub" size={33} color={colors.warningFg} />
            </View>

            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <Badge
                tone="warning"
                size="sm"
                dot
                label={t('auth.oauthGithub.linkRequiredBadge')}
                testID="oauth-github-link-required-badge"
              />
              <AppText variant="bodyMedium" tone="secondary" style={styles.cardBody}>
                {t('auth.oauthGithub.linkRequiredBody')}
              </AppText>
            </View>

            <View style={styles.actionsBlock}>
              <Button
                variant="primary"
                size="lg"
                fullWidth
                label={t('auth.oauthGithub.signInWithPassword')}
                onPress={handleUsePassword}
                testID="oauth-github-use-password-button"
                style={styles.actionButton}
              />
              <Button
                variant="secondary"
                size="md"
                fullWidth
                label={t('common.learnMore')}
                onPress={() => setShowLinkModal(true)}
                testID="oauth-github-link-modal-trigger"
              />
            </View>
          </View>
        ) : null}

        {viewState.kind === 'cancelled' ? (
          <View
            testID="oauth-github-cancelled-view"
            style={styles.centerBlock}>
            <View
              style={[
                styles.stateIconBox,
                { backgroundColor: colors.dangerBg },
              ]}>
              <Icon name="AlertCircle" size={33} color={colors.dangerFg} />
            </View>

            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <Badge
                tone="danger"
                size="sm"
                dot
                label={t('auth.oauthGithub.cancelledBadge')}
                testID="oauth-github-cancelled-badge"
              />
              <AppText
                variant="bodyMedium"
                tone="secondary"
                style={styles.cardBody}
                testID="oauth-github-cancelled-message">
                {viewState.message}
              </AppText>
            </View>

            <View style={styles.actionsBlock}>
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                leftIcon="GitHub"
                label={t('auth.oauthGithub.retryWithGithub')}
                onPress={handleRetry}
                testID="oauth-github-retry-button"
                style={styles.actionButton}
              />
              <Button
                variant="ghost"
                size="md"
                fullWidth
                label={t('auth.oauthGithub.signInWithPassword')}
                onPress={handleUsePassword}
                testID="oauth-github-use-password-button"
              />
            </View>
          </View>
        ) : null}

        {viewState.kind === 'unavailable' ? (
          <View
            testID="oauth-github-unavailable-view"
            style={styles.centerBlock}>
            <View
              style={[
                styles.stateIconBox,
                { backgroundColor: colors.infoBg },
              ]}>
              <Icon name="WifiOff" size={33} color={colors.infoFg} />
            </View>

            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <Badge
                tone="info"
                size="sm"
                dot
                label={t('auth.oauthGithub.unavailableBadge')}
                testID="oauth-github-unavailable-badge"
              />
              <AppText
                variant="bodyMedium"
                tone="secondary"
                style={styles.cardBody}
                testID="oauth-github-unavailable-message">
                {viewState.message}
              </AppText>
            </View>

            <View style={styles.actionsBlock}>
              <Button
                variant="secondary"
                size="lg"
                fullWidth
                leftIcon="GitHub"
                label={t('auth.oauthGithub.retryWithGithub')}
                onPress={handleRetry}
                testID="oauth-github-retry-button"
                style={styles.actionButton}
              />
              <Button
                variant="ghost"
                size="md"
                fullWidth
                label={t('auth.oauthGithub.signInWithPassword')}
                onPress={handleUsePassword}
                testID="oauth-github-use-password-button"
              />
            </View>
          </View>
        ) : null}
      </ScrollView>

      <AuthAlertModal
        visible={showLinkModal}
        mode="github_link_required"
        onPrimaryAction={() => {
          setShowLinkModal(false);
          handleUsePassword();
        }}
        onClose={() => setShowLinkModal(false)}
      />

      <AuthAlertModal
        visible={rateLimitState.visible}
        mode="rate_limit"
        retryAfterSeconds={rateLimitState.retryAfterSeconds}
        onRetry={() => {
          setRateLimitState({ visible: false });
          handleRetry();
        }}
        onClose={() => setRateLimitState({ visible: false })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING['2xl'],
  },
  centerBlock: {
    alignItems: 'center',
    gap: SPACING.xl,
  },
  connectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.lg,
  },
  brandScaleWrap: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ scale: 58 / 48 }],
  },
  titleBlock: {
    alignItems: 'center',
    gap: 6,
  },
  connectingTitle: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 22,
    lineHeight: 29,
  },
  dotsRow: {
    width: 35,
    height: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: RADIUS.full,
  },
  stateIconBox: {
    width: 69,
    height: 69,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusCard: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: SPACING.lg,
    gap: 10,
  },
  cardBody: {
    lineHeight: 21,
  },
  actionsBlock: {
    width: '100%',
    gap: SPACING.sm,
  },
  actionButton: {
    minHeight: 49,
    borderRadius: RADIUS.lg,
  },
});
