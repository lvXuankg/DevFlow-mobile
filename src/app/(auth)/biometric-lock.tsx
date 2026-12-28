import * as LocalAuthentication from 'expo-local-authentication';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import '@/i18n';
import { DawnHeroArtwork } from '@/components/illustrations';
import { AppStatusBar } from '@/components/molecules';
import { AppText, Avatar, Button, Icon } from '@/components/ui';
import { consumePostLoginHref } from '@/lib/post-login-redirect';
import {
  useAuthStore,
  type BiometricUnlockFailureReason,
} from '@/stores/auth-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { DAWN_ARTWORK_PALETTE, RADIUS, SPACING, useDevFlowTheme } from '@/theme';

type BiometricLabelKey =
  | 'auth.biometric.unlockFaceId'
  | 'auth.biometric.unlockTouchId'
  | 'auth.biometric.unlockFingerprint'
  | 'auth.biometric.unlockGeneric';

function resolveBiometricLabelKey(
  types: readonly LocalAuthentication.AuthenticationType[],
): BiometricLabelKey {
  const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
  const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);

  if (hasFace && process.env.EXPO_OS === 'ios') {
    return 'auth.biometric.unlockFaceId';
  }
  if (hasFingerprint) {
    return process.env.EXPO_OS === 'ios'
      ? 'auth.biometric.unlockTouchId'
      : 'auth.biometric.unlockFingerprint';
  }
  if (hasFace) {
    return 'auth.biometric.unlockFaceId';
  }
  return 'auth.biometric.unlockGeneric';
}

function resolveFailureMessageKey(reason: BiometricUnlockFailureReason) {
  switch (reason) {
    case 'unavailable':
      return 'auth.biometric.unavailable' as const;
    case 'not_enrolled':
      return 'auth.biometric.notEnrolled' as const;
    case 'cancelled':
      return 'auth.biometric.cancelled' as const;
    case 'failed':
      return 'auth.biometric.failed' as const;
  }
}

/**
 * SCR-01: Biometric Lock Screen (`35:505`).
 * Keeps tokens in SecureStore until user unlocks or chooses password sign-in
 * (`switchAccount()` wipes tokens, caches, stores, and STOMP).
 */
export default function BiometricLockScreen() {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  const lastDisplayName = useAuthStore((state) => state.lastDisplayName);
  const lastMaskedEmail = useAuthStore((state) => state.lastMaskedEmail);
  const lastAvatarUrl = useAuthStore((state) => state.lastAvatarUrl);
  const unlockWithBiometric = useAuthStore((state) => state.unlockWithBiometric);
  const switchAccount = useAuthStore((state) => state.switchAccount);

  const [biometricLabelKey, setBiometricLabelKey] = useState<BiometricLabelKey>(
    'auth.biometric.unlockGeneric',
  );
  const [unlocking, setUnlocking] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [failureReason, setFailureReason] =
    useState<BiometricUnlockFailureReason | null>(null);

  useEffect(() => {
    if (process.env.EXPO_OS === 'web') {
      return;
    }

    let active = true;
    void LocalAuthentication.supportedAuthenticationTypesAsync()
      .then((types) => {
        if (active) {
          setBiometricLabelKey(resolveBiometricLabelKey(types));
        }
      })
      .catch(() => {
        // Keep generic biometric label if capability query fails.
      });

    return () => {
      active = false;
    };
  }, []);

  const handleUnlock = async () => {
    if (unlocking || switching) {
      return;
    }

    setFailureReason(null);
    setUnlocking(true);
    try {
      const result = await unlockWithBiometric();
      if (result.ok) {
        router.replace(consumePostLoginHref());
        return;
      }

      if (useAuthStore.getState().status === 'unauthenticated') {
        router.replace('/(auth)/login');
        return;
      }

      setFailureReason(result.reason ?? 'failed');
    } finally {
      setUnlocking(false);
    }
  };

  const handleUsePassword = async () => {
    if (unlocking || switching) {
      return;
    }

    setSwitching(true);
    try {
      await switchAccount();
      router.replace('/(auth)/login');
    } finally {
      setSwitching(false);
    }
  };

  const displayName = lastDisplayName?.trim() || t('common.appName');
  const hasFeedback = failureReason !== null;
  const isWarning =
    failureReason === 'cancelled' ||
    failureReason === 'not_enrolled' ||
    failureReason === 'unavailable';

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar forceDarkHero />

      <ScrollView
        style={styles.flexOne}
        bounces={false}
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
            fade="none"
            testID="biometric-dawn-hero"
          />
        </View>

        <View style={styles.body}>
          <View style={styles.titleBlock}>
            <AppText variant="displayLarge" tone="primary" align="center" style={styles.title}>
              {t('auth.biometric.screenTitle')}
            </AppText>
            <AppText variant="bodyMedium" tone="muted" align="center">
              {t('auth.biometric.screenSubtitle')}
            </AppText>
          </View>

          <View
            style={[
              styles.card,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={styles.profileRow} testID="biometric-profile-row">
              <Avatar
                name={displayName}
                uri={lastAvatarUrl}
                size="md"
                tone="indigo"
                testID="biometric-avatar"
              />
              <View style={styles.profileText}>
                <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                  {displayName}
                </AppText>
                {lastMaskedEmail ? (
                  <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                    {lastMaskedEmail}
                  </AppText>
                ) : null}
              </View>
            </View>

            <View style={styles.biometricIconWrap}>
              <Icon
                name="ScanFace"
                size={48}
                color={colors.brandPrimary}
                testID="biometric-scan-icon"
              />
            </View>

            {hasFeedback && failureReason ? (
              <View
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                testID="biometric-error-banner"
                style={[
                  styles.feedbackBanner,
                  {
                    backgroundColor: isWarning ? colors.warningBg : colors.dangerBg,
                    borderColor: isWarning ? colors.warningFg : colors.dangerFg,
                  },
                ]}>
                <Icon
                  name={isWarning ? 'AlertTriangle' : 'AlertCircle'}
                  size={16}
                  color={isWarning ? colors.warningFg : colors.dangerFg}
                />
                <AppText
                  variant="bodySmall"
                  color={isWarning ? colors.warningFg : colors.dangerFg}
                  style={styles.flexOne}>
                  {t(resolveFailureMessageKey(failureReason))}
                </AppText>
              </View>
            ) : null}

            <View style={styles.actionsBlock}>
              <Button
                label={t(biometricLabelKey)}
                variant="primary"
                size="lg"
                fullWidth
                leftIcon="Lock"
                loading={unlocking}
                disabled={switching}
                onPress={() => {
                  void handleUnlock();
                }}
                style={styles.primaryButton}
                testID="biometric-unlock-button"
              />

              <Button
                label={t('auth.biometric.usePasswordAction')}
                variant="ghost"
                size="md"
                fullWidth
                loading={switching}
                disabled={unlocking}
                onPress={() => {
                  void handleUsePassword();
                }}
                testID="biometric-use-password"
              />
            </View>
          </View>

          {unlocking ? (
            <View
              accessibilityRole="status"
              accessibilityLiveRegion="polite"
              testID="biometric-checking-session"
              style={styles.checkingRow}>
              <ActivityIndicator size="small" color={colors.textMuted} />
              <AppText variant="bodySmall" tone="muted">
                {t('auth.biometric.checkingSession')}
              </AppText>
            </View>
          ) : null}
        </View>
      </ScrollView>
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
    overflow: 'hidden',
  },
  body: {
    flex: 1,
    paddingHorizontal: SPACING['2xl'],
    paddingVertical: SPACING.sm,
    gap: SPACING.lg,
    alignItems: 'center',
  },
  titleBlock: {
    width: '100%',
    alignItems: 'center',
    gap: 6,
    paddingTop: SPACING.sm,
  },
  title: {
    fontSize: 32,
    lineHeight: 40,
    letterSpacing: -0.65,
  },
  card: {
    width: '100%',
    borderRadius: 22,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  profileText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  biometricIconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  actionsBlock: {
    width: '100%',
    gap: 8,
  },
  primaryButton: {
    minHeight: 48,
  },
  checkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 4,
  },
});
