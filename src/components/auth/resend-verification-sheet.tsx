import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import '@/i18n';
import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { authFlowApi } from '@/lib/auth-api';
import { getErrorMessage } from '@/lib/error-messages';
import { normalizeEmail } from '@/lib/password-validation';
import { ApiError } from '@/lib/problem-detail';
import { RADIUS, useDevFlowTheme } from '@/theme';

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEFAULT_COOLDOWN_SECONDS = 60;

export interface ResendVerificationSheetProps {
  visible: boolean;
  initialEmail?: string;
  onClose: () => void;
  onRateLimited?: (retryAfterSeconds?: number) => void;
  onSent?: (email: string) => void;
  testID?: string;
}

/**
 * MOD-01: Resend Email Verification bottom sheet.
 * Calls `POST /api/v1/auth/resend-verification` with `{ email }` only
 * (backend does not require Turnstile on this endpoint).
 */
export function ResendVerificationSheet({
  visible,
  initialEmail = '',
  onClose,
  onRateLimited,
  onSent,
  testID = 'resend-verification-sheet',
}: ResendVerificationSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  const [email, setEmail] = useState(initialEmail);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);

  const prevVisibleRef = useRef(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (visible && !prevVisibleRef.current) {
      setEmail(initialEmail);
      setEmailError(null);
      setErrorMessage(null);
      setSentNotice(null);
    }
    prevVisibleRef.current = visible;
  }, [initialEmail, visible]);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }

    const intervalId = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1_000);

    return () => {
      clearInterval(intervalId);
    };
  }, [cooldownSeconds]);

  const handleSubmit = async () => {
    if (submitting || cooldownSeconds > 0) {
      return;
    }

    setEmailError(null);
    setErrorMessage(null);
    setSentNotice(null);

    const normalized = normalizeEmail(email);
    if (!normalized || !EMAIL_FORMAT_REGEX.test(normalized)) {
      setEmailError(t('auth.login.validationEmailInvalid'));
      return;
    }

    setSubmitting(true);
    try {
      await authFlowApi.resendVerification({ email: normalized });
      if (!isMountedRef.current) {
        return;
      }
      setSentNotice(t('auth.resendModal.sentSuccess'));
      setCooldownSeconds(DEFAULT_COOLDOWN_SECONDS);
      onSent?.(normalized);
    } catch (error) {
      if (!isMountedRef.current) {
        return;
      }

      if (error instanceof ApiError && error.isRateLimited) {
        if (onRateLimited) {
          // Close the sheet before opening MOD-03 to avoid stacked native Modals on iOS.
          onClose();
          onRateLimited(error.retryAfterSeconds);
          return;
        }
      }

      if (error instanceof ApiError && error.problem?.errors?.email) {
        setEmailError(error.problem.errors.email);
      }

      const resolved = getErrorMessage(error);
      if (resolved) {
        setErrorMessage(resolved);
      }
    } finally {
      if (isMountedRef.current) {
        setSubmitting(false);
      }
    }
  };

  const isCooldownActive = cooldownSeconds > 0;
  const buttonLabel = isCooldownActive
    ? t('auth.resendModal.cooldownAction', { seconds: cooldownSeconds })
    : t('auth.resendModal.submit');

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={t('auth.resendModal.title')}
      subtitle={t('auth.resendModal.subtitle')}
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      sheetStyle={styles.sheetOverride}
      contentContainerStyle={styles.bodyContent}
      testID={testID}>
      <InputField
        label={t('auth.resendModal.emailLabel')}
        placeholder={t('auth.login.emailPlaceholder')}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          if (emailError) {
            setEmailError(null);
          }
        }}
        surfaceVariant="elevated"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={() => {
          void handleSubmit();
        }}
        errorText={emailError ?? undefined}
        testID={`${testID}-email-input`}
      />

      {sentNotice ? (
        <View
          accessibilityRole="status"
          accessibilityLiveRegion="polite"
          testID={`${testID}-success`}
          style={[
            styles.banner,
            {
              backgroundColor: colors.successBg,
              borderColor: colors.successFg,
            },
          ]}>
          <Icon name="CheckCircle" size={16} color={colors.successFg} />
          <AppText variant="bodySmall" color={colors.successFg} style={styles.bannerText}>
            {sentNotice}
          </AppText>
        </View>
      ) : null}

      {errorMessage ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          testID={`${testID}-error`}
          style={[
            styles.banner,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" color={colors.dangerFg} style={styles.bannerText}>
            {errorMessage}
          </AppText>
        </View>
      ) : null}

      <Button
        label={buttonLabel}
        variant="primary"
        size="lg"
        fullWidth
        leftIcon={isCooldownActive ? 'Clock' : 'Send'}
        loading={submitting}
        disabled={isCooldownActive}
        onPress={() => {
          void handleSubmit();
        }}
        style={styles.submitButton}
        testID={`${testID}-submit`}
      />
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  sheetOverride: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  bodyContent: {
    gap: 16,
    paddingBottom: 8,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bannerText: {
    flex: 1,
  },
  submitButton: {
    minHeight: 49,
  },
});
