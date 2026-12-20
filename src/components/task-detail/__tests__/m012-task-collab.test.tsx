import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import * as WebBrowser from 'expo-web-browser';
import type { ReactElement } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  applyOptimisticReactionToggle,
  CommentReactionBar,
} from '@/components/task-detail/comment-reaction-bar';
import {
  deriveMemberHandle,
  EtagConflictDialog,
  filterMentionMembers,
  findActiveMentionToken,
  MentionAutocompletePopup,
} from '@/components/task-detail/mention-and-conflict-modals';
import { PrCheckRunSheet } from '@/components/task-detail/pr-check-run-sheet';
import { TaskCommentsTab } from '@/components/task-detail/task-comments-tab';
import { TaskGitCiTab } from '@/components/task-detail/task-gitci-tab';
import { gitciApi } from '@/lib/gitci-api';
import { ApiError } from '@/lib/problem-detail';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { DevFlowThemeProvider } from '@/theme/theme-provider';
import type {
  PullRequestCheck,
  PullRequestChecksResponse,
  PullRequestPageResponse,
  TaskGitActivityResponse,
} from '@/types/gitci';
import {
  COMMENT_REACTION_EMOJIS,
  type CommentReactionEmoji,
  type TaskCommentPageResponse,
  type TaskCommentResponse,
  type WorkspaceMemberSummary,
} from '@/types/task';

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ''),
}));

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));

jest.mock('@/lib/task-api', () => {
  const actual = jest.requireActual<typeof import('@/lib/task-api')>('@/lib/task-api');
  return {
    ...actual,
    taskApi: {
      ...actual.taskApi,
      listTaskComments: jest.fn(),
      createTaskComment: jest.fn(),
      updateTaskComment: jest.fn(),
      deleteTaskComment: jest.fn(),
      addCommentReaction: jest.fn(),
      removeCommentReaction: jest.fn(),
      getTaskActivity: jest.fn(),
      searchWorkspaceMembers: jest.fn(),
    },
  };
});

jest.mock('@/lib/gitci-api', () => ({
  gitciApi: {
    getTaskPullRequests: jest.fn(),
    getPullRequestChecks: jest.fn(),
    getTaskGitActivity: jest.fn(),
  },
}));

const mockedTaskApi = taskApi as jest.Mocked<typeof taskApi>;
const mockedGitCiApi = gitciApi as jest.Mocked<typeof gitciApi>;
const mockedClipboard = Clipboard as jest.Mocked<typeof Clipboard>;
const mockedWebBrowser = WebBrowser as jest.Mocked<typeof WebBrowser>;

const TASK_ID = '11111111-1111-4111-8111-111111111111';
const BOARD_ID = '22222222-2222-4222-8222-222222222222';
const WORKSPACE_ID = '33333333-3333-4333-8333-333333333333';
const USER_ME_ID = '44444444-4444-4444-8444-444444444444';
const USER_OTHER_ID = '55555555-5555-4555-8555-555555555555';
const USER_ADMIN_ID = '66666666-6666-4666-8666-666666666666';

const SAMPLE_MEMBERS: (WorkspaceMemberSummary & { email?: string; handle?: string })[] = [
  {
    userId: USER_ME_ID,
    fullName: 'Tiến Lâm',
    avatarUrl: null,
    role: 'MEMBER',
    email: 'tienlam15@devflow.vn',
    handle: 'tienlam15',
  },
  {
    userId: USER_OTHER_ID,
    fullName: 'Xuân Lê',
    avatarUrl: null,
    role: 'MEMBER',
    email: 'xuanle2@devflow.vn',
    handle: 'xuanle2',
  },
  {
    userId: USER_ADMIN_ID,
    fullName: 'Anh Lý Tuấn',
    avatarUrl: null,
    role: 'ADMIN',
    email: 'anhlytuan@devflow.vn',
    handle: 'anhlytuan',
  },
];

const BASE_PR = {
  id: 'pr-uuid-48',
  prNumber: 48,
  title: 'Implement GitHub OAuth PKCE on mobile',
  status: 'OPEN',
  repositoryName: 'org/repo',
  url: 'https://github.com/org/repo/pull/48',
};

const SAFE_METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

async function renderWithProviders(ui: ReactElement, client = createTestQueryClient()) {
  const result = await render(
    <SafeAreaProvider initialMetrics={SAFE_METRICS}>
      <DevFlowThemeProvider forcedScheme="dark">
        <QueryClientProvider client={client}>{ui}</QueryClientProvider>
      </DevFlowThemeProvider>
    </SafeAreaProvider>,
  );
  return { ...result, queryClient: client };
}

function makeComment(overrides: Partial<TaskCommentResponse> = {}): TaskCommentResponse {
  return {
    id: 'comment-1',
    taskId: TASK_ID,
    authorId: USER_ME_ID,
    content: 'Xin chào @xuanle2 kiểm tra giúp nhé',
    mentions: [{ userId: USER_OTHER_ID, start: 9, end: 17 }],
    createdAt: '2026-12-20T03:00:00Z',
    updatedAt: '2026-12-20T03:00:00Z',
    editedAt: null,
    version: 1,
    reactions: [],
    ...overrides,
  };
}

function makeCommentPage(items: TaskCommentResponse[]): TaskCommentPageResponse {
  return {
    items,
    page: 0,
    size: 20,
    totalElements: items.length,
    totalPages: 1,
  };
}

function makeEmptyGitActivity(): TaskGitActivityResponse {
  return {
    workspaceId: WORKSPACE_ID,
    taskId: TASK_ID,
    summary: null,
    totalCommits: 0,
    commits: [],
    totalPullRequests: 0,
    pullRequests: [],
    totalCiRuns: 0,
    ciRuns: [],
  };
}

describe('M-012 Task Collaboration (SCR-19, SCR-20, MOD-25, MOD-27)', () => {
  const openUrlSpy = jest.spyOn(Linking, 'openURL');

  beforeEach(() => {
    jest.clearAllMocks();
    useAuthStore.setState({
      status: 'authenticated',
      isAuthenticated: true,
      isHydrated: true,
      isLocked: false,
      user: {
        id: USER_ME_ID,
        email: 'tienlam15@devflow.vn',
        fullName: 'Tiến Lâm',
        avatarUrl: null,
      },
    });
    mockedTaskApi.searchWorkspaceMembers.mockResolvedValue({
      items: SAMPLE_MEMBERS,
      page: 0,
      size: 100,
      totalElements: SAMPLE_MEMBERS.length,
      totalPages: 1,
    });
    mockedTaskApi.getTaskActivity.mockResolvedValue({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
  });

  afterAll(() => {
    openUrlSpy.mockRestore();
  });

  describe('MOD-25 @mention helpers, autocomplete & insert', () => {
    it('filters workspace members by diacritic-insensitive name, email, and handle', () => {
      expect(filterMentionMembers(SAMPLE_MEMBERS, 'xuan').map((m) => m.userId)).toEqual([
        USER_OTHER_ID,
      ]);
      expect(
        filterMentionMembers(SAMPLE_MEMBERS, 'anhlytuan@devflow.vn').map((m) => m.userId),
      ).toEqual([USER_ADMIN_ID]);
      expect(filterMentionMembers(SAMPLE_MEMBERS, '@tienlam15').map((m) => m.userId)).toEqual([
        USER_ME_ID,
      ]);
      expect(deriveMemberHandle(SAMPLE_MEMBERS[1])).toBe('xuanle2');
      expect(findActiveMentionToken('Hello @xu', 9)).toEqual({
        start: 6,
        end: 9,
        query: 'xu',
      });
      expect(findActiveMentionToken('email@domain.com', 16)).toBeNull();
    });

    it('renders MentionAutocompletePopup and inserts @handle into composer', async () => {
      const onSelectMember = jest.fn();
      const popupView = await renderWithProviders(
        <MentionAutocompletePopup
          visible
          query="xu"
          members={SAMPLE_MEMBERS}
          onSelectMember={onSelectMember}
          onClose={jest.fn()}
        />,
      );

      expect(popupView.getByText('Xuân Lê')).toBeTruthy();
      expect(popupView.queryByText('Anh Lý Tuấn')).toBeNull();
      await fireEvent.press(
        popupView.getByTestId(`mention-autocomplete-popup-row-${USER_OTHER_ID}`),
      );
      expect(onSelectMember).toHaveBeenCalledWith(SAMPLE_MEMBERS[1]);
      await popupView.unmount();

      mockedTaskApi.listTaskComments.mockResolvedValue(makeCommentPage([]));
      const onDirtyChange = jest.fn();
      const tabView = await renderWithProviders(
        <TaskCommentsTab
          taskId={TASK_ID}
          boardId={BOARD_ID}
          workspaceId={WORKSPACE_ID}
          onDirtyChange={onDirtyChange}
        />,
      );

      await waitFor(() => {
        expect(mockedTaskApi.searchWorkspaceMembers).toHaveBeenCalled();
      });

      const composer = tabView.getByTestId('task-comments-tab-composer-input');
      await fireEvent.changeText(composer, 'Nhờ @xu');

      await waitFor(() => {
        expect(tabView.getByTestId('task-comments-tab-mention-popup')).toBeTruthy();
      });
      expect(onDirtyChange).toHaveBeenCalledWith(true);

      await fireEvent.press(
        tabView.getByTestId(`task-comments-tab-mention-popup-row-${USER_OTHER_ID}`),
      );
      expect(composer.props.value).toBe('Nhờ @xuanle2 ');
    });
  });

  describe('SCR-19 HTTP 412 conflict, RBAC permissions & draft protection', () => {
    it('preserves draft on HTTP 412 COMMENT_CHANGED during PATCH, copies draft, and reloads', async () => {
      const ownComment = makeComment({ id: 'c-own', authorId: USER_ME_ID, version: 2 });
      const otherComment = makeComment({ id: 'c-other', authorId: USER_OTHER_ID, version: 1 });
      mockedTaskApi.listTaskComments.mockResolvedValue(
        makeCommentPage([ownComment, otherComment]),
      );
      mockedTaskApi.updateTaskComment.mockRejectedValue(
        new ApiError('Comment changed remotely', 412, {
          status: 412,
          code: 'COMMENT_CHANGED',
          detail: 'Comment version mismatch',
        }),
      );

      const { getByTestId, queryByTestId } = await renderWithProviders(
        <TaskCommentsTab
          taskId={TASK_ID}
          boardId={BOARD_ID}
          workspaceId={WORKSPACE_ID}
        />,
      );

      await waitFor(() => {
        expect(getByTestId('task-comments-tab-comment-c-own')).toBeTruthy();
      });

      // Author can edit and delete own comment; non-author MEMBER cannot edit/delete other's comment
      expect(getByTestId('task-comments-tab-comment-c-own-edit')).toBeTruthy();
      expect(getByTestId('task-comments-tab-comment-c-own-delete')).toBeTruthy();
      expect(queryByTestId('task-comments-tab-comment-c-other-edit')).toBeNull();
      expect(queryByTestId('task-comments-tab-comment-c-other-delete')).toBeNull();

      // Enter inline edit and modify draft
      await fireEvent.press(getByTestId('task-comments-tab-comment-c-own-edit'));
      const editInput = getByTestId('task-comments-tab-comment-c-own-edit-input');
      await fireEvent.changeText(editInput, 'Bản nháp quan trọng không được mất');

      // Simulate saving -> sends strong If-Match -> server throws 412
      await fireEvent.press(getByTestId('task-comments-tab-comment-c-own-edit-save'));

      await waitFor(() => {
        expect(mockedTaskApi.updateTaskComment).toHaveBeenCalledWith(
          TASK_ID,
          'c-own',
          { content: 'Bản nháp quan trọng không được mất' },
          '"comment-c-own-v2"',
        );
        expect(getByTestId('task-comments-tab-conflict-dialog')).toBeTruthy();
      });

      // Draft is shown inside EtagConflictDialog and can be copied to clipboard
      expect(getByTestId('task-comments-tab-conflict-dialog-draft-preview')).toBeTruthy();
      await fireEvent.press(getByTestId('task-comments-tab-conflict-dialog-copy'));
      await waitFor(() => {
        expect(mockedClipboard.setStringAsync).toHaveBeenCalledWith(
          'Bản nháp quan trọng không được mất',
        );
      });

      // Reload latest clears dialog and triggers refetch
      const callsBeforeReload = mockedTaskApi.listTaskComments.mock.calls.length;
      await fireEvent.press(getByTestId('task-comments-tab-conflict-dialog-reload'));
      await waitFor(() => {
        expect(mockedTaskApi.listTaskComments.mock.calls.length).toBeGreaterThan(
          callsBeforeReload,
        );
      });
    });

    it('handles HTTP 412 on DELETE with If-Match and allows Workspace ADMIN to delete others comments', async () => {
      useAuthStore.setState({
        user: {
          id: USER_ADMIN_ID,
          email: 'anhlytuan@devflow.vn',
          fullName: 'Anh Lý Tuấn',
          avatarUrl: null,
        },
      });
      const otherComment = makeComment({
        id: 'c-other',
        authorId: USER_OTHER_ID,
        content: 'Bình luận cần xóa',
        version: 4,
      });
      mockedTaskApi.listTaskComments.mockResolvedValue(makeCommentPage([otherComment]));
      mockedTaskApi.deleteTaskComment.mockRejectedValue(
        new ApiError('Comment changed', 412, { status: 412, code: 'COMMENT_CHANGED' }),
      );

      const { getByTestId, queryByTestId } = await renderWithProviders(
        <TaskCommentsTab
          taskId={TASK_ID}
          boardId={BOARD_ID}
          workspaceId={WORKSPACE_ID}
        />,
      );

      await waitFor(() => {
        expect(getByTestId('task-comments-tab-comment-c-other')).toBeTruthy();
      });

      // Admin cannot edit another user's comment, only delete
      expect(queryByTestId('task-comments-tab-comment-c-other-edit')).toBeNull();
      await fireEvent.press(getByTestId('task-comments-tab-comment-c-other-delete'));

      await waitFor(() => {
        expect(getByTestId('task-comments-tab-delete-dialog')).toBeTruthy();
      });
      await fireEvent.press(getByTestId('task-comments-tab-delete-dialog-confirm'));

      await waitFor(() => {
        expect(mockedTaskApi.deleteTaskComment).toHaveBeenCalledWith(
          TASK_ID,
          'c-other',
          '"comment-c-other-v4"',
        );
        expect(getByTestId('task-comments-tab-conflict-dialog')).toBeTruthy();
      });
    });

    it('renders standalone EtagConflictDialog for task resourceKind', async () => {
      const onCopyDraft = jest.fn();
      const onReloadLatest = jest.fn();
      const { getByText, getByTestId } = await renderWithProviders(
        <EtagConflictDialog
          visible
          resourceKind="task"
          draftText="Task draft content"
          onCopyDraft={onCopyDraft}
          onReloadLatest={onReloadLatest}
          onClose={jest.fn()}
        />,
      );

      expect(getByText('Có thay đổi mới')).toBeTruthy();
      expect(getByText('Task draft content')).toBeTruthy();
      await fireEvent.press(getByTestId('etag-conflict-dialog-copy'));
      await waitFor(() => {
        expect(onCopyDraft).toHaveBeenCalledTimes(1);
      });
      await fireEvent.press(getByTestId('etag-conflict-dialog-reload'));
      expect(onReloadLatest).toHaveBeenCalledTimes(1);
    });
  });

  describe('CommentReactionBar PR #91 6-emoji allowlist & optimistic toggles', () => {
    it('supports optimistic add and remove across ALL 6 PR #91 emojis and rejects invalid ones', () => {
      expect(COMMENT_REACTION_EMOJIS).toEqual([
        'THUMBS_UP',
        'HEART',
        'LAUGH',
        'HOORAY',
        'ROCKET',
        'EYES',
      ]);

      for (const emoji of COMMENT_REACTION_EMOJIS) {
        const added = applyOptimisticReactionToggle([], emoji, true);
        expect(added).toEqual([{ emoji, count: 1, reactedByMe: true }]);

        const removed = applyOptimisticReactionToggle(added, emoji, false);
        expect(removed).toEqual([]);
      }

      const initial = [
        { emoji: 'THUMBS_UP' as CommentReactionEmoji, count: 2, reactedByMe: false },
      ];
      expect(applyOptimisticReactionToggle(initial, 'FIRE', true)).toEqual(initial);
      expect(applyOptimisticReactionToggle(initial, 'CLOWN', true)).toEqual(initial);
      expect(applyOptimisticReactionToggle(initial, '💩', true)).toEqual(initial);
    });

    it('renders exactly 6 options in quick picker and toggles via TaskCommentsTab optimistically with rollback on error', async () => {
      const onToggle = jest.fn();
      const bar = await renderWithProviders(
        <CommentReactionBar
          reactions={[{ emoji: 'HEART', count: 3, reactedByMe: true }]}
          onToggleReaction={onToggle}
        />,
      );

      await fireEvent.press(bar.getByTestId('comment-reaction-bar-add'));
      for (const emoji of COMMENT_REACTION_EMOJIS) {
        expect(bar.getByTestId(`comment-reaction-bar-option-${emoji}`)).toBeTruthy();
      }
      await fireEvent.press(bar.getByTestId('comment-reaction-bar-option-ROCKET'));
      expect(onToggle).toHaveBeenCalledWith('ROCKET', true);
      await bar.unmount();

      // Optimistic add then rollback on server rejection inside TaskCommentsTab
      const comment = makeComment({
        id: 'c-react',
        reactions: [{ emoji: 'THUMBS_UP', count: 1, reactedByMe: false }],
      });
      mockedTaskApi.listTaskComments.mockResolvedValue(makeCommentPage([comment]));

      let rejectAdd: ((err: Error) => void) | undefined;
      mockedTaskApi.addCommentReaction.mockImplementation(
        () =>
          new Promise((_resolve, reject) => {
            rejectAdd = reject;
          }),
      );

      const { getByTestId } = await renderWithProviders(
        <TaskCommentsTab
          taskId={TASK_ID}
          boardId={BOARD_ID}
          workspaceId={WORKSPACE_ID}
        />,
      );

      await waitFor(() => {
        expect(
          getByTestId('task-comments-tab-comment-c-react-reactions-pill-THUMBS_UP'),
        ).toBeTruthy();
      });

      await fireEvent.press(
        getByTestId('task-comments-tab-comment-c-react-reactions-pill-THUMBS_UP'),
      );

      // Optimistically highlighted (count becomes 2, selected = true)
      await waitFor(() => {
        const pill = getByTestId(
          'task-comments-tab-comment-c-react-reactions-pill-THUMBS_UP',
        );
        expect(pill.props.accessibilityState.selected).toBe(true);
      });

      // Server rejects -> rolls back cleanly to reactedByMe = false and shows error banner
      await act(async () => {
        rejectAdd?.(
          new ApiError('Forbidden', 403, { status: 403, code: 'COMMENT_ACCESS_DENIED' }),
        );
      });

      await waitFor(() => {
        const pill = getByTestId(
          'task-comments-tab-comment-c-react-reactions-pill-THUMBS_UP',
        );
        expect(pill.props.accessibilityState.selected).toBe(false);
        expect(getByTestId('task-comments-tab-error-banner')).toBeTruthy();
      });
    });
  });

  describe('MOD-27 PrCheckRunSheet SEC-10 URL guard vectors', () => {
    const validUrls: readonly string[] = [
      'https://github.com/org/repo/runs/12345',
      'https://github.com/org/repo/actions/runs/999/job/12345',
      'https://github.com/org/repo/runs/999/jobs/12345',
    ];

    const invalidUrls: readonly string[] = [
      'http://github.com/org/repo/runs/12345',
      'javascript:alert(1)',
      'https://github.com.evil.com/org/repo/runs/12345',
      'https://github.com/org/../repo/runs/12345',
      'https://github.com/other/repo/runs/12345',
      'https://github.com/org/other-repo/runs/12345',
      'https://github.com/org/repo/runs/99999',
      'https://github.com:443/org/repo/runs/12345',
      'https://github.com/org/repo/runs/12345?redirect=https://evil.com',
      'https://github.com/org/repo/runs/12345#fragment',
    ];

    it.each(validUrls)(
      'enables button and opens valid scoped URL via expo-web-browser: %s',
      async (url) => {
        const check: PullRequestCheck = {
          id: '12345',
          name: 'ci/backend-test',
          status: 'COMPLETED',
          conclusion: 'FAILURE',
          durationMillis: 42_000,
          logUrl: null,
          checkUrl: url,
        };
        const { getByTestId, queryByTestId } = await renderWithProviders(
          <PrCheckRunSheet
            visible
            onClose={jest.fn()}
            check={check}
            pr={BASE_PR}
            headSha="9f3c2a1deadbeef"
            branchName="feat/oauth-pkce"
            attemptCount={2}
            taskId={TASK_ID}
            onOpenAiFailureSummary={jest.fn()}
          />,
        );

        expect(queryByTestId('pr-check-run-sheet-security-note')).toBeNull();
        const button = getByTestId('pr-check-run-sheet-open-github');
        expect(button.props.accessibilityState.disabled).toBe(false);

        await fireEvent.press(button);

        await waitFor(() => {
          expect(mockedWebBrowser.openBrowserAsync).toHaveBeenCalledWith(url);
        });
        expect(openUrlSpy).not.toHaveBeenCalled();
      },
    );

    it.each(invalidUrls)(
      'disables button and displays security note for invalid URL: %s',
      async (badUrl) => {
        const check: PullRequestCheck = {
          id: '12345',
          name: 'ci/backend-test',
          status: 'COMPLETED',
          conclusion: 'FAILURE',
          durationMillis: 12_000,
          logUrl: null,
          checkUrl: badUrl,
        };
        const { getByTestId, getByText } = await renderWithProviders(
          <PrCheckRunSheet
            visible
            onClose={jest.fn()}
            check={check}
            pr={BASE_PR}
            taskId={TASK_ID}
          />,
        );

        const button = getByTestId('pr-check-run-sheet-open-github');
        expect(button.props.accessibilityState.disabled).toBe(true);
        expect(getByText('Liên kết ngoài không thuộc GitHub repo hợp lệ.')).toBeTruthy();
        expect(mockedWebBrowser.openBrowserAsync).not.toHaveBeenCalled();
      },
    );
  });

  describe('SCR-20 TaskGitCiTab availability states & full PR/checks rendering', () => {
    it('renders NOT_CONFIGURED hint to connect GitHub in Tab 4', async () => {
      const prPage: PullRequestPageResponse = {
        workspaceId: WORKSPACE_ID,
        taskId: TASK_ID,
        page: 0,
        hasMore: false,
        pullRequests: [BASE_PR],
      };
      const checks: PullRequestChecksResponse = {
        workspaceId: WORKSPACE_ID,
        taskId: TASK_ID,
        prId: BASE_PR.id,
        headSha: '9f3c2a1000000000000000000000000000000001',
        reviewAvailability: 'NOT_CONFIGURED',
        checksAvailability: 'NOT_CONFIGURED',
        reviewers: [],
        checks: [],
      };
      mockedGitCiApi.getTaskPullRequests.mockResolvedValue(prPage);
      mockedGitCiApi.getPullRequestChecks.mockResolvedValue(checks);
      mockedGitCiApi.getTaskGitActivity.mockResolvedValue(makeEmptyGitActivity());

      const { getByTestId } = await renderWithProviders(
        <TaskGitCiTab taskId={TASK_ID} workspaceId={WORKSPACE_ID} />,
      );

      await waitFor(() => {
        expect(getByTestId('task-gitci-tab-reviewers-not-configured')).toBeTruthy();
        expect(getByTestId('task-gitci-tab-checks-not-configured')).toBeTruthy();
      });
    });

    it('renders UNAVAILABLE with Retry button calling checks refetch', async () => {
      mockedGitCiApi.getTaskPullRequests.mockResolvedValue({
        workspaceId: WORKSPACE_ID,
        taskId: TASK_ID,
        page: 0,
        hasMore: false,
        pullRequests: [BASE_PR],
      });
      mockedGitCiApi.getPullRequestChecks.mockResolvedValue({
        workspaceId: WORKSPACE_ID,
        taskId: TASK_ID,
        prId: BASE_PR.id,
        headSha: '9f3c2a1000000000000000000000000000000001',
        reviewAvailability: 'UNAVAILABLE',
        checksAvailability: 'UNAVAILABLE',
        reviewers: [],
        checks: [],
      });
      mockedGitCiApi.getTaskGitActivity.mockResolvedValue(makeEmptyGitActivity());

      const { getByTestId } = await renderWithProviders(
        <TaskGitCiTab taskId={TASK_ID} workspaceId={WORKSPACE_ID} />,
      );

      await waitFor(() => {
        expect(getByTestId('task-gitci-tab-checks-unavailable')).toBeTruthy();
      });

      const initialCalls = mockedGitCiApi.getPullRequestChecks.mock.calls.length;
      await fireEvent.press(getByTestId('task-gitci-tab-checks-retry'));
      await waitFor(() => {
        expect(mockedGitCiApi.getPullRequestChecks.mock.calls.length).toBeGreaterThan(
          initialCalls,
        );
      });
    });

    it('renders full PR card, reviewers, CI checks, MOD-27 sheet, AI summary CTA, and git activity', async () => {
      const onOpenAiFailureSummary = jest.fn();
      mockedGitCiApi.getTaskPullRequests.mockResolvedValue({
        workspaceId: WORKSPACE_ID,
        taskId: TASK_ID,
        page: 0,
        hasMore: false,
        pullRequests: [BASE_PR],
      });
      mockedGitCiApi.getPullRequestChecks.mockResolvedValue({
        workspaceId: WORKSPACE_ID,
        taskId: TASK_ID,
        prId: BASE_PR.id,
        headSha: '9f3c2a1000000000000000000000000000000001',
        reviewAvailability: 'AVAILABLE',
        checksAvailability: 'AVAILABLE',
        reviewers: [
          { login: 'xuanle2', state: 'APPROVED' },
          { login: 'anhlytuan', state: 'CHANGES_REQUESTED' },
          { login: 'tienlam15', state: 'PENDING' },
        ],
        checks: [
          {
            id: '55501',
            name: 'ci/backend-test',
            status: 'COMPLETED',
            conclusion: 'FAILURE',
            durationMillis: 42_000,
            logUrl: null,
            checkUrl: 'https://github.com/org/repo/runs/55501',
          },
        ],
      });
      mockedGitCiApi.getTaskGitActivity.mockResolvedValue({
        workspaceId: WORKSPACE_ID,
        taskId: TASK_ID,
        summary: {
          taskId: TASK_ID,
          commitCount: 3,
          latestCommit: null,
          prCount: 1,
          openPrCount: 1,
          primaryPr: null,
          ci: {
            status: 'FAILED',
            providerConclusion: 'failure',
            failedRunCount: 1,
            runId: '777',
            runAttempt: 2,
            commitSha: '9f3c2a1000000000000000000000000000000001',
            repositoryName: 'org/repo',
            url: 'https://github.com/org/repo/actions/runs/777/attempts/2',
            finishedAt: '2026-12-20T03:00:00Z',
            staleForLatestCommit: false,
          },
        },
        totalCommits: 3,
        commits: [
          {
            sha: '9f3c2a1000000000000000000000000000000001',
            shortSha: '9f3c2a1',
            messagePreview: 'feat: add PKCE callback',
            url: 'https://github.com/org/repo/commit/9f3c2a1000000000000000000000000000000001',
            committedAt: '2026-12-20T02:50:00Z',
            repositoryName: 'org/repo',
          },
        ],
        totalPullRequests: 1,
        pullRequests: [
          {
            prNumber: 48,
            title: BASE_PR.title,
            status: 'OPEN',
            url: BASE_PR.url,
            sourceBranch: 'feat/oauth-pkce',
            updatedAt: '2026-12-20T03:00:00Z',
            repositoryName: 'org/repo',
          },
        ],
        totalCiRuns: 1,
        ciRuns: [
          {
            status: 'FAILED',
            providerConclusion: 'failure',
            runId: '777',
            runAttempt: 2,
            commitSha: '9f3c2a1000000000000000000000000000000001',
            repositoryId: 'repo-1',
            repositoryName: 'org/repo',
            failureId: 'fail-1',
            url: 'https://github.com/org/repo/actions/runs/777/attempts/2',
            startedAt: '2026-12-20T02:55:00Z',
            finishedAt: '2026-12-20T03:00:00Z',
          },
        ],
      });

      const { getByTestId, getByText } = await renderWithProviders(
        <TaskGitCiTab
          taskId={TASK_ID}
          workspaceId={WORKSPACE_ID}
          onOpenAiFailureSummary={onOpenAiFailureSummary}
        />,
      );

      await waitFor(() => {
        expect(getByTestId('task-gitci-tab-pr-card-48')).toBeTruthy();
        expect(getByTestId('task-gitci-tab-reviewer-xuanle2')).toBeTruthy();
        expect(getByTestId('task-gitci-tab-reviewer-anhlytuan')).toBeTruthy();
        expect(getByTestId('task-gitci-tab-reviewer-tienlam15')).toBeTruthy();
        expect(getByTestId('task-gitci-tab-check-row-55501')).toBeTruthy();
        expect(getByTestId('task-gitci-tab-commits-section')).toBeTruthy();
        expect(getByTestId('task-gitci-tab-ci-runs-section')).toBeTruthy();
      });

      expect(getByText('PR #48 · feat/oauth-pkce')).toBeTruthy();
      expect(getByText('3 commits')).toBeTruthy();

      // Summarize failure CTA calls parent callback
      await fireEvent.press(getByTestId('task-gitci-tab-summarize-failure'));
      expect(onOpenAiFailureSummary).toHaveBeenCalledWith(
        expect.objectContaining({
          id: '55501',
          taskId: TASK_ID,
          clusterLabel: 'ci/backend-test',
        }),
      );

      // Tapping check row opens MOD-27 sheet
      await fireEvent.press(getByTestId('task-gitci-tab-check-row-55501'));
      await waitFor(() => {
        expect(getByTestId('task-gitci-tab-check-sheet')).toBeTruthy();
      });

      // Safe PR external link opens via expo-web-browser
      await fireEvent.press(getByTestId('task-gitci-tab-pr-external-48'));
      await waitFor(() => {
        expect(mockedWebBrowser.openBrowserAsync).toHaveBeenCalledWith(BASE_PR.url);
      });
    });
  });
});
