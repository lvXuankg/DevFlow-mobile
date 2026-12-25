import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import '@/i18n';
import { AuthAlertModal } from '@/components/auth/auth-alert-modal';
import { PasswordChecklist } from '@/components/auth/password-checklist';
import { ResendVerificationSheet } from '@/components/auth/resend-verification-sheet';
import { DawnEmailSent } from '@/components/illustrations';
import { AppStatusBar } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { authFlowApi } from '@/lib/auth-api';
import { useConsumedDeepLinkSecret } from '@/lib/deep-links';
import { getErrorMessage } from '@/lib/error-messages';
import {
  MAX_PASSWORD_UTF8_BYTES,
  validatePassword,
} from '@/lib/password-validation';
import { ApiError } from '@/lib/problem-detail';
import { openMailApp } from '@/lib/url-allowlist';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

type VerifyPhase = 'inbox' | 'activate' | 'checking' | 'verified' | 'expired';

/**
 * SCR-04: Verify Email Screen (`35:776`, checking `52:518`, verified `52:562`, expired `52:606`).
 * Backend contract (`#7`): `POST /api/v1/auth/verify-email` REQUIRES `{ token, newPassword }`.
 */
export default function VerifyEmailScreen() {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ tokenKey?: string; email?: string }>();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const tokenKey = typeof params.tokenKey === 'string' ? params.tokenKey : undefined;
  const consumedToken = useConsumedDeepLinkSecret(tokenKey);

  const [resolvedTokenKey, setResolvedTokenKey] = useState<string | null>(null);
  const [targetEmail] = useState(() => {
    const prefill = usePendingAuthFlowStore.getState().prefillEmail?.trim() ?? '';
    const paramEmail = typeof params.email === 'string' ? params.email.trim() : '';
    return prefill || paramEmail;
  });
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'checking' | 'verified' | 'expired'>(
    'idle',
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mailUnavailable, setMailUnavailable] = useState(false);
  const [tokenExpiredByServer, setTokenExpiredByServer] = useState(false);
  const [resendOpen, setResendOpen] = useState(false);
  const [rateLimitAlert, setRateLimitAlert] = useState<{
    visible: boolean;
    retryAfterSeconds?: number;
    source?: 'activate' | 'resend';
  }>({ visible: false });

  useEffect(() => {
    if (usePendingAuthFlowStore.getState().prefillEmail) {
      usePendingAuthFlowStore.getState().setPrefillEmail(null);
    }
  }, []);

  // Declared after `useConsumedDeepLinkSecret` so React runs this microtask right after
  // the hook's microtask resolves `consumedToken`, preventing a flash of the expired state.
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setResolvedTokenKey(tokenKey ?? null);
      }
    });
    return () => {
      active = false;
    };
  }, [tokenKey]);

  const isResolvingToken = Boolean(tokenKey && resolvedTokenKey !== tokenKey);
  const missingTokenError = Boolean(
    !tokenExpiredByServer && tokenKey && resolvedTokenKey === tokenKey && !consumedToken,
  );
  const phase: VerifyPhase =
    submitPhase !== 'idle'
      ? submitPhase
      : !tokenKey
        ? 'inbox'
        : isResolvingToken
          ? 'checking'
          : consumedToken
            ? 'activate'
            : 'expired';

  const handleOpenMailApp = async () => {
    setMailUnavailable(false);
    const opened = await openMailApp();
    if (!opened) {
      setMailUnavailable(true);
    }
  };

  const handleActivate = async () => {
    if (!consumedToken || phase === 'checking') {
      return;
    }

    setErrorMessage(null);
    setFieldErrors({});

    const nextErrors: Record<string, string> = {};
    const passwordCheck = validatePassword(newPassword);
    if (!passwordCheck.isValid) {
      nextErrors.newPassword =
        passwordCheck.byteLength > MAX_PASSWORD_UTF8_BYTES
          ? t('auth.login.passwordTooLongBytes')
          : t('auth.passwordChecklist.title');
    }

    if (newPassword !== confirmPassword) {
      nextErrors.confirmPassword = t('auth.passwordChecklist.mismatch');
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitPhase('checking');
    try {
      await authFlowApi.verifyEmail({
        token: consumedToken,
        newPassword,
      });
      setNewPassword('');
      setConfirmPassword('');
      setSubmitPhase('verified');
    } catch (error) {
      if (error instanceof ApiError) {
        if (
          error.code === 'VERIFICATION_TOKEN_INVALID' ||
          error.code === 'VERIFICATION_TOKEN_EXPIRED' ||
          error.status === 410
        ) {
          setTokenExpiredByServer(true);
          setSubmitPhase('expired');
          return;
        }

        if (error.isRateLimited || error.code === 'RATE_LIMIT_EXCEEDED') {
          setSubmitPhase('idle');
          setRateLimitAlert({
            visible: true,
            retryAfterSeconds: error.retryAfterSeconds,
            source: 'activate',
          });
          return;
        }

        if (error.problem?.errors) {
          setFieldErrors(error.problem.errors);
        }
      }

      setSubmitPhase('idle');
      const resolved = getErrorMessage(error);
      if (resolved) {
        setErrorMessage(resolved);
      }
    }
  };

  const handleBackToLogin = () => {
    if (targetEmail) {
      usePendingAuthFlowStore.getState().setPrefillEmail(targetEmail);
    }
    router.replace('/(auth)/login');
  };

  const renderBody = () => {
    if (phase === 'checking') {
      return (
        <View style={styles.stateContainer} testID="verify-email-checking">
          <View
            style={[
              styles.stateIconBox,
              { backgroundColor: colors.brandPrimarySubtle },
            ]}>
            <Icon name="Refresh" size={33} color={colors.brandPrimary} />
          </View>

          <View
            style={[
              styles.stateCard,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <ActivityIndicator size="small" color={colors.brandPrimary} />
            <AppText variant="cardTitle" tone="primary" style={styles.flexOne}>
              {t('auth.verifyEmail.checkingTitle')}
            </AppText>
          </View>
        </View>
      );
    }

    if (phase === 'verified') {
      return (
        <View style={styles.stateContainer} testID="verify-email-verified">
          <View
            style={[
              styles.stateIconBox,
              { backgroundColor: colors.successBg },
            ]}>
            <Icon name="CheckCircle" size={33} color={colors.successFg} />
          </View>

          <View
            style={[
              styles.stateCardColumn,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={styles.stateCardHeader}>
              <Icon name="CheckCircle" size={16} color={colors.successFg} />
              <AppText variant="cardTitle" color={colors.successFg} style={styles.flexOne}>
                {t('auth.verifyEmail.verifiedTitle')}
              </AppText>
            </View>
            <AppText variant="bodySmall" tone="secondary">
              {t('auth.verifyEmail.verifiedSubtitle')}
            </AppText>
          </View>

          <Button
            label={t('auth.verifyEmail.signInAction')}
            variant="primary"
            size="lg"
            fullWidth
            leftIcon="ArrowRight"
            onPress={handleBackToLogin}
            style={styles.stateButton}
            testID="verify-email-signin-button"
          />
        </View>
      );
    }

    if (phase === 'expired') {
      return (
        <View style={styles.stateContainer} testID="verify-email-expired">
          <View
            style={[
              styles.stateIconBox,
              { backgroundColor: colors.dangerBg },
            ]}>
            <Icon name="Clock" size={33} color={colors.dangerFg} />
          </View>

          <View
            style={[
              styles.stateCardColumn,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={styles.stateCardHeader}>
              <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
              <AppText variant="cardTitle" color={colors.dangerFg} style={styles.flexOne}>
                {t('auth.verifyEmail.expiredTitle')}
              </AppText>
            </View>
            <AppText variant="bodySmall" tone="muted">
              {missingTokenError
                ? t('auth.verifyEmail.missingToken')
                : t('auth.verifyEmail.expiredSubtitle')}
            </AppText>
          </View>

          <Button
            label={t('auth.verifyEmail.resendShort')}
            variant="secondary"
            size="lg"
            fullWidth
            leftIcon="Refresh"
            onPress={() => setResendOpen(true)}
            style={styles.stateButton}
            testID="verify-email-resend-button"
          />

          <Button
            label={t('auth.verifyEmail.backToLogin')}
            variant="ghost"
            size="md"
            fullWidth
            onPress={handleBackToLogin}
            testID="verify-email-back-to-login"
          />
        </View>
      );
    }

    if (phase === 'activate') {
      return (
        <View style={styles.formContainer} testID="verify-email-activate">
          <View
            style={[
              styles.stateIconBox,
              { backgroundColor: colors.brandPrimarySubtle },
            ]}>
            <Icon name="Key" size={33} color={colors.brandPrimary} />
          </View>

          <View style={styles.titleBlock}>
            <AppText variant="displayLarge" tone="primary" style={styles.heading}>
              {t('auth.verifyEmail.activateTitle')}
            </AppText>
            <AppText variant="bodyMedium" tone="muted">
              {t('auth.verifyEmail.activateSubtitle')}
            </AppText>
          </View>

          <InputField
            label={t('auth.verifyEmail.newPasswordLabel')}
            placeholder={t('auth.login.passwordPlaceholder')}
            value={newPassword}
            onChangeText={(value) => {
              setNewPassword(value);
              if (fieldErrors.newPassword) {
                setFieldErrors((prev) => ({ ...prev, newPassword: '' }));
              }
            }}
            surfaceVariant="surface"
            secureTextEntry
            leftIcon="Lock"
            textContentType="newPassword"
            errorText={fieldErrors.newPassword || undefined}
            testID="verify-new-password-input"
          />

          <InputField
            label={t('auth.verifyEmail.confirmPasswordLabel')}
            placeholder={t('auth.login.passwordPlaceholder')}
            value={confirmPassword}
            onChangeText={(value) => {
              setConfirmPassword(value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
              }
            }}
            surfaceVariant="surface"
            secureTextEntry
            leftIcon="Lock"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={() => {
              void handleActivate();
            }}
            errorText={fieldErrors.confirmPassword || undefined}
            testID="verify-confirm-password-input"
          />

          <PasswordChecklist
            password={newPassword}
            testID="verify-password-checklist"
          />

          {errorMessage ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              testID="verify-email-error-banner"
              style={[
                styles.errorBanner,
                {
                  backgroundColor: colors.dangerBg,
                  borderColor: colors.dangerFg,
                },
              ]}>
              <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
              <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
                {errorMessage}
              </AppText>
            </View>
          ) : null}

          <Button
            label={t('auth.verifyEmail.activateSubmit')}
            variant="primary"
            size="lg"
            fullWidth
            leftIcon="Check"
            onPress={() => {
              void handleActivate();
            }}
            style={styles.ctaButton}
            testID="verify-activate-submit"
          />
        </View>
      );
    }

    return (
      <View style={styles.formContainer} testID="verify-email-inbox">
        <DawnEmailSent
          width="100%"
          height={175}
          borderRadius={20}
          testID="verify-email-illustration"
        />

        <View style={styles.titleBlock}>
          <AppText variant="displayLarge" tone="primary" style={styles.heading}>
            {t('auth.verifyEmail.checkInboxTitle')}
          </AppText>
          <AppText variant="bodyMedium" tone="secondary">
            {targetEmail
              ? t('auth.verifyEmail.sentTo', { email: targetEmail })
              : t('auth.verifyEmail.subtitle')}
          </AppText>
        </View>

        {mailUnavailable ? (
          <View
            accessibilityRole="alert"
            testID="verify-email-mail-unavailable"
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.warningBg,
                borderColor: colors.warningFg,
              },
            ]}>
            <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
            <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
              {t('auth.verifyEmail.openMailUnavailable')}
            </AppText>
          </View>
        ) : null}

        <View style={styles.actionsBlock}>
          <Button
            label={t('auth.verifyEmail.openMailAction')}
            variant="primary"
            size="lg"
            fullWidth
            leftIcon="Mail"
            onPress={() => {
              void handleOpenMailApp();
            }}
            style={styles.ctaButton}
            testID="verify-email-open-mail"
          />

          <Button
            label={t('auth.verifyEmail.resendShort')}
            variant="secondary"
            size="md"
            fullWidth
            leftIcon="Refresh"
            onPress={() => setResendOpen(true)}
            testID="verify-email-resend-button"
          />

          <Button
            label={t('auth.verifyEmail.backToLogin')}
            variant="ghost"
            size="md"
            fullWidth
            onPress={handleBackToLogin}
            testID="verify-email-back-to-login"
          />
        </View>
      </View>
    );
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
            styles.scrollContent,
            {
              paddingTop: effectiveTopInset > 0 ? SPACING.xl : SPACING['2xl'],
              paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg,
            },
          ]}>
          {renderBody()}
        </ScrollView>
      </KeyboardAvoidingView>

      <ResendVerificationSheet
        visible={resendOpen}
        initialEmail={targetEmail}
        onClose={() => setResendOpen(false)}
        onRateLimited={(retryAfterSeconds) => {
          setRateLimitAlert({
            visible: true,
            retryAfterSeconds,
            source: 'resend',
          });
        }}
      />

      <AuthAlertModal
        visible={rateLimitAlert.visible}
        mode="rate_limit"
        retryAfterSeconds={rateLimitAlert.retryAfterSeconds}
        onRetry={() => {
          const retryActivate = rateLimitAlert.source === 'activate';
          setRateLimitAlert({ visible: false });
          if (retryActivate) {
            void handleActivate();
          }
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING['2xl'],
  },
  formContainer: {
    width: '100%',
    gap: SPACING.lg,
  },
  stateContainer: {
    width: '100%',
    alignItems: 'center',
    gap: SPACING.lg,
  },
  stateIconBox: {
    width: 69,
    height: 69,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  stateCardColumn: {
    width: '100%',
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  stateCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  titleBlock: {
    gap: 6,
  },
  heading: {
    fontSize: 27,
    lineHeight: 35,
  },
  actionsBlock: {
    gap: 10,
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
    minHeight: 50,
  },
  stateButton: {
    minHeight: 49,
  },
});
