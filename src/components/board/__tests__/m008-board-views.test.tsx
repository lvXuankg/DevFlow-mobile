import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { BoardCalendarView } from '@/components/board/board-calendar-view';
import { BoardListView } from '@/components/board/board-list-view';
import {
  buildCalendarMonthGrid,
  buildCalendarWeekGrid,
  computeGanttBarLayout,
  computeTodayLineOffset,
  formatLocalDateKey,
  getTimelineWindow,
} from '@/components/board/board-schedule-math';
import { BoardTimelineView } from '@/components/board/board-timeline-view';
import { BulkActionSheet } from '@/components/board/bulk-action-sheet';
import '@/i18n';
import { boardApi } from '@/lib/board-api';
import { createEmptyBoardFilters } from '@/lib/board-filters';
import { useBoardStore } from '@/stores/board-store';
import { DevFlowThemeProvider, type ResolvedColorScheme } from '@/theme';
import type {
  BoardBulkActionResponse,
  BoardScheduleResponse,
  BoardScheduleTaskItem,
  ColumnResponse,
  TaskListItem,
} from '@/types/board';
import type { GitCiTaskSummary } from '@/types/gitci';
import type { WorkspaceMemberSummary } from '@/types/task';

jest.mock('@/lib/board-api', () => ({
  boardApi: {
    getBoardSchedule: jest.fn(),
  },
}));

const mockGetBoardSchedule = boardApi.getBoardSchedule as jest.MockedFunction<
  typeof boardApi.getBoardSchedule
>;

const COLUMNS: ColumnResponse[] = [
  {
    id: 'col-todo',
    boardId: 'board-1',
    name: 'Cần làm',
    position: 0,
    statusCategory: 'TODO',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    wipLimit: null,
  },
  {
    id: 'col-progress',
    boardId: 'board-1',
    name: 'Đang làm',
    position: 1,
    statusCategory: 'IN_PROGRESS',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    wipLimit: 4,
  },
  {
    id: 'col-done',
    boardId: 'board-1',
    name: 'Hoàn thành',
    position: 2,
    statusCategory: 'DONE',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    wipLimit: null,
  },
];

const MEMBERS: WorkspaceMemberSummary[] = [
  {
    userId: 'user-1',
    fullName: 'Tien Lam',
    avatarUrl: null,
    role: 'ADMIN',
  },
  {
    userId: 'user-2',
    fullName: 'Xuan Le',
    avatarUrl: null,
    role: 'MEMBER',
  },
];

function makeTask(index: number, overrides: Partial<TaskListItem> = {}): TaskListItem {
  return {
    id: overrides.id ?? `task-${index}`,
    taskKey: overrides.taskKey ?? `T-${100 + index}`,
    columnId: overrides.columnId ?? 'col-todo',
    title: overrides.title ?? `Công việc ${index}`,
    priority: overrides.priority ?? 'MEDIUM',
    assigneeId: overrides.assigneeId ?? 'user-1',
    assigneeIds: overrides.assigneeIds ?? [overrides.assigneeId ?? 'user-1'],
    dueDate: overrides.dueDate ?? '2026-12-20T10:00:00Z',
    position: overrides.position ?? index,
    statusCategory: overrides.statusCategory ?? 'TODO',
    updatedAt: overrides.updatedAt ?? '2026-12-10T10:00:00Z',
    labels: overrides.labels ?? [],
    issueType: overrides.issueType ?? 'TASK',
    storyPoints: overrides.storyPoints ?? 3,
    blockedByCount: overrides.blockedByCount ?? 0,
    blocked: overrides.blocked ?? false,
    checklistCompleted: overrides.checklistCompleted ?? 0,
    checklistTotal: overrides.checklistTotal ?? 0,
    attachmentCount: overrides.attachmentCount ?? 0,
    sprintId: overrides.sprintId ?? null,
    backlogRank: overrides.backlogRank ?? null,
    startDate: overrides.startDate ?? null,
  };
}

function makeScheduleTask(
  id: string,
  overrides: Partial<BoardScheduleTaskItem> = {},
): BoardScheduleTaskItem {
  return {
    id,
    taskKey: overrides.taskKey ?? 'T-104',
    columnId: overrides.columnId ?? 'col-progress',
    columnName: overrides.columnName ?? 'Đang làm',
    statusCategory: overrides.statusCategory ?? 'IN_PROGRESS',
    title: overrides.title ?? 'Đăng nhập GitHub trên điện thoại',
    priority: overrides.priority ?? 'HIGH',
    issueType: overrides.issueType ?? 'FEATURE',
    storyPoints: overrides.storyPoints ?? 5,
    assigneeId: overrides.assigneeId ?? 'user-1',
    assigneeIds: overrides.assigneeIds ?? [overrides.assigneeId ?? 'user-1'],
    startDate: overrides.startDate ?? null,
    dueDate: overrides.dueDate ?? null,
    position: overrides.position ?? 0,
    version: overrides.version ?? 1,
    updatedAt: overrides.updatedAt ?? '2026-12-10T10:00:00Z',
    labels: overrides.labels ?? [],
    blockedByCount: overrides.blockedByCount ?? 0,
    blocked: overrides.blocked ?? false,
    blockedByTaskIds: overrides.blockedByTaskIds ?? [],
  };
}

async function flushQueryNotifications() {
  await act(async () => {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
  });
}

async function renderWithProviders(
  ui: ReactElement,
  scheme: ResolvedColorScheme = 'dark',
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
    },
  });

  const view = await render(
    <QueryClientProvider client={queryClient}>
      <DevFlowThemeProvider forcedScheme={scheme}>{ui}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );

  return { ...view, queryClient };
}

describe('M-008 Board List, Bulk, Timeline & Calendar Views', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useBoardStore.getState().reset();
    jest.useFakeTimers({
      now: new Date(2026, 11, 15, 10, 0, 0, 0), // Local Tue 2026-12-15
      doNotFake: [
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'clearImmediate',
        'nextTick',
        'queueMicrotask',
        'performance',
      ],
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('board-schedule-math (pure helpers)', () => {
    it('computes cross-month Gantt bar coordinates and clips window edges cleanly', () => {
      const windowStart = new Date(2026, 11, 21, 0, 0, 0, 0); // Mon Dec 21, 2026
      const crossEnd = computeGanttBarLayout(
        { startDate: '2026-12-28', dueDate: '2027-01-04' },
        windowStart,
        14,
        48,
      );

      expect(crossEnd).toEqual({
        left: 7 * 48,
        width: 7 * 48,
        startDayIndex: 7,
        spanDays: 7,
        clippedStart: false,
        clippedEnd: true,
        isMilestone: false,
      });

      const decStart = new Date(2026, 11, 1, 0, 0, 0, 0);
      const crossStart = computeGanttBarLayout(
        { startDate: '2026-11-28', dueDate: '2026-12-03' },
        decStart,
        14,
        48,
      );

      expect(crossStart).toEqual({
        left: 0,
        width: 3 * 48,
        startDayIndex: 0,
        spanDays: 3,
        clippedStart: true,
        clippedEnd: false,
        isMilestone: false,
      });
    });

    it('renders tasks with only dueDate as a 1-day milestone bar', () => {
      const window = getTimelineWindow(new Date(2026, 11, 10), 'twoWeeks');
      // Window starts Monday 2026-12-07; 2026-12-15 is index 8.
      expect(formatLocalDateKey(window.fromDate)).toBe('2026-12-07');
      expect(window.totalDays).toBe(14);

      const layout = computeGanttBarLayout(
        { startDate: null, dueDate: '2026-12-15' },
        window.fromDate,
        window.totalDays,
        48,
      );

      expect(layout).toEqual({
        left: 8 * 48,
        width: 48,
        startDayIndex: 8,
        spanDays: 1,
        clippedStart: false,
        clippedEnd: false,
        isMilestone: true,
      });

      expect(computeTodayLineOffset(window.fromDate, 14, 48, new Date(2026, 11, 15))).toBe(
        8 * 48 + 24,
      );
      expect(computeTodayLineOffset(window.fromDate, 14, 48, new Date(2026, 10, 1))).toBeNull();
    });

    it('builds strictly Monday-first 5–6 week calendar grids in local timezone', () => {
      // Dec 2026 starts Tuesday -> Monday-first grid starts Mon 2026-11-30 (5 weeks).
      const decGrid = buildCalendarMonthGrid(new Date(2026, 11, 15), new Date(2026, 11, 15));
      expect(decGrid.weeks).toHaveLength(5);
      expect(decGrid.weeks[0][0].key).toBe('2026-11-30');
      expect(decGrid.weeks[0][0].date.getDay()).toBe(1); // Monday
      expect(decGrid.weeks[0][6].date.getDay()).toBe(0); // Sunday
      expect(decGrid.weeks[4][6].key).toBe('2027-01-03');
      // The endpoint rejects anything but YYYY-MM-DD.
      expect(decGrid.fromIso).toBe(new Date(2026, 10, 30).toISOString().slice(0, 10));
      expect(decGrid.toIso).toBe(new Date(2027, 0, 3, 23, 59).toISOString().slice(0, 10));

      // Nov 2026 starts Sunday -> requires 6 weeks.
      const novGrid = buildCalendarMonthGrid(new Date(2026, 10, 15), new Date(2026, 11, 15));
      expect(novGrid.weeks).toHaveLength(6);
      expect(novGrid.weeks[0][0].key).toBe('2026-10-26');

      // Feb 2027 starts Monday (non-leap) -> padded to 5 weeks.
      const febGrid = buildCalendarMonthGrid(new Date(2027, 1, 1), new Date(2027, 1, 1));
      expect(febGrid.weeks).toHaveLength(5);
      expect(febGrid.weeks[0][0].key).toBe('2027-02-01');

      // Week mode returns exactly 1 row Mon..Sun.
      const weekGrid = buildCalendarWeekGrid(new Date(2026, 11, 15), new Date(2026, 11, 15));
      expect(weekGrid.weeks).toHaveLength(1);
      expect(weekGrid.weeks[0]).toHaveLength(7);
      expect(weekGrid.weeks[0][0].key).toBe('2026-12-14');
      expect(weekGrid.weeks[0][6].key).toBe('2026-12-20');
    });
  });

  describe('BoardListView (SCR-13)', () => {
    it('enforces the 50-task bulk cap, displays warning notice, and wires 4 bulk actions only', async () => {
      const tasks = Array.from({ length: 55 }, (_, i) => makeTask(i + 1));
      const gitSummaries: Record<string, GitCiTaskSummary> = {
        'task-1': {
          taskId: 'task-1',
          commitCount: 2,
          latestCommit: null,
          prCount: 1,
          openPrCount: 1,
          primaryPr: {
            prNumber: 48,
            title: 'feat: oauth',
            status: 'OPEN',
            url: 'https://github.com/org/repo/pull/48',
            sourceBranch: 'feat/oauth',
            updatedAt: '2026-12-15T09:00:00Z',
            repositoryName: 'org/repo',
          },
          ci: {
            status: 'FAILED',
            providerConclusion: 'failure',
            failedRunCount: 2,
            runId: '99',
            runAttempt: 1,
            commitSha: 'abc123',
            repositoryName: 'org/repo',
            url: null,
            finishedAt: '2026-12-15T09:05:00Z',
            staleForLatestCommit: false,
          },
        },
      };

      const onOpenTask = jest.fn();
      const onOpenBulkAction = jest.fn();

      const { getByTestId, queryByTestId, getByText } = await renderWithProviders(
        <BoardListView
          boardId="board-1"
          columns={COLUMNS}
          tasks={tasks}
          members={MEMBERS}
          gitSummariesByTaskId={gitSummaries}
          onOpenTask={onOpenTask}
          onOpenBulkAction={onOpenBulkAction}
        />,
      );

      // Warning shown immediately because tasks.length > 50.
      expect(getByTestId('board-list-view-cap-warning')).toBeTruthy();
      expect(getByText('Chỉ có thể thao tác tối đa 50 thẻ mỗi lần.')).toBeTruthy();
      expect(queryByTestId('board-list-view-bulk-bar')).toBeNull();

      // Git PR / CI inline summary shown on task-1 row.
      expect(getByText(/PR #48/)).toBeTruthy();
      expect(getByText(/2 lỗi CI/)).toBeTruthy();

      // Select all caps strictly at 50 tasks.
      await fireEvent.press(getByTestId('board-list-view-select-all'));
      expect(useBoardStore.getState().selectedTaskIds).toHaveLength(50);
      expect(getByTestId('board-list-view-bulk-bar')).toBeTruthy();
      expect(getByTestId('board-list-view-bulk-bar-count')).toHaveTextContent('Đã chọn 50 thẻ');

      // Attempting to select a 51st card via store toggle keeps cap at 50.
      const overflow = useBoardStore.getState().toggleTaskSelection('task-55');
      expect(overflow.capped).toBe(true);
      expect(useBoardStore.getState().selectedTaskIds).toHaveLength(50);

      // Exactly 4 Figma/backend actions — NO LABEL action.
      expect(getByTestId('board-list-view-bulk-action-MOVE')).toBeTruthy();
      expect(getByTestId('board-list-view-bulk-action-PRIORITY')).toBeTruthy();
      expect(getByTestId('board-list-view-bulk-action-ASSIGN')).toBeTruthy();
      expect(getByTestId('board-list-view-bulk-action-ARCHIVE')).toBeTruthy();
      expect(queryByTestId('board-list-view-bulk-action-LABEL')).toBeNull();

      await fireEvent.press(getByTestId('board-list-view-bulk-action-MOVE'));
      await fireEvent.press(getByTestId('board-list-view-bulk-action-PRIORITY'));
      await fireEvent.press(getByTestId('board-list-view-bulk-action-ASSIGN'));
      await fireEvent.press(getByTestId('board-list-view-bulk-action-ARCHIVE'));

      expect(onOpenBulkAction).toHaveBeenNthCalledWith(1, 'MOVE');
      expect(onOpenBulkAction).toHaveBeenNthCalledWith(2, 'PRIORITY');
      expect(onOpenBulkAction).toHaveBeenNthCalledWith(3, 'ASSIGN');
      expect(onOpenBulkAction).toHaveBeenNthCalledWith(4, 'ARCHIVE');

      // Tap row opens task detail.
      await fireEvent.press(getByTestId('board-list-view-row-task-1'));
      expect(onOpenTask).toHaveBeenCalledWith('task-1');

      // Clear selection hides sticky bulk bar.
      await fireEvent.press(getByTestId('board-list-view-bulk-bar-clear'));
      expect(useBoardStore.getState().selectedTaskIds).toHaveLength(0);
      expect(queryByTestId('board-list-view-bulk-bar')).toBeNull();
    });

    it('hides bulk action bar when readOnly or offline and supports sort toggling', async () => {
      useBoardStore.getState().setSelectedTaskIds(['task-1', 'task-2']);
      const tasks = [makeTask(1, { priority: 'LOW' }), makeTask(2, { priority: 'URGENT' })];

      const { queryByTestId, getByTestId } = await renderWithProviders(
        <BoardListView
          boardId="board-1"
          columns={COLUMNS}
          tasks={tasks}
          members={MEMBERS}
          readOnly
          onOpenTask={jest.fn()}
          onOpenBulkAction={jest.fn()}
        />,
      );

      expect(queryByTestId('board-list-view-bulk-bar')).toBeNull();
      expect(queryByTestId('board-list-view-select-all')).toBeNull();

      await fireEvent.press(getByTestId('board-list-view-sort-priority'));
      expect(useBoardStore.getState().listSortBy).toBe('priority');
      expect(useBoardStore.getState().listSortDirection).toBe('asc');

      await fireEvent.press(getByTestId('board-list-view-sort-priority'));
      expect(useBoardStore.getState().listSortDirection).toBe('desc');
    });
  });

  describe('BulkActionSheet (MOD-11)', () => {
    it('submits strict action payloads for MOVE, ASSIGN (unassign), PRIORITY, and ARCHIVE', async () => {
      const onSubmit = jest.fn(async () => ({
        boardId: 'board-1',
        action: 'MOVE' as const,
        totalCount: 2,
        succeededCount: 2,
        failedCount: 0,
        results: [],
      }));
      const onClose = jest.fn();

      // MOVE
      const moveView = await renderWithProviders(
        <BulkActionSheet
          visible
          onClose={onClose}
          boardId="board-1"
          action="MOVE"
          selectedTaskIds={['t1', 't2']}
          columns={COLUMNS}
          members={MEMBERS}
          onSubmit={onSubmit}
        />,
      );
      await fireEvent.press(moveView.getByTestId('bulk-action-sheet-column-col-progress'));
      await fireEvent.press(moveView.getByTestId('bulk-action-sheet-submit-btn'));
      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith({
          action: 'MOVE',
          destinationColumnId: 'col-progress',
        }),
      );
      await moveView.unmount();

      // ASSIGN (unassign)
      onSubmit.mockClear();
      const assignView = await renderWithProviders(
        <BulkActionSheet
          visible
          onClose={onClose}
          boardId="board-1"
          action="ASSIGN"
          selectedTaskIds={['t1']}
          columns={COLUMNS}
          members={MEMBERS}
          onSubmit={onSubmit}
        />,
      );
      await fireEvent.press(assignView.getByTestId('bulk-action-sheet-assignee-unassigned'));
      await fireEvent.press(assignView.getByTestId('bulk-action-sheet-submit-btn'));
      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith({
          action: 'ASSIGN',
          assigneeIds: [],
        }),
      );
      await assignView.unmount();

      // PRIORITY
      onSubmit.mockClear();
      const priorityView = await renderWithProviders(
        <BulkActionSheet
          visible
          onClose={onClose}
          boardId="board-1"
          action="PRIORITY"
          selectedTaskIds={['t1']}
          columns={COLUMNS}
          members={MEMBERS}
          onSubmit={onSubmit}
        />,
      );
      await fireEvent.press(priorityView.getByTestId('bulk-action-sheet-priority-URGENT'));
      await fireEvent.press(priorityView.getByTestId('bulk-action-sheet-submit-btn'));
      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith({
          action: 'PRIORITY',
          priority: 'URGENT',
        }),
      );
      await priorityView.unmount();

      // ARCHIVE (restore toggle)
      onSubmit.mockClear();
      const archiveView = await renderWithProviders(
        <BulkActionSheet
          visible
          onClose={onClose}
          boardId="board-1"
          action="ARCHIVE"
          selectedTaskIds={['t1']}
          columns={COLUMNS}
          members={MEMBERS}
          onSubmit={onSubmit}
        />,
      );
      await fireEvent.press(archiveView.getByTestId('bulk-action-sheet-archive-false'));
      await fireEvent.press(archiveView.getByTestId('bulk-action-sheet-submit-btn'));
      await waitFor(() =>
        expect(onSubmit).toHaveBeenCalledWith({
          action: 'ARCHIVE',
          archived: false,
        }),
      );
    });

    it('displays 3/4 partial failure banner and keeps failed task selection', async () => {
      const partialResponse: BoardBulkActionResponse = {
        boardId: 'board-1',
        action: 'MOVE',
        totalCount: 4,
        succeededCount: 3,
        failedCount: 1,
        results: [
          { taskId: 't-1', status: 'SUCCEEDED', errorCode: null, message: null },
          { taskId: 't-2', status: 'SUCCEEDED', errorCode: null, message: null },
          { taskId: 't-3', status: 'SUCCEEDED', errorCode: null, message: null },
          {
            taskId: 't-4',
            status: 'FAILED',
            errorCode: 'TASK_LOCKED',
            message: 'T-115 đang bị khóa bởi quy tắc tự động.',
          },
        ],
      };

      const onSubmit = jest.fn(async () => partialResponse);
      const onKeepFailedSelection = jest.fn();
      const onClose = jest.fn();

      const { getByTestId, getByText } = await renderWithProviders(
        <BulkActionSheet
          visible
          onClose={onClose}
          boardId="board-1"
          action="MOVE"
          selectedTaskIds={['t-1', 't-2', 't-3', 't-4']}
          columns={COLUMNS}
          members={MEMBERS}
          onSubmit={onSubmit}
          onKeepFailedSelection={onKeepFailedSelection}
        />,
      );

      await fireEvent.press(getByTestId('bulk-action-sheet-submit-btn'));

      await waitFor(() => {
        expect(getByTestId('bulk-action-sheet-result-banner')).toBeTruthy();
      });

      expect(getByTestId('bulk-action-sheet-result-summary')).toHaveTextContent(
        'Đã cập nhật 3/4 thẻ',
      );
      expect(getByTestId('bulk-action-sheet-failed-item-t-4')).toBeTruthy();
      expect(getByText('TASK_LOCKED')).toBeTruthy();
      expect(getByText('T-115 đang bị khóa bởi quy tắc tự động.')).toBeTruthy();
      expect(onClose).not.toHaveBeenCalled();

      await fireEvent.press(getByTestId('bulk-action-sheet-keep-failed-btn'));
      expect(onKeepFailedSelection).toHaveBeenCalledWith(['t-4']);
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('BoardTimelineView (SCR-14)', () => {
    it('loads schedule via TanStack Query, shows today line, unscheduled section, and routes taps', async () => {
      const response: BoardScheduleResponse = {
        boardId: 'board-1',
        workspaceId: 'ws-1',
        from: '2026-12-14T00:00:00Z',
        to: '2026-12-27T23:59:59Z',
        generatedAt: '2026-12-15T10:00:00Z',
        unscheduledCount: 1,
        truncated: false,
        columns: [],
        tasks: [
          makeScheduleTask('sched-1', {
            taskKey: 'T-104',
            title: 'OAuth PKCE flow',
            startDate: '2026-12-14T00:00:00Z',
            dueDate: '2026-12-18T00:00:00Z',
          }),
          makeScheduleTask('sched-milestone', {
            taskKey: 'T-108',
            title: 'Milestone review',
            startDate: null,
            dueDate: '2026-12-16T00:00:00Z',
          }),
          makeScheduleTask('unsched-1', {
            taskKey: 'T-120',
            title: 'Chưa gắn ngày',
            startDate: null,
            dueDate: null,
          }),
        ],
      };

      mockGetBoardSchedule.mockResolvedValue(response);

      const onOpenTask = jest.fn();
      const onEditSchedule = jest.fn();

      const { getByTestId, findByTestId, queryByTestId, unmount, queryClient } =
        await renderWithProviders(
          <BoardTimelineView
            boardId="board-1"
            columns={COLUMNS}
            members={MEMBERS}
            filters={createEmptyBoardFilters()}
            onOpenTask={onOpenTask}
            onEditSchedule={onEditSchedule}
          />,
        );

      expect(await findByTestId('board-timeline-view-bar-sched-1')).toBeTruthy();
      expect(getByTestId('board-timeline-view-bar-sched-milestone')).toBeTruthy();
      expect(getByTestId('board-timeline-view-today-line')).toBeTruthy();
      expect(getByTestId('board-timeline-view-unscheduled-unsched-1')).toBeTruthy();

      expect(mockGetBoardSchedule).toHaveBeenCalledWith(
        'board-1',
        expect.objectContaining({
          from: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
          to: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
        }),
        expect.any(AbortSignal),
      );

      await fireEvent.press(getByTestId('board-timeline-view-bar-sched-1'));
      expect(onEditSchedule).toHaveBeenCalledWith('sched-1');
      expect(onOpenTask).not.toHaveBeenCalled();

      // Switch zoom to month and ensure schedule refetches and settles.
      await fireEvent.press(getByTestId('board-timeline-view-zoom-month'));
      await waitFor(() => {
        expect(mockGetBoardSchedule).toHaveBeenCalledTimes(2);
        expect(queryByTestId('board-timeline-view-loading')).toBeNull();
      });
      await flushQueryNotifications();
      await unmount();
      queryClient.clear();
    });

    it('calls onOpenTask instead of onEditSchedule when readOnly is true', async () => {
      mockGetBoardSchedule.mockResolvedValue({
        boardId: 'board-1',
        workspaceId: 'ws-1',
        from: '2026-12-14T00:00:00Z',
        to: '2026-12-27T23:59:59Z',
        generatedAt: '2026-12-15T10:00:00Z',
        unscheduledCount: 0,
        truncated: false,
        columns: [],
        tasks: [
          makeScheduleTask('sched-1', {
            startDate: '2026-12-14T00:00:00Z',
            dueDate: '2026-12-18T00:00:00Z',
          }),
        ],
      });

      const onOpenTask = jest.fn();
      const onEditSchedule = jest.fn();

      const { findByTestId } = await renderWithProviders(
        <BoardTimelineView
          boardId="board-1"
          columns={COLUMNS}
          members={MEMBERS}
          filters={createEmptyBoardFilters()}
          readOnly
          onOpenTask={onOpenTask}
          onEditSchedule={onEditSchedule}
        />,
      );

      const bar = await findByTestId('board-timeline-view-bar-sched-1');
      await fireEvent.press(bar);
      expect(onOpenTask).toHaveBeenCalledWith('sched-1');
      expect(onEditSchedule).not.toHaveBeenCalled();
    });
  });

  describe('BoardCalendarView (SCR-15)', () => {
    it('renders Monday-first T2..CN grid, up to 3 dots + overflow, and filters Day Agenda', async () => {
      const response: BoardScheduleResponse = {
        boardId: 'board-1',
        workspaceId: 'ws-1',
        from: '2026-11-30T00:00:00Z',
        to: '2027-01-03T23:59:59Z',
        generatedAt: '2026-12-15T10:00:00Z',
        unscheduledCount: 0,
        truncated: false,
        columns: [],
        tasks: [
          makeScheduleTask('d1', { taskKey: 'T-1', title: 'Task 1', dueDate: '2026-12-15T10:00:00Z' }),
          makeScheduleTask('d2', { taskKey: 'T-2', title: 'Task 2', dueDate: '2026-12-15T12:00:00Z' }),
          makeScheduleTask('d3', { taskKey: 'T-3', title: 'Task 3', dueDate: '2026-12-15T14:00:00Z' }),
          makeScheduleTask('d4', { taskKey: 'T-4', title: 'Task 4', dueDate: '2026-12-15T16:00:00Z' }),
          makeScheduleTask('other', {
            taskKey: 'T-9',
            title: 'Other Day Task',
            dueDate: '2026-12-18T10:00:00Z',
          }),
        ],
      };
      mockGetBoardSchedule.mockResolvedValue(response);

      const onOpenTask = jest.fn();
      const { getByTestId, findByTestId, queryByTestId, unmount, queryClient } =
        await renderWithProviders(
          <BoardCalendarView
            boardId="board-1"
            columns={COLUMNS}
            members={MEMBERS}
            filters={createEmptyBoardFilters()}
            onOpenTask={onOpenTask}
          />,
          'light', // Verify Daylight Light theme path as well.
        );

      // Strictly Monday-first T2..CN headers.
      expect(getByTestId('board-calendar-view-weekday-0')).toHaveTextContent('T2');
      expect(getByTestId('board-calendar-view-weekday-6')).toHaveTextContent('CN');
      expect(getByTestId('board-calendar-view-period-label')).toHaveTextContent('Tháng 12, 2026');

      // Day 2026-12-15 has 4 tasks -> 3 dots + "+1".
      expect(await findByTestId('board-calendar-view-agenda-row-d1')).toBeTruthy();
      expect(getByTestId('board-calendar-view-overflow-2026-12-15')).toHaveTextContent('+1');
      expect(queryByTestId('board-calendar-view-dot-2026-12-15-d4')).toBeNull();
      expect(queryByTestId('board-calendar-view-agenda-row-other')).toBeNull();

      // Tapping agenda row opens task.
      await fireEvent.press(getByTestId('board-calendar-view-agenda-row-d1'));
      expect(onOpenTask).toHaveBeenCalledWith('d1');

      // Selecting Dec 18 updates Day Agenda.
      await fireEvent.press(getByTestId('board-calendar-view-day-2026-12-18'));
      expect(getByTestId('board-calendar-view-agenda-row-other')).toBeTruthy();
      expect(queryByTestId('board-calendar-view-agenda-row-d1')).toBeNull();

      // Selecting empty day shows empty state.
      await fireEvent.press(getByTestId('board-calendar-view-day-2026-12-22'));
      expect(getByTestId('board-calendar-view-agenda-empty')).toBeTruthy();

      // Toggle Week mode -> single week row (week-row-0 only).
      await fireEvent.press(getByTestId('board-calendar-view-mode-week'));
      await waitFor(() => {
        expect(mockGetBoardSchedule).toHaveBeenCalledTimes(2);
        expect(queryByTestId('board-calendar-view-loading')).toBeNull();
      });
      await flushQueryNotifications();
      expect(getByTestId('board-calendar-view-week-row-0')).toBeTruthy();
      expect(queryByTestId('board-calendar-view-week-row-1')).toBeNull();
      await unmount();
      queryClient.clear();
    });
  });
});
