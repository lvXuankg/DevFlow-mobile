import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthAlertModal } from '@/components/auth/auth-alert-modal';
import { BotChallengeModal } from '@/components/auth/bot-challenge-modal';
import { AppStatusBar } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { authFlowApi } from '@/lib/auth-api';
import { TURNSTILE_SITE_KEY } from '@/lib/env';
import { getErrorMessage } from '@/lib/error-messages';
import { normalizeEmail } from '@/lib/password-validation';
import { ApiError } from '@/lib/problem-detail';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { FONT_FAMILIES, RADIUS, SPACING, useDevFlowTheme } from '@/theme';

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESEND_COOLDOWN_SECONDS = 58;

export default function ForgotPasswordRoute() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const [email, setEmail] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [showBotChallenge, setShowBotChallenge] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const [rateLimitState, setRateLimitState] = useState<{
    visible: boolean;
    retryAfterSeconds?: number;
  }>({ visible: false });

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const isCoolingDown = cooldownSeconds > 0;

  useEffect(() => {
    if (!isCoolingDown) {
      return;
    }

    const intervalId = setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(intervalId);
          return 0;
        }
        return prev - 1;
      });
    }, 1_000);

    return () => {
      clearInterval(intervalId);
    };
  }, [isCoolingDown]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  const handleSubmit = async () => {
    if (submitting || (submitted && cooldownSeconds > 0)) {
      return;
    }

    setErrorMessage(null);
    setFieldError(undefined);

    const normalized = normalizeEmail(email);
    if (!normalized || !EMAIL_FORMAT_REGEX.test(normalized)) {
      setFieldError(t('auth.login.validationEmailInvalid'));
      return;
    }

    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setErrorMessage(t('auth.register.securityRequired'));
      return;
    }

    setSubmitting(true);
    try {
      await authFlowApi.forgotPassword({
        email: normalized,
        ...(TURNSTILE_SITE_KEY && turnstileToken ? { turnstileToken } : {}),
      });

      if (!mountedRef.current) {
        return;
      }

      setSubmitted(true);
      setCooldownSeconds(RESEND_COOLDOWN_SECONDS);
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

        if (error.problem?.errors?.email) {
          setFieldError(error.problem.errors.email);
        }
      }

      const resolved = getErrorMessage(error);
      if (resolved) {
        setErrorMessage(resolved);
      }
    } finally {
      if (mountedRef.current) {
        // Turnstile tokens are single use, whatever the outcome of the request was.
        setTurnstileToken(null);
        setSubmitting(false);
      }
    }
  };

  const submitLabel =
    submitted && cooldownSeconds > 0
      ? t('auth.forgotPassword.resendCountdown', { seconds: cooldownSeconds })
      : submitted
        ? t('auth.forgotPassword.resendAction')
        : t('auth.forgotPassword.submitShort');

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: effectiveTopInset + SPACING['2xl'],
              paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING['2xl'],
            },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('auth.forgotPassword.backToLogin')}
            hitSlop={{ top: 10, bottom: 10, left: 8, right: 12 }}
            onPress={handleBack}
            testID="forgot-password-back-button"
            style={styles.backRow}>
            <Icon name="ChevronLeft" size={18} color={colors.textSecondary} />
            <AppText variant="labelSmall" tone="secondary">
              {t('auth.forgotPassword.backToLogin')}
            </AppText>
          </Pressable>

          <View
            style={[
              styles.heroIconBox,
              { backgroundColor: colors.brandPrimarySubtle },
            ]}>
            <Icon name="Lock" size={33} color={colors.brandPrimary} />
          </View>

          <View style={styles.headerBlock}>
            <AppText
              variant="displayLarge"
              tone="primary"
              style={styles.title}>
              {t('auth.forgotPassword.title')}
            </AppText>
            <AppText
              variant="bodyMedium"
              tone="muted"
              style={styles.subtitle}>
              {t('auth.forgotPassword.subtitle')}
            </AppText>
          </View>

          <InputField
            label={t('auth.forgotPassword.emailLabel')}
            placeholder={t('auth.login.emailPlaceholder')}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (fieldError) {
                setFieldError(undefined);
              }
            }}
            surfaceVariant="surface"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={() => {
              void handleSubmit();
            }}
            errorText={fieldError}
            testID="forgot-password-email-input"
          />

          {TURNSTILE_SITE_KEY ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                turnstileToken
                  ? t('auth.botChallenge.verifiedRow')
                  : t('auth.botChallenge.verifyRowAction')
              }
              onPress={() => setShowBotChallenge(true)}
              testID="forgot-password-bot-check-row"
              style={styles.botCheckRow}>
              <Icon
                name="ShieldCheck"
                size={18}
                color={turnstileToken ? colors.successFg : colors.textMuted}
              />
              <AppText
                variant="bodySmall"
                color={turnstileToken ? colors.successFg : colors.brandPrimary}>
                {turnstileToken
                  ? t('auth.botChallenge.verifiedRow')
                  : t('auth.botChallenge.verifyRowAction')}
              </AppText>
            </Pressable>
          ) : null}

          {errorMessage ? (
            <View
              accessibilityRole="alert"
              testID="forgot-password-error-banner"
              style={[
                styles.feedbackCard,
                {
                  backgroundColor: colors.dangerBg,
                  borderColor: colors.dangerFg,
                  borderWidth: 1,
                },
              ]}>
              <View style={styles.feedbackHeaderRow}>
                <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
                <AppText
                  selectable
                  variant="bodySmall"
                  tone="danger"
                  style={styles.flexOne}>
                  {errorMessage}
                </AppText>
              </View>
            </View>
          ) : null}

          <Button
            variant="primary"
            size="lg"
            fullWidth
            leftIcon="Send"
            label={submitLabel}
            loading={submitting}
            disabled={submitted && cooldownSeconds > 0}
            onPress={() => {
              void handleSubmit();
            }}
            testID="forgot-password-submit-button"
            style={styles.primaryButton}
          />

          {submitted ? (
            <View
              accessibilityRole="text"
              accessibilityLiveRegion="polite"
              testID="forgot-password-success-card"
              style={[
                styles.successCard,
                { backgroundColor: colors.successBg },
              ]}>
              <View style={styles.feedbackHeaderRow}>
                <Icon name="CheckCircle" size={18} color={colors.successFg} />
                <AppText
                  variant="cardTitle"
                  tone="success"
                  style={styles.flexOne}>
                  {t('auth.forgotPassword.successTitle')}
                </AppText>
              </View>
              <AppText variant="bodySmall" tone="secondary" style={styles.successBody}>
                {cooldownSeconds > 0
                  ? `${t('auth.forgotPassword.successBody')} ${t('auth.forgotPassword.resendCountdown', { seconds: cooldownSeconds })}`
                  : t('auth.forgotPassword.successBody')}
              </AppText>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <BotChallengeModal
        visible={showBotChallenge}
        onVerified={(token) => {
          setTurnstileToken(token);
          setShowBotChallenge(false);
          setErrorMessage(null);
        }}
        onClose={() => setShowBotChallenge(false)}
      />

      <AuthAlertModal
        visible={rateLimitState.visible}
        mode="rate_limit"
        retryAfterSeconds={rateLimitState.retryAfterSeconds}
        onRetry={() => {
          setRateLimitState({ visible: false });
          void handleSubmit();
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
  flexOne: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING['2xl'],
    gap: SPACING.lg,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    minHeight: 32,
  },
  heroIconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBlock: {
    gap: 6,
  },
  title: {
    fontFamily: FONT_FAMILIES.displayExtraBold,
    fontSize: 28,
    lineHeight: 36,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  botCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    minHeight: 36,
  },
  feedbackCard: {
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: 8,
  },
  successCard: {
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 17,
    gap: 9,
  },
  feedbackHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  successBody: {
    lineHeight: 20,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: RADIUS.lg,
  },
});
