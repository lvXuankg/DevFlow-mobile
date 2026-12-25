import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Dimensions } from 'react-native';

import { BoardEmptyStates } from '@/components/board/board-empty-states';
import { BoardFilterSheet } from '@/components/board/board-filter-sheet';
import { BoardSwitcherSheet } from '@/components/board/board-switcher-sheet';
import { BoardWorkspaceScreen } from '@/components/board/board-workspace-screen';
import { ColumnSettingsSheet } from '@/components/board/column-settings-sheet';
import { KanbanBoardView } from '@/components/board/kanban-board-view';
import { QuickCaptureSheet } from '@/components/board/quick-capture-sheet';
import { changeAppLanguage } from '@/i18n';
import { authApi } from '@/lib/api-client';
import { boardApi } from '@/lib/board-api';
import {
  applyBoardMutationToCache,
  clearBoardRealtimeSeenCache,
} from '@/lib/board-realtime';
import { gitciApi } from '@/lib/gitci-api';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { stompClient } from '@/lib/stomp-client';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useBoardStore } from '@/stores/board-store';
import { useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';
import type {
  BoardFilterPresetResponse,
  BoardResponse,
  BoardSummary,
  ColumnResponse,
  TaskListItem,
  TaskPageResponse,
  TaskTemplateResponse,
} from '@/types/board';
import type { GitCiTaskSummary } from '@/types/gitci';
import type { BoardMutationMessage } from '@/types/realtime';
import type { TaskResponse, WorkspaceMemberSummary } from '@/types/task';

// Mock expo-clipboard (not in global jest.setup.ts)
jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ''),
}));

// Mock sibling Wave 2 components so M-007 tests run cleanly in isolation.
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@/components/board/board-list-view', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    BoardListView: (props: Record<string, unknown>) =>
      ReactLib.createElement(View, { testID: props.testID ?? 'mock-board-list-view' }),
  };
});
jest.mock('@/components/board/bulk-action-sheet', () => ({
  BulkActionSheet: () => null,
}));
jest.mock('@/components/board/board-timeline-view', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    BoardTimelineView: (props: Record<string, unknown>) =>
      ReactLib.createElement(View, { testID: props.testID ?? 'mock-board-timeline-view' }),
  };
});
jest.mock('@/components/board/board-calendar-view', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    BoardCalendarView: (props: Record<string, unknown>) =>
      ReactLib.createElement(View, { testID: props.testID ?? 'mock-board-calendar-view' }),
  };
});
jest.mock('@/components/board/board-more-menu-sheet', () => ({
  BoardMoreMenuSheet: () => null,
}));
jest.mock('@/components/board/create-board-modal', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  return {
    CreateBoardModal: (props: { visible?: boolean }) =>
      props.visible
        ? ReactLib.createElement(View, { testID: 'mock-create-board-modal' })
        : null,
  };
});
/* eslint-enable @typescript-eslint/no-require-imports */

jest.mock('@/components/task-detail/schedule-estimation-sheet', () => ({
  ScheduleEstimationSheet: () => null,
}));

const WORKSPACE_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const BOARD_ID_1 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1';
const BOARD_ID_2 = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2';
const COL_TODO = 'cccccccc-cccc-cccc-cccc-ccccccccccc1';
const COL_PROGRESS = 'cccccccc-cccc-cccc-cccc-ccccccccccc2';
const TASK_ID_1 = '11111111-1111-1111-1111-111111111111';
const TASK_ID_2 = '22222222-2222-2222-2222-222222222222';
const USER_ID_ME = '99999999-9999-9999-9999-999999999999';

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

async function renderWithProviders(ui: ReactNode, client = createTestQueryClient()) {
  const result = await render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider>{ui}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
  return { ...result, queryClient: client };
}

function makeColumn(overrides: Partial<ColumnResponse> = {}): ColumnResponse {
  return {
    id: overrides.id ?? COL_TODO,
    boardId: overrides.boardId ?? BOARD_ID_1,
    name: overrides.name ?? 'Cần làm',
    position: overrides.position ?? 0,
    statusCategory: overrides.statusCategory ?? 'TODO',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    wipLimit: overrides.wipLimit ?? null,
  };
}

function makeTask(overrides: Partial<TaskListItem> = {}): TaskListItem {
  return {
    id: overrides.id ?? TASK_ID_1,
    taskKey: overrides.taskKey ?? 'T-104',
    columnId: overrides.columnId ?? COL_TODO,
    title: overrides.title ?? 'Đăng nhập bằng GitHub trên điện thoại',
    priority: overrides.priority ?? 'HIGH',
    assigneeId: overrides.assigneeId ?? USER_ID_ME,
    assigneeIds: overrides.assigneeIds ?? [overrides.assigneeId ?? USER_ID_ME],
    dueDate: overrides.dueDate ?? '2026-12-30T10:00:00Z',
    position: overrides.position ?? 0,
    statusCategory: overrides.statusCategory ?? 'TODO',
    updatedAt: overrides.updatedAt ?? '2026-12-10T10:00:00Z',
    labels: overrides.labels ?? [],
    issueType: overrides.issueType ?? 'FEATURE',
    storyPoints: overrides.storyPoints ?? 5,
    blockedByCount: overrides.blockedByCount ?? 0,
    blocked: overrides.blocked ?? false,
    checklistCompleted: overrides.checklistCompleted ?? 1,
    checklistTotal: overrides.checklistTotal ?? 3,
    attachmentCount: overrides.attachmentCount ?? 0,
    sprintId: overrides.sprintId ?? null,
    backlogRank: overrides.backlogRank ?? null,
    startDate: overrides.startDate ?? null,
  };
}

function makeTaskResponse(overrides: Partial<TaskResponse> = {}): TaskResponse {
  const base = makeTask(overrides);
  return {
    ...base,
    boardId: overrides.boardId ?? BOARD_ID_1,
    workspaceId: overrides.workspaceId ?? WORKSPACE_ID,
    description: overrides.description ?? 'Mô tả công việc',
    createdAt: '2026-12-01T00:00:00Z',
    version: overrides.version ?? 2,
    archived: overrides.archived ?? false,
    archivedAt: overrides.archivedAt ?? null,
    archivedBy: overrides.archivedBy ?? null,
  };
}

function makeBoardSummary(overrides: Partial<BoardSummary> = {}): BoardSummary {
  return {
    id: overrides.id ?? BOARD_ID_1,
    workspaceId: overrides.workspaceId ?? WORKSPACE_ID,
    name: overrides.name ?? 'DevFlow Mobile',
    description: overrides.description ?? 'Bảng phát triển ứng dụng',
    archived: overrides.archived ?? false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: overrides.updatedAt ?? '2026-12-01T00:00:00Z',
  };
}

function makeBoardDetail(overrides: Partial<BoardResponse> = {}): BoardResponse {
  return {
    ...makeBoardSummary(overrides),
    columns: overrides.columns ?? [
      makeColumn({ id: COL_TODO, name: 'Cần làm', position: 0, statusCategory: 'TODO' }),
      makeColumn({
        id: COL_PROGRESS,
        name: 'Đang làm',
        position: 1,
        statusCategory: 'IN_PROGRESS',
        wipLimit: 4,
      }),
    ],
  };
}

const MEMBERS: WorkspaceMemberSummary[] = [
  { userId: USER_ID_ME, fullName: 'Tien Lam', avatarUrl: null, role: 'OWNER' },
  {
    userId: '88888888-8888-8888-8888-888888888888',
    fullName: 'Xuan Le',
    avatarUrl: null,
    role: 'MEMBER',
  },
];

beforeEach(async () => {
  jest.clearAllMocks();
  await changeAppLanguage('vi');
  useWorkspaceStore.getState().reset();
  useBoardStore.getState().reset();
  useSyncStore.getState().reset();
  useAuthStore.setState({
    status: 'authenticated',
    isAuthenticated: true,
    isHydrated: true,
    isLocked: false,
    user: {
      id: USER_ID_ME,
      email: 'tien@devflow.local',
      fullName: 'Tien Lam',
      avatarUrl: null,
    },
  });
});

describe('M-007 KanbanBoardView', () => {
  it('uses 88vw column width, syncs column pills two ways, highlights WIP exceeded, and paginates', async () => {
    const columns = [
      makeColumn({ id: COL_TODO, name: 'Cần làm', position: 0, statusCategory: 'TODO' }),
      makeColumn({
        id: COL_PROGRESS,
        name: 'Đang làm',
        position: 1,
        statusCategory: 'IN_PROGRESS',
        wipLimit: 2,
      }),
    ];
    const tasksTodo = [makeTask({ id: TASK_ID_1, taskKey: 'T-101', columnId: COL_TODO })];
    const tasksProgress = [
      makeTask({ id: TASK_ID_2, taskKey: 'T-104', columnId: COL_PROGRESS }),
    ];
    const gitSummary: Record<string, GitCiTaskSummary> = {
      [TASK_ID_2]: {
        taskId: TASK_ID_2,
        commitCount: 1,
        latestCommit: null,
        prCount: 1,
        openPrCount: 0,
        primaryPr: {
          prNumber: 48,
          title: 'feat: oauth pkce',
          status: 'MERGED',
          url: 'https://github.com/org/repo/pull/48',
          sourceBranch: 'feat/oauth-pkce',
          updatedAt: '2026-12-10T10:00:00Z',
          repositoryName: 'org/repo',
        },
        ci: {
          status: 'FAILED',
          providerConclusion: 'failure',
          failedRunCount: 2,
          runId: '99',
          runAttempt: 1,
          commitSha: 'abcdef123456',
          repositoryName: 'org/repo',
          url: null,
          finishedAt: null,
          staleForLatestCommit: false,
        },
      },
    };

    const onActiveColumnIndexChange = jest.fn();
    const onLoadMore = jest.fn();
    const onOpenTask = jest.fn();
    const onLongPressTask = jest.fn();

    const { getByTestId, getByText } = await renderWithProviders(
      <KanbanBoardView
        boardId={BOARD_ID_1}
        columns={columns}
        tasksByColumnId={{
          [COL_TODO]: tasksTodo,
          [COL_PROGRESS]: tasksProgress,
        }}
        totalCountByColumnId={{
          [COL_TODO]: 5,
          [COL_PROGRESS]: 3,
        }}
        loadedCountByColumnId={{
          [COL_TODO]: 1,
          [COL_PROGRESS]: 1,
        }}
        hasMoreByColumnId={{
          [COL_TODO]: true,
          [COL_PROGRESS]: false,
        }}
        loadingMoreByColumnId={{}}
        membersById={{ [USER_ID_ME]: MEMBERS[0] }}
        gitSummariesByTaskId={gitSummary}
        currentUserId={USER_ID_ME}
        activeColumnIndex={0}
        onActiveColumnIndexChange={onActiveColumnIndexChange}
        onLoadMore={onLoadMore}
        onOpenTask={onOpenTask}
        onLongPressTask={onLongPressTask}
        onOpenColumnSettings={jest.fn()}
        onAddColumn={jest.fn()}
        onQuickAddTask={jest.fn()}
        testID="kanban"
      />,
    );

    const expectedWidth = Math.max(
      240,
      Math.round(Dimensions.get('window').width * 0.88),
    );
    const todoCol = getByTestId(`kanban-column-${COL_TODO}`);
    expect(todoCol.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: expectedWidth })]),
    );

    // Horizontal list snaps at 88vw + 12px gap
    const horizontalList = getByTestId('kanban-columns-list');
    expect(horizontalList.props.snapToInterval).toBe(expectedWidth + 12);

    // WIP warning shown when total (3) > wipLimit (2)
    expect(getByText('3/2 thẻ')).toBeTruthy();
    expect(getByText('Đang làm 3/2')).toBeTruthy();

    // Git/PR/CI enrichment badges rendered
    expect(getByText('PR #48')).toBeTruthy();
    expect(getByText('2 lỗi kiểm thử')).toBeTruthy();

    // Tapping pill syncs active column index
    await fireEvent.press(getByTestId(`kanban-pill-${COL_PROGRESS}`));
    expect(onActiveColumnIndexChange).toHaveBeenCalledWith(1);

    // Swiping horizontal list syncs active column index back
    await fireEvent(horizontalList, 'momentumScrollEnd', {
      nativeEvent: {
        contentOffset: { x: expectedWidth + 12, y: 0 },
      },
    });
    expect(onActiveColumnIndexChange).toHaveBeenLastCalledWith(1);

    // Pagination CTA fires onLoadMore with remaining count (5 - 1 = 4)
    expect(getByText('Xem thêm 4 thẻ')).toBeTruthy();
    await fireEvent.press(getByTestId(`kanban-load-more-${COL_TODO}`));
    expect(onLoadMore).toHaveBeenCalledWith(COL_TODO);

    // Tap opens task, long-press triggers haptics + quick actions
    await fireEvent.press(getByTestId('kanban-card-T-101'));
    expect(onOpenTask).toHaveBeenCalledWith(TASK_ID_1);

    await fireEvent(getByTestId('kanban-card-T-104'), 'longPress');
    expect(Haptics.impactAsync).toHaveBeenCalled();
    expect(onLongPressTask).toHaveBeenCalledWith(tasksProgress[0]);
  });
});

describe('M-007 BoardFilterSheet (MOD-08)', () => {
  it('applies all 7 filter criteria and supports preset save/delete', async () => {
    const columns = [makeColumn({ id: COL_TODO, name: 'Cần làm' })];
    const presets: BoardFilterPresetResponse[] = [
      {
        id: 'preset-1',
        boardId: BOARD_ID_1,
        ownerUserId: USER_ID_ME,
        scope: 'USER',
        name: 'Lỗi khẩn cấp',
        criteria: { priority: 'URGENT', issueType: 'BUG' },
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      },
    ];
    const onApplyFilters = jest.fn();
    const onSavePreset = jest.fn();
    const onDeletePreset = jest.fn();
    const onClose = jest.fn();

    const { getByTestId } = await renderWithProviders(
      <BoardFilterSheet
        visible
        onClose={onClose}
        boardId={BOARD_ID_1}
        columns={columns}
        labels={[{ id: 'lbl-1', name: 'Bảo mật', color: '#6366F1' }]}
        members={MEMBERS}
        currentUserId={USER_ID_ME}
        filters={{}}
        presets={presets}
        canManageBoardPresets
        onApplyFilters={onApplyFilters}
        onResetFilters={jest.fn()}
        onApplyPreset={jest.fn()}
        onSavePreset={onSavePreset}
        onDeletePreset={onDeletePreset}
        testID="flt"
      />,
    );

    await fireEvent.changeText(getByTestId('flt-search'), 'oauth');
    await fireEvent.press(getByTestId('flt-assigned-to-me'));
    await fireEvent.press(getByTestId('flt-blocked-only'));
    await fireEvent.press(getByTestId(`flt-column-${COL_TODO}`));
    await fireEvent.press(getByTestId('flt-priority-URGENT'));
    await fireEvent.press(getByTestId('flt-due-OVERDUE'));
    await fireEvent.press(getByTestId('flt-type-BUG'));
    await fireEvent.press(getByTestId('flt-label-lbl-1'));

    // Save preset with BOARD scope
    await fireEvent.changeText(getByTestId('flt-preset-name'), 'Sprint blocker');
    await fireEvent.press(getByTestId('flt-scope-board'));
    await fireEvent.press(getByTestId('flt-save-preset'));
    expect(onSavePreset).toHaveBeenCalledWith(
      'Sprint blocker',
      'BOARD',
      expect.objectContaining({
        text: 'oauth',
        columnId: COL_TODO,
        assigneeId: 'me',
        priority: 'URGENT',
        due: 'OVERDUE',
        issueType: 'BUG',
        blockedOnly: true,
        labelIds: ['lbl-1'],
      }),
    );

    // Delete existing preset
    await fireEvent.press(getByTestId('flt-delete-preset-preset-1'));
    expect(onDeletePreset).toHaveBeenCalledWith('preset-1');

    // Apply filters
    await fireEvent.press(getByTestId('flt-apply'));
    expect(onApplyFilters).toHaveBeenCalledWith({
      text: 'oauth',
      columnId: COL_TODO,
      assigneeId: 'me',
      priority: 'URGENT',
      due: 'OVERDUE',
      issueType: 'BUG',
      blockedOnly: true,
      labelIds: ['lbl-1'],
    });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('M-007 BoardEmptyStates (SCR-16 all 4 variants)', () => {
  it('renders no-boards, no-columns, archived, and offline variants cleanly', async () => {
    const onCreateBoard = jest.fn();
    const onSeedDefaultColumns = jest.fn();
    const onAddFirstColumn = jest.fn();
    const onRestoreBoard = jest.fn();
    const onRetry = jest.fn();

    const noBoards = await renderWithProviders(
      <BoardEmptyStates variant="no-boards" onCreateBoard={onCreateBoard} />,
    );
    expect(noBoards.getByTestId('board-state-no-boards-artwork')).toBeTruthy();
    await fireEvent.press(noBoards.getByTestId('board-state-no-boards-cta'));
    expect(onCreateBoard).toHaveBeenCalled();
    await noBoards.unmount();

    const noCols = await renderWithProviders(
      <BoardEmptyStates
        variant="no-columns"
        onSeedDefaultColumns={onSeedDefaultColumns}
        onAddFirstColumn={onAddFirstColumn}
      />,
    );
    await fireEvent.press(noCols.getByTestId('board-state-no-columns-seed'));
    expect(onSeedDefaultColumns).toHaveBeenCalled();
    await fireEvent.press(noCols.getByTestId('board-state-no-columns-add'));
    expect(onAddFirstColumn).toHaveBeenCalled();
    await noCols.unmount();

    const archivedAdmin = await renderWithProviders(
      <BoardEmptyStates
        variant="archived"
        boardName="Legacy Board"
        canRestore
        onRestoreBoard={onRestoreBoard}
      />,
    );
    await fireEvent.press(archivedAdmin.getByTestId('board-state-archived-restore'));
    expect(onRestoreBoard).toHaveBeenCalled();
    await archivedAdmin.unmount();

    const archivedMember = await renderWithProviders(
      <BoardEmptyStates
        variant="archived"
        boardName="Legacy Board"
        canRestore={false}
        onRestoreBoard={onRestoreBoard}
      />,
    );
    expect(archivedMember.queryByTestId('board-state-archived-restore')).toBeNull();
    await archivedMember.unmount();

    const offline = await renderWithProviders(
      <BoardEmptyStates
        variant="offline"
        lastSyncedAt="2026-12-20T09:15:00Z"
        onRetry={onRetry}
      />,
    );
    expect(offline.getByTestId('board-state-offline-artwork')).toBeTruthy();
    await fireEvent.press(offline.getByTestId('board-state-offline-retry'));
    expect(onRetry).toHaveBeenCalled();
    await offline.unmount();
  });
});

describe('M-007 BoardSwitcherSheet, QuickCaptureSheet & ColumnSettingsSheet', () => {
  it('toggles collapsible archived boards in MOD-07 switcher', async () => {
    const onSelectBoard = jest.fn();
    const { getByTestId, queryByTestId } = await renderWithProviders(
      <BoardSwitcherSheet
        visible
        onClose={jest.fn()}
        workspaceName="DevFlow Core"
        memberCount={4}
        boards={[
          makeBoardSummary({ id: BOARD_ID_1, name: 'Active Sprint', archived: false }),
          makeBoardSummary({ id: BOARD_ID_2, name: 'Old Sprint', archived: true }),
        ]}
        activeBoardId={BOARD_ID_1}
        onSelectBoard={onSelectBoard}
        onOpenCreateBoard={jest.fn()}
        onSwitchWorkspace={jest.fn()}
        testID="sw"
      />,
    );

    expect(queryByTestId(`sw-board-${BOARD_ID_2}`)).toBeNull();
    await fireEvent.press(getByTestId('sw-toggle-archived'));
    expect(getByTestId(`sw-board-${BOARD_ID_2}`)).toBeTruthy();
    await fireEvent.press(getByTestId(`sw-board-${BOARD_ID_2}`));
    expect(onSelectBoard).toHaveBeenCalledWith(BOARD_ID_2);
  });

  it('creates task from template in MOD-09 QuickCaptureSheet', async () => {
    const template: TaskTemplateResponse = {
      id: 'tpl-bug',
      boardId: BOARD_ID_1,
      name: 'Báo lỗi',
      descriptionTemplate: 'Các bước tái hiện:',
      defaultIssueType: 'BUG',
      defaultPriority: 'HIGH',
      defaultStoryPoints: 3,
      checklistItems: ['Tái hiện lỗi'],
      builtIn: true,
      builtInKey: 'BUG',
      createdBy: null,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    };
    const spyFromTemplate = jest
      .spyOn(taskApi, 'createTaskFromTemplate')
      .mockResolvedValueOnce(makeTaskResponse({ id: 'new-task-1' }));
    const onCreated = jest.fn();

    const { getByTestId } = await renderWithProviders(
      <QuickCaptureSheet
        visible
        onClose={jest.fn()}
        boardId={BOARD_ID_1}
        columns={[makeColumn({ id: COL_TODO, name: 'Cần làm' })]}
        defaultColumnId={COL_TODO}
        templates={[template]}
        members={MEMBERS}
        onCreated={onCreated}
        testID="qc"
      />,
    );

    await fireEvent.press(getByTestId('qc-template-tpl-bug'));
    await fireEvent.changeText(getByTestId('qc-title'), 'Crash khi mở board');
    await fireEvent.press(getByTestId('qc-submit'));

    await waitFor(() => {
      expect(spyFromTemplate).toHaveBeenCalledWith(
        COL_TODO,
        expect.objectContaining({
          templateId: 'tpl-bug',
          title: 'Crash khi mở board',
          issueType: 'BUG',
          priority: 'HIGH',
          storyPoints: 3,
        }),
      );
      expect(onCreated).toHaveBeenCalledWith('new-task-1');
    });
  });

  it('validates WIP limit 1..500 and handles non-empty delete error in MOD-12 ColumnSettingsSheet', async () => {
    const column = makeColumn({ id: COL_PROGRESS, name: 'Đang làm', position: 1, wipLimit: 4 });
    const reorderSpy = jest
      .spyOn(boardApi, 'reorderColumn')
      .mockResolvedValueOnce([column]);
    const deleteSpy = jest
      .spyOn(boardApi, 'deleteColumn')
      .mockRejectedValueOnce(
        new ApiError('Column not empty', 409, { code: 'COLUMN_NOT_EMPTY', status: 409 }),
      );

    const { getByTestId, getByText } = await renderWithProviders(
      <ColumnSettingsSheet
        visible
        onClose={jest.fn()}
        boardId={BOARD_ID_1}
        column={column}
        columnCount={3}
        columnIndex={1}
        testID="cs"
      />,
    );

    // Invalid WIP limit (> 500)
    await fireEvent.changeText(getByTestId('cs-wip'), '999');
    await fireEvent.press(getByTestId('cs-save'));
    expect(getByTestId('cs-wip-helper').props.children).toBe('Giới hạn số thẻ (1–500)');

    // Reorder left
    await fireEvent.press(getByTestId('cs-move-left'));
    await waitFor(() => {
      expect(reorderSpy).toHaveBeenCalledWith(COL_PROGRESS, { position: 0 });
    });

    // Delete non-empty column displays RFC 7807 message
    await fireEvent.press(getByTestId('cs-delete'));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith(COL_PROGRESS);
      expect(
        getByText('Hãy chuyển hết thẻ sang cột khác trước khi xóa cột này.'),
      ).toBeTruthy();
    });
  });
});

describe('M-007 BoardWorkspaceScreen optimistic move, archive undo, STOMP idempotency & cleanup', () => {
  const onNavigateBoardSection = jest.fn();

  function setupBoardMocks() {
    jest.spyOn(authApi, 'getWorkspaces').mockResolvedValue([
      {
        id: WORKSPACE_ID,
        name: 'DevFlow Team',
        slug: 'devflow-team',
        role: 'OWNER',
        createdAt: '2026-12-01T00:00:00Z',
        defaultBoardId: BOARD_ID_1,
      },
    ]);
    jest.spyOn(boardApi, 'listWorkspaceBoards').mockResolvedValue({
      items: [makeBoardSummary()],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    const detail = makeBoardDetail();
    jest.spyOn(boardApi, 'getBoard').mockResolvedValue(detail);
    jest.spyOn(boardApi, 'listColumns').mockResolvedValue(detail.columns);
    jest.spyOn(boardApi, 'listBoardLabels').mockResolvedValue([]);
    jest.spyOn(boardApi, 'listTaskTemplates').mockResolvedValue([]);
    jest.spyOn(boardApi, 'listFilterPresets').mockResolvedValue({
      boardId: BOARD_ID_1,
      presets: [],
    });
    jest.spyOn(boardApi, 'getBoardPresence').mockResolvedValue({
      boardId: BOARD_ID_1,
      activeUserIds: [USER_ID_ME],
      memberCount: 1,
      updatedAt: '2026-12-10T10:00:00Z',
    });
    jest.spyOn(taskApi, 'searchWorkspaceMembers').mockResolvedValue({
      items: MEMBERS,
      page: 0,
      size: 100,
      totalElements: MEMBERS.length,
      totalPages: 1,
    });
    jest.spyOn(taskApi, 'getTaskWatchers').mockResolvedValue({
      taskId: TASK_ID_1,
      watcherCount: 1,
      watching: false,
      watcherIds: [],
    });
    jest.spyOn(gitciApi, 'getTaskGitSummariesBatched').mockResolvedValue({});

    const todoTask = makeTask({
      id: TASK_ID_1,
      taskKey: 'T-104',
      columnId: COL_TODO,
      position: 0,
    });
    jest.spyOn(boardApi, 'listColumnTasks').mockImplementation(async (colId) => {
      if (colId === COL_TODO) {
        return {
          items: [todoTask],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        };
      }
      return {
        items: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 1,
      };
    });

    return { todoTask };
  }

  it('hands the Plan, Reports and Automation tabs over to their own screens', async () => {
    setupBoardMocks();
    onNavigateBoardSection.mockClear();
    jest.spyOn(stompClient, 'subscribeBoard').mockReturnValue(jest.fn());
    jest.spyOn(stompClient, 'subscribeBoardPresence').mockReturnValue(jest.fn());

    const { getByTestId, unmount } = await renderWithProviders(
      <BoardWorkspaceScreen
        onOpenTask={jest.fn()}
        onNavigateBoardSection={onNavigateBoardSection}
        onNavigateBoardAdmin={jest.fn()}
      />,
    );
    await waitFor(() => {
      expect(getByTestId('board-kanban-view-card-T-104')).toBeTruthy();
    });

    for (const section of ['plan', 'reports', 'automation']) {
      await fireEvent.press(getByTestId(`board-screen-sub-nav-tab-${section}`));
      expect(onNavigateBoardSection).toHaveBeenLastCalledWith(BOARD_ID_1, section);
    }

    await unmount();
  });

  it('performs optimistic move with 5s UndoToast and rolls back on failure', async () => {
    const { todoTask } = setupBoardMocks();
    const unsubBoard = jest.fn();
    const unsubPresence = jest.fn();
    jest.spyOn(stompClient, 'subscribeBoard').mockReturnValue(unsubBoard);
    jest.spyOn(stompClient, 'subscribeBoardPresence').mockReturnValue(unsubPresence);

    const moveSpy = jest.spyOn(taskApi, 'moveTask').mockResolvedValue({
      task: makeTaskResponse({ columnId: COL_PROGRESS, position: 0 }),
      sourceColumnId: COL_TODO,
      destinationColumnId: COL_PROGRESS,
    });

    const { getByTestId, queryClient, unmount } = await renderWithProviders(
      <BoardWorkspaceScreen
        onOpenTask={jest.fn()}
        onNavigateBoardSection={onNavigateBoardSection}
        onNavigateBoardAdmin={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(getByTestId('board-kanban-view-card-T-104')).toBeTruthy();
    });

    // Long-press card -> MOD-10 -> Move to IN_PROGRESS
    await fireEvent(getByTestId('board-kanban-view-card-T-104'), 'longPress');
    await waitFor(() => {
      expect(getByTestId(`card-quick-actions-sheet-move-${COL_PROGRESS}`)).toBeTruthy();
    });
    await fireEvent.press(getByTestId(`card-quick-actions-sheet-move-${COL_PROGRESS}`));

    await waitFor(() => {
      expect(moveSpy).toHaveBeenCalledWith(todoTask.id, {
        columnId: COL_PROGRESS,
        position: 0,
      });
    });

    const toast = useSyncStore.getState().undoToast;
    expect(toast).not.toBeNull();
    expect(toast?.durationMs).toBe(5000);

    // Execute Undo -> restores source column & position
    await act(async () => {
      await toast?.onUndo();
    });
    expect(moveSpy).toHaveBeenLastCalledWith(todoTask.id, {
      columnId: COL_TODO,
      position: 0,
    });

    // Wait for card to be visible back in TODO before simulating failed move
    await waitFor(() => {
      expect(getByTestId('board-kanban-view-card-T-104')).toBeTruthy();
    });

    // Now simulate move failure -> verify optimistic cache rollback
    moveSpy.mockRejectedValueOnce(new ApiError('Server failed', 500, { status: 500 }));
    await fireEvent(getByTestId('board-kanban-view-card-T-104'), 'longPress');
    await waitFor(() => {
      expect(getByTestId(`card-quick-actions-sheet-move-${COL_PROGRESS}`)).toBeTruthy();
    });
    await fireEvent.press(getByTestId(`card-quick-actions-sheet-move-${COL_PROGRESS}`));

    await waitFor(() => {
      expect(getByTestId('board-inline-notice')).toBeTruthy();
    });

    const todoCache = queryClient.getQueryData<TaskPageResponse>(
      queryKeys.boards.columnTasks(BOARD_ID_1, COL_TODO, 0, 20),
    );
    expect(todoCache?.items.map((t) => t.id)).toContain(TASK_ID_1);

    // STOMP cleanup on unmount
    await unmount();
    expect(unsubBoard).toHaveBeenCalledTimes(1);
    expect(unsubPresence).toHaveBeenCalledTimes(1);
  });

  it('archives with fresh ETag, restores with new ETag on undo, copies link, and handles STOMP idempotency', async () => {
    setupBoardMocks();
    const unsubBoard = jest.fn();
    const unsubPresence = jest.fn();
    jest.spyOn(stompClient, 'subscribeBoard').mockReturnValue(unsubBoard);
    jest.spyOn(stompClient, 'subscribeBoardPresence').mockReturnValue(unsubPresence);

    jest.spyOn(taskApi, 'getTaskWithEtag').mockResolvedValue({
      data: makeTaskResponse({ id: TASK_ID_1, version: 3 }),
      etag: `"task-${TASK_ID_1}-v3"`,
    });
    const archiveSpy = jest.spyOn(taskApi, 'archiveTask').mockResolvedValue({
      data: makeTaskResponse({ id: TASK_ID_1, version: 4, archived: true }),
      etag: `"task-${TASK_ID_1}-v4"`,
    });
    const restoreSpy = jest.spyOn(taskApi, 'restoreTask').mockResolvedValue({
      data: makeTaskResponse({ id: TASK_ID_1, version: 5, archived: false }),
      etag: `"task-${TASK_ID_1}-v5"`,
    });

    const { getByTestId, queryClient, unmount } = await renderWithProviders(
      <BoardWorkspaceScreen
        onOpenTask={jest.fn()}
        onNavigateBoardSection={onNavigateBoardSection}
        onNavigateBoardAdmin={jest.fn()}
      />,
    );

    await waitFor(() => {
      expect(getByTestId('board-kanban-view-card-T-104')).toBeTruthy();
    });

    // Copy link
    await fireEvent(getByTestId('board-kanban-view-card-T-104'), 'longPress');
    await fireEvent.press(getByTestId('card-quick-actions-sheet-copy-link'));
    await waitFor(() => {
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith(
        expect.stringContaining('T-104'),
      );
    });

    // Archive task & undo restore with NEW ETag v4
    await fireEvent(getByTestId('board-kanban-view-card-T-104'), 'longPress');
    await fireEvent.press(getByTestId('card-quick-actions-sheet-archive'));
    await waitFor(() => {
      expect(archiveSpy).toHaveBeenCalledWith(TASK_ID_1, `"task-${TASK_ID_1}-v3"`);
    });
    const toast = useSyncStore.getState().undoToast;
    expect(toast).not.toBeNull();
    await act(async () => {
      await toast?.onUndo();
    });
    expect(restoreSpy).toHaveBeenCalledWith(TASK_ID_1, `"task-${TASK_ID_1}-v4"`);

    // STOMP idempotency check
    clearBoardRealtimeSeenCache(queryClient);
    const event: BoardMutationMessage = {
      schemaVersion: 1,
      eventId: 'evt-dup-1',
      type: 'CARD_UPDATED',
      boardId: BOARD_ID_1,
      occurredAt: '2026-12-20T10:00:00Z',
      correlationId: 'corr-1',
      actorId: USER_ID_ME,
      data: {
        taskId: TASK_ID_1,
        columnId: COL_TODO,
        sourceColumnId: null,
        destinationColumnId: null,
        fromPosition: null,
        toPosition: null,
        affectedColumnIds: [COL_TODO],
        changedFields: ['title'],
        refresh: ['TASK_LISTS'],
      },
    };
    const first = applyBoardMutationToCache(queryClient, event);
    const second = applyBoardMutationToCache(queryClient, event);
    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);

    await unmount();
  });
});
