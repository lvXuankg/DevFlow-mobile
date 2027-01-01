import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppStatusBar } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { authFlowApi } from '@/lib/auth-api';
import { getErrorMessage } from '@/lib/error-messages';
import { consumePostLoginHref } from '@/lib/post-login-redirect';
import { ApiError } from '@/lib/problem-detail';
import { useAuthStore } from '@/stores/auth-store';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { MfaFactor } from '@/types/auth';

const TOTP_REGEX = /^\d{6}$/;
const RECOVERY_CODE_REGEX = /^[A-Za-z0-9_-]{22}$/;

function secondsUntil(deadlineMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1_000));
}

function formatTime(totalSeconds: number): string {
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${Math.floor(totalSeconds / 60)}:${seconds}`;
}

/**
 * Second sign-in step for accounts with MFA. The challenge lives in the RAM-only pending store, so
 * opening this route without one (cold start, stale link) goes back to login.
 */
export default function MfaScreen() {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const [pending] = useState(() => usePendingAuthFlowStore.getState().pendingMfa);
  const [remainingSeconds, setRemainingSeconds] = useState(() =>
    pending ? secondsUntil(pending.expiresAtMs) : 0,
  );
  const [rejected, setRejected] = useState(false);
  const [factor, setFactor] = useState<MfaFactor>('TOTP');
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const isExpired = rejected || remainingSeconds <= 0;

  useEffect(() => {
    if (!pending) {
      router.replace('/(auth)/login');
    }
  }, [pending, router]);

  useEffect(() => {
    if (!pending || isExpired) {
      return;
    }
    const intervalId = setInterval(() => {
      setRemainingSeconds(secondsUntil(pending.expiresAtMs));
    }, 1_000);
    return () => clearInterval(intervalId);
  }, [isExpired, pending]);

  const handleBackToLogin = () => {
    usePendingAuthFlowStore.getState().setPendingMfa(null);
    router.replace('/(auth)/login');
  };

  const handleToggleFactor = () => {
    setFactor((prev) => (prev === 'TOTP' ? 'RECOVERY_CODE' : 'TOTP'));
    setCode('');
    setFieldError(null);
    setErrorMessage(null);
  };

  const handleSubmit = async () => {
    if (!pending || submittingRef.current) {
      return;
    }
    setFieldError(null);
    setErrorMessage(null);

    // Authenticator apps show "123 456"; recovery codes are case-sensitive and must stay as typed.
    const normalizedCode = factor === 'TOTP' ? code.replace(/\s/g, '') : code.trim();
    const isValid =
      factor === 'TOTP'
        ? TOTP_REGEX.test(normalizedCode)
        : RECOVERY_CODE_REGEX.test(normalizedCode);
    if (!isValid) {
      setFieldError(t(factor === 'TOTP' ? 'auth.mfa.totpInvalid' : 'auth.mfa.recoveryInvalid'));
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const session = await authFlowApi.verifyMfaChallenge({
        challenge: pending.challenge,
        factor,
        code: normalizedCode,
      });
      await useAuthStore.getState().completeSignIn(session);
      router.replace(consumePostLoginHref());
    } catch (error) {
      if (error instanceof ApiError && error.code === 'MFA_CHALLENGE_INVALID') {
        usePendingAuthFlowStore.getState().setPendingMfa(null);
        setRejected(true);
        return;
      }
      const message = getErrorMessage(error);
      if (error instanceof ApiError && error.code === 'INVALID_MFA_CODE') {
        setCode('');
        setFieldError(message);
        return;
      }
      setErrorMessage(message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (!pending) {
    return <View style={[styles.flexOne, { backgroundColor: colors.bgCanvas }]} />;
  }

  // A request already on its way may still succeed, so do not swap the form out under it.
  const showExpired = isExpired && !submitting;

  return (
    <View style={[styles.flexOne, { backgroundColor: colors.bgCanvas }]}>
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
            accessibilityLabel={t('auth.mfa.backToLogin')}
            disabled={submitting}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            onPress={handleBackToLogin}
            testID="mfa-back-button"
            style={styles.backRow}>
            <Icon name="ChevronLeft" size={18} color={colors.textSecondary} />
            <AppText variant="labelSmall" tone="secondary">
              {t('auth.mfa.backToLogin')}
            </AppText>
          </Pressable>

          <View style={[styles.iconBox, { backgroundColor: colors.brandPrimarySubtle }]}>
            <Icon name="ShieldCheck" size={33} color={colors.brandPrimary} />
          </View>

          <AppText variant="displayLarge" tone="primary" style={styles.heading}>
            {t(showExpired ? 'auth.mfa.expiredTitle' : 'auth.mfa.title')}
          </AppText>

          {showExpired ? (
            <View style={styles.section} testID="mfa-expired-view">
              <AppText variant="bodyMedium" tone="secondary">
                {t('auth.mfa.expiredBody')}
              </AppText>
              <Button
                label={t('auth.mfa.backToLogin')}
                variant="primary"
                size="lg"
                fullWidth
                onPress={handleBackToLogin}
                testID="mfa-expired-login-button"
              />
            </View>
          ) : (
            <View style={styles.section}>
              <AppText variant="bodyMedium" tone="secondary">
                {t(factor === 'TOTP' ? 'auth.mfa.totpSubtitle' : 'auth.mfa.recoverySubtitle')}
              </AppText>

              <InputField
                key={factor}
                label={t(factor === 'TOTP' ? 'auth.mfa.totpLabel' : 'auth.mfa.recoveryLabel')}
                value={code}
                onChangeText={(value) => {
                  setCode(value);
                  setFieldError(null);
                }}
                surfaceVariant="surface"
                autoFocus
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                autoComplete={factor === 'TOTP' ? 'one-time-code' : 'off'}
                textContentType={factor === 'TOTP' ? 'oneTimeCode' : 'none'}
                keyboardType={factor === 'TOTP' ? 'number-pad' : 'default'}
                returnKeyType="done"
                onSubmitEditing={() => {
                  void handleSubmit();
                }}
                errorText={fieldError ?? undefined}
                testID="mfa-code-input"
              />

              <AppText variant="microCaption" tone="muted" testID="mfa-countdown">
                {t('auth.mfa.timeLeft', { time: formatTime(remainingSeconds) })}
              </AppText>

              {errorMessage ? (
                <View
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                  testID="mfa-error-banner"
                  style={[
                    styles.errorBanner,
                    { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
                  ]}>
                  <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
                  <AppText selectable variant="bodySmall" tone="danger" style={styles.flexOne}>
                    {errorMessage}
                  </AppText>
                </View>
              ) : null}

              <Button
                label={t('auth.mfa.submit')}
                variant="primary"
                size="lg"
                fullWidth
                loading={submitting}
                onPress={() => {
                  void handleSubmit();
                }}
                testID="mfa-submit-button"
              />
              <Button
                label={t(factor === 'TOTP' ? 'auth.mfa.useRecovery' : 'auth.mfa.useTotp')}
                variant="ghost"
                size="lg"
                fullWidth
                disabled={submitting}
                onPress={handleToggleFactor}
                testID="mfa-toggle-factor"
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  content: { paddingHorizontal: SPACING['2xl'], gap: SPACING.lg },
  section: { gap: SPACING.lg },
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
  heading: { fontSize: 27, lineHeight: 35 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
