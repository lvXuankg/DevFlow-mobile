import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import '@/i18n';
import { AuthAlertModal } from '@/components/auth/auth-alert-modal';
import { BotChallengeModal } from '@/components/auth/bot-challenge-modal';
import { BotChallengeRow } from '@/components/auth/bot-challenge-row';
import { ResendVerificationSheet } from '@/components/auth/resend-verification-sheet';
import { ProblemDetailCard } from '@/components/error/problem-detail-card';
import { DawnHeroArtwork } from '@/components/illustrations';
import { AppStatusBar } from '@/components/molecules';
import { AppText, BrandMark, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useOfflineCopy } from '@/i18n/offline-copy';
import { authFlowApi } from '@/lib/auth-api';
import * as env from '@/lib/env';
import { getErrorMessage } from '@/lib/error-messages';
import {
  getUtf8ByteLength,
  MAX_PASSWORD_UTF8_BYTES,
  normalizeEmail,
} from '@/lib/password-validation';
import { consumePostLoginHref } from '@/lib/post-login-redirect';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { useSessionDraftStore } from '@/stores/session-draft-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { DAWN_ARTWORK_PALETTE, RADIUS, SPACING, useDevFlowTheme } from '@/theme';

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface AlertModalState {
  mode: 'rate_limit' | 'github_link_required';
  retryAfterSeconds?: number;
}

/**
 * SCR-02: Login Screen (`35:565` Dark, `72:5386` Unverified, `77:1634` Daylight).
 * Directly on `bgCanvas` with no card wrapper and no backend health pill.
 * The backend verifies Turnstile before the credentials, so a token is mandatory whenever a site
 * key is configured.
 */
export default function LoginScreen() {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ email?: string; oauthError?: string }>();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const signIn = useAuthStore((state) => state.signIn);
  const { problems } = useOfflineCopy();
  const sessionExpired = useSessionDraftStore((state) => state.expired);
  const hasSavedDraft = useSessionDraftStore((state) => state.saved !== null);

  const [email, setEmail] = useState(() => {
    const storePrefill = usePendingAuthFlowStore.getState().prefillEmail?.trim() ?? '';
    const paramEmail = typeof params.email === 'string' ? params.email.trim() : '';
    return storePrefill || paramEmail;
  });
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showUnverifiedBanner, setShowUnverifiedBanner] = useState(false);
  const [resendOpen, setResendOpen] = useState(false);
  const [alertModal, setAlertModal] = useState<AlertModalState | null>(null);
  const [dismissedOauthParam, setDismissedOauthParam] = useState(false);
  const isTurnstileRequired = Boolean(env.TURNSTILE_SITE_KEY);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [botModalVisible, setBotModalVisible] = useState(false);

  useEffect(() => {
    // Consume RAM prefill after mount so React StrictMode double-mounts keep the initial value.
    if (usePendingAuthFlowStore.getState().prefillEmail) {
      usePendingAuthFlowStore.getState().setPrefillEmail(null);
    }
  }, []);

  const effectiveAlertModal: AlertModalState | null =
    alertModal ??
    (params.oauthError === 'GITHUB_ACCOUNT_LINK_REQUIRED' && !dismissedOauthParam
      ? { mode: 'github_link_required' }
      : null);

  const closeAlertModal = () => {
    setAlertModal(null);
    if (params.oauthError === 'GITHUB_ACCOUNT_LINK_REQUIRED') {
      setDismissedOauthParam(true);
    }
  };

  const providersQuery = useQuery({
    queryKey: queryKeys.auth.providers(),
    queryFn: ({ signal }) => authFlowApi.getProviders(signal),
    retry: false,
  });

  const showGithubButton = providersQuery.data?.github?.enabled !== false;

  const handleSubmit = async () => {
    if (submitting) {
      return;
    }

    setErrorMessage(null);
    setFieldErrors({});
    setShowUnverifiedBanner(false);

    const normalizedEmail = normalizeEmail(email);
    const nextFieldErrors: Record<string, string> = {};

    if (!normalizedEmail || !password) {
      setErrorMessage(t('auth.login.validationRequired'));
      return;
    }

    if (!EMAIL_FORMAT_REGEX.test(normalizedEmail)) {
      nextFieldErrors.email = t('auth.login.validationEmailInvalid');
    }

    if (getUtf8ByteLength(password) > MAX_PASSWORD_UTF8_BYTES) {
      nextFieldErrors.password = t('auth.login.passwordTooLongBytes');
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    if (isTurnstileRequired && !turnstileToken) {
      setErrorMessage(t('auth.register.securityRequired'));
      setBotModalVisible(true);
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await signIn(normalizedEmail, password, turnstileToken);
      setPassword('');

      if (outcome === 'mfa_required') {
        router.replace('/(auth)/mfa');
        return;
      }

      router.replace(consumePostLoginHref());
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'EMAIL_NOT_VERIFIED') {
          setShowUnverifiedBanner(true);
          return;
        }

        if (error.isRateLimited || error.code === 'RATE_LIMIT_EXCEEDED') {
          setAlertModal({
            mode: 'rate_limit',
            retryAfterSeconds: error.retryAfterSeconds,
          });
          return;
        }

        if (error.code === 'GITHUB_ACCOUNT_LINK_REQUIRED') {
          setAlertModal({ mode: 'github_link_required' });
          return;
        }

        if (error.problem?.errors) {
          setFieldErrors(error.problem.errors);
        }
      }

      const resolved = getErrorMessage(error);
      if (resolved) {
        setErrorMessage(resolved);
      }
    } finally {
      // Turnstile tokens are single use, whatever the outcome of the request was.
      setTurnstileToken(null);
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar forceDarkHero />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
          ]}>
          <View
            style={[
              styles.heroContainer,
              {
                paddingTop: effectiveTopInset,
                backgroundColor: DAWN_ARTWORK_PALETTE.nightSky,
              },
            ]}>
            <DawnHeroArtwork
              width="100%"
              height={179}
              fade="bottom"
              testID="login-dawn-hero"
            />
            <View
              style={[
                styles.heroWordmark,
                { top: effectiveTopInset + SPACING.md },
              ]}>
              <BrandMark
                size="sm"
                transparentContainer
                glyphColor={DAWN_ARTWORK_PALETTE.dawnGold}
              />
              <AppText variant="displayMedium" color="#FFFFFF" style={styles.wordmarkText}>
                {t('common.appName')}
              </AppText>
            </View>
          </View>

          <View
            style={[
              styles.formContainer,
              showUnverifiedBanner ? styles.formCompact : undefined,
            ]}>
            <AppText variant="displayLarge" tone="primary" style={styles.heading}>
              {t('auth.login.title')}
            </AppText>

            {sessionExpired ? (
              <ProblemDetailCard
                kind="unauthorized"
                body={hasSavedDraft ? undefined : problems.sessionExpiredNoDraft}
                testID="login-session-expired"
              />
            ) : null}

            <InputField
              label={t('auth.login.emailLabel')}
              placeholder={t('auth.login.emailPlaceholder')}
              value={email}
              onChangeText={(value) => {
                setEmail(value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: '' }));
                }
              }}
              surfaceVariant="surface"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
              errorText={fieldErrors.email || undefined}
              testID="login-email-input"
            />

            <InputField
              label={t('auth.login.passwordLabel')}
              placeholder={t('auth.login.passwordPlaceholder')}
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: '' }));
                }
              }}
              surfaceVariant="surface"
              secureTextEntry
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={() => {
                void handleSubmit();
              }}
              errorText={fieldErrors.password || undefined}
              testID="login-password-input"
            />

            <View style={styles.forgotRow}>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t('auth.login.forgotPassword')}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                onPress={() => router.push('/(auth)/forgot-password')}
                testID="login-forgot-password-link">
                <AppText variant="labelSmall" tone="brand">
                  {t('auth.login.forgotPassword')}
                </AppText>
              </Pressable>
            </View>

            {isTurnstileRequired ? (
              <BotChallengeRow
                verified={turnstileToken !== null}
                onPress={() => setBotModalVisible(true)}
                testID="login-bot-challenge-trigger"
              />
            ) : null}

            {errorMessage ? (
              <View
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                testID="login-error-banner"
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.dangerBg,
                    borderColor: colors.dangerFg,
                  },
                ]}>
                <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
                <AppText
                  selectable
                  variant="bodySmall"
                  tone="danger"
                  style={styles.flexOne}>
                  {errorMessage}
                </AppText>
              </View>
            ) : null}

            <Button
              label={t('auth.login.submit')}
              variant="primary"
              size="lg"
              fullWidth
              leftIcon="ArrowRight"
              loading={submitting}
              onPress={() => {
                void handleSubmit();
              }}
              style={styles.ctaButton}
              testID="login-submit-button"
            />

            {showGithubButton ? (
              <>
                {!showUnverifiedBanner ? (
                  <View style={styles.dividerRow} testID="login-divider">
                    <View
                      style={[
                        styles.dividerLine,
                        { backgroundColor: colors.borderSubtle },
                      ]}
                    />
                    <AppText variant="microCaption" tone="muted">
                      {t('auth.login.divider')}
                    </AppText>
                    <View
                      style={[
                        styles.dividerLine,
                        { backgroundColor: colors.borderSubtle },
                      ]}
                    />
                  </View>
                ) : null}

                <Button
                  label={t('auth.login.githubContinue')}
                  variant="secondary"
                  size="lg"
                  fullWidth
                  leftIcon="GitHub"
                  onPress={() => router.push('/(auth)/oauth/github')}
                  style={styles.ctaButton}
                  testID="login-github-button"
                />
              </>
            ) : null}

            {showUnverifiedBanner ? (
              <View
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                testID="login-unverified-banner"
                style={[
                  styles.unverifiedBanner,
                  {
                    backgroundColor: colors.warningBg,
                    borderLeftColor: colors.warningFg,
                  },
                ]}>
                <View style={styles.unverifiedHeader}>
                  <Icon name="AlertTriangle" size={15} color={colors.warningFg} />
                  <AppText
                    variant="cardTitle"
                    color={colors.warningFg}
                    style={styles.flexOne}>
                    {t('auth.login.unverifiedBannerTitle')}
                  </AppText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('auth.login.unverifiedResendLink')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  onPress={() => setResendOpen(true)}
                  testID="login-resend-verification-link"
                  style={styles.resendLink}>
                  <AppText variant="cardTitle" tone="brand">
                    {t('auth.login.unverifiedResendLink')}
                  </AppText>
                </Pressable>
              </View>
            ) : null}

            <View style={styles.footerPromptRow}>
              <AppText variant="bodySmall" tone="muted">
                {t('auth.login.noAccountPrompt')}
              </AppText>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t('auth.login.registerShort')}
                hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                onPress={() => router.push('/(auth)/register')}
                testID="login-register-link">
                <AppText variant="labelSmall" tone="brand">
                  {t('auth.login.registerShort')}
                </AppText>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ResendVerificationSheet
        visible={resendOpen}
        initialEmail={email}
        onClose={() => setResendOpen(false)}
        onRateLimited={(retryAfterSeconds) => {
          setAlertModal({
            mode: 'rate_limit',
            retryAfterSeconds,
          });
        }}
      />

      <BotChallengeModal
        visible={botModalVisible}
        onVerified={(token) => {
          setTurnstileToken(token);
          setBotModalVisible(false);
          setErrorMessage(null);
        }}
        onClose={() => setBotModalVisible(false)}
      />

      <AuthAlertModal
        visible={effectiveAlertModal !== null}
        mode={effectiveAlertModal?.mode ?? 'rate_limit'}
        retryAfterSeconds={effectiveAlertModal?.retryAfterSeconds}
        onRetry={() => {
          closeAlertModal();
          if (isTurnstileRequired) {
            // The previous token is spent; the user has to verify again before retrying.
            setErrorMessage(t('auth.register.securityRequired'));
            return;
          }
          void handleSubmit();
        }}
        onPrimaryAction={closeAlertModal}
        onClose={closeAlertModal}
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
  },
  heroContainer: {
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  heroWordmark: {
    position: 'absolute',
    left: 23,
    right: 23,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wordmarkText: {
    flex: 1,
    fontSize: 23,
    lineHeight: 30,
  },
  formContainer: {
    width: '100%',
    paddingHorizontal: SPACING['2xl'],
    paddingVertical: SPACING.xl,
    gap: SPACING.lg,
  },
  formCompact: {
    paddingTop: 10,
    paddingBottom: 19,
    gap: 10,
  },
  heading: {
    fontSize: 29,
    lineHeight: 37,
  },
  forgotRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: -4,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  ctaButton: {
    minHeight: 52,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  unverifiedBanner: {
    borderLeftWidth: 2,
    borderRadius: RADIUS.micro,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  unverifiedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resendLink: {
    alignSelf: 'flex-start',
  },
  footerPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
  },
});
