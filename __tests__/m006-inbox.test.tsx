import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor, within } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { CiFailureSummarySheet } from '@/components/inbox/ci-failure-summary-sheet';
import { NotificationCenterScreen } from '@/components/inbox/notification-center-screen';
import { NotificationPreferencesScreen } from '@/components/inbox/notification-preferences-screen';
import { TriageInboxScreen } from '@/components/inbox/triage-inbox-screen';
import { i18n } from '@/i18n';
import { authApi } from '@/lib/api-client';
import { discoveryApi } from '@/lib/discovery-api';
import { gitciApi } from '@/lib/gitci-api';
import { notificationApi } from '@/lib/notification-api';
import {
  applyRealtimeNotificationToCache,
  clearRealtimeNotificationSeenCache,
} from '@/lib/notifications-realtime';
import { ApiError } from '@/lib/problem-detail';
import * as pushNotifications from '@/lib/push-notifications';
import { queryKeys } from '@/lib/query-keys';
import { getTaskWithEtag } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useNotificationSnoozeStore } from '@/stores/notification-snooze-store';
import { useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider, type ResolvedColorScheme } from '@/theme';
import type {
  NotificationMuteResponse,
  NotificationPage,
  NotificationPreferences,
  NotificationResponse,
} from '@/types/notifications';
import type { WorkspaceSummary } from '@/types/auth';
import type { TaskResponse } from '@/types/task';

jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const MockSwipeable = ReactLib.forwardRef(
    (
      props: {
        children?: ReactNode;
        renderRightActions?: () => ReactNode;
        testID?: string;
      },
      ref: unknown,
    ) => {
      ReactLib.useImperativeHandle(ref, () => ({
        close: jest.fn(),
        openLeft: jest.fn(),
        openRight: jest.fn(),
        reset: jest.fn(),
      }));
      return ReactLib.createElement(
        View,
        { testID: props.testID ?? 'mock-swipeable' },
        props.children,
        props.renderRightActions ? props.renderRightActions() : null,
      );
    },
  );
  MockSwipeable.displayName = 'ReanimatedSwipeable';
  return {
    __esModule: true,
    default: MockSwipeable,
  };
});

jest.mock('@/lib/notification-api', () => ({
  notificationApi: {
    getNotifications: jest.fn(),
    getUnreadCount: jest.fn(),
    markNotificationRead: jest.fn(),
    markAllNotificationsRead: jest.fn(),
    deleteNotification: jest.fn(),
    getNotificationPreferences: jest.fn(),
    updateNotificationPreferences: jest.fn(),
    getMutes: jest.fn(),
    setMute: jest.fn(),
    getDigestPreview: jest.fn(),
    registerDevice: jest.fn(),
    getDevices: jest.fn(),
    deleteDevice: jest.fn(),
  },
}));

jest.mock('@/lib/discovery-api', () => ({
  discoveryApi: { getMyTasks: jest.fn() },
}));

jest.mock('@/lib/gitci-api', () => ({
  gitciApi: {
    getGitCiRepositories: jest.fn(),
    getCiFailureClusters: jest.fn(),
    getTaskGitSummariesBatched: jest.fn(),
  },
}));

jest.mock('@/lib/task-api', () => ({
  ...jest.requireActual<typeof import('@/lib/task-api')>('@/lib/task-api'),
  getTaskWithEtag: jest.fn(),
}));

const mockGetTaskWithEtag = jest.mocked(getTaskWithEtag);
const mockApi = notificationApi as jest.Mocked<typeof notificationApi>;
const mockDiscoveryApi = jest.mocked(discoveryApi);
const mockGitciApi = jest.mocked(gitciApi);

const WS_ID = '11111111-1111-4111-8111-111111111111';
const REPO_ID = '22222222-2222-4222-8222-222222222222';
const TASK_RISK_ID = '33333333-3333-4333-8333-333333333333';
const TASK_PR_ID = '44444444-4444-4444-8444-444444444444';

const REVIEW_TASK: TaskResponse = {
  id: TASK_RISK_ID,
  taskKey: 'T-104',
  columnId: 'col-3',
  boardId: 'board-1',
  workspaceId: WS_ID,
  title: 'Đăng nhập bằng GitHub',
  description: null,
  priority: 'URGENT',
  assigneeId: null,
  assigneeIds: [],
  dueDate: null,
  position: 1000,
  statusCategory: 'IN_REVIEW',
  createdAt: '2026-09-01T00:00:00Z',
  updatedAt: '2026-09-01T00:00:00Z',
  version: 1,
  archived: false,
  archivedAt: null,
  archivedBy: null,
  labels: [],
  issueType: 'TASK',
  storyPoints: null,
  blockedByCount: 0,
  blocked: false,
  checklistCompleted: 0,
  checklistTotal: 0,
  attachmentCount: 0,
  sprintId: null,
  backlogRank: null,
  startDate: null,
};

function createPreferences(
  overrides: Partial<NotificationPreferences> = {},
): NotificationPreferences {
  return {
    version: 3,
    zoneId: 'Asia/Ho_Chi_Minh',
    digestTime: '08:00',
    channels: {
      ASSIGNMENT: { inApp: true, email: 'OFF' },
      COMMENT: { inApp: true, email: 'OFF' },
      MENTION: { inApp: true, email: 'IMMEDIATE' },
      CI_FAILURE: { inApp: true, email: 'OFF' },
      DEADLINE_RISK: { inApp: true, email: 'DAILY' },
    },
    pushEnabled: true,
    quietHoursEnabled: true,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:30',
    criticalBypassEnabled: true,
    snoozeUntil: null,
    ...overrides,
  };
}

function createNotification(
  overrides: Partial<NotificationResponse> = {},
): NotificationResponse {
  return {
    id: 'notif-1',
    eventId: 'evt-1',
    workspaceId: WS_ID,
    type: 'task.comment_mentioned',
    title: '@xuanle2 nhắc đến bạn',
    content: 'Kiểm tra giúp mình thẻ T-104 nhé.',
    referenceId: TASK_RISK_ID,
    isRead: false,
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    readAt: null,
    ...overrides,
  };
}

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

async function renderWithProviders(
  ui: ReactNode,
  options: {
    queryClient?: QueryClient;
    scheme?: ResolvedColorScheme;
  } = {},
) {
  const queryClient = options.queryClient ?? createTestQueryClient();
  const rendered = await render(
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 44, left: 0, right: 0, bottom: 34 },
      }}>
      <QueryClientProvider client={queryClient}>
        <DevFlowThemeProvider forcedScheme={options.scheme ?? 'dark'}>
          {ui}
        </DevFlowThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  return { ...rendered, queryClient };
}

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('vi');
  useLocaleStore.setState({ locale: 'vi' });
  useWorkspaceStore.setState({ activeWorkspaceId: WS_ID, activeBoardId: null });
  useNotificationSnoozeStore.getState().clearAll();
  useSyncStore.getState().reset();

  mockApi.getUnreadCount.mockResolvedValue({ count: 3 });
  mockApi.getNotificationPreferences.mockResolvedValue(createPreferences());
  mockApi.getDevices.mockResolvedValue([
    {
      id: 'dev-1',
      platform: 'ANDROID',
      deviceName: 'Pixel 9 Pro',
      tokenPreview: 'ExpoPush...1234',
      createdAt: new Date().toISOString(),
      lastSeenAt: null,
    },
  ]);
  mockApi.getMutes.mockResolvedValue([]);
});

describe('M-006 SCR-09 Triage Inbox & MOD-04/MOD-05', () => {
  const setupTriageFixtures = () => {
    const overdueIso = new Date(Date.now() - 2 * 3_600_000).toISOString();
    mockApi.getNotifications.mockResolvedValue({
      content: [
        createNotification({
          id: 'n-risk',
          eventId: 'e-risk',
          type: 'risk.deadline_flagged',
          title: 'T-104 nguy cơ trễ hạn',
          content: 'Thẻ T-104 đã quá hạn 2 giờ nhưng vẫn ở Cần làm.',
          referenceId: TASK_RISK_ID,
        }),
        createNotification({
          id: 'n-ci',
          eventId: 'e-ci',
          type: 'ci.failure_summarized',
          title: 'CI #48 thất bại',
          content: 'Thiếu địa chỉ chuyển hướng OAuth.\nMã xác minh PKCE không khớp.',
          referenceId: TASK_RISK_ID,
        }),
        createNotification({
          id: 'n-mention-1',
          eventId: 'e-m1',
          type: 'task.comment_mentioned',
          title: '@minh nhắc đến bạn',
          content: 'Xem lại API giúp mình nhé',
          referenceId: TASK_RISK_ID,
        }),
        createNotification({
          id: 'n-mention-2',
          eventId: 'e-m2',
          type: 'task.comment_mentioned',
          title: '@tuan nhắc đến bạn',
          content: 'Đã cập nhật Postman',
          referenceId: TASK_PR_ID,
        }),
      ],
      page: 0,
      size: 50,
      hasNext: false,
    });

    mockDiscoveryApi.getMyTasks.mockResolvedValue({
      items: [
        {
          taskId: TASK_RISK_ID,
          taskKey: 'T-104',
          title: 'Đăng nhập bằng GitHub',
          columnId: 'col-1',
          boardId: 'board-1',
          boardName: 'Sprint 14',
          workspaceId: WS_ID,
          workspaceName: 'DevFlow Core',
          status: 'TODO',
          priority: 'HIGH',
          dueDate: overdueIso,
          blocked: false,
        },
        {
          taskId: TASK_PR_ID,
          taskKey: 'T-112',
          title: 'Chi tiết công việc',
          columnId: 'col-2',
          boardId: 'board-1',
          boardName: 'Sprint 14',
          workspaceId: WS_ID,
          workspaceName: 'DevFlow Core',
          status: 'IN_REVIEW',
          priority: 'MEDIUM',
          dueDate: new Date(Date.now() + 5 * 24 * 3_600_000).toISOString(),
          blocked: false,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    });

    mockGitciApi.getGitCiRepositories.mockResolvedValue({
      repositories: [
        {
          id: REPO_ID,
          workspaceId: WS_ID,
          boardId: 'board-1',
          repository: 'org/devflow-backend',
          repositoryUrl: 'https://github.com/org/devflow-backend',
          callbackUrl: null,
          status: 'ACTIVE',
          verified: true,
          managedSecret: true,
          lastDeliveryAt: null,
          recentFailureCount: 1,
          previousSecretValidUntil: null,
        },
      ],
    });

    mockGitciApi.getCiFailureClusters.mockResolvedValue({
      items: [
        {
          clusterId: 'cluster-1',
          label: 'AssertionError: redirect_uri missing',
          count: 2,
          latestAt: new Date(Date.now() - 10 * 60_000).toISOString(),
          method: 'STACK_HASH',
          similarity: 0.92,
          attempts: [
            {
              failureId: 'fail-1',
              runId: '49',
              runAttempt: 2,
              occurredAt: new Date().toISOString(),
              method: 'STACK_HASH',
              similarity: 0.92,
            },
          ],
        },
      ],
      hasNext: false,
    });

    mockGitciApi.getTaskGitSummariesBatched.mockResolvedValue({
      [TASK_RISK_ID]: {
        taskId: TASK_RISK_ID,
        commitCount: 2,
        latestCommit: null,
        prCount: 0,
        openPrCount: 0,
        primaryPr: null,
        ci: {
          status: 'FAILED',
          providerConclusion: 'failure',
          failedRunCount: 1,
          runId: '48',
          runAttempt: 2,
          commitSha: '9f3c2a1deadbeef',
          repositoryName: 'org/devflow-backend',
          url: 'https://github.com/org/devflow-backend/actions/runs/1',
          finishedAt: new Date().toISOString(),
          staleForLatestCommit: false,
        },
      },
      [TASK_PR_ID]: {
        taskId: TASK_PR_ID,
        commitCount: 4,
        latestCommit: null,
        prCount: 1,
        openPrCount: 1,
        primaryPr: {
          prNumber: 51,
          title: 'feat: task detail mobile sheet',
          status: 'OPEN',
          url: 'https://github.com/org/devflow-backend/pull/51',
          sourceBranch: 'feat/task-detail',
          updatedAt: new Date().toISOString(),
          repositoryName: 'org/devflow-backend',
        },
        ci: null,
      },
    });
  };

  it('computes all 4 KPIs accurately, opens MOD-04 and MOD-05, and hands off snooze to MOD-06', async () => {
    setupTriageFixtures();
    const onOpenTask = jest.fn();

    const { getByTestId, getByText } = await renderWithProviders(
      <TriageInboxScreen onOpenTask={onOpenTask} />,
    );

    await waitFor(() => {
      expect(getByTestId('triage-kpi-risk-count')).toHaveTextContent('1');
      expect(getByTestId('triage-kpi-ci-count')).toHaveTextContent('2');
      expect(getByTestId('triage-kpi-review-count')).toHaveTextContent('1');
      expect(getByTestId('triage-kpi-mentions-count')).toHaveTextContent('2');
    });

    // Bell numeric badge count
    expect(getByTestId('inbox-bell-unread-badge')).toHaveTextContent('3');

    // Open MOD-04 AI Risk Diagnosis
    await fireEvent.press(getByTestId('triage-open-risk-modal'));
    await waitFor(() => {
      expect(getByTestId('triage-risk-modal')).toBeTruthy();
      expect(getByTestId('triage-risk-modal-status')).toHaveTextContent('Cần làm');
      expect(getByText('Thẻ T-104 đã quá hạn 2 giờ nhưng vẫn ở Cần làm.')).toBeTruthy();
    });

    // Hand off to MOD-06 Snooze & Mute sheet
    await fireEvent.press(getByTestId('triage-risk-modal-snooze'));
    await waitFor(() => {
      expect(getByTestId('triage-snooze-modal')).toBeTruthy();
      expect(getByTestId('triage-snooze-modal-preset-tomorrow')).toHaveTextContent('07:30 mai');
    });
    await fireEvent.press(getByTestId('triage-snooze-modal-close'));

    // Open MOD-05 CI Failure Summary
    await fireEvent.press(getByTestId('triage-open-ci-modal-n-ci'));
    await waitFor(() => {
      expect(getByTestId('triage-ci-modal')).toBeTruthy();
      expect(getByTestId('triage-ci-modal-log-box')).toBeTruthy();
    });

    await fireEvent.press(getByTestId('triage-ci-modal-view-pr'));
    expect(onOpenTask).toHaveBeenCalledWith(TASK_RISK_ID);
  });

  const setupUnassignedRiskAlert = () => {
    setupTriageFixtures();
    mockDiscoveryApi.getMyTasks.mockResolvedValue({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
  };

  it('loads the real task behind a risk alert that is not in my tasks', async () => {
    setupUnassignedRiskAlert();
    mockGetTaskWithEtag.mockResolvedValue({
      data: REVIEW_TASK,
      etag: '"1"',
    });

    const { getByTestId, getByText } = await renderWithProviders(<TriageInboxScreen />);

    await waitFor(() => {
      expect(getByText('Đăng nhập bằng GitHub')).toBeTruthy();
    });
    expect(mockGetTaskWithEtag.mock.calls[0]?.[0]).toBe(TASK_RISK_ID);

    await fireEvent.press(getByTestId('triage-open-risk-modal'));
    await waitFor(() => {
      expect(getByTestId('triage-risk-modal-status')).toHaveTextContent('Duyệt');
    });
    // No due date on the task: the app must not claim it is overdue or due soon.
    expect(getByTestId('triage-risk-modal-due-date')).toHaveTextContent('Chưa đặt hạn');
    expect(getByText('T-104 · Có rủi ro')).toBeTruthy();
    expect(getByTestId('triage-risk-modal-view-task')).toBeTruthy();
  });

  it('shows only the alert content when the referenced task cannot be loaded', async () => {
    setupUnassignedRiskAlert();
    mockGetTaskWithEtag.mockRejectedValue(
      new ApiError('Not Found', 404, { status: 404, code: 'TASK_NOT_FOUND' }),
    );

    const { getByTestId, getByText, queryByTestId } = await renderWithProviders(
      <TriageInboxScreen />,
    );

    await waitFor(() => {
      expect(getByTestId('triage-open-risk-modal')).toBeTruthy();
      expect(mockGetTaskWithEtag).toHaveBeenCalled();
    });
    await fireEvent.press(getByTestId('triage-open-risk-modal'));
    await waitFor(() => {
      expect(getByText('Thẻ T-104 đã quá hạn 2 giờ nhưng vẫn ở Cần làm.')).toBeTruthy();
      expect(queryByTestId('triage-risk-modal-view-task')).toBeNull();
    });
    expect(queryByTestId('triage-risk-modal-status')).toBeNull();
  });

  it('strictly blocks non-github.com URLs and javascript: in MOD-05 and allows valid GitHub Actions URLs', async () => {
    const openUrlSpy = jest
      .spyOn(Linking, 'openURL')
      .mockResolvedValue(true as never);

    const { rerender, getByTestId, queryByTestId } = await renderWithProviders(
      <CiFailureSummarySheet
        visible
        onClose={jest.fn()}
        target={{
          id: 'ci-evil',
          actionsUrl: 'https://evil.example/actions',
          summaryText: 'Test failure',
        }}
      />,
    );

    await fireEvent.press(getByTestId('ci-failure-summary-sheet-open-github'));
    await waitFor(() => {
      expect(getByTestId('ci-failure-summary-sheet-url-error')).toBeTruthy();
    });
    expect(openUrlSpy).not.toHaveBeenCalled();

    await rerender(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 44, left: 0, right: 0, bottom: 34 },
        }}>
        <QueryClientProvider client={createTestQueryClient()}>
          <DevFlowThemeProvider forcedScheme="dark">
            <CiFailureSummarySheet
              visible
              onClose={jest.fn()}
              target={{
                id: 'ci-js',
                actionsUrl: 'javascript:alert(1)',
                summaryText: 'Test failure',
              }}
            />
          </DevFlowThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>,
    );

    await fireEvent.press(getByTestId('ci-failure-summary-sheet-open-github'));
    await waitFor(() => {
      expect(getByTestId('ci-failure-summary-sheet-url-error')).toBeTruthy();
    });
    expect(openUrlSpy).not.toHaveBeenCalled();

    await rerender(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 44, left: 0, right: 0, bottom: 34 },
        }}>
        <QueryClientProvider client={createTestQueryClient()}>
          <DevFlowThemeProvider forcedScheme="dark">
            <CiFailureSummarySheet
              visible
              onClose={jest.fn()}
              target={{
                id: 'ci-valid',
                actionsUrl: 'https://github.com/org/repo/actions/runs/1',
                summaryText: 'Test failure',
              }}
            />
          </DevFlowThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>,
    );

    await waitFor(() => {
      expect(queryByTestId('ci-failure-summary-sheet-url-error')).toBeNull();
    });
    await fireEvent.press(getByTestId('ci-failure-summary-sheet-open-github'));
    await waitFor(() => {
      expect(openUrlSpy).toHaveBeenCalledWith('https://github.com/org/repo/actions/runs/1');
    });

    openUrlSpy.mockRestore();
  });

  it('handles missing activeWorkspaceId gracefully without calling workspace Git/CI endpoints', async () => {
    useWorkspaceStore.setState({ activeWorkspaceId: null, activeBoardId: null });
    mockApi.getNotifications.mockResolvedValue({
      content: [],
      page: 0,
      size: 50,
      hasNext: false,
    });

    const { getByTestId } = await renderWithProviders(<TriageInboxScreen />);

    await waitFor(() => {
      expect(getByTestId('triage-no-workspace-card')).toBeTruthy();
    });
    expect(mockDiscoveryApi.getMyTasks).not.toHaveBeenCalled();
    expect(mockGitciApi.getGitCiRepositories).not.toHaveBeenCalled();
  });

  it('selects the first workspace itself, so the first launch already shows its risks', async () => {
    useWorkspaceStore.setState({ activeWorkspaceId: null, activeBoardId: null });
    useAuthStore.setState({ isAuthenticated: true, isLocked: false });
    const getWorkspaces = jest
      .spyOn(authApi, 'getWorkspaces')
      .mockResolvedValue([{ id: WS_ID } as WorkspaceSummary]);
    try {
      const { queryByTestId } = await renderWithProviders(<TriageInboxScreen />);
      await waitFor(() => expect(useWorkspaceStore.getState().activeWorkspaceId).toBe(WS_ID));
      await waitFor(() =>
        expect(discoveryApi.getMyTasks).toHaveBeenCalledWith(
          expect.objectContaining({ workspaceId: WS_ID }),
          expect.anything(),
        ),
      );
      expect(queryByTestId('triage-no-workspace-card')).toBeNull();
    } finally {
      getWorkspaces.mockRestore();
      useAuthStore.setState({ isAuthenticated: false });
    }
  });

  it('renders empty state when workspace has no actionable items', async () => {
    mockApi.getNotifications.mockResolvedValue({ content: [], page: 0, size: 50, hasNext: false });
    mockDiscoveryApi.getMyTasks.mockResolvedValue({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
    mockGitciApi.getGitCiRepositories.mockResolvedValue({ repositories: [] });

    const { getByTestId, getByText } = await renderWithProviders(<TriageInboxScreen />);

    await waitFor(() => {
      expect(getByTestId('triage-empty-state')).toBeTruthy();
      expect(getByText('Bạn đã xử lý xong mọi việc cần chú ý')).toBeTruthy();
    });
  });

  it.each<ResolvedColorScheme>(['dark', 'light'])(
    'smoke-renders SCR-09 in %s theme with fixed Dawn Gold ticket card',
    async (scheme) => {
      setupTriageFixtures();
      const { getByTestId } = await renderWithProviders(<TriageInboxScreen />, { scheme });

      await waitFor(() => {
        const ticket = getByTestId('triage-risk-ticket-card');
        expect(ticket).toBeTruthy();
        expect(ticket).toHaveStyle({ backgroundColor: '#FFD369' });
      });
    },
  );
});

describe('M-006 SCR-10 Notification Center & Swipe + STOMP dedupe', () => {
  const samplePage: NotificationPage = {
    content: [
      createNotification({
        id: 'notif-ci',
        eventId: 'evt-ci',
        type: 'ci.task_failed',
        title: 'Kiểm thử #48 thất bại',
        content: '<script>alert(1)</script> lỗi build',
        isRead: false,
      }),
      createNotification({
        id: 'notif-mention',
        eventId: 'evt-mention',
        type: 'task.comment_mentioned',
        title: '@xuanle2 nhắc đến bạn',
        content: 'Kiểm tra PR mới nhé',
        isRead: false,
      }),
      createNotification({
        id: 'notif-merged',
        eventId: 'evt-merged',
        type: 'git.pr_merged',
        title: 'Đã hợp nhất PR #47',
        content: 'Thẻ đã hoàn thành',
        isRead: true,
      }),
    ],
    page: 0,
    size: 20,
    hasNext: false,
  };

  it('filters across all 4 chips and renders HTML payload strictly as literal plain Text', async () => {
    mockApi.getNotifications.mockResolvedValue(samplePage);
    mockApi.getUnreadCount.mockResolvedValue({ count: 2 });

    const { getByTestId, queryByTestId, getByText } = await renderWithProviders(
      <NotificationCenterScreen />,
    );

    await waitFor(() => {
      expect(getByTestId('notif-row-notif-ci')).toBeTruthy();
      expect(getByTestId('notif-row-notif-mention')).toBeTruthy();
      expect(getByTestId('notif-row-notif-merged')).toBeTruthy();
    });

    // Dynamic quiet hours from preferences (`07:30`)
    expect(getByTestId('notifications-dnd-status')).toHaveTextContent(
      'Giờ im lặng đến 07:30',
    );

    // Literal plain text XSS assertion
    expect(getByText('<script>alert(1)</script> lỗi build')).toBeTruthy();

    // Unread filter
    await fireEvent.press(getByTestId('notifications-filter-unread'));
    expect(getByTestId('notif-row-notif-ci')).toBeTruthy();
    expect(getByTestId('notif-row-notif-mention')).toBeTruthy();
    expect(queryByTestId('notif-row-notif-merged')).toBeNull();

    // Mentions & PR filter
    await fireEvent.press(getByTestId('notifications-filter-mentions'));
    expect(queryByTestId('notif-row-notif-ci')).toBeNull();
    expect(getByTestId('notif-row-notif-mention')).toBeTruthy();
    expect(getByTestId('notif-row-notif-merged')).toBeTruthy();

    // AI & CI filter
    await fireEvent.press(getByTestId('notifications-filter-ci'));
    expect(getByTestId('notif-row-notif-ci')).toBeTruthy();
    expect(queryByTestId('notif-row-notif-mention')).toBeNull();
    expect(queryByTestId('notif-row-notif-merged')).toBeNull();

    // Back to All
    await fireEvent.press(getByTestId('notifications-filter-all'));
    expect(getByTestId('notif-row-notif-merged')).toBeTruthy();
  });

  it.each([
    ['the task key', 'You were mentioned in a comment on T-001: check SHA-256', 'Cho thẻ T-001'],
    ['a generic label', 'Đổi sang SHA-256 nhé', 'Cho thẻ này'],
  ])('shows %s, never the task UUID, in the snooze sheet', async (_label, content, expected) => {
    mockApi.getNotifications.mockResolvedValue({
      ...samplePage,
      content: [
        createNotification({
          id: 'notif-key',
          type: 'task.comment_mentioned',
          title: 'Comment mention',
          content,
          referenceId: TASK_RISK_ID,
        }),
      ],
    });
    const { findByTestId, getByTestId } = await renderWithProviders(<NotificationCenterScreen />);

    await fireEvent.press(await findByTestId('notif-swipe-snooze-notif-key'));
    const row = getByTestId('notifications-snooze-modal-mute-task');
    expect(row.props.accessibilityLabel).toBe(expected);
    expect(within(row).getByText(expected)).toBeTruthy();
  });

  it('triggers mark read, snooze (MOD-06), delayed delete with Undo cancel, and rollback on delete failure', async () => {
    jest.useFakeTimers();
    try {
      mockApi.getNotifications.mockResolvedValue(samplePage);
      mockApi.getUnreadCount.mockResolvedValue({ count: 2 });
      mockApi.markNotificationRead.mockResolvedValue(
        createNotification({ id: 'notif-mention', isRead: true }),
      );
      mockApi.deleteNotification.mockResolvedValueOnce(undefined);

      const { getByTestId, queryByTestId, queryClient } = await renderWithProviders(
        <NotificationCenterScreen />,
      );

      await waitFor(() => {
        expect(getByTestId('notif-row-notif-mention')).toBeTruthy();
      });

      // Swipe Read
      await fireEvent.press(getByTestId('notif-swipe-read-notif-mention'));
      await waitFor(() => {
        expect(mockApi.markNotificationRead).toHaveBeenCalledWith('notif-mention');
        expect(queryClient.getQueryData(queryKeys.notifications.unreadCount())).toEqual({
          count: 1,
        });
      });

      // Swipe Snooze -> opens MOD-06 -> snoozes item out of list
      await fireEvent.press(getByTestId('notif-swipe-snooze-notif-ci'));
      await waitFor(() => {
        expect(getByTestId('notifications-snooze-modal')).toBeTruthy();
      });
      await fireEvent.press(getByTestId('notifications-snooze-modal-preset-1h'));
      await waitFor(() => {
        expect(queryByTestId('notif-row-notif-ci')).toBeNull();
      });

      // (a) Swipe Delete + Undo within 5s -> cancels timer, restores row, NEVER calls DELETE
      await fireEvent.press(getByTestId('notif-swipe-delete-notif-merged'));
      await waitFor(() => {
        expect(queryByTestId('notif-row-notif-merged')).toBeNull();
        expect(useSyncStore.getState().undoToast?.message).toBe('Đã xóa thông báo');
      });
      expect(mockApi.deleteNotification).not.toHaveBeenCalled();

      await act(async () => {
        const toast = useSyncStore.getState().undoToast;
        useSyncStore.getState().dismissUndoToast(toast?.id);
        await toast?.onUndo();
        jest.advanceTimersByTime(5500);
      });
      await waitFor(() => {
        expect(getByTestId('notif-row-notif-merged')).toBeTruthy();
      });
      expect(mockApi.deleteNotification).not.toHaveBeenCalled();

      // (b) Swipe Delete + let 5s elapse -> fires DELETE /notifications/{id}
      await fireEvent.press(getByTestId('notif-swipe-delete-notif-merged'));
      await waitFor(() => {
        expect(queryByTestId('notif-row-notif-merged')).toBeNull();
      });
      expect(mockApi.deleteNotification).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      await waitFor(() => {
        expect(mockApi.deleteNotification).toHaveBeenCalledTimes(1);
        expect(mockApi.deleteNotification).toHaveBeenCalledWith('notif-merged');
      });

      // (c) Swipe Delete (failure after 5s) -> rolls back row & shows error banner
      mockApi.deleteNotification.mockRejectedValueOnce(new Error('network error'));
      await fireEvent.press(getByTestId('notif-swipe-delete-notif-mention'));
      await waitFor(() => {
        expect(queryByTestId('notif-row-notif-mention')).toBeNull();
      });
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      await waitFor(() => {
        expect(getByTestId('notifications-action-error')).toBeTruthy();
        expect(getByTestId('notif-row-notif-mention')).toBeTruthy();
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('deduplicates duplicate STOMP /user/queue/notifications frames without double-counting unreadCount', async () => {
    mockApi.getNotifications.mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      hasNext: false,
    });
    mockApi.getUnreadCount.mockResolvedValue({ count: 1 });

    const { getByTestId, queryClient } = await renderWithProviders(
      <NotificationCenterScreen />,
    );
    clearRealtimeNotificationSeenCache(queryClient);

    await waitFor(() => {
      expect(getByTestId('notifications-top-bar')).toBeTruthy();
    });

    const stompFrame = {
      id: 'stomp-1',
      eventId: 'evt-stomp-1',
      workspaceId: WS_ID,
      type: 'task.comment_mentioned',
      title: 'Live mention',
      content: 'Realtime check',
      referenceId: TASK_RISK_ID,
      isRead: false,
      createdAt: new Date().toISOString(),
      readAt: null,
    };

    await act(async () => {
      applyRealtimeNotificationToCache(queryClient, stompFrame);
      applyRealtimeNotificationToCache(queryClient, stompFrame);
      applyRealtimeNotificationToCache(queryClient, {
        ...stompFrame,
        id: 'stomp-1-dup-event',
      });
    });

    await waitFor(() => {
      expect(getByTestId('notif-row-stomp-1')).toBeTruthy();
      expect(queryClient.getQueryData(queryKeys.notifications.unreadCount())).toEqual({
        count: 2,
      });
    });
  });
});

describe('Realtime notifications refresh the triage inbox', () => {
  it.each([
    ['ci.task_failed', true],
    ['risk.deadline_flagged', true],
    ['git.pr_opened', true],
    ['task.comment_mentioned', true],
    ['task.status_changed', false],
  ])('%s marks the triage feed stale: %s', (type, stale) => {
    const client = createTestQueryClient();
    const feedKey = queryKeys.triage.feed(undefined, { section: 'notifications' });
    client.setQueryData(feedKey, { content: [] });

    applyRealtimeNotificationToCache(client, {
      id: `n-${type}`,
      eventId: `e-${type}`,
      workspaceId: 'ws-1',
      type,
      title: 'title',
      content: 'content',
      referenceId: 'task-1',
      isRead: false,
      createdAt: '2026-12-28T11:45:42Z',
      readAt: null,
    } as Parameters<typeof applyRealtimeNotificationToCache>[1]);

    const isInvalidated = client.getQueryState(feedKey)?.isInvalidated;
    client.clear();
    expect(isInvalidated).toBe(stale);
  });
});

describe('M-006 SCR-11 Notification Preferences, DND, 409 conflict & Mutes', () => {
  it('validates quietHours start === end, updates criticalBypass with exact 5 categories, and handles 409 conflict rollback', async () => {
    const initialPrefs = createPreferences({
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      criticalBypassEnabled: true,
      version: 5,
    });

    mockApi.getNotificationPreferences.mockResolvedValue(initialPrefs);
    mockApi.updateNotificationPreferences.mockResolvedValueOnce(
      createPreferences({
        ...initialPrefs,
        criticalBypassEnabled: false,
        version: 6,
      }),
    );

    const { getByTestId } = await renderWithProviders(<NotificationPreferencesScreen />);

    await waitFor(() => {
      expect(getByTestId('notification-preferences-quiet-hours-card')).toBeTruthy();
    });

    // Reject start === end client-side (does NOT call PUT)
    await fireEvent.press(getByTestId('notification-preferences-quiet-start-button'));
    await fireEvent.press(getByTestId('notification-preferences-time-preset-07:00'));
    await waitFor(() => {
      expect(getByTestId('notification-preferences-quiet-hours-error')).toBeTruthy();
    });
    expect(mockApi.updateNotificationPreferences).not.toHaveBeenCalled();

    // Update criticalBypassEnabled -> verify exact 5 categories & zero unknown keys
    await fireEvent.press(getByTestId('notification-preferences-critical-bypass-toggle'));
    await waitFor(() => {
      expect(mockApi.updateNotificationPreferences).toHaveBeenCalledTimes(1);
    });
    const sentPayload = mockApi.updateNotificationPreferences.mock.calls[0][0];
    expect(Object.keys(sentPayload.channels).sort()).toEqual([
      'ASSIGNMENT',
      'CI_FAILURE',
      'COMMENT',
      'DEADLINE_RISK',
      'MENTION',
    ]);
    expect(Object.keys(sentPayload).sort()).toEqual([
      'channels',
      'criticalBypassEnabled',
      'digestTime',
      'pushEnabled',
      'quietHoursEnabled',
      'quietHoursEnd',
      'quietHoursStart',
      'snoozeUntil',
      'version',
      'zoneId',
    ]);

    // Trigger HTTP 409 NOTIFICATION_PREFERENCES_CONFLICT -> rollback + refetch + banner
    const callsBeforeConflict = mockApi.getNotificationPreferences.mock.calls.length;
    mockApi.updateNotificationPreferences.mockRejectedValueOnce(
      new ApiError('Conflict', 409, {
        status: 409,
        code: 'NOTIFICATION_PREFERENCES_CONFLICT',
      }),
    );
    await fireEvent.press(getByTestId('notification-preferences-inapp-MENTION'));
    await waitFor(() => {
      expect(getByTestId('notification-preferences-conflict-banner')).toBeTruthy();
      expect(mockApi.getNotificationPreferences.mock.calls.length).toBeGreaterThan(
        callsBeforeConflict,
      );
      expect(
        getByTestId('notification-preferences-inapp-MENTION').props.accessibilityState.checked,
      ).toBe(true);
    });
  });

  it('unmutes entity from Đang tắt tiếng and surfaces OS push permission denied banner', async () => {
    const permSpy = jest
      .spyOn(pushNotifications, 'getPushPermissionStatus')
      .mockResolvedValue('denied');
    const openSettingsSpy = jest
      .spyOn(pushNotifications, 'openNotificationSettings')
      .mockResolvedValue(true);

    const mutes: NotificationMuteResponse[] = [
      {
        workspaceId: WS_ID,
        scope: 'TASK',
        targetId: 'T-119',
        createdAt: new Date().toISOString(),
      },
    ];
    mockApi.getMutes.mockResolvedValueOnce(mutes).mockResolvedValue([]);
    mockApi.setMute.mockResolvedValue(undefined);

    const { getByTestId, queryByTestId } = await renderWithProviders(
      <NotificationPreferencesScreen workspaceId={WS_ID} />,
    );

    await waitFor(() => {
      expect(
        getByTestId('notification-preferences-permission-denied-banner'),
      ).toBeTruthy();
      expect(getByTestId('notification-preferences-unmute-TASK-T-119')).toBeTruthy();
    });

    await fireEvent.press(getByTestId('notification-preferences-open-settings'));
    expect(openSettingsSpy).toHaveBeenCalledTimes(1);

    await fireEvent.press(getByTestId('notification-preferences-unmute-TASK-T-119'));
    await waitFor(() => {
      expect(mockApi.setMute).toHaveBeenCalledWith({
        workspaceId: WS_ID,
        scope: 'TASK',
        targetId: 'T-119',
        muted: false,
      });
      expect(queryByTestId('notification-preferences-unmute-TASK-T-119')).toBeNull();
    });

    permSpy.mockRestore();
    openSettingsSpy.mockRestore();
  });
});
