import { useEffect, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuthAlertModal } from '@/components/auth/auth-alert-modal';
import { PasswordChecklist } from '@/components/auth/password-checklist';
import { AppStatusBar } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { authFlowApi } from '@/lib/auth-api';
import { useConsumedDeepLinkSecret } from '@/lib/deep-links';
import { getErrorMessage } from '@/lib/error-messages';
import { validatePassword } from '@/lib/password-validation';
import { ApiError } from '@/lib/problem-detail';
import { useAuthStore } from '@/stores/auth-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { FONT_FAMILIES, RADIUS, SPACING, useDevFlowTheme } from '@/theme';

type TokenStatus = 'valid' | 'invalid' | 'expired';

export default function ResetPasswordRoute() {
  const router = useRouter();
  const { t } = useTranslation();
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const { tokenKey } = useLocalSearchParams<{ tokenKey?: string }>();
  const normalizedTokenKey =
    typeof tokenKey === 'string' && tokenKey.length > 0 ? tokenKey : undefined;

  const token = useConsumedDeepLinkSecret(normalizedTokenKey);
  const [settledKey, setSettledKey] = useState<string | undefined>(undefined);

  useEffect(() => {
    let active = true;
    if (!normalizedTokenKey) {
      return () => {
        active = false;
      };
    }

    // Queue behind useConsumedDeepLinkSecret's single microtask so a valid
    // deep-link token does not flash the invalid/expired screen on mount.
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

  const isResolvingToken =
    Boolean(normalizedTokenKey) && token === null && settledKey !== normalizedTokenKey;

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [tokenStatus, setTokenStatus] = useState<TokenStatus>('valid');
  const [tokenErrorMessage, setTokenErrorMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [resetSucceeded, setResetSucceeded] = useState(false);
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

  const passwordCheck = validatePassword(newPassword);
  const confirmMismatch =
    confirmPassword.length > 0 && confirmPassword !== newPassword;

  const handleSubmit = async () => {
    if (submitting || !token) {
      return;
    }

    setErrorMessage(null);
    setFieldErrors({});

    if (!passwordCheck.isValid) {
      setFieldErrors({
        newPassword:
          passwordCheck.byteLength > 72
            ? t('auth.login.passwordTooLongBytes')
            : t('auth.passwordChecklist.title'),
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setFieldErrors({
        confirmPassword: t('auth.passwordChecklist.mismatch'),
      });
      return;
    }

    setSubmitting(true);
    try {
      await authFlowApi.resetPassword({ token, newPassword });

      // Backend revokes all sessions on reset; never auto-login.
      await useAuthStore
        .getState()
        .signOut({ callBackendLogout: false, resetWorkspace: true });

      if (!mountedRef.current) {
        return;
      }

      setNewPassword('');
      setConfirmPassword('');
      setResetSucceeded(true);
      router.replace('/(auth)/login');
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

        if (error.code === 'RESET_TOKEN_INVALID') {
          setTokenStatus('invalid');
          setTokenErrorMessage(getErrorMessage(error));
          return;
        }

        if (error.code === 'RESET_TOKEN_EXPIRED' || error.status === 410) {
          setTokenStatus('expired');
          setTokenErrorMessage(getErrorMessage(error));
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
      if (mountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const isInvalidOrExpired =
    !isResolvingToken &&
    (!token || tokenStatus === 'invalid' || tokenStatus === 'expired');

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
          <View
            style={[
              styles.heroIconBox,
              { backgroundColor: colors.brandPrimarySubtle },
            ]}>
            <Icon name="Key" size={33} color={colors.brandPrimary} />
          </View>

          {isResolvingToken ? (
            <View
              testID="reset-password-loading"
              style={styles.loadingBlock}>
              <ActivityIndicator size="small" color={colors.brandPrimary} />
              <AppText variant="bodySmall" tone="muted">
                {t('common.loading')}
              </AppText>
            </View>
          ) : isInvalidOrExpired ? (
            <View
              testID="reset-password-invalid-view"
              style={styles.sectionBlock}>
              <AppText
                variant="displayMedium"
                tone="primary"
                style={styles.invalidTitle}>
                {t('auth.resetPassword.title')}
              </AppText>

              <View
                accessibilityRole="alert"
                testID="reset-password-invalid-card"
                style={[
                  styles.dangerCard,
                  { backgroundColor: colors.dangerBg },
                ]}>
                <View style={styles.cardHeaderRow}>
                  <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
                  <AppText
                    variant="cardTitle"
                    tone="danger"
                    style={styles.flexOne}>
                    {t('auth.resetPassword.invalidTitle')}
                  </AppText>
                </View>
                <AppText variant="bodySmall" tone="secondary" style={styles.cardBody}>
                  {tokenErrorMessage ?? t('auth.resetPassword.invalidBody')}
                </AppText>
              </View>

              <Button
                variant="primary"
                size="lg"
                fullWidth
                label={t('auth.resetPassword.requestNewLink')}
                onPress={() => router.replace('/(auth)/forgot-password')}
                testID="reset-password-request-new-link"
                style={styles.invalidPrimaryButton}
              />

              <Button
                variant="ghost"
                size="md"
                fullWidth
                label={t('auth.verifyEmail.backToLogin')}
                onPress={() => router.replace('/(auth)/login')}
                testID="reset-password-back-to-login"
              />
            </View>
          ) : (
            <View
              testID="reset-password-form-view"
              style={styles.sectionBlock}>
              <View style={styles.headerBlock}>
                <AppText
                  variant="displayLarge"
                  tone="primary"
                  style={styles.title}>
                  {t('auth.resetPassword.title')}
                </AppText>
                <AppText variant="bodySmall" tone="muted" style={styles.cardBody}>
                  {t('auth.resetPassword.sessionsRevokedNotice')}
                </AppText>
              </View>

              {resetSucceeded ? (
                <View
                  accessibilityLiveRegion="polite"
                  testID="reset-password-success-banner"
                  style={[
                    styles.statusBanner,
                    { backgroundColor: colors.successBg },
                  ]}>
                  <Icon name="CheckCircle" size={18} color={colors.successFg} />
                  <View style={styles.flexOne}>
                    <AppText variant="cardTitle" tone="success">
                      {t('auth.resetPassword.successTitle')}
                    </AppText>
                    <AppText variant="bodySmall" tone="secondary">
                      {t('auth.resetPassword.successBody')}
                    </AppText>
                  </View>
                </View>
              ) : null}

              <InputField
                label={t('auth.resetPassword.newPasswordLabel')}
                placeholder={t('auth.login.passwordPlaceholder')}
                value={newPassword}
                onChangeText={(value) => {
                  setNewPassword(value);
                  if (fieldErrors.newPassword) {
                    setFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                  }
                }}
                surfaceVariant="surface"
                leftIcon="Lock"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
                errorText={fieldErrors.newPassword || undefined}
                testID="reset-password-new-input"
              />

              <InputField
                label={t('auth.resetPassword.confirmPasswordLabel')}
                placeholder={t('auth.login.passwordPlaceholder')}
                value={confirmPassword}
                onChangeText={(value) => {
                  setConfirmPassword(value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                  }
                }}
                surfaceVariant="surface"
                leftIcon="Lock"
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="newPassword"
                errorText={
                  confirmMismatch
                    ? t('auth.passwordChecklist.mismatch')
                    : fieldErrors.confirmPassword || undefined
                }
                testID="reset-password-confirm-input"
              />

              <PasswordChecklist
                password={newPassword}
                testID="reset-password-checklist"
              />

              {errorMessage ? (
                <View
                  accessibilityRole="alert"
                  testID="reset-password-error-banner"
                  style={[
                    styles.statusBanner,
                    {
                      backgroundColor: colors.dangerBg,
                      borderColor: colors.dangerFg,
                      borderWidth: 1,
                    },
                  ]}>
                  <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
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
                variant="primary"
                size="lg"
                fullWidth
                leftIcon="Check"
                label={t('auth.resetPassword.submitShort')}
                loading={submitting}
                disabled={resetSucceeded}
                onPress={() => {
                  void handleSubmit();
                }}
                testID="reset-password-submit-button"
                style={styles.primaryButton}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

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
  heroIconBox: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.lg,
  },
  sectionBlock: {
    gap: SPACING.lg,
  },
  headerBlock: {
    gap: 6,
  },
  title: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 28,
    lineHeight: 36,
  },
  invalidTitle: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 25,
    lineHeight: 32,
  },
  dangerCard: {
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: SPACING.lg,
    gap: 8,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardBody: {
    lineHeight: 20,
  },
  primaryButton: {
    minHeight: 50,
    borderRadius: RADIUS.lg,
  },
  invalidPrimaryButton: {
    minHeight: 49,
    borderRadius: RADIUS.lg,
  },
});
