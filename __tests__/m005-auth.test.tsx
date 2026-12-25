import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import { AuthAlertModal } from '@/components/auth/auth-alert-modal';
import ForgotPasswordRoute from '@/app/(auth)/forgot-password';
import InviteRoute from '@/app/(auth)/invite';
import OAuthGithubRoute from '@/app/(auth)/oauth/github';
import ResetPasswordRoute from '@/app/(auth)/reset-password';
import { changeAppLanguage } from '@/i18n';
import { authFlowApi } from '@/lib/auth-api';
import {
  clearDeepLinkSecrets,
  stashDeepLinkSecret,
} from '@/lib/deep-links';
import { generatePkceChallenge, verifyOAuthState } from '@/lib/pkce';
import { ApiError } from '@/lib/problem-detail';
import { queryClient as appQueryClient } from '@/lib/query-client';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';

const mockRouter = {
  push: jest.fn(),
  replace: jest.fn(),
  back: jest.fn(),
  canGoBack: jest.fn(() => false),
};

let mockSearchParams: Record<string, string | undefined> = {};

jest.mock('expo-router', () => {
  const baseFonts = {
    regular: { fontFamily: 'System', fontWeight: '400' as const },
    medium: { fontFamily: 'System', fontWeight: '500' as const },
    bold: { fontFamily: 'System', fontWeight: '700' as const },
    heavy: { fontFamily: 'System', fontWeight: '900' as const },
  };
  return {
    DarkTheme: {
      dark: true,
      colors: {
        primary: '#FFD369',
        background: '#161A20',
        card: '#222831',
        text: '#F8F9FA',
        border: '#AEBDCB22',
        notification: '#FF938D',
      },
      fonts: baseFonts,
    },
    DefaultTheme: {
      dark: false,
      colors: {
        primary: '#775200',
        background: '#F6F7F8',
        card: '#FFFFFF',
        text: '#222831',
        border: '#22283126',
        notification: '#A62426',
      },
      fonts: baseFonts,
    },
    ThemeProvider: ({ children }: { children?: ReactNode }) => children,
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockSearchParams,
  };
});

const mockOpenAuthSessionAsync = jest.fn();

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: (...args: unknown[]) => mockOpenAuthSessionAsync(...args),
}));

jest.mock('@/lib/auth-api', () => ({
  authFlowApi: {
    getProviders: jest.fn(),
    getMe: jest.fn(),
    login: jest.fn(),
    verifyMfaChallenge: jest.fn(),
    register: jest.fn(),
    verifyEmail: jest.fn(),
    resendVerification: jest.fn(),
    forgotPassword: jest.fn(),
    resetPassword: jest.fn(),
    logout: jest.fn(async () => undefined),
    mobileOAuthAuthorize: jest.fn(),
    mobileOAuthExchange: jest.fn(),
    getInvitationPreview: jest.fn(),
    acceptInvitation: jest.fn(),
  },
}));

const mockedAuthApi = authFlowApi as jest.Mocked<typeof authFlowApi>;

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

async function renderWithProviders(
  ui: ReactElement,
  options: { forcedScheme?: 'dark' | 'light'; queryClient?: QueryClient } = {},
) {
  const client = options.queryClient ?? createTestQueryClient();
  const utils = await render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider forcedScheme={options.forcedScheme ?? 'dark'}>
        {ui}
      </DevFlowThemeProvider>
    </QueryClientProvider>,
  );
  return { ...utils, queryClient: client };
}

const SAMPLE_SESSION = {
  accessToken: 'access-123',
  refreshToken: 'refresh-456',
  tokenType: 'Bearer',
  expiresIn: 3600,
  user: {
    id: 'user-1',
    email: 'xuan@devflow.vn',
    fullName: 'Xuan Le',
    avatarUrl: null,
  },
};

const SAMPLE_WORKSPACE = {
  id: 'ws-core',
  name: 'DevFlow Core',
  slug: 'devflow-core',
  role: 'ADMIN',
  createdAt: '2026-12-01T00:00:00Z',
  defaultBoardId: 'board-1',
};

describe('M-005 Auth Recovery, GitHub PKCE, Invitations & MOD-03', () => {
  let activeQueryClient: QueryClient | null = null;

  beforeEach(async () => {
    jest.clearAllMocks();
    mockSearchParams = {};
    mockRouter.canGoBack.mockReturnValue(false);
    clearDeepLinkSecrets();
    usePendingAuthFlowStore.getState().clearAll();
    useWorkspaceStore.getState().reset();
    useSyncStore.getState().reset();
    useAuthStore.setState({
      status: 'unauthenticated',
      user: null,
      isAuthenticated: false,
      isLocked: false,
      isHydrated: true,
      biometricEnabled: false,
      lastMaskedEmail: null,
      lastDisplayName: null,
      lastAvatarUrl: null,
    });
    await changeAppLanguage('vi');
  });

  afterEach(async () => {
    await cleanup();
    activeQueryClient?.clear();
    activeQueryClient = null;
    jest.useRealTimers();
    jest.restoreAllMocks();
    clearDeepLinkSecrets();
    usePendingAuthFlowStore.getState().clearAll();
  });

  describe('pkce.ts', () => {
    it('generates RFC 7636 S256 challenge matching node crypto SHA-256 base64url', async () => {
      const challenge = await generatePkceChallenge();

      expect(challenge.codeChallengeMethod).toBe('S256');
      expect(challenge.codeVerifier.length).toBeGreaterThanOrEqual(43);
      expect(challenge.codeVerifier.length).toBeLessThanOrEqual(128);
      expect(challenge.codeVerifier).toMatch(/^[A-Za-z0-9\-._~]+$/);
      expect(challenge.state.length).toBeGreaterThanOrEqual(16);
      expect(challenge.state.length).toBeLessThanOrEqual(128);
      expect(challenge.state).toMatch(/^[A-Za-z0-9._~-]+$/);

      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodeCrypto = require('node:crypto') as {
        createHash: (algorithm: string) => {
          update: (data: string, encoding: string) => {
            digest: (encoding: string) => string;
          };
        };
      };
      const expectedChallenge = nodeCrypto
        .createHash('sha256')
        .update(challenge.codeVerifier, 'utf8')
        .digest('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/g, '');

      expect(challenge.codeChallenge).toBe(expectedChallenge);
      expect(challenge.codeChallenge).toHaveLength(43);
    });

    it('verifies OAuth state strictly and rejects mismatches or empty values', () => {
      expect(verifyOAuthState('state_abc_123456', 'state_abc_123456')).toBe(true);
      expect(verifyOAuthState('state_abc_123456', 'state_abc_123457')).toBe(false);
      expect(verifyOAuthState('short', 'longer_value')).toBe(false);
      expect(verifyOAuthState('', '')).toBe(false);
      expect(verifyOAuthState(null, 'state_abc')).toBe(false);
      expect(verifyOAuthState('state_abc', undefined)).toBe(false);
    });
  });

  describe('MOD-03 AuthAlertModal', () => {
    it('counts down retryAfterSeconds, disables retry until 0, and enables retry cleanly', async () => {
      jest.useFakeTimers();
      const onRetry = jest.fn();
      const onClose = jest.fn();

      const { queryClient } = await renderWithProviders(
        <AuthAlertModal
          visible
          mode="rate_limit"
          retryAfterSeconds={3}
          onRetry={onRetry}
          onClose={onClose}
        />,
      );
      activeQueryClient = queryClient;

      expect(screen.getByText('Vui lòng đợi một chút')).toBeOnTheScreen();
      expect(screen.getByText('Bạn đã thử quá nhiều lần.')).toBeOnTheScreen();
      expect(screen.getByTestId('auth-alert-modal-retry').props.accessibilityState.disabled).toBe(
        true,
      );
      expect(screen.getByText('Thử lại (3 giây)')).toBeOnTheScreen();

      await act(async () => {
        jest.advanceTimersByTime(3_000);
      });

      const retryBtn = screen.getByTestId('auth-alert-modal-retry');
      expect(retryBtn.props.accessibilityState.disabled).toBe(false);
      await fireEvent.press(retryBtn);
      expect(onRetry).toHaveBeenCalledTimes(1);
    });

    it('renders github_link_required mode and invokes onPrimaryAction', async () => {
      const onPrimaryAction = jest.fn();
      const onClose = jest.fn();

      const { queryClient } = await renderWithProviders(
        <AuthAlertModal
          visible
          mode="github_link_required"
          onPrimaryAction={onPrimaryAction}
          onClose={onClose}
        />,
        { forcedScheme: 'light' },
      );
      activeQueryClient = queryClient;

      expect(screen.getByText('Cần liên kết GitHub')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('auth-alert-modal-primary'));
      expect(onPrimaryAction).toHaveBeenCalledTimes(1);
    });
  });

  describe('SCR-05 Forgot Password', () => {
    it('shows non-enumerating 202 confirmation card with live 58s resend cooldown', async () => {
      jest.useFakeTimers();
      mockedAuthApi.forgotPassword.mockResolvedValue({ message: 'Accepted' });

      const { queryClient } = await renderWithProviders(<ForgotPasswordRoute />);
      activeQueryClient = queryClient;

      await fireEvent.changeText(
        screen.getByTestId('forgot-password-email-input'),
        '  Tien@DevFlow.io  ',
      );
      await fireEvent.press(screen.getByTestId('forgot-password-submit-button'));

      await waitFor(() => {
        expect(mockedAuthApi.forgotPassword).toHaveBeenCalledWith({
          email: 'tien@devflow.io',
        });
      });

      expect(screen.getByTestId('forgot-password-success-card')).toBeOnTheScreen();
      expect(screen.getByText('Đã nhận yêu cầu')).toBeOnTheScreen();
      expect(screen.getByText(/30 phút/)).toBeOnTheScreen();
      expect(
        screen.getByTestId('forgot-password-submit-button').props.accessibilityState.disabled,
      ).toBe(true);
      expect(screen.getByText('Gửi lại sau 58 giây.')).toBeOnTheScreen();

      await act(async () => {
        jest.advanceTimersByTime(58_000);
      });

      expect(
        screen.getByTestId('forgot-password-submit-button').props.accessibilityState.disabled,
      ).toBe(false);
    });

    it('opens MOD-03 rate limit modal on 429 RATE_LIMIT_EXCEEDED with retryAfterSeconds', async () => {
      jest.useFakeTimers();
      mockedAuthApi.forgotPassword.mockRejectedValue(
        new ApiError('Rate limited', 429, {
          status: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfterSeconds: 45,
        }),
      );

      const { queryClient } = await renderWithProviders(<ForgotPasswordRoute />, {
        forcedScheme: 'light',
      });
      activeQueryClient = queryClient;

      await fireEvent.changeText(
        screen.getByTestId('forgot-password-email-input'),
        'tien@devflow.io',
      );
      await fireEvent.press(screen.getByTestId('forgot-password-submit-button'));

      await waitFor(() => {
        expect(screen.getByTestId('auth-alert-modal-rate-limit')).toBeOnTheScreen();
      });
      expect(screen.getByText('Thử lại (45 giây)')).toBeOnTheScreen();
    });
  });

  describe('SCR-06 Reset Password', () => {
    it('hides form and renders 52:650 invalid view when token is missing', async () => {
      mockSearchParams = {};

      const { queryClient } = await renderWithProviders(<ResetPasswordRoute />);
      activeQueryClient = queryClient;

      expect(screen.getByTestId('reset-password-invalid-view')).toBeOnTheScreen();
      expect(screen.queryByTestId('reset-password-form-view')).toBeNull();
      expect(screen.getByText('Liên kết đã hết hạn hoặc không hợp lệ')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('reset-password-request-new-link'));
      expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/forgot-password');
    });

    it('shows inline error on password confirmation mismatch without calling backend', async () => {
      const tokenKey = stashDeepLinkSecret('reset-secret-1', 'reset-password');
      mockSearchParams = { tokenKey };

      const { queryClient } = await renderWithProviders(<ResetPasswordRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('reset-password-form-view')).toBeOnTheScreen();
      });

      await fireEvent.changeText(
        screen.getByTestId('reset-password-new-input'),
        'StrongPass1',
      );
      await fireEvent.changeText(
        screen.getByTestId('reset-password-confirm-input'),
        'DifferentPass2',
      );

      expect(screen.getByText('Mật khẩu xác nhận không khớp.')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('reset-password-submit-button'));
      expect(mockedAuthApi.resetPassword).not.toHaveBeenCalled();
    });

    it('switches to 52:650 when backend returns 410 RESET_TOKEN_EXPIRED', async () => {
      const tokenKey = stashDeepLinkSecret('reset-expired', 'reset-password');
      mockSearchParams = { tokenKey };
      mockedAuthApi.resetPassword.mockRejectedValue(
        new ApiError('Expired', 410, {
          status: 410,
          code: 'RESET_TOKEN_EXPIRED',
        }),
      );

      const { queryClient } = await renderWithProviders(<ResetPasswordRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('reset-password-form-view')).toBeOnTheScreen();
      });

      await fireEvent.changeText(
        screen.getByTestId('reset-password-new-input'),
        'StrongPass1',
      );
      await fireEvent.changeText(
        screen.getByTestId('reset-password-confirm-input'),
        'StrongPass1',
      );
      await fireEvent.press(screen.getByTestId('reset-password-submit-button'));

      await waitFor(() => {
        expect(screen.getByTestId('reset-password-invalid-view')).toBeOnTheScreen();
      });
      expect(screen.queryByTestId('reset-password-form-view')).toBeNull();
    });

    it('resets password, clears old session without backend logout, and routes to login', async () => {
      const tokenKey = stashDeepLinkSecret('reset-valid-tok', 'reset-password');
      mockSearchParams = { tokenKey };
      const signOutSpy = jest
        .spyOn(useAuthStore.getState(), 'signOut')
        .mockResolvedValue(undefined);
      mockedAuthApi.resetPassword.mockResolvedValue({ message: 'Reset ok' });

      const { queryClient } = await renderWithProviders(<ResetPasswordRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('reset-password-form-view')).toBeOnTheScreen();
      });

      await fireEvent.changeText(
        screen.getByTestId('reset-password-new-input'),
        'StrongPass1',
      );
      await fireEvent.changeText(
        screen.getByTestId('reset-password-confirm-input'),
        'StrongPass1',
      );
      await fireEvent.press(screen.getByTestId('reset-password-submit-button'));

      await waitFor(() => {
        expect(mockedAuthApi.resetPassword).toHaveBeenCalledWith({
          token: 'reset-valid-tok',
          newPassword: 'StrongPass1',
        });
        expect(signOutSpy).toHaveBeenCalledWith({
          callBackendLogout: false,
          resetWorkspace: true,
        });
        expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/login');
      });
    });
  });

  describe('SCR-07 GitHub OAuth PKCE', () => {
    it('completes happy-path PKCE exchange, saves session, invalidates workspaces, and navigates', async () => {
      const setSessionSpy = jest
        .spyOn(useAuthStore.getState(), 'setSession')
        .mockResolvedValue(undefined);
      const invalidateSpy = jest
        .spyOn(appQueryClient, 'invalidateQueries')
        .mockResolvedValue(undefined);

      let sentState = '';
      mockedAuthApi.mobileOAuthAuthorize.mockImplementation(async (req) => {
        sentState = req.state;
        expect(req.redirectUri).toBe('devflow://oauth/github/callback');
        expect(req.codeChallengeMethod).toBe('S256');
        return { authorizationUrl: 'https://github.com/login/oauth/authorize?state=' + req.state };
      });
      mockOpenAuthSessionAsync.mockImplementation(async () => ({
        type: 'success',
        url: `devflow://oauth/github/callback?code=handoff-xyz&state=${encodeURIComponent(sentState)}`,
      }));
      mockedAuthApi.mobileOAuthExchange.mockResolvedValue(SAMPLE_SESSION);

      const { queryClient } = await renderWithProviders(<OAuthGithubRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(mockedAuthApi.mobileOAuthExchange).toHaveBeenCalledWith({
          code: 'handoff-xyz',
          codeVerifier: expect.any(String),
        });
        expect(setSessionSpy).toHaveBeenCalledWith(SAMPLE_SESSION);
        expect(invalidateSpy).toHaveBeenCalledWith({
          queryKey: queryKeys.workspaces.all,
        });
        expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/inbox');
      });
    });

    it('opens the MFA screen without saving a session when GitHub sign-in needs a second factor', async () => {
      const setSessionSpy = jest.spyOn(useAuthStore.getState(), 'setSession');
      setSessionSpy.mockClear();
      let sentState = '';
      mockedAuthApi.mobileOAuthAuthorize.mockImplementation(async (req) => {
        sentState = req.state;
        return { authorizationUrl: 'https://github.com/login/oauth/authorize?state=' + req.state };
      });
      mockOpenAuthSessionAsync.mockImplementation(async () => ({
        type: 'success',
        url: `devflow://oauth/github/callback?code=handoff-xyz&state=${encodeURIComponent(sentState)}`,
      }));
      mockedAuthApi.mobileOAuthExchange.mockResolvedValue({
        code: 'MFA_REQUIRED',
        challenge: 'challenge-gh',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });

      const { queryClient } = await renderWithProviders(<OAuthGithubRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/mfa');
      });
      expect(usePendingAuthFlowStore.getState().pendingMfa?.challenge).toBe('challenge-gh');
      expect(setSessionSpy).not.toHaveBeenCalled();
    });

    it('rejects OAuth state mismatch with 52:748 and never exchanges code', async () => {
      mockedAuthApi.mobileOAuthAuthorize.mockResolvedValue({
        authorizationUrl: 'https://github.com/login/oauth/authorize',
      });
      mockOpenAuthSessionAsync.mockResolvedValue({
        type: 'success',
        url: 'devflow://oauth/github/callback?code=handoff-xyz&state=tampered_state_999999',
      });

      const { queryClient } = await renderWithProviders(<OAuthGithubRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('oauth-github-cancelled-view')).toBeOnTheScreen();
      });
      expect(mockedAuthApi.mobileOAuthExchange).not.toHaveBeenCalled();
      expect(usePendingAuthFlowStore.getState().pendingOAuth).toBeNull();
    });

    it('renders 52:748 when WebBrowser session is cancelled', async () => {
      mockedAuthApi.mobileOAuthAuthorize.mockResolvedValue({
        authorizationUrl: 'https://github.com/login/oauth/authorize',
      });
      mockOpenAuthSessionAsync.mockResolvedValue({ type: 'cancel' });

      const { queryClient } = await renderWithProviders(<OAuthGithubRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('oauth-github-cancelled-view')).toBeOnTheScreen();
      });
      expect(screen.getByText('Chưa đăng nhập được')).toBeOnTheScreen();
    });

    it('renders 52:711 on GITHUB_ACCOUNT_LINK_REQUIRED and can open MOD-03 link modal', async () => {
      mockSearchParams = { error: 'GITHUB_ACCOUNT_LINK_REQUIRED' };

      const { queryClient } = await renderWithProviders(<OAuthGithubRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('oauth-github-link-required-view')).toBeOnTheScreen();
      });
      expect(screen.getByText('Liên kết GitHub')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('oauth-github-link-modal-trigger'));
      expect(screen.getByTestId('auth-alert-modal-github-link')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('auth-alert-modal-primary'));
      expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/login');
    });

    it('renders 52:785 on OAUTH_PROVIDER_UNAVAILABLE / HTTP 503', async () => {
      mockedAuthApi.mobileOAuthAuthorize.mockRejectedValue(
        new ApiError('Unavailable', 503, {
          status: 503,
          code: 'OAUTH_PROVIDER_UNAVAILABLE',
        }),
      );

      const { queryClient } = await renderWithProviders(<OAuthGithubRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('oauth-github-unavailable-view')).toBeOnTheScreen();
      });
      expect(screen.getByText('Chưa kết nối được')).toBeOnTheScreen();
      expect(screen.getByTestId('oauth-github-use-password-button')).toBeOnTheScreen();
    });
  });

  describe('SCR-08 Workspace Invitation', () => {
    it('retains invite token in RAM on 52:822 unauthenticated flow and auto-accepts after login', async () => {
      const tokenKey = stashDeepLinkSecret('inv-token-ram', 'invite');
      mockSearchParams = { tokenKey };
      mockedAuthApi.getInvitationPreview.mockResolvedValue({
        workspaceName: 'DevFlow Core',
        role: 'ADMIN',
        inviterName: 'Xuan Le',
        expiresAt: new Date(Date.now() + 2 * 3_600_000).toISOString(),
      });
      mockedAuthApi.acceptInvitation.mockResolvedValue(SAMPLE_WORKSPACE);

      const invalidateSpy = jest
        .spyOn(appQueryClient, 'invalidateQueries')
        .mockResolvedValue(undefined);

      const firstRender = await renderWithProviders(<InviteRoute />);
      activeQueryClient = firstRender.queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('invite-unauth-view')).toBeOnTheScreen();
      });
      expect(usePendingAuthFlowStore.getState().peekPendingInviteToken()).toBe(
        'inv-token-ram',
      );

      await fireEvent.press(screen.getByTestId('invite-login-button'));
      expect(usePendingAuthFlowStore.getState().postLoginRedirect).toBe(
        '/(auth)/invite',
      );
      expect(mockRouter.push).toHaveBeenCalledWith('/(auth)/login');

      await cleanup();
      firstRender.queryClient.clear();

      // Simulate returning authenticated after login (tokenKey cleared from URL, token still in RAM).
      mockSearchParams = {};
      useAuthStore.setState({
        status: 'authenticated',
        user: SAMPLE_SESSION.user,
        isAuthenticated: true,
        isLocked: false,
        isHydrated: true,
      });

      const secondRender = await renderWithProviders(<InviteRoute />);
      activeQueryClient = secondRender.queryClient;

      await waitFor(() => {
        expect(mockedAuthApi.acceptInvitation).toHaveBeenCalledWith({
          token: 'inv-token-ram',
        });
        expect(useWorkspaceStore.getState().activeWorkspaceId).toBe('ws-core');
        expect(invalidateSpy).toHaveBeenCalledWith({
          queryKey: queryKeys.workspaces.all,
        });
        expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/inbox');
      });
      expect(usePendingAuthFlowStore.getState().peekPendingInviteToken()).toBeNull();
    });

    it('renders 52:855 when invitation preview returns 410 INVITATION_EXPIRED', async () => {
      const tokenKey = stashDeepLinkSecret('inv-expired', 'invite');
      mockSearchParams = { tokenKey };
      mockedAuthApi.getInvitationPreview.mockRejectedValue(
        new ApiError('Expired', 410, {
          status: 410,
          code: 'INVITATION_EXPIRED',
        }),
      );

      const { queryClient } = await renderWithProviders(<InviteRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('invite-error-view')).toBeOnTheScreen();
      });
      expect(screen.getByText('Lời mời không hợp lệ')).toBeOnTheScreen();
    });

    it('renders 52:855 on INVITATION_EMAIL_MISMATCH and preserves token across switchAccount', async () => {
      const tokenKey = stashDeepLinkSecret('inv-mismatch', 'invite');
      mockSearchParams = { tokenKey };
      useAuthStore.setState({
        status: 'authenticated',
        user: SAMPLE_SESSION.user,
        isAuthenticated: true,
        isLocked: false,
        isHydrated: true,
      });
      mockedAuthApi.getInvitationPreview.mockResolvedValue({
        workspaceName: 'DevFlow Core',
        role: 'MEMBER',
        inviterName: 'Xuan Le',
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
      mockedAuthApi.acceptInvitation.mockRejectedValue(
        new ApiError('Mismatch', 403, {
          status: 403,
          code: 'INVITATION_EMAIL_MISMATCH',
        }),
      );

      const switchAccountSpy = jest
        .spyOn(useAuthStore.getState(), 'switchAccount')
        .mockImplementation(async () => {
          usePendingAuthFlowStore.getState().clearAll();
        });

      const { queryClient } = await renderWithProviders(<InviteRoute />);
      activeQueryClient = queryClient;

      await waitFor(() => {
        expect(screen.getByTestId('invite-valid-view')).toBeOnTheScreen();
      });

      await fireEvent.press(screen.getByTestId('invite-accept-button'));

      await waitFor(() => {
        expect(screen.getByTestId('invite-error-view')).toBeOnTheScreen();
        expect(screen.getByText('Email không khớp lời mời')).toBeOnTheScreen();
      });

      await fireEvent.press(screen.getByTestId('invite-switch-account-button'));

      await waitFor(() => {
        expect(switchAccountSpy).toHaveBeenCalledTimes(1);
        expect(usePendingAuthFlowStore.getState().peekPendingInviteToken()).toBe(
          'inv-mismatch',
        );
        expect(usePendingAuthFlowStore.getState().postLoginRedirect).toBe(
          '/(auth)/invite',
        );
        expect(mockRouter.replace).toHaveBeenCalledWith('/(auth)/login');
      });
    });
  });
});
