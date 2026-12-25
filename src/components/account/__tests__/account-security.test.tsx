import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import type { ReactNode } from 'react';

import {
  DeleteAccountModal,
  EditProfileModal,
  PatRevealModal,
  ProfileScreen,
  SecurityScreen,
} from '@/components/account';
import { accountApi, buildMcpJsonConfig } from '@/lib/account-api';
import {
  computeBackgroundElapsedMs,
  shouldLockAfterBackground,
} from '@/lib/biometric-lock';
import { runGitHubAccountFlow } from '@/lib/github-account-flow';
import { ApiError } from '@/lib/problem-detail';
import { workspaceOpsApi } from '@/lib/workspace-ops-api';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useSecurityStore } from '@/stores/security-store';
import { useThemeStore } from '@/stores/theme-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
  }),
  DarkTheme: { dark: true, colors: {}, fonts: {} },
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
  ThemeProvider: ({ children }: { children?: ReactNode }) => children ?? null,
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ''),
}));

jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(async () => ({ type: 'cancel' })),
}));

jest.mock('@/lib/stomp-client', () => ({
  stompClient: {
    disconnectAndClear: jest.fn(async () => undefined),
    subscribeStatus: jest.fn(() => jest.fn()),
    getStatus: jest.fn(() => 'idle'),
  },
}));

jest.mock('@/lib/account-api', () => {
  const actual = jest.requireActual('@/lib/account-api');
  return {
    ...actual,
    accountApi: {
      getCurrentUser: jest.fn(),
      getSignInMethods: jest.fn(),
      authorizeGitHubAccountFlow: jest.fn(),
      completeGitHubAccountFlow: jest.fn(),
      unlinkGitHubIdentity: jest.fn(),
      listPersonalAccessTokens: jest.fn(),
      createPersonalAccessToken: jest.fn(),
      revokePersonalAccessToken: jest.fn(),
      deleteAccount: jest.fn(),
      fetchOwnedBlockingWorkspaces: jest.fn(),
      listSessions: jest.fn(),
      revokeSession: jest.fn(),
      revokeAllOtherSessions: jest.fn(),
      patchProfile: jest.fn(),
      changePassword: jest.fn(),
      getMfaStatus: jest.fn(),
      startMfaEnrollment: jest.fn(),
      confirmMfaEnrollment: jest.fn(),
      replaceMfaRecoveryCodes: jest.fn(),
    },
  };
});

jest.mock('@/lib/workspace-ops-api', () => {
  const actual = jest.requireActual('@/lib/workspace-ops-api');
  return {
    ...actual,
    workspaceOpsApi: {
      listWorkspaces: jest.fn(),
    },
  };
});

/** Lets the fake browser return to the app with the state the app itself generated. */
function mockGitHubCallback(query: string) {
  let sentState = '';
  (accountApi.authorizeGitHubAccountFlow as jest.Mock).mockImplementation(
    async (request: { state: string }) => {
      sentState = request.state;
      return { authorizationUrl: 'https://github.com/login/oauth/authorize?client_id=x' };
    },
  );
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockImplementation(async () => ({
    type: 'success',
    url: `devflow://oauth/github/callback?${query}&state=${encodeURIComponent(sentState)}`,
  }));
}

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <DevFlowThemeProvider>{children}</DevFlowThemeProvider>
      </QueryClientProvider>
    );
  }

  return Wrapper;
}

describe('M-018 Account, PAT/MCP, Biometric Security & GDPR', () => {
  afterEach(async () => {
    await cleanup();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
    useThemeStore.setState({ preference: 'dark', isHydrated: true });
    useAuthStore.setState({
      status: 'authenticated',
      isAuthenticated: true,
      isHydrated: true,
      isLocked: false,
      biometricEnabled: false,
      user: {
        id: 'user-1',
        email: 'dev@devflow.io',
        fullName: 'Dev User',
        avatarUrl: null,
      },
    });
    useSecurityStore.setState({
      biometricEnabled: false,
      autoLockTimeout: '5m',
      requireBiometricForSecrets: false,
      backgroundedAtMs: null,
      isLocked: false,
      isHydrated: true,
    });
    useWorkspaceStore.setState({ activeWorkspaceId: 'ws-1', activeBoardId: null });
    (accountApi.getCurrentUser as jest.Mock).mockResolvedValue({
      id: 'user-1',
      email: 'dev@devflow.io',
      fullName: 'Dev User',
      avatarUrl: null,
    });
    (workspaceOpsApi.listWorkspaces as jest.Mock).mockResolvedValue([]);
    (accountApi.fetchOwnedBlockingWorkspaces as jest.Mock).mockResolvedValue([]);
  });

  it('MOD-41 reveals dfp_ token once, generates .mcp.json, enforces biometric gate, wipes on close, and never leaks secrets', async () => {
    const fakePat = 'dfp_ephemeral_test_pat_123456789';
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    useSecurityStore.setState({ requireBiometricForSecrets: true });
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({
      success: true,
    });
    (accountApi.createPersonalAccessToken as jest.Mock).mockResolvedValueOnce({
      id: 'pat-1',
      name: 'Cursor Local',
      token: fakePat,
      tokenPrefix: 'dfp_ephe',
      expiresAt: null,
      createdAt: '2026-12-20T10:00:00Z',
    });

    const onClose = jest.fn();
    const onCreated = jest.fn();

    const { getByTestId, queryByTestId, rerender } = await render(
      <PatRevealModal visible onClose={onClose} onCreated={onCreated} />,
      { wrapper: createWrapper() },
    );

    await fireEvent.changeText(getByTestId('mod-41-name-input'), 'Cursor Local');
    await fireEvent.press(getByTestId('mod-41-expiry-never'));
    await fireEvent.press(getByTestId('mod-41-create-submit'));

    await waitFor(() => {
      expect(getByTestId('mod-41-reveal-step')).toBeTruthy();
      expect(getByTestId('mod-41-plain-token').props.children).toBe(fakePat);
    });

    expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledTimes(1);
    expect(accountApi.createPersonalAccessToken).toHaveBeenCalledWith({
      name: 'Cursor Local',
      expiresInDays: null,
    });

    const expectedMcp = buildMcpJsonConfig(fakePat);
    expect(getByTestId('mod-41-mcp-snippet').props.children).toBe(expectedMcp);

    await fireEvent.press(getByTestId('mod-41-copy-mcp'));
    await waitFor(() => {
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith(expectedMcp);
    });

    for (const spy of [logSpy, warnSpy, errSpy]) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(fakePat);
      }
    }
    expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining(fakePat),
    );
    expect(AsyncStorage.setItem).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining(fakePat),
    );

    await fireEvent.press(getByTestId('mod-41-saved-close'));
    expect(onClose).toHaveBeenCalledTimes(1);

    await rerender(<PatRevealModal visible={false} onClose={onClose} onCreated={onCreated} />);
    expect(queryByTestId('mod-41-plain-token')).toBeNull();

    logSpy.mockRestore();
    warnSpy.mockRestore();
    errSpy.mockRestore();
  });

  it('SCR-31 enforces last-auth-method lockout guard and persists theme preference', async () => {
    (accountApi.getSignInMethods as jest.Mock).mockResolvedValue({
      hasPassword: false,
      github: { login: 'xuanle', linkedAt: '2026-01-01T00:00:00Z' },
    });

    const { getByTestId } = await render(<ProfileScreen />, {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(getByTestId('profile-lockout-guard-warning')).toBeTruthy();
    });
    expect(
      getByTestId('profile-github-unlink-button').props.accessibilityState?.disabled,
    ).toBe(true);

    await fireEvent.press(getByTestId('profile-theme-light'));
    await waitFor(() => {
      expect(useThemeStore.getState().preference).toBe('light');
      expect(AsyncStorage.setItem).toHaveBeenCalledWith('devflow.theme.preference', 'light');
    });

    expect(getByTestId('profile-locale-vi')).toBeTruthy();
    expect(getByTestId('profile-locale-en')).toBeTruthy();
  });

  it('SCR-33 computes biometric auto-lock timer accurately and offers a retry when sessions fail to load', async () => {
    expect(computeBackgroundElapsedMs(1000, 61_000)).toBe(60_000);
    expect(computeBackgroundElapsedMs(null, 61_000)).toBe(0);
    expect(
      shouldLockAfterBackground({
        biometricEnabled: true,
        backgroundedAtMs: 1000,
        nowMs: 1000,
        timeoutKey: 'immediately',
      }),
    ).toBe(true);
    expect(
      shouldLockAfterBackground({
        biometricEnabled: true,
        backgroundedAtMs: 1000,
        nowMs: 59_000,
        timeoutKey: '1m',
      }),
    ).toBe(false);
    expect(
      shouldLockAfterBackground({
        biometricEnabled: true,
        backgroundedAtMs: 1000,
        nowMs: 61_000,
        timeoutKey: '1m',
      }),
    ).toBe(true);
    expect(
      shouldLockAfterBackground({
        biometricEnabled: false,
        backgroundedAtMs: 1000,
        nowMs: 999_999,
        timeoutKey: 'immediately',
      }),
    ).toBe(false);

    (accountApi.listSessions as jest.Mock)
      .mockRejectedValueOnce(new ApiError('Unavailable', 503, { status: 503 }))
      .mockResolvedValueOnce({
        sessions: [
          {
            sessionId: 's-1',
            startedAt: '2026-12-20T10:00:00Z',
            lastIssuedAt: '2026-12-20T10:00:00Z',
            deviceLabel: 'Pixel 9',
            current: true,
          },
          {
            sessionId: 's-2',
            startedAt: '2026-12-19T10:00:00Z',
            lastIssuedAt: '2026-12-19T10:00:00Z',
            deviceLabel: null,
            current: false,
          },
        ],
        nextCursor: null,
      });

    const { getByTestId } = await render(<SecurityScreen />, {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(getByTestId('security-sessions-error')).toBeTruthy();
    });
    await fireEvent.press(getByTestId('security-sessions-retry'));
    await waitFor(() => {
      expect(getByTestId('security-session-s-1')).toBeTruthy();
    });
    // A nameless session elsewhere must not be mistaken for the device in hand.
    expect(within(getByTestId('security-session-s-2')).queryByText(/Thiết bị hiện tại|Current device/)).toBeNull();
    expect(within(getByTestId('security-session-s-2')).getByText(/Thiết bị không rõ tên|Unknown device/)).toBeTruthy();
  });

  it('MOD-42 sends only changed profile fields and updates the signed-in user', async () => {
    const onClose = jest.fn();
    const onUpdated = jest.fn();
    (accountApi.patchProfile as jest.Mock).mockResolvedValueOnce({
      id: 'user-1',
      email: 'dev@devflow.io',
      fullName: 'New Name',
      avatarUrl: null,
    });
    const view = await render(
      <EditProfileModal
        visible
        user={useAuthStore.getState().user}
        onClose={onClose}
        onUpdated={onUpdated}
      />,
      { wrapper: createWrapper() },
    );

    expect(view.getByTestId('mod-42-save-button').props.accessibilityState?.disabled).toBe(true);

    await fireEvent.changeText(view.getByTestId('mod-42-fullname-input'), '  New Name ');
    await fireEvent.changeText(view.getByTestId('mod-42-avatar-input'), 'http://img.dev/a.png');
    await fireEvent.press(view.getByTestId('mod-42-save-button'));
    expect(accountApi.patchProfile).not.toHaveBeenCalled();
    expect(view.getByText(/địa chỉ https/)).toBeTruthy();

    await fireEvent.changeText(view.getByTestId('mod-42-avatar-input'), '');
    await fireEvent.press(view.getByTestId('mod-42-save-button'));

    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalledWith('profile');
    });
    expect(accountApi.patchProfile).toHaveBeenCalledWith({ fullName: 'New Name' });
    expect(useAuthStore.getState().user?.fullName).toBe('New Name');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('MOD-42 warns before changing the password, marks a wrong current password and stays signed in', async () => {
    const onClose = jest.fn();
    const onUpdated = jest.fn();
    (accountApi.changePassword as jest.Mock)
      .mockRejectedValueOnce(
        new ApiError('Current password is incorrect.', 403, {
          status: 403,
          code: 'INVALID_CURRENT_PASSWORD',
        }),
      )
      .mockResolvedValueOnce({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        user: useAuthStore.getState().user,
      });
    const view = await render(
      <EditProfileModal
        visible
        initialTab="password"
        user={useAuthStore.getState().user}
        onClose={onClose}
        onUpdated={onUpdated}
      />,
      { wrapper: createWrapper() },
    );

    expect(view.getByTestId('mod-42-password-warning')).toBeTruthy();
    await fireEvent.changeText(view.getByTestId('mod-42-current-password'), 'Wrong123');
    await fireEvent.changeText(view.getByTestId('mod-42-new-password'), 'NewPass123');
    await fireEvent.press(view.getByTestId('mod-42-save-button'));
    await waitFor(() => {
      expect(view.getByText('Mật khẩu hiện tại không đúng.')).toBeTruthy();
    });
    expect(onClose).not.toHaveBeenCalled();

    await fireEvent.changeText(view.getByTestId('mod-42-current-password'), 'OldPass123');
    await fireEvent.press(view.getByTestId('mod-42-save-button'));
    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalledWith('password');
    });
    expect(accountApi.changePassword).toHaveBeenLastCalledWith({
      currentPassword: 'OldPass123',
      newPassword: 'NewPass123',
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('MOD-42 guides accounts without a password to Forgot password', async () => {
    const onClose = jest.fn();
    const view = await render(
      <EditProfileModal
        visible
        initialTab="password"
        hasPassword={false}
        user={useAuthStore.getState().user}
        onClose={onClose}
      />,
      { wrapper: createWrapper() },
    );

    expect(view.queryByTestId('mod-42-current-password')).toBeNull();
    await fireEvent.press(view.getByTestId('mod-42-open-forgot-password'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/(auth)/forgot-password');
  });

  it('MOD-43 blocks deletion when owner-transfer required, handles 403 reauth failure, and wipes local data on 204', async () => {
    const onClose = jest.fn();
    const onRefreshBlockers = jest.fn();

    // Case 1: Proactive owner-transfer blocker disables Delete & deep links to SCR-28
    const blockedView = await render(
      <DeleteAccountModal
        visible
        hasPassword
        blockingWorkspaces={[{ id: 'ws-core', name: 'DevFlow Core', otherMembers: 3 }]}
        onClose={onClose}
        onRefreshBlockers={onRefreshBlockers}
      />,
      { wrapper: createWrapper() },
    );

    expect(blockedView.getByTestId('mod-43-owner-blocker-box')).toBeTruthy();
    expect(
      blockedView.getByTestId('mod-43-delete-submit').props.accessibilityState?.disabled,
    ).toBe(true);

    await fireEvent.press(blockedView.getByTestId('mod-43-transfer-link-ws-core'));
    expect(useWorkspaceStore.getState().activeWorkspaceId).toBe('ws-core');
    expect(mockPush).toHaveBeenCalledWith('/(tabs)/workspace/members');
    await blockedView.unmount();

    // Case 2: 403 REAUTHENTICATION_FAILED
    (accountApi.deleteAccount as jest.Mock).mockRejectedValueOnce(
      new ApiError('Wrong password', 403, { status: 403, code: 'REAUTHENTICATION_FAILED' }),
    );
    const activeView = await render(
      <DeleteAccountModal
        visible
        hasPassword
        blockingWorkspaces={[]}
        onClose={onClose}
        onRefreshBlockers={onRefreshBlockers}
      />,
      { wrapper: createWrapper() },
    );
    await fireEvent.changeText(activeView.getByTestId('mod-43-password-input'), 'wrong-pass');
    await fireEvent.press(activeView.getByTestId('mod-43-confirm-checkbox'));
    await fireEvent.press(activeView.getByTestId('mod-43-delete-submit'));

    await waitFor(() => {
      expect(activeView.getByTestId('mod-43-error')).toBeTruthy();
    });

    // Case 3: 409 WORKSPACE_OWNERSHIP_TRANSFER_REQUIRED locks delete and refreshes blockers
    (accountApi.deleteAccount as jest.Mock).mockRejectedValueOnce(
      new ApiError('Transfer required', 409, {
        status: 409,
        code: 'WORKSPACE_OWNERSHIP_TRANSFER_REQUIRED',
      }),
    );
    await fireEvent.press(activeView.getByTestId('mod-43-delete-submit'));
    await waitFor(() => {
      expect(activeView.getByTestId('mod-43-owner-blocker-box')).toBeTruthy();
      expect(onRefreshBlockers).toHaveBeenCalledTimes(1);
    });
    await activeView.unmount();

    // Case 4: 204 success wipes SecureStore/stores/auth and navigates to /login
    const cleanView = await render(
      <DeleteAccountModal
        visible
        hasPassword
        blockingWorkspaces={[]}
        onClose={onClose}
        onRefreshBlockers={onRefreshBlockers}
      />,
      { wrapper: createWrapper() },
    );
    (accountApi.deleteAccount as jest.Mock).mockResolvedValueOnce(undefined);
    await fireEvent.changeText(cleanView.getByTestId('mod-43-password-input'), 'ValidPass123');
    await fireEvent.press(cleanView.getByTestId('mod-43-confirm-checkbox'));
    await fireEvent.press(cleanView.getByTestId('mod-43-delete-submit'));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/login');
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(useWorkspaceStore.getState().activeWorkspaceId).toBeNull();
    expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
  });

  it('MOD-43 verifies a GitHub-only account in the browser and deletes with the returned grant', async () => {
    mockGitHubCallback('code=handoff-1');
    (accountApi.completeGitHubAccountFlow as jest.Mock).mockResolvedValue({
      intent: 'REAUTH',
      reauthToken: 'grant-1',
      expiresInSeconds: 300,
    });
    (accountApi.deleteAccount as jest.Mock).mockRejectedValueOnce(
      new ApiError('Expired', 403, { status: 403, code: 'REAUTHENTICATION_FAILED' }),
    );
    const view = await render(
      <DeleteAccountModal visible hasPassword={false} blockingWorkspaces={[]} onClose={jest.fn()} />,
      { wrapper: createWrapper() },
    );
    expect(view.queryByTestId('mod-43-reauth-token-input')).toBeNull();
    await fireEvent.press(view.getByTestId('mod-43-confirm-checkbox'));
    expect(view.getByTestId('mod-43-delete-submit').props.accessibilityState?.disabled).toBe(true);

    await fireEvent.press(view.getByTestId('mod-43-github-reauth-button'));
    await waitFor(() => expect(view.getByTestId('mod-43-reauth-done')).toBeTruthy());
    expect(accountApi.authorizeGitHubAccountFlow).toHaveBeenCalledWith(
      expect.objectContaining({
        intent: 'REAUTH',
        codeChallengeMethod: 'S256',
        redirectUri: 'devflow://oauth/github/callback',
      }),
    );
    expect(accountApi.completeGitHubAccountFlow).toHaveBeenCalledWith({
      code: 'handoff-1',
      codeVerifier: expect.any(String),
    });

    await fireEvent.press(view.getByTestId('mod-43-delete-submit'));
    await waitFor(() => expect(view.getByTestId('mod-43-error')).toBeTruthy());
    expect(accountApi.deleteAccount).toHaveBeenCalledWith({ reauthToken: 'grant-1' });
    // A spent grant must not be offered again.
    expect(view.queryByTestId('mod-43-reauth-done')).toBeNull();
    expect(view.getByTestId('mod-43-delete-submit').props.accessibilityState?.disabled).toBe(true);
  });

  it('SCR-31 links GitHub in the app and explains a rejected or abandoned attempt', async () => {
    (accountApi.getSignInMethods as jest.Mock).mockResolvedValue({ hasPassword: true, github: null });
    mockGitHubCallback('error=GITHUB_IDENTITY_IN_USE');
    const view = await render(<ProfileScreen />, { wrapper: createWrapper() });
    await waitFor(() => expect(view.getByTestId('profile-github-link-button')).toBeTruthy());

    await fireEvent.press(view.getByTestId('profile-github-link-button'));
    await waitFor(() => expect(view.getByText(/liên kết với một người dùng DevFlow khác/)).toBeTruthy());
    expect(accountApi.completeGitHubAccountFlow).not.toHaveBeenCalled();

    mockGitHubCallback('code=handoff-2');
    (accountApi.completeGitHubAccountFlow as jest.Mock).mockResolvedValue({
      intent: 'LINK',
      reauthToken: null,
      expiresInSeconds: null,
    });
    await fireEvent.press(view.getByTestId('profile-github-link-button'));
    await waitFor(() => expect(view.getByText('Đã liên kết GitHub.')).toBeTruthy());

    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type: 'cancel' });
    await fireEvent.press(view.getByTestId('profile-github-link-button'));
    await waitFor(() =>
      expect(view.getByText('Bạn đã đóng trang GitHub trước khi hoàn tất.')).toBeTruthy(),
    );
  });

  it('rejects a GitHub callback whose state was not issued by this app', async () => {
    (accountApi.authorizeGitHubAccountFlow as jest.Mock).mockResolvedValue({
      authorizationUrl: 'https://github.com/login/oauth/authorize?client_id=x',
    });
    (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({
      type: 'success',
      url: 'devflow://oauth/github/callback?code=stolen&state=forged-state-value-000000000',
    });
    await expect(runGitHubAccountFlow('REAUTH')).rejects.toMatchObject({
      code: 'OAUTH_STATE_INVALID',
    });
    expect(accountApi.completeGitHubAccountFlow).not.toHaveBeenCalled();
  });
});
