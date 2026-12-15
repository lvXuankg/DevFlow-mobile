import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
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
import { DawnEmailSent, DawnHeroArtwork } from '@/components/illustrations';
import { AppStatusBar, TopAppBar } from '@/components/molecules';
import {
  AppText,
  Badge,
  BrandMark,
  Button,
  Icon,
  InputField,
} from '@/components/ui';
import { authApi } from '@/lib/api-client';
import { consumeDeepLinkSecret } from '@/lib/deep-links';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';
import { useSyncStore } from '@/stores/sync-store';
import { DAWN_ARTWORK_PALETTE, RADIUS, SPACING, useDevFlowTheme } from '@/theme';

import { LocaleSelector, ThemeSelector } from './theme-locale-controls';

export interface LoginShellScreenProps {
  onOpenRegister?: () => void;
  onOpenForgotPassword?: () => void;
  onOpenGithubOAuth?: () => void;
  onOpenDevKit?: () => void;
}

export function LoginShellScreen({
  onOpenRegister,
  onOpenForgotPassword,
  onOpenGithubOAuth,
  onOpenDevKit,
}: LoginShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(
    (state) => state.syncState !== 'online',
  );
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;
  const signIn = useAuthStore((state) => state.signIn);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const healthQuery = useQuery({
    queryKey: queryKeys.auth.health(),
    queryFn: ({ signal }) => authApi.checkHealth(signal),
    retry: false,
  });

  const handleSubmit = async () => {
    setErrorMessage(null);
    setFieldErrors({});

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage(t('errors.codes.AUTHENTICATION_REQUIRED'));
      return;
    }

    setSubmitting(true);
    try {
      await signIn(trimmedEmail, password);
      setPassword('');
    } catch (error) {
      const resolved = getErrorMessage(error);
      if (resolved) {
        setErrorMessage(resolved);
      }
      if (error instanceof ApiError && error.problem?.errors) {
        setFieldErrors(error.problem.errors);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const healthTone = healthQuery.isPending
    ? 'warning'
    : healthQuery.isSuccess
      ? 'success'
      : 'danger';

  const healthLabel = healthQuery.isPending
    ? t('common.loading')
    : healthQuery.isSuccess
      ? `${t('workspace.backendHealthy')} · ${healthQuery.data.status}`
      : t('workspace.backendUnavailable');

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
            styles.loginScrollContent,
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
            <DawnHeroArtwork height={176} fade="bottom" testID="login-dawn-hero" />
            <View
              style={[
                styles.heroOverlay,
                { top: effectiveTopInset + SPACING.md },
              ]}>
              <View style={styles.heroBrandRow}>
                <BrandMark
                  size="md"
                  transparentContainer
                  glyphColor={DAWN_ARTWORK_PALETTE.dawnGold}
                />
                <AppText variant="displayMedium" color="#FFFFFF">
                  {t('common.appName')}
                </AppText>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('workspace.backendHealthTitle')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onPress={() => {
                  void healthQuery.refetch();
                }}
                testID="login-health-pill">
                <Badge label={healthLabel} tone={healthTone} size="sm" dot />
              </Pressable>
            </View>
          </View>

          <View style={styles.bodyContainer}>
            <View style={styles.headerBlock}>
              <AppText variant="displayLarge" tone="primary">
                {t('auth.login.title')}
              </AppText>
              <AppText variant="bodySmall" tone="muted">
                {t('auth.login.subtitle')}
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
              <InputField
                label={t('auth.login.emailLabel')}
                placeholder={t('auth.login.emailPlaceholder')}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                errorText={fieldErrors.email}
                testID="login-email-input"
              />

              <InputField
                label={t('auth.login.passwordLabel')}
                placeholder={t('auth.login.passwordPlaceholder')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                leftIcon="Lock"
                textContentType="password"
                errorText={fieldErrors.password}
                testID="login-password-input"
              />

              <View style={styles.forgotRow}>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={t('auth.login.forgotPassword')}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  onPress={onOpenForgotPassword}
                  testID="login-forgot-password-link">
                  <AppText variant="labelSmall" tone="brand">
                    {t('auth.login.forgotPassword')}
                  </AppText>
                </Pressable>
              </View>

              {errorMessage ? (
                <View
                  accessibilityRole="alert"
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
                loading={submitting}
                onPress={() => {
                  void handleSubmit();
                }}
                testID="login-submit-button"
              />

              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: colors.borderSubtle }]} />
                <AppText variant="microCaption" tone="muted">
                  {t('auth.login.orContinueWith')}
                </AppText>
                <View style={[styles.dividerLine, { backgroundColor: colors.borderSubtle }]} />
              </View>

              <Button
                label={t('auth.login.githubAction')}
                variant="secondary"
                size="md"
                fullWidth
                leftIcon="GitHub"
                onPress={onOpenGithubOAuth}
                testID="login-github-button"
              />

              <View style={styles.footerPromptRow}>
                <AppText variant="bodySmall" tone="muted">
                  {t('auth.login.noAccountPrompt')}
                </AppText>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={t('auth.login.registerLink')}
                  hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                  onPress={onOpenRegister}
                  testID="login-register-link">
                  <AppText variant="labelSmall" tone="brand">
                    {t('auth.login.registerLink')}
                  </AppText>
                </Pressable>
              </View>
            </View>

            <View
              style={[
                styles.preferencesCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <View style={styles.prefRow}>
                <AppText variant="labelSmall" tone="secondary">
                  {t('common.theme')}
                </AppText>
                <ThemeSelector variant="compact" testIDPrefix="login-theme" />
              </View>

              <View style={styles.prefRow}>
                <AppText variant="labelSmall" tone="secondary">
                  {t('common.language')}
                </AppText>
                <LocaleSelector compact testIDPrefix="login-locale" />
              </View>

              {__DEV__ && onOpenDevKit ? (
                <Button
                  label="DevFlow Dawn Design Kit"
                  variant="ghost"
                  size="sm"
                  leftIcon="Sparkles"
                  fullWidth
                  onPress={onOpenDevKit}
                  testID="login-dev-kit-button"
                />
              ) : null}
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export interface BiometricLockShellScreenProps {
  onUsePassword?: () => void;
}

export function BiometricLockShellScreen({
  onUsePassword,
}: BiometricLockShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(
    (state) => state.syncState !== 'online',
  );
  const effectiveTopInset = isGlobalSyncBannerVisible ? 0 : insets.top;

  return (
    <View
      style={[
        styles.screen,
        styles.centeredScreen,
        {
          backgroundColor: colors.bgCanvas,
          paddingTop: effectiveTopInset + SPACING.xl,
          paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg,
        },
      ]}>
      <View
        style={[
          styles.placeholderCard,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <BrandMark size="lg" />
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: colors.brandPrimarySubtle },
          ]}>
          <Icon name="ScanFace" size={28} color={colors.brandPrimary} />
        </View>
        <Badge label={t('common.comingSoon')} tone="brand" size="sm" />
        <AppText variant="displayMedium" tone="primary" align="center">
          {t('auth.biometric.title')}
        </AppText>
        <AppText variant="bodySmall" tone="muted" align="center">
          {t('auth.biometric.subtitle')}
        </AppText>

        <View style={styles.fullWidthStack}>
          <Button
            label={t('auth.biometric.unlockAction')}
            variant="primary"
            size="lg"
            leftIcon="ScanFace"
            fullWidth
            disabled
          />
          <Button
            label={t('auth.biometric.usePasswordAction')}
            variant="ghost"
            size="md"
            fullWidth
            onPress={onUsePassword}
            testID="biometric-use-password"
          />
        </View>
      </View>
    </View>
  );
}

export interface RegisterShellScreenProps {
  onBack?: () => void;
  onOpenLogin?: () => void;
}

export function RegisterShellScreen({
  onBack,
  onOpenLogin,
}: RegisterShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('auth.register.title')}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
      />
      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={[
          styles.subpageContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
        ]}>
        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <View style={styles.rowBetween}>
            <AppText variant="headingSmall" tone="primary">
              {t('auth.register.title')}
            </AppText>
            <Badge label={t('common.comingSoon')} tone="brand" size="sm" />
          </View>
          <AppText variant="bodySmall" tone="muted">
            {t('auth.register.subtitle')}
          </AppText>

          <InputField
            label={t('auth.register.fullNameLabel')}
            placeholder={t('auth.register.fullNamePlaceholder')}
            disabled
          />
          <InputField
            label={t('auth.register.emailLabel')}
            placeholder={t('auth.login.emailPlaceholder')}
            disabled
          />
          <InputField
            label={t('auth.register.passwordLabel')}
            placeholder={t('auth.login.passwordPlaceholder')}
            secureTextEntry
            disabled
          />
          <InputField
            label={t('auth.register.confirmPasswordLabel')}
            placeholder={t('auth.login.passwordPlaceholder')}
            secureTextEntry
            disabled
          />

          <Button
            label={t('auth.register.submit')}
            variant="primary"
            size="lg"
            fullWidth
            disabled
          />

          <View style={styles.footerPromptRow}>
            <AppText variant="bodySmall" tone="muted">
              {t('auth.register.hasAccountPrompt')}
            </AppText>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('auth.register.loginLink')}
              hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
              onPress={onOpenLogin}>
              <AppText variant="labelSmall" tone="brand">
                {t('auth.register.loginLink')}
              </AppText>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export interface VerifyEmailShellScreenProps {
  tokenKey?: string;
  onBack?: () => void;
  onBackToLogin?: () => void;
}

function useConsumedDeepLinkSecret(secretKey?: string): boolean {
  const secretRef = useRef<string | null>(null);
  const [hasSecret, setHasSecret] = useState(false);

  useEffect(() => {
    if (!secretKey) {
      return;
    }
    const consumed = consumeDeepLinkSecret(secretKey);
    if (!consumed) {
      return;
    }
    secretRef.current = consumed;
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setHasSecret(true);
      }
    });
    return () => {
      active = false;
    };
  }, [secretKey]);

  return hasSecret;
}

export function VerifyEmailShellScreen({
  tokenKey,
  onBack,
  onBackToLogin,
}: VerifyEmailShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const hasToken = useConsumedDeepLinkSecret(tokenKey);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('auth.verifyEmail.title')}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
      />
      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={[
          styles.subpageContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
        ]}>
        <DawnEmailSent borderRadius={18} testID="verify-email-illustration" />

        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <View style={styles.rowBetween}>
            <AppText variant="displayMedium" tone="primary">
              {t('auth.verifyEmail.title')}
            </AppText>
            <Badge
              label={hasToken ? t('auth.verifyEmail.verifying') : t('common.comingSoon')}
              tone={hasToken ? 'info' : 'brand'}
              size="sm"
              dot
            />
          </View>
          <AppText variant="bodySmall" tone="secondary">
            {t('auth.verifyEmail.subtitle')}
          </AppText>

          <Button
            label={t('auth.verifyEmail.resendAction')}
            variant="secondary"
            size="md"
            fullWidth
            disabled
          />
          <Button
            label={t('auth.verifyEmail.backToLogin')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={onBackToLogin}
          />
        </View>
      </ScrollView>
    </View>
  );
}

export interface ForgotPasswordShellScreenProps {
  onBack?: () => void;
  onBackToLogin?: () => void;
}

export function ForgotPasswordShellScreen({
  onBack,
  onBackToLogin,
}: ForgotPasswordShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('auth.forgotPassword.title')}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
      />
      <ScrollView
        style={styles.flexOne}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.subpageContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
        ]}>
        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <View style={styles.rowBetween}>
            <AppText variant="headingSmall" tone="primary">
              {t('auth.forgotPassword.title')}
            </AppText>
            <Badge label={t('common.comingSoon')} tone="brand" size="sm" />
          </View>
          <AppText variant="bodySmall" tone="muted">
            {t('auth.forgotPassword.subtitle')}
          </AppText>

          <InputField
            label={t('auth.login.emailLabel')}
            placeholder={t('auth.login.emailPlaceholder')}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          {submitted ? (
            <View
              style={[
                styles.infoBanner,
                {
                  backgroundColor: colors.infoBg,
                  borderColor: colors.infoFg,
                },
              ]}>
              <Icon name="CheckCircle" size={16} color={colors.infoFg} />
              <AppText variant="bodySmall" tone="info" style={styles.flexOne}>
                {t('auth.forgotPassword.sentNotice')}
              </AppText>
            </View>
          ) : null}

          <Button
            label={t('auth.forgotPassword.submit')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={() => setSubmitted(true)}
          />
          <Button
            label={t('auth.verifyEmail.backToLogin')}
            variant="ghost"
            size="md"
            fullWidth
            onPress={onBackToLogin}
          />
        </View>
      </ScrollView>
    </View>
  );
}

export interface ResetPasswordShellScreenProps {
  tokenKey?: string;
  onBack?: () => void;
  onBackToLogin?: () => void;
}

export function ResetPasswordShellScreen({
  tokenKey,
  onBack,
  onBackToLogin,
}: ResetPasswordShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const hasToken = useConsumedDeepLinkSecret(tokenKey);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('auth.resetPassword.title')}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
      />
      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={[
          styles.subpageContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
        ]}>
        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <View style={styles.rowBetween}>
            <AppText variant="headingSmall" tone="primary">
              {t('auth.resetPassword.title')}
            </AppText>
            <Badge
              label={hasToken ? t('common.ok') : t('common.comingSoon')}
              tone={hasToken ? 'success' : 'brand'}
              size="sm"
              dot
            />
          </View>
          <AppText variant="bodySmall" tone="muted">
            {t('auth.resetPassword.subtitle')}
          </AppText>

          <InputField
            label={t('auth.resetPassword.newPasswordLabel')}
            placeholder={t('auth.login.passwordPlaceholder')}
            secureTextEntry
            leftIcon="Key"
            disabled
          />
          <InputField
            label={t('auth.resetPassword.confirmPasswordLabel')}
            placeholder={t('auth.login.passwordPlaceholder')}
            secureTextEntry
            leftIcon="Key"
            disabled
          />

          <Button
            label={t('auth.resetPassword.submit')}
            variant="primary"
            size="lg"
            fullWidth
            disabled
          />
          <Button
            label={t('auth.verifyEmail.backToLogin')}
            variant="ghost"
            size="md"
            fullWidth
            onPress={onBackToLogin}
          />
        </View>
      </ScrollView>
    </View>
  );
}

export interface OAuthGithubShellScreenProps {
  codeKey?: string;
  stateKey?: string;
  error?: string;
  onBack?: () => void;
  onBackToLogin?: () => void;
}

export function OAuthGithubShellScreen({
  codeKey,
  stateKey,
  error,
  onBack,
  onBackToLogin,
}: OAuthGithubShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const hasCode = useConsumedDeepLinkSecret(codeKey);
  const hasState = useConsumedDeepLinkSecret(stateKey);
  const hasCallbackPayload = hasCode || hasState;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('auth.oauthGithub.title')}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
      />
      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={[
          styles.subpageContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
        ]}>
        <View
          style={[
            styles.placeholderCard,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: colors.bgSurfaceInteractive },
            ]}>
            <Icon name="GitHub" size={28} color={colors.textPrimary} />
          </View>
          <Badge
            label={hasCallbackPayload ? t('auth.oauthGithub.connecting') : t('common.comingSoon')}
            tone={error ? 'danger' : hasCallbackPayload ? 'info' : 'brand'}
            size="sm"
            dot
          />
          <AppText variant="displayMedium" tone="primary" align="center">
            {t('auth.oauthGithub.title')}
          </AppText>
          <AppText variant="bodySmall" tone="muted" align="center">
            {error ? t('errors.unknown') : t('auth.oauthGithub.connecting')}
          </AppText>

          <View style={styles.fullWidthStack}>
            <Button
              label={t('auth.oauthGithub.retryAction')}
              variant="secondary"
              size="md"
              leftIcon="Refresh"
              fullWidth
              disabled
            />
            <Button
              label={t('auth.verifyEmail.backToLogin')}
              variant="ghost"
              size="md"
              fullWidth
              onPress={onBackToLogin}
            />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

export interface InviteShellScreenProps {
  tokenKey?: string;
  onBack?: () => void;
  onDecline?: () => void;
}

export function InviteShellScreen({
  tokenKey,
  onBack,
  onDecline,
}: InviteShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const hasInviteToken = useConsumedDeepLinkSecret(tokenKey);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('auth.invite.title')}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
      />
      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={[
          styles.subpageContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
        ]}>
        <View
          style={[
            styles.placeholderCard,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <BrandMark size="lg" />
          <Badge
            label={hasInviteToken ? t('common.ok') : t('common.comingSoon')}
            tone={hasInviteToken ? 'success' : 'brand'}
            size="sm"
            dot
          />
          <AppText variant="displayMedium" tone="primary" align="center">
            {t('auth.invite.title')}
          </AppText>
          <AppText variant="bodySmall" tone="muted" align="center">
            {t('auth.invite.subtitle')}
          </AppText>

          <View style={styles.fullWidthStack}>
            <Button
              label={t('auth.invite.acceptAction')}
              variant="primary"
              size="lg"
              leftIcon="Users"
              fullWidth
              disabled
            />
            <Button
              label={t('auth.invite.declineAction')}
              variant="ghost"
              size="md"
              fullWidth
              onPress={onDecline}
            />
          </View>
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
  centeredScreen: {
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  loginScrollContent: {
    gap: SPACING.lg,
  },
  heroContainer: {
    position: 'relative',
    width: '100%',
  },
  heroOverlay: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  heroBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  bodyContainer: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  subpageContent: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  headerBlock: {
    gap: SPACING.xs,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  placeholderCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.md,
    alignItems: 'center',
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotRow: {
    alignItems: 'flex-end',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  footerPromptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs,
    flexWrap: 'wrap',
  },
  preferencesCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  prefRow: {
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  fullWidthStack: {
    width: '100%',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
});
