import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import type { ReactElement } from 'react';

import BiometricLockScreen from '@/app/(auth)/biometric-lock';
import LoginScreen from '@/app/(auth)/login';
import MfaScreen from '@/app/(auth)/mfa';
import RegisterScreen from '@/app/(auth)/register';
import VerifyEmailScreen from '@/app/(auth)/verify-email';
import { BotChallengeModal } from '@/components/auth/bot-challenge-modal';
import { PasswordChecklist } from '@/components/auth/password-checklist';
import { changeAppLanguage } from '@/i18n';
import { authApi } from '@/lib/api-client';
import { authFlowApi } from '@/lib/auth-api';
import { clearDeepLinkSecrets, stashDeepLinkSecret } from '@/lib/deep-links';
import * as env from '@/lib/env';
import { ApiError } from '@/lib/problem-detail';
import { stompClient } from '@/lib/stomp-client';
import { tokenStorage } from '@/lib/token-storage';
import * as urlAllowlist from '@/lib/url-allowlist';
import { useAuthStore } from '@/stores/auth-store';
import { resolveMfaDeadline, usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
let mockParams: Record<string, string | undefined> = {};

jest.mock('expo-router', () => {
  const actual = jest.requireActual('expo-router');
  return {
    ...actual,
    useRouter: () => ({
      push: mockPush,
      replace: mockReplace,
      back: mockBack,
      canGoBack: mockCanGoBack,
    }),
    useLocalSearchParams: () => mockParams,
  };
});

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

async function renderWithProviders(
  ui: ReactElement,
  options: { forcedScheme?: 'dark' | 'light'; queryClient?: QueryClient } = {},
) {
  const client = options.queryClient ?? createTestQueryClient();
  const result = await render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider forcedScheme={options.forcedScheme ?? 'dark'}>
        {ui}
      </DevFlowThemeProvider>
    </QueryClientProvider>,
  );
  return {
    queryClient: client,
    ...result,
  };
}

describe('M-004 Auth Flow', () => {
  const originalTurnstileSiteKey = env.TURNSTILE_SITE_KEY;
  const originalTurnstileBaseUrl = env.TURNSTILE_BASE_URL;
  let activeQueryClient: QueryClient | null = null;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockParams = {};
    mockCanGoBack.mockReturnValue(true);
    clearDeepLinkSecrets();
    usePendingAuthFlowStore.getState().clearAll();
    useWorkspaceStore.getState().reset();
    useSyncStore.getState().reset();
    (SecureStore as unknown as { __clearStore: () => void }).__clearStore();
    useAuthStore.setState({
      status: 'unauthenticated',
      user: null,
      isAuthenticated: false,
      isLocked: false,
      isHydrated: true,
      biometricEnabled: false,
      lastDisplayName: null,
      lastMaskedEmail: null,
      lastAvatarUrl: null,
    });
    Object.defineProperty(env, 'TURNSTILE_SITE_KEY', {
      configurable: true,
      writable: true,
      value: null,
    });
    Object.defineProperty(env, 'TURNSTILE_BASE_URL', {
      configurable: true,
      writable: true,
      value: null,
    });
    await changeAppLanguage('vi');
  });

  afterEach(async () => {
    jest.useRealTimers();
    await cleanup();
    activeQueryClient?.clear();
    activeQueryClient = null;
    clearDeepLinkSecrets();
    jest.restoreAllMocks();
    Object.defineProperty(env, 'TURNSTILE_SITE_KEY', {
      configurable: true,
      writable: true,
      value: originalTurnstileSiteKey,
    });
    Object.defineProperty(env, 'TURNSTILE_BASE_URL', {
      configurable: true,
      writable: true,
      value: originalTurnstileBaseUrl,
    });
  });

  describe('PasswordChecklist', () => {
    it('evaluates all 3 rules live and warns when Vietnamese diacritics exceed 72 UTF-8 bytes', async () => {
      const { rerender } = await renderWithProviders(
        <PasswordChecklist password="abc" testID="pw-check" />,
      );

      expect(screen.getByTestId('pw-check-rule-length').props.accessibilityState).toEqual({
        checked: false,
      });
      expect(screen.getByTestId('pw-check-rule-case').props.accessibilityState).toEqual({
        checked: false,
      });
      expect(screen.getByTestId('pw-check-rule-digit').props.accessibilityState).toEqual({
        checked: false,
      });
      expect(screen.queryByTestId('pw-check-byte-warning')).toBeNull();

      await rerender(
        <QueryClientProvider client={createTestQueryClient()}>
          <DevFlowThemeProvider forcedScheme="dark">
            <PasswordChecklist password="DevFlow123" testID="pw-check" />
          </DevFlowThemeProvider>
        </QueryClientProvider>,
      );

      expect(screen.getByTestId('pw-check-rule-length').props.accessibilityState).toEqual({
        checked: true,
      });
      expect(screen.getByTestId('pw-check-rule-case').props.accessibilityState).toEqual({
        checked: true,
      });
      expect(screen.getByTestId('pw-check-rule-digit').props.accessibilityState).toEqual({
        checked: true,
      });
      expect(screen.queryByTestId('pw-check-byte-warning')).toBeNull();

      // 25 * 'ệ' (75 UTF-8 bytes) + 'Aa1' (3 bytes) = 28 chars, 78 UTF-8 bytes!
      const vietnameseTooLong = `${'ệ'.repeat(25)}Aa1`;
      expect(vietnameseTooLong.length).toBe(28);

      await rerender(
        <QueryClientProvider client={createTestQueryClient()}>
          <DevFlowThemeProvider forcedScheme="dark">
            <PasswordChecklist password={vietnameseTooLong} testID="pw-check" />
          </DevFlowThemeProvider>
        </QueryClientProvider>,
      );

      expect(screen.getByTestId('pw-check-rule-length').props.accessibilityState).toEqual({
        checked: false,
      });
      expect(screen.getByTestId('pw-check-rule-case').props.accessibilityState).toEqual({
        checked: true,
      });
      expect(screen.getByTestId('pw-check-rule-digit').props.accessibilityState).toEqual({
        checked: true,
      });
      expect(screen.getByTestId('pw-check-byte-warning')).toBeOnTheScreen();
      expect(screen.getByText(/78\/72 byte/)).toBeOnTheScreen();
    });
  });

  describe('SCR-02 Login', () => {
    it('shows validation errors for empty, malformed email, and >72 byte password', async () => {
      jest.spyOn(authFlowApi, 'getProviders').mockResolvedValue({ github: { enabled: true } });
      const loginSpy = jest.spyOn(authFlowApi, 'login');

      const { queryClient } = await renderWithProviders(<LoginScreen />);
      activeQueryClient = queryClient;

      await fireEvent.press(screen.getByTestId('login-submit-button'));
      expect(screen.getByTestId('login-error-banner')).toBeOnTheScreen();
      expect(loginSpy).not.toHaveBeenCalled();

      await fireEvent.changeText(screen.getByTestId('login-email-input'), 'not-an-email');
      await fireEvent.changeText(screen.getByTestId('login-password-input'), `${'ệ'.repeat(25)}A1`);
      await fireEvent.press(screen.getByTestId('login-submit-button'));

      expect(screen.getByTestId('login-email-input-helper')).toBeOnTheScreen();
      expect(screen.getByTestId('login-password-input-helper')).toBeOnTheScreen();
      expect(loginSpy).not.toHaveBeenCalled();
    });

    it('renders unverified banner (72:5386) on EMAIL_NOT_VERIFIED and opens MOD-01 prefilled', async () => {
      jest.spyOn(authFlowApi, 'getProviders').mockResolvedValue({ github: { enabled: true } });
      jest.spyOn(authFlowApi, 'login').mockRejectedValue(
        new ApiError('Unverified', 403, { code: 'EMAIL_NOT_VERIFIED', status: 403 }),
      );
      const resendSpy = jest
        .spyOn(authFlowApi, 'resendVerification')
        .mockResolvedValue({ message: 'Sent' });

      const { queryClient } = await renderWithProviders(<LoginScreen />);
      activeQueryClient = queryClient;

      await fireEvent.changeText(screen.getByTestId('login-email-input'), '  Tien@DevFlow.io ');
      await fireEvent.changeText(screen.getByTestId('login-password-input'), 'Password123');
      await fireEvent.press(screen.getByTestId('login-submit-button'));

      await waitFor(() => {
        expect(screen.getByTestId('login-unverified-banner')).toBeOnTheScreen();
      });
      expect(screen.getByText('Email chưa được xác thực')).toBeOnTheScreen();
      expect(screen.queryByTestId('login-divider')).toBeNull();

      await fireEvent.press(screen.getByTestId('login-resend-verification-link'));
      await waitFor(() => {
        expect(screen.getByTestId('resend-verification-sheet')).toBeOnTheScreen();
      });
      expect(screen.getByTestId('resend-verification-sheet-email-input').props.value).toBe(
        '  Tien@DevFlow.io ',
      );

      await fireEvent.press(screen.getByTestId('resend-verification-sheet-submit'));
      await waitFor(() => {
        expect(resendSpy).toHaveBeenCalledWith({ email: 'tien@devflow.io' });
      });
      expect(screen.getByText(/Gửi lại sau \d+ giây/)).toBeOnTheScreen();
    });

    it('hides GitHub button when providers.github.enabled is false', async () => {
      jest.spyOn(authFlowApi, 'getProviders').mockResolvedValue({ github: { enabled: false } });

      const { queryClient } = await renderWithProviders(<LoginScreen />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.queryByTestId('login-github-button')).toBeNull();
      });
      expect(screen.queryByTestId('login-divider')).toBeNull();
    });

    it('opens MOD-03 rate limit modal with retryAfterSeconds on HTTP 429', async () => {
      jest.spyOn(authFlowApi, 'getProviders').mockResolvedValue({ github: { enabled: true } });
      jest.spyOn(authFlowApi, 'login').mockRejectedValue(
        new ApiError('Rate limited', 429, {
          code: 'RATE_LIMIT_EXCEEDED',
          status: 429,
          retryAfterSeconds: 42,
        }),
      );

      const { queryClient } = await renderWithProviders(<LoginScreen />);
      activeQueryClient = queryClient;

      await fireEvent.changeText(screen.getByTestId('login-email-input'), 'dev@devflow.io');
      await fireEvent.changeText(screen.getByTestId('login-password-input'), 'Password123');
      await fireEvent.press(screen.getByTestId('login-submit-button'));

      await waitFor(() => {
        expect(screen.getByTestId('auth-alert-modal-rate-limit')).toBeOnTheScreen();
      });
      expect(screen.getByText('Thử lại (42 giây)')).toBeOnTheScreen();
    });

    it('redirects to postLoginRedirect after successful login and smoke-renders in Dark and Daylight themes', async () => {
      jest.spyOn(authFlowApi, 'getProviders').mockResolvedValue({ github: { enabled: true } });
      jest.spyOn(authFlowApi, 'login').mockResolvedValue({
        accessToken: 'acc-1',
        refreshToken: 'ref-1',
        tokenType: 'Bearer',
        expiresIn: 900,
        user: { id: 'u1', email: 'dev@devflow.io', fullName: 'Dev User', avatarUrl: null },
      });
      usePendingAuthFlowStore.getState().setPostLoginRedirect('/(auth)/invite');

      const { queryClient, unmount } = await renderWithProviders(<LoginScreen />, {
        forcedScheme: 'light',
      });
      activeQueryClient = queryClient;

      expect(screen.getByTestId('login-dawn-hero')).toBeOnTheScreen();
      expect(screen.getAllByText('Đăng nhập', { exact: true }).length).toBeGreaterThanOrEqual(2);

      await fireEvent.changeText(screen.getByTestId('login-email-input'), 'dev@devflow.io');
      await fireEvent.changeText(screen.getByTestId('login-password-input'), 'Password123');
      await fireEvent.press(screen.getByTestId('login-submit-button'));

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/(auth)/invite');
      });
      expect(usePendingAuthFlowStore.getState().postLoginRedirect).toBeNull();
      await unmount();

      const darkRender = await renderWithProviders(<LoginScreen />, { forcedScheme: 'dark' });
      activeQueryClient = darkRender.queryClient;
      expect(screen.getByTestId('login-dawn-hero')).toBeOnTheScreen();
      expect(screen.getByTestId('login-submit-button')).toBeOnTheScreen();
    });
  });

  describe('Login Turnstile and MFA', () => {
    const SESSION = {
      accessToken: 'acc-mfa',
      refreshToken: 'ref-mfa',
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { id: 'u1', email: 'dev@devflow.io', fullName: 'Dev User', avatarUrl: null },
    };

    function setTurnstileSiteKey(value: string | null) {
      Object.defineProperty(env, 'TURNSTILE_SITE_KEY', {
        value,
        configurable: true,
        writable: true,
      });
    }

    async function verifyTurnstile(token: string) {
      await fireEvent.press(screen.getByTestId('login-bot-challenge-trigger'));
      await fireEvent(screen.getByTestId('bot-challenge-webview'), 'message', {
        nativeEvent: {
          url: env.TURNSTILE_BASE_URL ?? '',
          data: JSON.stringify({ type: 'verified', token }),
        },
      });
      await fireEvent.press(screen.getByTestId('bot-challenge-continue'));
    }

    async function submitLogin() {
      await fireEvent.changeText(screen.getByTestId('login-email-input'), 'dev@devflow.io');
      await fireEvent.changeText(screen.getByTestId('login-password-input'), 'Password123');
      await fireEvent.press(screen.getByTestId('login-submit-button'));
    }

    function startMfa(expiresInMs = 5 * 60_000) {
      usePendingAuthFlowStore
        .getState()
        .setPendingMfa({ challenge: 'challenge-1', expiresAtMs: Date.now() + expiresInMs });
    }

    beforeEach(() => {
      jest.spyOn(authFlowApi, 'getProviders').mockResolvedValue({ github: { enabled: true } });
    });

    it('never sends the login request before Turnstile is verified', async () => {
      setTurnstileSiteKey('site-key');
      const loginSpy = jest.spyOn(authFlowApi, 'login');

      const { queryClient } = await renderWithProviders(<LoginScreen />);
      activeQueryClient = queryClient;
      await submitLogin();

      expect(loginSpy).not.toHaveBeenCalled();
      expect(screen.getByTestId('login-error-banner')).toBeOnTheScreen();
    });

    it('sends the Turnstile token and requires a new one after a failed attempt', async () => {
      setTurnstileSiteKey('site-key');
      Object.defineProperty(env, 'TURNSTILE_BASE_URL', {
        value: 'https://devflow.example',
        configurable: true,
        writable: true,
      });
      const loginSpy = jest
        .spyOn(authFlowApi, 'login')
        .mockRejectedValue(
          new ApiError('Bad', 401, { code: 'INVALID_CREDENTIALS', status: 401 }),
        );

      const { queryClient } = await renderWithProviders(<LoginScreen />);
      activeQueryClient = queryClient;
      await verifyTurnstile('token-1');
      await submitLogin();

      await waitFor(() => expect(loginSpy).toHaveBeenCalledTimes(1));
      expect(loginSpy).toHaveBeenCalledWith({
        email: 'dev@devflow.io',
        password: 'Password123',
        turnstileToken: 'token-1',
      });

      await fireEvent.press(screen.getByTestId('login-submit-button'));
      expect(loginSpy).toHaveBeenCalledTimes(1);
    });

    it('keeps the MFA challenge in RAM only and opens the MFA screen on HTTP 202', async () => {
      setTurnstileSiteKey(null);
      jest.spyOn(authFlowApi, 'login').mockResolvedValue({
        code: 'MFA_REQUIRED',
        challenge: 'challenge-1',
        expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      });

      const { queryClient } = await renderWithProviders(<LoginScreen />);
      activeQueryClient = queryClient;
      (SecureStore.setItemAsync as jest.Mock).mockClear();
      await submitLogin();

      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(auth)/mfa'));
      expect(usePendingAuthFlowStore.getState().pendingMfa?.challenge).toBe('challenge-1');
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
    });

    it('signs in with a TOTP code and honours the pending redirect', async () => {
      startMfa();
      usePendingAuthFlowStore.getState().setPostLoginRedirect('/tasks/t-1');
      const verifySpy = jest.spyOn(authFlowApi, 'verifyMfaChallenge').mockResolvedValue(SESSION);

      const { queryClient } = await renderWithProviders(<MfaScreen />);
      activeQueryClient = queryClient;

      await fireEvent.changeText(screen.getByTestId('mfa-code-input'), '12345');
      await fireEvent.press(screen.getByTestId('mfa-submit-button'));
      expect(verifySpy).not.toHaveBeenCalled();

      await fireEvent.changeText(screen.getByTestId('mfa-code-input'), '123 456');
      await fireEvent.press(screen.getByTestId('mfa-submit-button'));

      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/tasks/t-1'));
      expect(verifySpy).toHaveBeenCalledWith({
        challenge: 'challenge-1',
        factor: 'TOTP',
        code: '123456',
      });
      expect(await tokenStorage.getTokens()).toEqual({
        accessToken: 'acc-mfa',
        refreshToken: 'ref-mfa',
      });
      expect(usePendingAuthFlowStore.getState().pendingMfa).toBeNull();
    });

    it('sends a recovery code unchanged and lets the user retry a wrong code', async () => {
      startMfa();
      const recoveryCode = 'AbCdEfGhIjKlMnOpQrSt-_';
      const verifySpy = jest
        .spyOn(authFlowApi, 'verifyMfaChallenge')
        .mockRejectedValue(new ApiError('Bad', 401, { code: 'INVALID_MFA_CODE', status: 401 }));

      const { queryClient } = await renderWithProviders(<MfaScreen />);
      activeQueryClient = queryClient;

      await fireEvent.press(screen.getByTestId('mfa-toggle-factor'));
      await fireEvent.changeText(screen.getByTestId('mfa-code-input'), ` ${recoveryCode} `);
      await fireEvent.press(screen.getByTestId('mfa-submit-button'));

      await waitFor(() => {
        expect(screen.getByTestId('mfa-code-input-helper')).toBeOnTheScreen();
      });
      expect(verifySpy).toHaveBeenCalledWith({
        challenge: 'challenge-1',
        factor: 'RECOVERY_CODE',
        code: recoveryCode,
      });
      expect(screen.queryByTestId('mfa-expired-view')).toBeNull();
    });

    it('returns to login when the challenge is rejected, expired or missing', async () => {
      startMfa();
      jest
        .spyOn(authFlowApi, 'verifyMfaChallenge')
        .mockRejectedValue(
          new ApiError('Expired', 401, { code: 'MFA_CHALLENGE_INVALID', status: 401 }),
        );

      const rejected = await renderWithProviders(<MfaScreen />);
      await fireEvent.changeText(screen.getByTestId('mfa-code-input'), '123456');
      await fireEvent.press(screen.getByTestId('mfa-submit-button'));
      await waitFor(() => expect(screen.getByTestId('mfa-expired-view')).toBeOnTheScreen());
      await fireEvent.press(screen.getByTestId('mfa-expired-login-button'));
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
      await rejected.unmount();

      startMfa(-1);
      const expired = await renderWithProviders(<MfaScreen />);
      expect(screen.getByTestId('mfa-expired-view')).toBeOnTheScreen();
      await expired.unmount();

      mockReplace.mockClear();
      usePendingAuthFlowStore.getState().setPendingMfa(null);
      const missing = await renderWithProviders(<MfaScreen />);
      activeQueryClient = missing.queryClient;
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
    });

    it('does not lock the user out when the device clock is wrong', () => {
      const now = Date.parse('2026-12-25T10:00:00Z');
      expect(resolveMfaDeadline('2026-12-25T10:03:00Z', now)).toBe(now + 180_000);
      expect(resolveMfaDeadline('2026-12-25T09:00:00Z', now)).toBe(now + 300_000);
      expect(resolveMfaDeadline('2026-12-25T12:00:00Z', now)).toBe(now + 300_000);
    });
  });

  describe('SCR-03 Register & MOD-02 BotChallengeModal', () => {
    it('shows duplicate email banner (52:2227) and navigates to login carrying email', async () => {
      jest.spyOn(authFlowApi, 'register').mockRejectedValue(
        new ApiError('Exists', 409, { code: 'EMAIL_ALREADY_EXISTS', status: 409 }),
      );

      const { queryClient } = await renderWithProviders(<RegisterScreen />);
      activeQueryClient = queryClient;

      expect(screen.queryByTestId('register-confirm-password-input')).toBeNull();

      await fireEvent.changeText(screen.getByTestId('register-fullname-input'), 'Minh Anh');
      await fireEvent.changeText(screen.getByTestId('register-email-input'), 'minh@devflow.io');
      await fireEvent.changeText(screen.getByTestId('register-password-input'), 'DevFlow123');
      await fireEvent.press(screen.getByTestId('register-submit-button'));

      await waitFor(() => {
        expect(screen.getByTestId('register-duplicate-banner')).toBeOnTheScreen();
      });

      await fireEvent.press(screen.getByTestId('register-duplicate-login-link'));
      expect(usePendingAuthFlowStore.getState().peekPendingInviteToken()).toBeNull();
      expect(usePendingAuthFlowStore.getState().consumePrefillEmail()).toBe('minh@devflow.io');
      expect(mockPush).toHaveBeenCalledWith('/(auth)/login');
    });

    it('blocks submit without turnstileToken when site key is configured', async () => {
      Object.defineProperty(env, 'TURNSTILE_SITE_KEY', {
        configurable: true,
        writable: true,
        value: '0x4AAAAAAATestSiteKey',
      });
      const registerSpy = jest.spyOn(authFlowApi, 'register');

      const { queryClient } = await renderWithProviders(<RegisterScreen />);
      activeQueryClient = queryClient;

      await fireEvent.changeText(screen.getByTestId('register-fullname-input'), 'Lan');
      await fireEvent.changeText(screen.getByTestId('register-email-input'), 'lan@devflow.io');
      await fireEvent.changeText(screen.getByTestId('register-password-input'), 'DevFlow123');
      await fireEvent.press(screen.getByTestId('register-submit-button'));

      expect(registerSpy).not.toHaveBeenCalled();
      expect(screen.getByTestId('register-error-banner')).toBeOnTheScreen();
      await waitFor(() => {
        expect(screen.getByTestId('bot-challenge-modal')).toBeOnTheScreen();
      });
    });

    it('does not auto-login on 201 Created and routes to verify-email with prefillEmail', async () => {
      const saveTokensSpy = jest.spyOn(tokenStorage, 'saveTokens');
      jest.spyOn(authFlowApi, 'register').mockResolvedValue({
        email: 'new@devflow.io',
        status: 'PENDING_VERIFICATION',
        message: 'Check inbox',
      });

      const { queryClient } = await renderWithProviders(<RegisterScreen />);
      activeQueryClient = queryClient;

      await fireEvent.changeText(screen.getByTestId('register-fullname-input'), 'New User');
      await fireEvent.changeText(screen.getByTestId('register-email-input'), 'New@DevFlow.io');
      await fireEvent.changeText(screen.getByTestId('register-password-input'), 'DevFlow123');
      await fireEvent.press(screen.getByTestId('register-submit-button'));

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/(auth)/verify-email');
      });
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
      expect(saveTokensSpy).not.toHaveBeenCalled();
      expect(usePendingAuthFlowStore.getState().consumePrefillEmail()).toBe('new@devflow.io');
    });

    it('validates Turnstile WebView origin & JSON messages and avoids fake tokens when unconfigured', async () => {
      const onVerified = jest.fn();
      const onClose = jest.fn();

      const unconfigured = await renderWithProviders(
        <BotChallengeModal visible onVerified={onVerified} onClose={onClose} />,
      );
      activeQueryClient = unconfigured.queryClient;
      expect(screen.getByTestId('bot-challenge-unconfigured')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('bot-challenge-close'));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onVerified).not.toHaveBeenCalled();
      await unconfigured.unmount();

      Object.defineProperty(env, 'TURNSTILE_SITE_KEY', {
        configurable: true,
        writable: true,
        value: '0x4AAAAAAATestSiteKey',
      });
      const configured = await renderWithProviders(
        <BotChallengeModal visible onVerified={onVerified} onClose={onClose} />,
      );
      activeQueryClient = configured.queryClient;

      const webView = screen.getByTestId('bot-challenge-webview');
      expect(
        webView.props.onShouldStartLoadWithRequest({ url: 'https://evil.example.com' }),
      ).toBe(false);
      expect(
        webView.props.onShouldStartLoadWithRequest({ url: 'https://challenges.cloudflare.com/cdn-cgi' }),
      ).toBe(true);

      // Invalid messages ignored
      await fireEvent(webView, 'message', { nativeEvent: { data: 'not-json' } });
      await fireEvent(webView, 'message', {
        nativeEvent: { data: JSON.stringify({ type: 'verified', token: '' }) },
      });
      expect(screen.queryByTestId('bot-challenge-verified')).toBeNull();

      // Valid token unlocks Continue CTA
      await fireEvent(webView, 'message', {
        nativeEvent: { data: JSON.stringify({ type: 'verified', token: 'turnstile-ok-token' }) },
      });
      await waitFor(() => {
        expect(screen.getByTestId('bot-challenge-verified')).toBeOnTheScreen();
      });
      await fireEvent.press(screen.getByTestId('bot-challenge-continue'));
      expect(onVerified).toHaveBeenCalledWith('turnstile-ok-token');
    });
  });

  describe('SCR-04 Verify Email', () => {
    it('renders inbox sent state with prefillEmail, opens mail app, and opens MOD-01', async () => {
      usePendingAuthFlowStore.getState().setPrefillEmail('alice@devflow.io');
      const openMailSpy = jest.spyOn(urlAllowlist, 'openMailApp').mockResolvedValue(true);

      const { queryClient } = await renderWithProviders(<VerifyEmailScreen />);
      activeQueryClient = queryClient;

      expect(screen.getByTestId('verify-email-inbox')).toBeOnTheScreen();
      expect(screen.getByText('Đã gửi liên kết tới alice@devflow.io')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('verify-email-open-mail'));
      await waitFor(() => {
        expect(openMailSpy).toHaveBeenCalled();
      });

      await fireEvent.press(screen.getByTestId('verify-email-resend-button'));
      await waitFor(() => {
        expect(screen.getByTestId('resend-verification-sheet')).toBeOnTheScreen();
      });
    });

    it('activates via password form -> checking (52:518) -> verified (52:562)', async () => {
      const tokenKey = stashDeepLinkSecret('verify-tok-123', 'verify-email');
      mockParams = { tokenKey };

      let resolveVerify: (value: { message: string }) => void = () => {};
      const verifySpy = jest.spyOn(authFlowApi, 'verifyEmail').mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveVerify = resolve;
          }),
      );

      const { queryClient } = await renderWithProviders(<VerifyEmailScreen />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('verify-email-activate')).toBeOnTheScreen();
      });

      await fireEvent.changeText(screen.getByTestId('verify-new-password-input'), 'DevFlow123');
      await fireEvent.changeText(screen.getByTestId('verify-confirm-password-input'), 'DevFlow123');
      await fireEvent.press(screen.getByTestId('verify-activate-submit'));

      await waitFor(() => {
        expect(screen.getByTestId('verify-email-checking')).toBeOnTheScreen();
      });
      expect(verifySpy).toHaveBeenCalledWith({
        token: 'verify-tok-123',
        newPassword: 'DevFlow123',
      });

      await act(async () => {
        resolveVerify({ message: 'Verified' });
      });

      await waitFor(() => {
        expect(screen.getByTestId('verify-email-verified')).toBeOnTheScreen();
      });

      await fireEvent.press(screen.getByTestId('verify-email-signin-button'));
      expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
    });

    it('transitions to expired state (52:606) on 410 and opens MOD-01', async () => {
      const tokenKey = stashDeepLinkSecret('expired-tok', 'verify-email');
      mockParams = { tokenKey };
      jest.spyOn(authFlowApi, 'verifyEmail').mockRejectedValue(
        new ApiError('Expired', 410, { code: 'VERIFICATION_TOKEN_EXPIRED', status: 410 }),
      );

      const { queryClient } = await renderWithProviders(<VerifyEmailScreen />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('verify-email-activate')).toBeOnTheScreen();
      });

      await fireEvent.changeText(screen.getByTestId('verify-new-password-input'), 'DevFlow123');
      await fireEvent.changeText(screen.getByTestId('verify-confirm-password-input'), 'DevFlow123');
      await fireEvent.press(screen.getByTestId('verify-activate-submit'));

      await waitFor(() => {
        expect(screen.getByTestId('verify-email-expired')).toBeOnTheScreen();
      });

      await fireEvent.press(screen.getByTestId('verify-email-resend-button'));
      await waitFor(() => {
        expect(screen.getByTestId('resend-verification-sheet')).toBeOnTheScreen();
      });
    });
  });

  describe('SCR-01 Biometric Lock', () => {
    it('shows checking state during biometric unlock and navigates to inbox on success', async () => {
      useAuthStore.setState({
        status: 'locked',
        isLocked: true,
        isAuthenticated: false,
        biometricEnabled: true,
        lastDisplayName: 'Tien Lam',
        lastMaskedEmail: 't•••@devflow.io',
        lastAvatarUrl: null,
      });
      await tokenStorage.saveTokens('acc-saved', 'ref-saved');

      (LocalAuthentication.supportedAuthenticationTypesAsync as jest.Mock).mockResolvedValue([
        LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION,
      ]);
      (LocalAuthentication.hasHardwareAsync as jest.Mock).mockResolvedValue(true);
      (LocalAuthentication.isEnrolledAsync as jest.Mock).mockResolvedValue(true);
      (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValue({ success: true });

      let resolveMe: (user: {
        id: string;
        email: string;
        fullName: string;
        avatarUrl: string | null;
      }) => void = () => {};
      jest.spyOn(authApi, 'getCurrentUser').mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveMe = resolve;
          }),
      );

      const { queryClient } = await renderWithProviders(<BiometricLockScreen />);
      activeQueryClient = queryClient;

      expect(screen.getByText('Tien Lam')).toBeOnTheScreen();
      expect(screen.getByText('t•••@devflow.io')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('biometric-unlock-button'));
      await waitFor(() => {
        expect(screen.getByTestId('biometric-checking-session')).toBeOnTheScreen();
      });

      await act(async () => {
        resolveMe({
          id: 'u-1',
          email: 'tien@devflow.io',
          fullName: 'Tien Lam',
          avatarUrl: null,
        });
      });

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)/inbox');
      });
    });

    it('shows cancel fallback message when biometric prompt is cancelled', async () => {
      useAuthStore.setState({
        status: 'locked',
        isLocked: true,
        isAuthenticated: false,
        biometricEnabled: true,
        lastDisplayName: 'Tien Lam',
        lastMaskedEmail: 't•••@devflow.io',
      });
      (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValue({
        success: false,
        error: 'user_cancel',
      });

      const { queryClient } = await renderWithProviders(<BiometricLockScreen />);
      activeQueryClient = queryClient;

      await fireEvent.press(screen.getByTestId('biometric-unlock-button'));

      await waitFor(() => {
        expect(screen.getByTestId('biometric-error-banner')).toBeOnTheScreen();
      });
      expect(screen.getByText('Đã huỷ xác thực sinh trắc học.')).toBeOnTheScreen();
      expect(mockReplace).not.toHaveBeenCalled();
    });

    it('clears SecureStore, stores, and STOMP when switching to password login', async () => {
      useAuthStore.setState({
        status: 'locked',
        isLocked: true,
        isAuthenticated: false,
        biometricEnabled: true,
        lastDisplayName: 'Tien Lam',
        lastMaskedEmail: 't•••@devflow.io',
      });
      await tokenStorage.saveTokens('acc-saved', 'ref-saved');
      const clearTokensSpy = jest.spyOn(tokenStorage, 'clearTokens');
      const logoutSpy = jest.spyOn(authFlowApi, 'logout').mockResolvedValue(undefined);
      const stompSpy = jest.spyOn(stompClient, 'disconnectAndClear').mockResolvedValue(undefined);

      const { queryClient } = await renderWithProviders(<BiometricLockScreen />);
      activeQueryClient = queryClient;

      await fireEvent.press(screen.getByTestId('biometric-use-password'));

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
      });
      expect(logoutSpy).toHaveBeenCalledWith('ref-saved', { timeoutMs: 2500 });
      expect(clearTokensSpy).toHaveBeenCalled();
      expect(stompSpy).toHaveBeenCalled();
      expect(useAuthStore.getState().status).toBe('unauthenticated');
      expect(useAuthStore.getState().lastDisplayName).toBeNull();
    });
  });
});
