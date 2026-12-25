import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import '@/i18n';
import { AuthAlertModal } from '@/components/auth/auth-alert-modal';
import { BotChallengeModal } from '@/components/auth/bot-challenge-modal';
import { PasswordChecklist } from '@/components/auth/password-checklist';
import { AppStatusBar } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { authFlowApi } from '@/lib/auth-api';
import * as env from '@/lib/env';
import { getErrorMessage } from '@/lib/error-messages';
import {
  MAX_PASSWORD_UTF8_BYTES,
  normalizeEmail,
  validatePassword,
} from '@/lib/password-validation';
import { ApiError } from '@/lib/problem-detail';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FULL_NAME_LENGTH = 255;

/**
 * SCR-03: Register Screen (`35:669`, duplicate email variant `52:2227`).
 * Intentionally has ONLY 3 inputs (no confirmPassword) + live PasswordChecklist.
 * NEVER auto-logs in on 201 Created — routes to `/(auth)/verify-email`.
 */
export default function RegisterScreen() {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const isTurnstileRequired = Boolean(env.TURNSTILE_SITE_KEY);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [botModalVisible, setBotModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [duplicateEmail, setDuplicateEmail] = useState<string | null>(null);
  const [rateLimitAlert, setRateLimitAlert] = useState<{
    visible: boolean;
    retryAfterSeconds?: number;
  }>({ visible: false });

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  const handleOpenDuplicateLogin = () => {
    const target = duplicateEmail || normalizeEmail(email);
    if (target) {
      usePendingAuthFlowStore.getState().setPrefillEmail(target);
    }
    router.push('/(auth)/login');
  };

  const handleSubmit = async () => {
    if (submitting) {
      return;
    }

    setErrorMessage(null);
    setFieldErrors({});
    setDuplicateEmail(null);

    const trimmedName = fullName.trim();
    const normalizedEmail = normalizeEmail(email);
    const nextErrors: Record<string, string> = {};

    if (trimmedName.length > MAX_FULL_NAME_LENGTH) {
      nextErrors.fullName = t('auth.register.validationNameTooLong');
    }

    if (!normalizedEmail || !EMAIL_FORMAT_REGEX.test(normalizedEmail)) {
      nextErrors.email = t('auth.login.validationEmailInvalid');
    }

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.isValid) {
      nextErrors.password =
        passwordCheck.byteLength > MAX_PASSWORD_UTF8_BYTES
          ? t('auth.login.passwordTooLongBytes')
          : t('auth.passwordChecklist.title');
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    if (isTurnstileRequired && !turnstileToken) {
      setErrorMessage(t('auth.register.securityRequired'));
      setBotModalVisible(true);
      return;
    }

    setSubmitting(true);
    try {
      const response = await authFlowApi.register({
        email: normalizedEmail,
        password,
        fullName: trimmedName.length > 0 ? trimmedName : null,
        ...(isTurnstileRequired && turnstileToken ? { turnstileToken } : {}),
      });

      // Never auto-login after registration.
      usePendingAuthFlowStore
        .getState()
        .setPrefillEmail(response?.email || normalizedEmail);
      setPassword('');
      setTurnstileToken(null);
      router.replace('/(auth)/verify-email');
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 'EMAIL_ALREADY_EXISTS') {
          setDuplicateEmail(normalizedEmail);
          return;
        }

        if (error.code === 'DISPOSABLE_EMAIL') {
          setFieldErrors({ email: t('auth.register.disposableEmailHint') });
          return;
        }

        if (error.code === 'EMAIL_DOMAIN_UNDELIVERABLE') {
          const resolved = getErrorMessage(error);
          setFieldErrors({
            email: resolved ?? t('auth.login.validationEmailInvalid'),
          });
          return;
        }

        if (error.code === 'BOT_CHALLENGE_FAILED') {
          setTurnstileToken(null);
          setErrorMessage(getErrorMessage(error));
          return;
        }

        if (error.isRateLimited || error.code === 'RATE_LIMIT_EXCEEDED') {
          setRateLimitAlert({
            visible: true,
            retryAfterSeconds: error.retryAfterSeconds,
          });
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
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar includeTopInset={!isGlobalSyncBannerVisible} />

      <KeyboardAvoidingView
        style={styles.flexOne}
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.flexOne}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: effectiveTopInset > 0 ? SPACING.sm : SPACING.lg,
              paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg,
            },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={handleBack}
            testID="register-back-button"
            style={styles.backRow}>
            <Icon name="ChevronLeft" size={18} color={colors.textSecondary} />
            <AppText variant="labelSmall" tone="secondary">
              {t('common.back')}
            </AppText>
          </Pressable>

          <View
            style={[
              styles.iconBox,
              { backgroundColor: colors.brandPrimarySubtle },
            ]}>
            <Icon name="ShieldCheck" size={33} color={colors.brandPrimary} />
          </View>

          <AppText variant="displayLarge" tone="primary" style={styles.heading}>
            {t('auth.register.title')}
          </AppText>

          <InputField
            label={t('auth.register.fullNameLabel')}
            placeholder={t('auth.register.fullNamePlaceholder')}
            value={fullName}
            onChangeText={(value) => {
              setFullName(value);
              if (fieldErrors.fullName) {
                setFieldErrors((prev) => ({ ...prev, fullName: '' }));
              }
            }}
            surfaceVariant="surface"
            autoCapitalize="words"
            textContentType="name"
            returnKeyType="next"
            errorText={fieldErrors.fullName || undefined}
            testID="register-fullname-input"
          />

          <InputField
            label={t('auth.register.emailLabel')}
            placeholder={t('auth.login.emailPlaceholder')}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              if (fieldErrors.email) {
                setFieldErrors((prev) => ({ ...prev, email: '' }));
              }
              if (duplicateEmail) {
                setDuplicateEmail(null);
              }
            }}
            surfaceVariant="surface"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            errorText={fieldErrors.email || undefined}
            testID="register-email-input"
          />

          <InputField
            label={t('auth.register.passwordLabel')}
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
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={() => {
              void handleSubmit();
            }}
            errorText={fieldErrors.password || undefined}
            testID="register-password-input"
          />

          <PasswordChecklist
            password={password}
            testID="register-password-checklist"
          />

          {isTurnstileRequired ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                turnstileToken
                  ? t('auth.register.securityChecked')
                  : t('auth.botChallenge.verifyRowAction')
              }
              onPress={() => setBotModalVisible(true)}
              testID="register-bot-challenge-trigger"
              style={[
                styles.botRow,
                {
                  backgroundColor: turnstileToken
                    ? colors.successBg
                    : colors.bgSurface,
                  borderColor: turnstileToken
                    ? colors.successFg
                    : colors.borderStrong,
                },
              ]}>
              <Icon
                name="ShieldCheck"
                size={18}
                color={turnstileToken ? colors.successFg : colors.brandPrimary}
              />
              <AppText
                variant="labelSmall"
                color={turnstileToken ? colors.successFg : colors.textPrimary}
                style={styles.flexOne}>
                {turnstileToken
                  ? t('auth.register.securityChecked')
                  : t('auth.botChallenge.verifyRowAction')}
              </AppText>
              <Icon name="ChevronRight" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}

          {errorMessage ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              testID="register-error-banner"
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
            label={t('auth.register.submit')}
            variant="primary"
            size="lg"
            fullWidth
            leftIcon="Check"
            loading={submitting}
            onPress={() => {
              void handleSubmit();
            }}
            style={styles.submitButton}
            testID="register-submit-button"
          />

          {duplicateEmail ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              testID="register-duplicate-banner"
              style={[
                styles.duplicateBanner,
                { backgroundColor: colors.infoBg },
              ]}>
              <AppText variant="bodySmall" color={colors.infoFg}>
                {t('auth.register.duplicateBanner')}
              </AppText>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={t('auth.register.duplicateSignInLink')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onPress={handleOpenDuplicateLogin}
                testID="register-duplicate-login-link">
                <AppText variant="bodySmall" tone="brand">
                  {t('auth.register.duplicateSignInLink')}
                </AppText>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.footerPromptRow}>
            <AppText variant="bodySmall" tone="muted">
              {t('auth.register.hasAccountPrompt')}
            </AppText>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('auth.register.loginLink')}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              onPress={() => router.replace('/(auth)/login')}
              testID="register-login-link">
              <AppText variant="labelSmall" tone="brand">
                {t('auth.register.loginLink')}
              </AppText>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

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
        visible={rateLimitAlert.visible}
        mode="rate_limit"
        retryAfterSeconds={rateLimitAlert.retryAfterSeconds}
        onRetry={() => {
          setRateLimitAlert({ visible: false });
          void handleSubmit();
        }}
        onClose={() => setRateLimitAlert({ visible: false })}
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
  content: {
    paddingHorizontal: SPACING['2xl'],
    gap: SPACING.lg,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingVertical: 4,
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontSize: 27,
    lineHeight: 35,
  },
  botRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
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
  submitButton: {
    minHeight: 50,
  },
  duplicateBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  footerPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
