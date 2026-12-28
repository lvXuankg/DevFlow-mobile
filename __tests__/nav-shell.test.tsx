import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import * as SafeAreaContext from 'react-native-safe-area-context';

import { redirectSystemPath } from '@/app/+native-intent';
import { TopAppBar } from '@/components/molecules';
import {
  LocaleSelector,
  LocalizedBottomTabBar,
  navigateToParsedDeepLink,
  resolveAuthGuardRedirect,
} from '@/components/shell';
import { authApi } from '@/lib/api-client';
import { changeAppLanguage } from '@/i18n';
import { clearDeepLinkSecrets, parseDeepLink } from '@/lib/deep-links';
import * as githubAccountFlow from '@/lib/github-account-flow';
import { ApiError } from '@/lib/problem-detail';
import { tokenStorage } from '@/lib/token-storage';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useSyncStore } from '@/stores/sync-store';
import { useThemeStore } from '@/stores/theme-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';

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

function renderWithProviders(
  ui: ReactElement,
  options: { forcedScheme?: 'dark' | 'light'; queryClient?: QueryClient } = {},
) {
  const client = options.queryClient ?? createTestQueryClient();
  return {
    queryClient: client,
    renderPromise: render(
      <QueryClientProvider client={client}>
        <DevFlowThemeProvider forcedScheme={options.forcedScheme}>
          {ui}
        </DevFlowThemeProvider>
      </QueryClientProvider>,
    ),
  };
}

describe('M-002 Navigation Shell', () => {
  let activeQueryClient: QueryClient | null = null;

  beforeEach(async () => {
    jest.clearAllMocks();
    clearDeepLinkSecrets();
    useWorkspaceStore.getState().reset();
    useSyncStore.getState().reset();
    useThemeStore.setState({ preference: 'system', isHydrated: true });
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
    useAuthStore.setState({
      user: {
        id: 'u-1',
        email: 'xuan@devflow.vn',
        fullName: 'Xuân Lê',
        avatarUrl: null,
      },
      isAuthenticated: true,
      isHydrated: true,
    });
    await changeAppLanguage('vi');
  });

  afterEach(async () => {
    await cleanup();
    activeQueryClient?.clear();
    activeQueryClient = null;
    jest.restoreAllMocks();
    clearDeepLinkSecrets();
    await changeAppLanguage('vi');
  });

  describe('LocalizedBottomTabBar', () => {
    it('renders 4 Vietnamese tabs with unread badge, switches to English, and fires onSelectTab', async () => {
      const onSelectTab = jest.fn();

      const { queryClient, renderPromise } = renderWithProviders(
        <LocalizedBottomTabBar
          activeTab="inbox"
          onSelectTab={onSelectTab}
          unreadCount={3}
          testID="nav-tabs"
        />,
        { forcedScheme: 'dark' },
      );
      activeQueryClient = queryClient;
      await renderPromise;

      expect(screen.getByText('Hộp thư')).toBeOnTheScreen();
      expect(screen.getByText('Bảng việc')).toBeOnTheScreen();
      expect(screen.getByText('Việc của tôi')).toBeOnTheScreen();
      expect(screen.getByText('Không gian')).toBeOnTheScreen();
      expect(screen.getByTestId('nav-tabs-unread-inbox')).toBeOnTheScreen();
      expect(screen.getByTestId('nav-tabs-tab-inbox').props.accessibilityState).toEqual({
        selected: true,
      });
      expect(screen.getByTestId('nav-tabs-tab-inbox').props.accessibilityLabel).toContain(
        '3 thông báo chưa đọc'
      );

      await fireEvent.press(screen.getByTestId('nav-tabs-tab-board'));
      expect(onSelectTab).toHaveBeenCalledWith('board');

      await fireEvent.press(screen.getByTestId('nav-tabs-tab-my-tasks'));
      expect(onSelectTab).toHaveBeenCalledWith('my-tasks');

      await fireEvent.press(screen.getByTestId('nav-tabs-tab-workspace'));
      expect(onSelectTab).toHaveBeenCalledWith('workspace');

      await act(async () => {
        await useLocaleStore.getState().setLocale('en');
      });

      expect(screen.getByText('Inbox')).toBeOnTheScreen();
      expect(screen.getByText('Board')).toBeOnTheScreen();
      expect(screen.getByText('My Tasks')).toBeOnTheScreen();
      expect(screen.getByText('Workspace')).toBeOnTheScreen();
      expect(screen.getByTestId('nav-tabs-tab-inbox').props.accessibilityLabel).toContain(
        '3 unread notifications'
      );
    });
  });

  describe('LocaleSelector', () => {
    it('switches the app language between Vietnamese and English', async () => {
      const { queryClient, renderPromise } = renderWithProviders(
        <LocaleSelector testIDPrefix="locale" />,
      );
      activeQueryClient = queryClient;
      await renderPromise;

      expect(screen.getByTestId('locale-vi').props.accessibilityState).toEqual({ selected: true });

      await fireEvent.press(screen.getByTestId('locale-en'));
      await waitFor(() => {
        expect(useLocaleStore.getState().locale).toBe('en');
        expect(screen.getByLabelText('Language')).toBeOnTheScreen();
      });
      expect(screen.getByTestId('locale-en').props.accessibilityState).toEqual({ selected: true });

      await fireEvent.press(screen.getByTestId('locale-vi'));
      await waitFor(() => {
        expect(useLocaleStore.getState().locale).toBe('vi');
        expect(screen.getByLabelText('Ngôn ngữ')).toBeOnTheScreen();
      });
    });
  });

  describe('Auth guard, deep link routing, and secret hygiene', () => {
    it('enforces auth route guard rules accurately', () => {
      expect(
        resolveAuthGuardRedirect({
          isAuthenticated: false,
          segments: ['(tabs)', 'inbox'],
          isDev: true,
        }),
      ).toBe('/(auth)/login');

      expect(
        resolveAuthGuardRedirect({
          isAuthenticated: false,
          segments: ['(auth)', 'login'],
          isDev: false,
        }),
      ).toBeNull();

      expect(
        resolveAuthGuardRedirect({
          isAuthenticated: false,
          isLocked: false,
          segments: ['(auth)', 'biometric-lock'],
          isDev: false,
        }),
      ).toBe('/(auth)/login');

      expect(
        resolveAuthGuardRedirect({
          isAuthenticated: false,
          segments: ['dev-kit'],
          isDev: true,
        }),
      ).toBeNull();

      expect(
        resolveAuthGuardRedirect({
          isAuthenticated: true,
          segments: ['(auth)', 'login'],
          isDev: false,
        }),
      ).toBe('/(tabs)/inbox');

      expect(
        resolveAuthGuardRedirect({
          isAuthenticated: true,
          segments: ['(auth)', 'invite'],
          isDev: false,
        }),
      ).toBeNull();

      expect(
        resolveAuthGuardRedirect({
          isAuthenticated: true,
          segments: ['(auth)', 'verify-email'],
          isDev: false,
        }),
      ).toBeNull();

      expect(
        resolveAuthGuardRedirect({
          isAuthenticated: true,
          segments: ['(auth)', 'reset-password'],
          isDev: false,
        }),
      ).toBeNull();
    });

    it('keeps tokens on offline hydrate failure, reloads profile on recovery, and clears on 401', async () => {
      jest.spyOn(tokenStorage, 'getTokens').mockResolvedValue({
        accessToken: 'acc-offline',
        refreshToken: 'ref-offline',
      });
      const clearTokensSpy = jest
        .spyOn(tokenStorage, 'clearTokens')
        .mockResolvedValue(undefined);
      jest
        .spyOn(authApi, 'getCurrentUser')
        .mockRejectedValueOnce(new ApiError('Network unavailable', 0, { code: 'NETWORK_ERROR', status: 0 }));

      useAuthStore.setState({
        status: 'hydrating',
        user: null,
        isAuthenticated: false,
        isLocked: false,
        isHydrated: false,
      });

      await act(async () => {
        await useAuthStore.getState().hydrate();
      });

      expect(useAuthStore.getState().isAuthenticated).toBe(true);
      expect(useAuthStore.getState().isHydrated).toBe(true);
      expect(useSyncStore.getState().syncState).toBe('offline');
      expect(clearTokensSpy).not.toHaveBeenCalled();

      jest.spyOn(authApi, 'getCurrentUser').mockResolvedValueOnce({
        id: 'u-recovered',
        email: 'qa@devflow.local',
        fullName: 'QA User',
        avatarUrl: null,
      });

      await act(async () => {
        await useAuthStore.getState().refreshCurrentUser();
      });

      expect(useAuthStore.getState().user?.id).toBe('u-recovered');
      expect(useAuthStore.getState().isAuthenticated).toBe(true);

      jest
        .spyOn(authApi, 'getCurrentUser')
        .mockRejectedValueOnce(new ApiError('Unauthorized', 401, { code: 'UNAUTHORIZED', status: 401 }));

      await act(async () => {
        await useAuthStore.getState().hydrate();
      });

      expect(clearTokensSpy).toHaveBeenCalledTimes(1);
      expect(useAuthStore.getState().isAuthenticated).toBe(false);
    });

    it('routes board deep link and updates activeBoardId without leaking secrets', () => {
      const parsedBoard = parseDeepLink('devflow://boards/board-alpha');
      expect(parsedBoard).not.toBeNull();

      const router = {
        push: jest.fn(),
        replace: jest.fn(),
      };

      navigateToParsedDeepLink(parsedBoard!, router);
      expect(useWorkspaceStore.getState().activeBoardId).toBe('board-alpha');
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/(tabs)/board',
        params: { boardId: 'board-alpha' },
      });

      const parsedVerify = parseDeepLink('devflow://verify-email?token=super-secret-verify-token');
      expect(parsedVerify?.kind).toBe('verify-email');
      expect(JSON.stringify(parsedVerify)).not.toContain('super-secret-verify-token');
    });

    it('dismisses open modals before navigating to non-modal deep links', () => {
      const parsedNotifs = parseDeepLink('devflow://notifications');
      expect(parsedNotifs).not.toBeNull();

      const router = {
        push: jest.fn(),
        replace: jest.fn(),
        canDismiss: jest.fn(() => true),
        dismissAll: jest.fn(),
      };

      navigateToParsedDeepLink(parsedNotifs!, router);
      expect(router.canDismiss).toHaveBeenCalledTimes(1);
      expect(router.dismissAll).toHaveBeenCalledTimes(1);
      expect(router.push).toHaveBeenCalledWith('/(tabs)/inbox/notifications');
    });

    it('rewrites devflow:// intents in +native-intent without leaking secrets or matching unmatched routes', () => {
      expect(
        redirectSystemPath({ path: 'devflow://notifications', initial: true }),
      ).toBe('/(tabs)/inbox/notifications');

      expect(
        redirectSystemPath({ path: 'devflow://tasks/t-123', initial: true }),
      ).toBe('/tasks/t-123');

      expect(
        redirectSystemPath({ path: 'devflow://boards/board-z', initial: false }),
      ).toBe('/(tabs)/board?boardId=board-z');
      expect(useWorkspaceStore.getState().activeBoardId).toBe('board-z');

      const verifyPath = redirectSystemPath({
        path: 'devflow://verify-email?token=secret-native-token',
        initial: true,
      });
      expect(verifyPath).toMatch(/^\/\(auth\)\/verify-email\?tokenKey=/);
      expect(verifyPath).not.toContain('secret-native-token');

      expect(
        redirectSystemPath({ path: 'devflow://does-not-exist/abc', initial: false }),
      ).toBe('/');

      jest.spyOn(githubAccountFlow, 'isGitHubAccountFlowInFlight').mockReturnValue(true);
      expect(
        redirectSystemPath({
          path: 'devflow://oauth/github/callback?code=abc&state=xyz',
          initial: false,
        }),
      ).toBe('');
      expect(
        redirectSystemPath({
          path: 'devflow://oauth/github/callback?code=abc&state=xyz',
          initial: true,
        }),
      ).toBe('/');
    });

    it('skips TopAppBar top safe-area inset while GlobalSyncBannerHost is visible (offline/error)', async () => {
      jest.spyOn(SafeAreaContext, 'useSafeAreaInsets').mockReturnValue({
        top: 44,
        bottom: 34,
        left: 0,
        right: 0,
      });

      const { queryClient, renderPromise } = renderWithProviders(
        <TopAppBar variant="triage" title="Cho bạn" testID="sync-aware-bar" />,
        { forcedScheme: 'dark' },
      );
      activeQueryClient = queryClient;
      await renderPromise;

      expect(
        StyleSheet.flatten(screen.getByTestId('sync-aware-bar').props.style),
      ).toMatchObject({ paddingTop: 44 });

      await act(async () => {
        useSyncStore.getState().setSyncState('offline');
      });

      expect(
        StyleSheet.flatten(screen.getByTestId('sync-aware-bar').props.style),
      ).toMatchObject({ paddingTop: 0 });

      await act(async () => {
        useSyncStore.getState().setSyncState('online');
      });

      expect(
        StyleSheet.flatten(screen.getByTestId('sync-aware-bar').props.style),
      ).toMatchObject({ paddingTop: 44 });
    });
  });
});
