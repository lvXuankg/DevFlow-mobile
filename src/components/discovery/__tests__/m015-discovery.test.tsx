import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';

import {
  GlobalSearchScreen,
  MyTasksFilterSheet,
  MyTasksScreen,
} from '@/components/discovery';
import { apiClient, authApi } from '@/lib/api-client';
import {
  buildMyTasksQueryString,
  countUnicodeCodePoints,
  extractExactTaskKey,
  getMyTasks,
  highlightSearchMatches,
  searchWorkspaceTasksDiscovery,
  validateSearchQuery,
} from '@/lib/discovery-api';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';
import {
  resetDiscoveryStore,
  useDiscoveryStore,
} from '@/stores/discovery-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';
import type { WorkspaceSummary } from '@/types/auth';
import type { TaskPageResponse } from '@/types/board';
import type {
  MyTaskItem,
  MyTaskPageResponse,
  WorkspaceTaskSearchPageResponse,
} from '@/types/discovery';

const WORKSPACES: WorkspaceSummary[] = [
  {
    id: 'ws-1',
    name: 'DevFlow Core',
    slug: 'devflow-core',
    role: 'OWNER',
    createdAt: '2026-01-01T00:00:00Z',
    defaultBoardId: 'board-1',
  },
  {
    id: 'ws-2',
    name: 'Mobile App',
    slug: 'mobile-app',
    role: 'MEMBER',
    createdAt: '2026-01-02T00:00:00Z',
    defaultBoardId: 'board-2',
  },
];

const SAMPLE_MY_TASKS: MyTaskItem[] = [
  {
    taskId: 'task-1',
    taskKey: 'T-101',
    title: 'Fix OAuth redirect handler',
    columnId: 'col-1',
    boardId: 'board-1',
    boardName: 'Core Board',
    workspaceId: 'ws-1',
    workspaceName: 'DevFlow Core',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    dueDate: '2026-01-01T12:00:00Z',
  },
  {
    taskId: 'task-2',
    taskKey: 'T-102',
    title: 'Verify STOMP reconnect on resume',
    columnId: 'col-2',
    boardId: 'board-1',
    boardName: 'Core Board',
    workspaceId: 'ws-1',
    workspaceName: 'DevFlow Core',
    status: 'TODO',
    priority: 'LOW',
    dueDate: '2099-12-31T12:00:00Z',
  },
];

function createTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 60_000 },
    },
  });
}

function renderWithProviders(ui: ReactNode, client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider>{ui}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
}

describe('M-015 discovery validation & API contract', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    resetDiscoveryStore();
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
    useWorkspaceStore.setState({ activeWorkspaceId: 'ws-1', activeBoardId: 'board-1' });
    useAuthStore.setState({
      user: {
        id: 'user-a',
        email: 'a@devflow.io',
        fullName: 'User A',
        avatarUrl: null,
      },
      isAuthenticated: true,
      status: 'authenticated',
      isHydrated: true,
      isLocked: false,
    });
    useDiscoveryStore.getState().syncUser('user-a');
  });

  it('validates 3..120 Unicode code points (emoji-safe) and exact-key T-104', () => {
    expect(validateSearchQuery('')).toMatchObject({ valid: false, reason: 'empty' });
    expect(validateSearchQuery('ab')).toMatchObject({ valid: false, reason: 'too_short' });
    expect(validateSearchQuery('😀😀').codePointCount).toBe(2);
    expect(validateSearchQuery('😀😀')).toMatchObject({ valid: false, reason: 'too_short' });
    expect(validateSearchQuery('😀😀😀')).toMatchObject({
      valid: true,
      codePointCount: 3,
      isExactKey: false,
    });
    expect(countUnicodeCodePoints('🚀'.repeat(120))).toBe(120);
    expect(validateSearchQuery('🚀'.repeat(120)).valid).toBe(true);
    expect(validateSearchQuery('🚀'.repeat(121))).toMatchObject({
      valid: false,
      reason: 'too_long',
    });

    expect(extractExactTaskKey('t-104')).toBe('T-104');
    expect(extractExactTaskKey('T-1234')).toBe('T-1234');
    expect(extractExactTaskKey('T-12')).toBeNull();
    expect(validateSearchQuery('t-104')).toMatchObject({
      valid: true,
      isExactKey: true,
      exactKeyNormalized: 'T-104',
    });
  });

  it('calls GET /api/v1/tasks/me (NOT /api/v1/my-tasks), clamps size<=50, sets no-store', async () => {
    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValue({
      items: [],
      page: 0,
      size: 50,
      totalElements: 0,
      totalPages: 0,
    } satisfies MyTaskPageResponse);

    await getMyTasks({
      workspaceId: 'ws-1',
      priority: 'HIGH',
      status: 'IN_PROGRESS',
      dueFrom: '2026-12-01',
      dueTo: '2026-12-31',
      sort: 'priority',
      direction: 'desc',
      page: 0,
      size: 200,
    });

    expect(getSpy).toHaveBeenCalledTimes(1);
    const [path, options] = getSpy.mock.calls[0];
    expect(path.startsWith('/api/v1/tasks/me?')).toBe(true);
    expect(path).not.toContain('/api/v1/my-tasks');
    expect(path).toContain('workspaceId=ws-1');
    expect(path).toContain('priority=HIGH');
    expect(path).toContain('status=IN_PROGRESS');
    expect(path).toContain('size=50');
    expect(path).toContain('sort=priority');
    expect(path).toContain('direction=desc');
    expect(options).toEqual(
      expect.objectContaining({ headers: { 'Cache-Control': 'no-store' } }),
    );
    expect(buildMyTasksQueryString({ size: 999 })).toContain('size=50');
  });

  it('rejects invalid search queries and never logs query text', async () => {
    const getSpy = jest.spyOn(apiClient, 'get');
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(searchWorkspaceTasksDiscovery('ws-1', 'ab')).rejects.toThrow();
    expect(getSpy).not.toHaveBeenCalled();

    getSpy.mockResolvedValue({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    } satisfies WorkspaceTaskSearchPageResponse);

    await searchWorkspaceTasksDiscovery('ws-1', 'secret-keyword-xyz');
    expect(getSpy).toHaveBeenCalledWith(
      '/api/v1/workspaces/ws-1/tasks/search?q=secret-keyword-xyz&page=0&size=20',
      expect.objectContaining({ headers: { 'Cache-Control': 'no-store' } }),
    );
    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('caps recent searches at 10 in memory and wipes on account switch or reset', () => {
    const setItemSpy = jest.spyOn(AsyncStorage, 'setItem');

    for (let i = 1; i <= 12; i += 1) {
      useDiscoveryStore.getState().addRecentSearch('ws-1', `query-${i}`);
    }
    const stored = useDiscoveryStore.getState().getRecentSearches('ws-1');
    expect(stored).toHaveLength(10);
    expect(stored[0]).toBe('query-12');
    expect(stored[9]).toBe('query-3');
    // Recent searches must never reach AsyncStorage (other stores, e.g. the M-019 outbox,
    // may legitimately persist their own allowlisted state).
    const leakedWrites = setItemSpy.mock.calls.filter(
      ([key, value]) => key.includes('search') || String(value).includes('query-'),
    );
    expect(leakedWrites).toHaveLength(0);

    // Account switch automatically wipes recent searches.
    useAuthStore.setState({
      user: {
        id: 'user-b',
        email: 'b@devflow.io',
        fullName: 'User B',
        avatarUrl: null,
      },
    });
    expect(useDiscoveryStore.getState().getRecentSearches('ws-1')).toEqual([]);

    useDiscoveryStore.getState().addRecentSearch('ws-1', 'task-b');
    resetDiscoveryStore();
    expect(useDiscoveryStore.getState().getRecentSearches('ws-1')).toEqual([]);
  });

  it('highlights literal substrings safely without regex errors', () => {
    const parts = highlightSearchMatches('Fix [auth]+ (bug)', '[auth]+');
    expect(parts).toEqual([
      { text: 'Fix ', matched: false },
      { text: '[auth]+', matched: true },
      { text: ' (bug)', matched: false },
    ]);
  });
});

describe('M-015 SCR-24, MOD-36 & SCR-25 components', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    resetDiscoveryStore();
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
    useWorkspaceStore.setState({ activeWorkspaceId: 'ws-1', activeBoardId: 'board-1' });
    useAuthStore.setState({
      user: {
        id: 'user-a',
        email: 'a@devflow.io',
        fullName: 'User A',
        avatarUrl: null,
      },
      isAuthenticated: true,
      status: 'authenticated',
      isHydrated: true,
      isLocked: false,
    });
    useDiscoveryStore.getState().syncUser('user-a');
    jest.spyOn(authApi, 'getWorkspaces').mockResolvedValue(WORKSPACES);
  });

  it('SCR-24 renders tasks, handles blockedOnly gap notice & board-cache filtering, and syncs MOD-36', async () => {
    const client = createTestClient();
    client.setQueryData<TaskPageResponse>(
      queryKeys.boards.columnTasks('board-1', 'col-1', 0, 20),
      {
        items: [
          {
            id: 'task-1',
            taskKey: 'T-101',
            columnId: 'col-1',
            statusCategory: 'IN_PROGRESS',
            title: 'Fix OAuth redirect handler',
            priority: 'HIGH',
            assigneeId: 'user-a',
            dueDate: '2026-01-01T12:00:00Z',
            position: 0,
            labels: [],
            issueType: 'TASK',
            storyPoints: 3,
            blockedByCount: 1,
            blocked: true,
            checklistCompleted: 0,
            checklistTotal: 0,
            attachmentCount: 0,
            sprintId: null,
            backlogRank: null,
            startDate: null,
            updatedAt: '2026-01-01T00:00:00Z',
          },
        ],
        page: 0,
        size: 20,
        totalElements: 1,
        totalPages: 1,
      },
    );

    const getSpy = jest.spyOn(apiClient, 'get').mockResolvedValue({
      items: SAMPLE_MY_TASKS,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    } satisfies MyTaskPageResponse);

    const onOpenTask = jest.fn();
    const onOpenSearch = jest.fn();
    const onOpenAiChat = jest.fn();

    const { getByTestId, queryByTestId } = await renderWithProviders(
      <MyTasksScreen
        onOpenTask={onOpenTask}
        onOpenSearch={onOpenSearch}
        onOpenAiChat={onOpenAiChat}
      />,
      client,
    );

    await waitFor(() => expect(getByTestId('my-tasks-card-task-1')).toBeTruthy());
    expect(getByTestId('my-tasks-card-task-2')).toBeTruthy();

    await fireEvent.press(getByTestId('my-tasks-action-search'));
    await fireEvent.press(getByTestId('my-tasks-action-ai'));
    expect(onOpenSearch).toHaveBeenCalledTimes(1);
    expect(onOpenAiChat).toHaveBeenCalledTimes(1);

    // Activate blockedOnly chip -> explicit backend gap banner + filters to blocked task-1 only.
    await fireEvent.press(getByTestId('my-tasks-chip-blocked'));
    await waitFor(() => expect(getByTestId('my-tasks-blocked-gap-banner')).toBeTruthy());
    expect(getByTestId('my-tasks-card-task-1')).toBeTruthy();
    expect(queryByTestId('my-tasks-card-task-2')).toBeNull();

    // Open MOD-36, set priority + sort, apply -> store synced & dot appears.
    await fireEvent.press(getByTestId('my-tasks-action-filter'));
    await waitFor(() => expect(getByTestId('my-tasks-filter-sheet')).toBeTruthy());
    await fireEvent.press(getByTestId('my-tasks-filter-sheet-blocked-toggle'));
    await fireEvent.press(getByTestId('my-tasks-filter-sheet-priority-HIGH'));
    await fireEvent.press(getByTestId('my-tasks-filter-sheet-sort-priority'));
    await fireEvent.press(getByTestId('my-tasks-filter-sheet-direction-desc'));
    await fireEvent.press(getByTestId('my-tasks-filter-sheet-apply'));

    await waitFor(() => {
      const lastCallPath = getSpy.mock.calls[getSpy.mock.calls.length - 1][0];
      expect(lastCallPath).toContain('priority=HIGH');
      expect(lastCallPath).toContain('sort=priority');
      expect(lastCallPath).toContain('direction=desc');
    });
  });

  it('MOD-36 validates due date range before applying', async () => {
    const client = createTestClient();
    const onApply = jest.fn();
    const onClose = jest.fn();

    const { getByTestId } = await renderWithProviders(
      <MyTasksFilterSheet
        visible
        onClose={onClose}
        onApply={onApply}
        onReset={jest.fn()}
        workspaces={WORKSPACES}
        filters={useDiscoveryStore.getState().filters}
      />,
      client,
    );

    await waitFor(() => expect(getByTestId('my-tasks-filter-sheet-due-from')).toBeTruthy());
    await fireEvent.changeText(getByTestId('my-tasks-filter-sheet-due-from'), '2026-12-20');
    await fireEvent.changeText(getByTestId('my-tasks-filter-sheet-due-to'), '2026-12-10');
    await fireEvent.press(getByTestId('my-tasks-filter-sheet-apply'));

    await waitFor(() => expect(getByTestId('my-tasks-filter-sheet-date-error')).toBeTruthy());
    expect(onApply).not.toHaveBeenCalled();
  });

  it('SCR-25 debounces 300ms, aborts superseded request, shows exact-key card for T-104, and handles 404/429/503', async () => {
    jest.useFakeTimers();
    const client = createTestClient();
    const abortedSignals: boolean[] = [];

    const getSpy = jest.spyOn(apiClient, 'get').mockImplementation((path, options) => {
      const signal =
        options && typeof options === 'object' && 'signal' in options
          ? options.signal
          : undefined;
      if (path.includes('q=first')) {
        return new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            abortedSignals.push(true);
            const abortErr = new Error('aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        });
      }
      return Promise.resolve({
        items: [
          {
            taskId: 't-104',
            workspaceId: 'ws-1',
            boardId: 'board-1',
            boardName: 'Core Board',
            taskKey: 'T-104',
            title: 'Handle ETag conflict on save',
            status: 'IN_REVIEW',
            priority: 'URGENT',
            dueDate: null,
          },
          {
            taskId: 't-204',
            workspaceId: 'ws-1',
            boardId: 'board-1',
            boardName: 'Core Board',
            taskKey: 'T-204',
            title: 'Mention T-104 in docs',
            status: 'TODO',
            priority: 'MEDIUM',
            dueDate: null,
          },
        ],
        page: 0,
        size: 20,
        totalElements: 2,
        totalPages: 1,
      } satisfies WorkspaceTaskSearchPageResponse);
    });

    const { getByTestId } = await renderWithProviders(
      <GlobalSearchScreen initialWorkspaceId="ws-1" onBack={jest.fn()} />,
      client,
    );

    // < 3 chars shows hint and sends no request
    await fireEvent.changeText(getByTestId('global-search-input'), 'ab');
    await act(async () => {
      jest.advanceTimersByTime(350);
    });
    expect(getByTestId('search-min-chars-hint')).toBeTruthy();
    expect(getSpy).not.toHaveBeenCalled();

    // First query starts after 300ms
    await fireEvent.changeText(getByTestId('global-search-input'), 'first');
    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    expect(getSpy).toHaveBeenCalledTimes(1);

    // Superseding query aborts the in-flight request
    await fireEvent.changeText(getByTestId('global-search-input'), 'T-104');
    expect(abortedSignals.length).toBeGreaterThanOrEqual(1);

    await act(async () => {
      jest.advanceTimersByTime(300);
    });
    // Flush microtasks + TanStack Query notifyManager timer while fake timers are still active
    for (let i = 0; i < 4; i += 1) {
      await act(async () => {
        await Promise.resolve();
        jest.advanceTimersByTime(25);
      });
    }
    jest.useRealTimers();

    await waitFor(() => expect(getByTestId('search-exact-match-section')).toBeTruthy());
    expect(getByTestId('search-exact-card-t-104')).toBeTruthy();
    expect(getByTestId('search-result-t-204')).toBeTruthy();

    // Error state: 404 IDOR-safe empty state
    getSpy.mockRejectedValueOnce(new ApiError('Not found', 404));
    await fireEvent.press(getByTestId('search-clear-button'));
    await fireEvent.changeText(getByTestId('global-search-input'), 'missing');
    await waitFor(() => expect(getByTestId('search-error-404')).toBeTruthy());

    // Error state: 429 rate limit
    getSpy.mockRejectedValueOnce(
      new ApiError('Rate limited', 429, { status: 429, retryAfterSeconds: 30 }),
    );
    await fireEvent.press(getByTestId('search-clear-button'));
    await fireEvent.changeText(getByTestId('global-search-input'), 'ratelim');
    await waitFor(() => expect(getByTestId('search-error-429')).toBeTruthy());

    // Error state: 503 timeout
    getSpy.mockRejectedValueOnce(new ApiError('Unavailable', 503));
    await fireEvent.press(getByTestId('search-clear-button'));
    await fireEvent.changeText(getByTestId('global-search-input'), 'timeout');
    await waitFor(() => expect(getByTestId('search-error-503')).toBeTruthy());
  });
});
