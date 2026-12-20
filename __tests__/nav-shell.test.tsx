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

import { TopAppBar } from '@/components/molecules';
import {
  BoardShellScreen,
  LocalizedBottomTabBar,
  TaskDetailShellScreen,
  VerifyEmailShellScreen,
  WorkspaceShellScreen,
  navigateToParsedDeepLink,
  resolveAuthGuardRedirect,
} from '@/components/shell';
import { changeAppLanguage } from '@/i18n';
import { authApi } from '@/lib/api-client';
import { clearDeepLinkSecrets, parseDeepLink } from '@/lib/deep-links';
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
    });
  });

  describe('BoardShellScreen', () => {
    it('renders unified top BoardSubNav, switches sections cleanly, syncs boardId, and opens tasks', async () => {
      const onOpenTask = jest.fn();

      const { queryClient, renderPromise } = renderWithProviders(
        <BoardShellScreen boardId="sprint-42" onOpenTask={onOpenTask} />,
        { forcedScheme: 'dark' },
      );
      activeQueryClient = queryClient;
      await renderPromise;

      expect(useWorkspaceStore.getState().activeBoardId).toBe('sprint-42');
      expect(screen.getByText('DevFlow · sprint-42')).toBeOnTheScreen();

      expect(screen.getByTestId('board-screen-sub-nav')).toBeOnTheScreen();
      expect(screen.getByText('Bảng')).toBeOnTheScreen();
      expect(screen.getByText('Kế hoạch')).toBeOnTheScreen();
      expect(screen.getByText('Báo cáo')).toBeOnTheScreen();
      expect(screen.getByText('Tự động hóa')).toBeOnTheScreen();

      expect(screen.getByTestId('board-kanban-preview')).toBeOnTheScreen();
      expect(screen.getByTestId('board-dawn-first-board')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('board-sample-task-DEV-101'));
      expect(onOpenTask).toHaveBeenCalledWith('DEV-101');

      await fireEvent.press(screen.getByTestId('board-view-tab-list'));
      expect(screen.getByTestId('board-view-panel-list')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('board-screen-sub-nav-tab-plan'));
      expect(screen.getByTestId('board-section-plan')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('board-screen-sub-nav-tab-reports'));
      expect(screen.getByTestId('board-section-reports')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('board-screen-sub-nav-tab-automation'));
      expect(screen.getByTestId('board-section-automation')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('board-screen-sub-nav-tab-board'));
      expect(screen.getByTestId('board-view-switcher')).toBeOnTheScreen();
    });
  });

  describe('WorkspaceShellScreen', () => {
    it('switches theme (system/light/dark) and locale (vi <-> en) cleanly and loads live queries', async () => {
      jest.spyOn(authApi, 'checkHealth').mockResolvedValue({
        module: 'auth',
        status: 'UP',
      });
      jest.spyOn(authApi, 'getWorkspaces').mockResolvedValue([
        {
          id: 'ws-1',
          name: 'DevFlow Core',
          slug: 'devflow-core',
          role: 'OWNER',
          createdAt: '2026-01-01T00:00:00Z',
          defaultBoardId: null,
        },
      ]);

      const { queryClient, renderPromise } = renderWithProviders(
        <WorkspaceShellScreen />,
      );
      activeQueryClient = queryClient;
      await renderPromise;

      expect(screen.getByText('Không gian')).toBeOnTheScreen();
      expect(screen.getByText('Hồ sơ và giao diện')).toBeOnTheScreen();
      expect(screen.getByTestId('workspace-dawn-banner')).toBeOnTheScreen();
      expect(screen.getByTestId('workspace-stomp-badge')).toBeOnTheScreen();

      await waitFor(() => {
        expect(screen.getByText('DevFlow Core')).toBeOnTheScreen();
      });

      await fireEvent.press(screen.getByTestId('workspace-theme-light'));
      expect(useThemeStore.getState().preference).toBe('light');

      await fireEvent.press(screen.getByTestId('workspace-theme-dark'));
      expect(useThemeStore.getState().preference).toBe('dark');

      await fireEvent.press(screen.getByTestId('workspace-theme-system'));
      expect(useThemeStore.getState().preference).toBe('system');

      await fireEvent.press(screen.getByTestId('workspace-locale-en'));
      await waitFor(() => {
        expect(useLocaleStore.getState().locale).toBe('en');
        expect(screen.getByText('Workspace')).toBeOnTheScreen();
        expect(screen.getByText('Profile & appearance')).toBeOnTheScreen();
        expect(screen.getByText('Sign out')).toBeOnTheScreen();
      });

      await fireEvent.press(screen.getByTestId('workspace-locale-vi'));
      await waitFor(() => {
        expect(useLocaleStore.getState().locale).toBe('vi');
        expect(screen.getByText('Không gian')).toBeOnTheScreen();
        expect(screen.getByText('Đăng xuất')).toBeOnTheScreen();
      });
    });
  });

  describe('TaskDetailShellScreen', () => {
    it('renders taskId and switches all 4 tabs cleanly in VI and EN', async () => {
      const onClose = jest.fn();

      const { queryClient, renderPromise } = renderWithProviders(
        <TaskDetailShellScreen taskId="DEV-101" onClose={onClose} />,
        { forcedScheme: 'light' },
      );
      activeQueryClient = queryClient;
      await renderPromise;

      expect(screen.getAllByText('DEV-101').length).toBeGreaterThanOrEqual(2);
      expect(screen.getByText('Tổng quan')).toBeOnTheScreen();
      expect(screen.getByText('Bình luận')).toBeOnTheScreen();
      expect(screen.getByText('Tệp đính kèm')).toBeOnTheScreen();
      expect(screen.getByText('Git & CI')).toBeOnTheScreen();
      expect(screen.getByTestId('task-detail-panel-overview')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('task-detail-tab-comments'));
      expect(screen.getByTestId('task-detail-panel-comments')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('task-detail-tab-attachments'));
      expect(screen.getByTestId('task-detail-panel-attachments')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('task-detail-tab-devops'));
      expect(screen.getByTestId('task-detail-panel-devops')).toBeOnTheScreen();

      await act(async () => {
        await useLocaleStore.getState().setLocale('en');
      });

      expect(screen.getByText('Overview')).toBeOnTheScreen();
      expect(screen.getByText('Comments')).toBeOnTheScreen();
      expect(screen.getByText('Attachments')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('task-detail-close-button'));
      expect(onClose).toHaveBeenCalledTimes(1);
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
    });

    it('routes board deep link and updates activeBoardId without leaking secrets', async () => {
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

      const { queryClient, renderPromise } = renderWithProviders(
        <VerifyEmailShellScreen
          tokenKey={parsedVerify?.kind === 'verify-email' ? parsedVerify.tokenKey : undefined}
        />,
        { forcedScheme: 'dark' },
      );
      activeQueryClient = queryClient;
      await renderPromise;

      expect(screen.getByTestId('verify-email-illustration')).toBeOnTheScreen();
      expect(screen.queryByText(/super-secret-verify-token/)).toBeNull();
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
