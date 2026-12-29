import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { usePreventRemove } from 'expo-router';
import { useState, type ReactNode } from 'react';

import '@/i18n';
import { AssigneePickerSheet } from '@/components/task-detail/assignee-picker-sheet';
import { SafeMarkdownPreview } from '@/components/task-detail/safe-markdown-preview';
import { ScheduleEstimationSheet } from '@/components/task-detail/schedule-estimation-sheet';
import { TaskConfirmModal } from '@/components/task-detail/task-confirm-modal';
import { TaskDetailShell } from '@/components/task-detail/task-detail-shell';
import { TaskLabelsPickerSheet } from '@/components/task-detail/task-labels-picker-sheet';
import { TaskOverviewTab } from '@/components/task-detail/task-overview-tab';
import { boardApi } from '@/lib/board-api';
import { subscribeToBoardRealtime, type BoardRealtimeCallbacks } from '@/lib/board-realtime';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useSyncStore } from '@/stores/sync-store';
import { DevFlowThemeProvider } from '@/theme';
import type { BoardLabelResponse, ColumnResponse } from '@/types/board';
import type { TaskResponse, WorkspaceMemberSummary } from '@/types/task';

const mockOpenBrowserAsync = jest.fn<Promise<{ type: string }>, [string]>(async () => ({
  type: 'opened',
}));

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: (url: string) => mockOpenBrowserAsync(url),
}));

const mockSetStringAsync = jest.fn<Promise<boolean>, [string]>(async () => true);

jest.mock('expo-clipboard', () => ({
  setStringAsync: (value: string) => mockSetStringAsync(value),
}));

const mockDisablePrevention = jest.fn();

jest.mock('expo-router', () => ({
  usePreventRemove: jest.fn(() => mockDisablePrevention),
  DarkTheme: { dark: true, colors: {} },
  DefaultTheme: { dark: false, colors: {} },
  ThemeProvider: ({ children }: { children?: ReactNode }) => children ?? null,
}));

let capturedRealtimeCallbacks: BoardRealtimeCallbacks | null = null;
const mockUnsubscribeRealtime = jest.fn();

jest.mock('@/lib/board-realtime', () => ({
  subscribeToBoardRealtime: jest.fn(
    (_qc: unknown, _boardId: string, callbacks: BoardRealtimeCallbacks) => {
      capturedRealtimeCallbacks = callbacks;
      return mockUnsubscribeRealtime;
    },
  ),
}));

jest.mock('@/components/task-detail/task-progress-files-tab', () => ({
  TaskProgressFilesTab: () => null,
}));

jest.mock('@/components/task-detail/task-comments-tab', () => ({
  TaskCommentsTab: () => null,
}));

jest.mock('@/components/task-detail/task-gitci-tab', () => ({
  TaskGitCiTab: () => null,
}));

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

async function renderWithProviders(ui: ReactNode, queryClient = createTestQueryClient()) {
  const rendered = await render(
    <QueryClientProvider client={queryClient}>
      <DevFlowThemeProvider forcedScheme="dark">{ui}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
  return {
    queryClient,
    ...rendered,
  };
}

const TASK_ID = '11111111-1111-1111-1111-111111111111';
const BOARD_ID = '22222222-2222-2222-2222-222222222222';
const WORKSPACE_ID = '33333333-3333-3333-3333-333333333333';
const COL_TODO = '44444444-4444-4444-4444-444444444441';
const COL_PROGRESS = '44444444-4444-4444-4444-444444444442';
const USER_ME = '55555555-5555-5555-5555-555555555551';
const USER_OTHER = '55555555-5555-5555-5555-555555555552';

function makeTask(overrides: Partial<TaskResponse> = {}): TaskResponse {
  return {
    id: overrides.id ?? TASK_ID,
    taskKey: overrides.taskKey ?? 'T-104',
    columnId: overrides.columnId ?? COL_PROGRESS,
    boardId: overrides.boardId ?? BOARD_ID,
    workspaceId: overrides.workspaceId ?? WORKSPACE_ID,
    title: overrides.title ?? 'Đăng nhập bằng GitHub trên điện thoại',
    description: overrides.description ?? 'Mô tả ban đầu',
    priority: overrides.priority ?? 'HIGH',
    assigneeId: overrides.assigneeId ?? USER_OTHER,
    assigneeIds: overrides.assigneeIds ?? [overrides.assigneeId ?? USER_OTHER],
    dueDate: overrides.dueDate ?? '2026-12-25T18:00:00Z',
    startDate: overrides.startDate ?? '2026-12-10T00:00:00Z',
    position: overrides.position ?? 0,
    statusCategory: overrides.statusCategory ?? 'IN_PROGRESS',
    createdAt: overrides.createdAt ?? '2026-12-01T08:00:00Z',
    updatedAt: overrides.updatedAt ?? '2026-12-10T08:00:00Z',
    version: overrides.version ?? 1,
    archived: overrides.archived ?? false,
    archivedAt: overrides.archivedAt ?? null,
    archivedBy: overrides.archivedBy ?? null,
    labels: overrides.labels ?? [{ id: 'lbl-1', name: 'Bảo mật', color: '#6366F1' }],
    issueType: overrides.issueType ?? 'FEATURE',
    storyPoints: overrides.storyPoints ?? 5,
    blockedByCount: overrides.blockedByCount ?? 0,
    blocked: overrides.blocked ?? false,
    checklistCompleted: overrides.checklistCompleted ?? 3,
    checklistTotal: overrides.checklistTotal ?? 4,
    attachmentCount: overrides.attachmentCount ?? 2,
    sprintId: overrides.sprintId ?? 'sprint-14',
    backlogRank: overrides.backlogRank ?? null,
  };
}

const SAMPLE_COLUMNS: ColumnResponse[] = [
  {
    id: COL_TODO,
    boardId: BOARD_ID,
    name: 'Cần làm',
    position: 0,
    statusCategory: 'TODO',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    wipLimit: null,
  },
  {
    id: COL_PROGRESS,
    boardId: BOARD_ID,
    name: 'Đang làm',
    position: 1,
    statusCategory: 'IN_PROGRESS',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
    wipLimit: 4,
  },
];

const SAMPLE_MEMBERS: WorkspaceMemberSummary[] = [
  { userId: USER_ME, fullName: 'Xuan Le', avatarUrl: null, role: 'OWNER' },
  { userId: USER_OTHER, fullName: 'Tien Lam', avatarUrl: null, role: 'MEMBER' },
];

beforeEach(() => {
  jest.clearAllMocks();
  capturedRealtimeCallbacks = null;
  useAuthStore.setState({
    user: {
      id: USER_ME,
      email: 'xuan@devflow.local',
      fullName: 'Xuan Le',
      avatarUrl: null,
    },
    isAuthenticated: true,
    status: 'authenticated',
    isHydrated: true,
    isLocked: false,
  });

  jest.spyOn(taskApi, 'searchWorkspaceMembers').mockResolvedValue({
    items: SAMPLE_MEMBERS,
    page: 0,
    size: 20,
    totalElements: SAMPLE_MEMBERS.length,
    totalPages: 1,
  });
  jest.spyOn(taskApi, 'getTaskCustomFields').mockResolvedValue({
    taskId: TASK_ID,
    boardId: BOARD_ID,
    fields: [],
  });
  jest.spyOn(taskApi, 'getTaskWatchers').mockResolvedValue({
    taskId: TASK_ID,
    watcherCount: 3,
    watching: false,
    watcherIds: [],
  });
  jest.spyOn(boardApi, 'listColumns').mockResolvedValue(SAMPLE_COLUMNS);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('SafeMarkdownPreview', () => {
  it('blocks javascript:, data:, and http: links while allowing https: links and rendering raw HTML safely', async () => {
    const content = [
      '# Tiêu đề chính',
      '',
      'Nội dung **đậm** và *nghiêng* kèm `code()`',
      '',
      '[JS Attack](javascript:alert(1))',
      '[Data Attack](data:text/html,<script>alert(1)</script>)',
      '[Insecure HTTP](http://example.com)',
      '[Docs](https://devflow.example.com/docs)',
      '',
      '<script>alert("xss")</script>',
      '',
      '- Mục 1',
      '```ts',
      'const ok = true;',
      '```',
    ].join('\n');

    const { getAllByTestId, getByText, queryByText } = await renderWithProviders(
      <SafeMarkdownPreview content={content} testID="md" />,
    );

    expect(getByText('Tiêu đề chính')).toBeTruthy();
    expect(getByText('đậm')).toBeTruthy();
    expect(getByText('const ok = true;')).toBeTruthy();
    expect(getByText('<script>alert("xss")</script>')).toBeTruthy();
    expect(queryByText('JS Attack')).toBeTruthy();

    const blockedNodes = getAllByTestId('md-blocked-link');
    expect(blockedNodes).toHaveLength(3);
    for (const node of blockedNodes) {
      await fireEvent.press(node);
    }
    expect(mockOpenBrowserAsync).not.toHaveBeenCalled();

    const safeLink = getByText('Docs');
    await fireEvent.press(safeLink);
    await waitFor(() => {
      expect(mockOpenBrowserAsync).toHaveBeenCalledWith('https://devflow.example.com/docs');
    });
  });
});

describe('TaskOverviewTab ETag lifecycle & conflict preservation', () => {
  it('sends current If-Match on PUT, updates ETag from response, and sends new ETag on next save', async () => {
    const initialTask = makeTask({ version: 1, title: 'Tiêu đề v1' });
    const initialEtag = `"task-${TASK_ID}-v1"`;
    const v2Task = makeTask({ version: 2, title: 'Tiêu đề v2' });
    const v2Etag = `"task-${TASK_ID}-v2"`;
    const v3Task = makeTask({ version: 3, title: 'Tiêu đề v3' });
    const v3Etag = `"task-${TASK_ID}-v3"`;

    const updateSpy = jest
      .spyOn(taskApi, 'updateTask')
      .mockResolvedValueOnce({ data: v2Task, etag: v2Etag })
      .mockResolvedValueOnce({ data: v3Task, etag: v3Etag });

    const Wrapper = () => {
      const [state, setState] = useState({ data: initialTask, etag: initialEtag });
      return (
        <TaskOverviewTab
          task={state.data}
          etag={state.etag}
          boardId={BOARD_ID}
          workspaceId={WORKSPACE_ID}
          onTaskSynced={setState}
          testID="overview"
        />
      );
    };

    const { getByTestId } = await renderWithProviders(<Wrapper />);

    await fireEvent.changeText(getByTestId('overview-title-input'), 'Tiêu đề v2');
    await fireEvent.press(getByTestId('overview-save-button'));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenNthCalledWith(
        1,
        TASK_ID,
        expect.objectContaining({
          title: 'Tiêu đề v2',
          priority: 'HIGH',
          dueDate: initialTask.dueDate,
        }),
        initialEtag,
      );
    });

    await fireEvent.changeText(getByTestId('overview-title-input'), 'Tiêu đề v3');
    await fireEvent.press(getByTestId('overview-save-button'));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenNthCalledWith(
        2,
        TASK_ID,
        expect.objectContaining({
          title: 'Tiêu đề v3',
          dueDate: initialTask.dueDate,
        }),
        v2Etag,
      );
    });
  });

  it('keeps every assignee when only the title changes', async () => {
    const assigneeIds = [USER_OTHER, USER_ME, 'user-outside-first-page'];
    const task = makeTask({ assigneeIds });
    const updateSpy = jest
      .spyOn(taskApi, 'updateTask')
      .mockResolvedValueOnce({ data: task, etag: '"v2"' });

    const { getByTestId } = await renderWithProviders(
      <TaskOverviewTab
        task={task}
        etag={'"v1"'}
        boardId={BOARD_ID}
        workspaceId={WORKSPACE_ID}
        onTaskSynced={jest.fn()}
        testID="overview"
      />,
    );
    await fireEvent.changeText(getByTestId('overview-title-input'), 'Chỉ đổi tiêu đề');
    await fireEvent.press(getByTestId('overview-save-button'));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        TASK_ID,
        expect.objectContaining({ title: 'Chỉ đổi tiêu đề', assigneeIds }),
        '"v1"',
      );
    });
    expect(updateSpy.mock.calls[0][1]).not.toHaveProperty('assigneeId');
  });

  it('preserves user draft on HTTP 412 conflict and notifies onConflict', async () => {
    const task = makeTask({ version: 2, title: 'Bản gốc trên server' });
    const onConflict = jest.fn();

    jest.spyOn(taskApi, 'updateTask').mockRejectedValueOnce(
      new ApiError('Task changed', 412, { status: 412, code: 'TASK_CHANGED' }),
    );

    const { getByTestId } = await renderWithProviders(
      <TaskOverviewTab
        task={task}
        etag={`"task-${TASK_ID}-v2"`}
        boardId={BOARD_ID}
        workspaceId={WORKSPACE_ID}
        onTaskSynced={jest.fn()}
        onConflict={onConflict}
        testID="overview"
      />,
    );

    await fireEvent.changeText(
      getByTestId('overview-title-input'),
      'Bản nháp quan trọng của tôi',
    );
    await fireEvent.press(getByTestId('overview-desc-edit-toggle'));
    await fireEvent.changeText(getByTestId('overview-description-input'), 'Chi tiết chưa lưu');
    await fireEvent.press(getByTestId('overview-save-button'));

    await waitFor(() => {
      expect(onConflict).toHaveBeenCalledWith(
        'Bản nháp quan trọng của tôi\n\nChi tiết chưa lưu',
      );
    });

    expect(getByTestId('overview-title-input').props.value).toBe(
      'Bản nháp quan trọng của tôi',
    );
    expect(getByTestId('overview-description-input').props.value).toBe(
      'Chi tiết chưa lưu',
    );
  });

  it('saves custom fields using strict { values: [{ fieldId, value }] } format and previews safe https link', async () => {
    jest.spyOn(taskApi, 'getTaskCustomFields').mockResolvedValueOnce({
      taskId: TASK_ID,
      boardId: BOARD_ID,
      fields: [
        {
          fieldId: 'cf-link',
          name: 'Tài liệu',
          fieldType: 'TEXT',
          options: null,
          required: false,
          position: 0,
          value: 'https://docs.example.com/spec',
          updatedAt: null,
        },
        {
          fieldId: 'cf-latency',
          name: 'Độ trễ (ms)',
          fieldType: 'NUMBER',
          options: null,
          required: false,
          position: 1,
          value: 420,
          updatedAt: null,
        },
      ],
    });
    const updateCustomFieldsSpy = jest
      .spyOn(taskApi, 'updateTaskCustomFields')
      .mockResolvedValueOnce({
        taskId: TASK_ID,
        boardId: BOARD_ID,
        fields: [
          {
            fieldId: 'cf-link',
            name: 'Tài liệu',
            fieldType: 'TEXT',
            options: null,
            required: false,
            position: 0,
            value: 'https://docs.example.com/spec',
            updatedAt: null,
          },
          {
            fieldId: 'cf-latency',
            name: 'Độ trễ (ms)',
            fieldType: 'NUMBER',
            options: null,
            required: false,
            position: 1,
            value: 180,
            updatedAt: null,
          },
        ],
      });

    const { getByTestId } = await renderWithProviders(
      <TaskOverviewTab
        task={makeTask()}
        etag={`"task-${TASK_ID}-v1"`}
        boardId={BOARD_ID}
        workspaceId={WORKSPACE_ID}
        onTaskSynced={jest.fn()}
        testID="overview"
      />,
    );

    await waitFor(() => {
      expect(getByTestId('overview-cf-cf-link-link')).toBeTruthy();
    });

    await fireEvent.press(getByTestId('overview-cf-cf-link-link'));
    await waitFor(() => {
      expect(mockOpenBrowserAsync).toHaveBeenCalledWith('https://docs.example.com/spec');
    });

    await fireEvent.changeText(getByTestId('overview-cf-cf-latency'), '180');
    await fireEvent.press(getByTestId('overview-save-button'));

    await waitFor(() => {
      expect(updateCustomFieldsSpy).toHaveBeenCalledWith(TASK_ID, {
        values: [{ fieldId: 'cf-latency', value: 180 }],
      });
    });
  });
});

describe('MOD-21 AssigneePickerSheet', () => {
  it('debounces search queries, adds to the current list and supports Unassign', async () => {
    jest.useFakeTimers();
    const searchSpy = jest.spyOn(taskApi, 'searchWorkspaceMembers').mockResolvedValue({
      items: SAMPLE_MEMBERS,
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    });
    const onChange = jest.fn();
    const onClose = jest.fn();

    const { getByTestId } = await renderWithProviders(
      <AssigneePickerSheet
        visible
        onClose={onClose}
        workspaceId={WORKSPACE_ID}
        selectedMembers={[SAMPLE_MEMBERS[1]]}
        currentUserId={USER_ME}
        currentUserName="Xuan Le"
        onChange={onChange}
        testID="mod21"
      />,
    );

    await fireEvent.changeText(getByTestId('mod21-search'), 'xuan');
    await act(async () => {
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(searchSpy).toHaveBeenCalledWith(
        WORKSPACE_ID,
        expect.objectContaining({ q: 'xuan', page: 0, size: 20 }),
        expect.anything(),
      );
    });

    await fireEvent.press(getByTestId('mod21-assign-me'));
    expect(onChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ userId: USER_OTHER }),
      expect.objectContaining({ userId: USER_ME, fullName: 'Xuan Le' }),
    ]);
    expect(onClose).not.toHaveBeenCalled();

    await fireEvent.press(getByTestId('mod21-unassign'));
    expect(onChange).toHaveBeenLastCalledWith([]);
  });

  it('keeps selected people outside the first page visible and stops at 10', async () => {
    const selected: WorkspaceMemberSummary[] = Array.from({ length: 10 }, (_, idx) => ({
      userId: `user-${idx}`,
      fullName: `Người ${idx}`,
      avatarUrl: null,
      role: 'MEMBER',
    }));
    const onChange = jest.fn();
    const { getByTestId, findByTestId } = await renderWithProviders(
      <AssigneePickerSheet
        visible
        onClose={jest.fn()}
        workspaceId={WORKSPACE_ID}
        selectedMembers={selected}
        currentUserId={USER_ME}
        onChange={onChange}
        testID="mod21"
      />,
    );

    await fireEvent.press(await findByTestId(`mod21-member-${USER_OTHER}`));
    expect(onChange).not.toHaveBeenCalled();
    expect(getByTestId('mod21-limit')).toBeTruthy();

    await fireEvent.press(getByTestId('mod21-member-user-9'));
    expect(onChange).toHaveBeenCalledWith(selected.slice(0, 9));
  });
});

describe('MOD-22 TaskLabelsPickerSheet', () => {
  it('enforces the 10-label cap and diffs additions/removals on save', async () => {
    const catalog: BoardLabelResponse[] = Array.from({ length: 12 }, (_, idx) => ({
      id: `lbl-${idx + 1}`,
      boardId: BOARD_ID,
      name: `Nhãn ${idx + 1}`,
      color: '#6366F1',
    }));
    const initialSelected = catalog.slice(0, 10).map(({ id, name, color }) => ({
      id,
      name,
      color,
    }));

    jest.spyOn(boardApi, 'listBoardLabels').mockResolvedValue(catalog);
    const attachSpy = jest.spyOn(taskApi, 'attachTaskLabel').mockResolvedValue(undefined);
    const detachSpy = jest.spyOn(taskApi, 'detachTaskLabel').mockResolvedValue(undefined);
    const onSaved = jest.fn();

    const { getByTestId, queryByTestId, getByText } = await renderWithProviders(
      <TaskLabelsPickerSheet
        visible
        onClose={jest.fn()}
        taskId={TASK_ID}
        boardId={BOARD_ID}
        selectedLabels={initialSelected}
        onSaved={onSaved}
        testID="mod22"
      />,
    );

    // The 10/10 title comes from the attached labels, so wait for the catalog itself.
    await waitFor(() => {
      expect(getByTestId('mod22-label-lbl-11')).toBeTruthy();
    });
    expect(getByText('Nhãn (10/10)')).toBeTruthy();

    // Attempt selecting an 11th label while capped at 10
    await fireEvent.press(getByTestId('mod22-label-lbl-11'));
    expect(getByTestId('mod22-limit-warning')).toBeTruthy();
    expect(getByText('Nhãn (10/10)')).toBeTruthy();

    // Remove lbl-1, then add lbl-11 (now 10/10 allowed)
    await fireEvent.press(getByTestId('mod22-label-lbl-1'));
    expect(queryByTestId('mod22-limit-warning')).toBeNull();
    expect(getByText('Nhãn (9/10)')).toBeTruthy();

    await fireEvent.press(getByTestId('mod22-label-lbl-11'));
    expect(getByText('Nhãn (10/10)')).toBeTruthy();

    await fireEvent.press(getByTestId('mod22-save'));

    await waitFor(() => {
      expect(attachSpy).toHaveBeenCalledWith(TASK_ID, 'lbl-11');
      expect(detachSpy).toHaveBeenCalledWith(TASK_ID, 'lbl-1');
      expect(onSaved).toHaveBeenCalledTimes(1);
    });
  });
});

describe('MOD-23 ScheduleEstimationSheet', () => {
  it('blocks saving when startDate > dueDate', async () => {
    const scheduleSpy = jest.spyOn(taskApi, 'patchTaskSchedule');
    const { getByTestId } = await renderWithProviders(
      <ScheduleEstimationSheet
        visible
        onClose={jest.fn()}
        taskId={TASK_ID}
        taskKey="T-104"
        etag={`"task-${TASK_ID}-v1"`}
        startDate="2026-12-20T00:00:00Z"
        dueDate="2026-12-15T18:00:00Z"
        issueType="TASK"
        storyPoints={5}
        testID="mod23"
      />,
    );

    expect(getByTestId('mod23-range-error')).toBeTruthy();
    await fireEvent.press(getByTestId('mod23-save'));
    expect(scheduleSpy).not.toHaveBeenCalled();
  });

  it('supports Fibonacci points, ISO-8601 UTC serialization, and chains ETag from schedule patch into estimation patch', async () => {
    const initialEtag = `"task-${TASK_ID}-v1"`;
    const chainedEtag = `"task-${TASK_ID}-v2"`;
    const finalEtag = `"task-${TASK_ID}-v3"`;

    const scheduleSpy = jest.spyOn(taskApi, 'patchTaskSchedule').mockResolvedValueOnce({
      data: makeTask({ version: 2, dueDate: '2026-12-22T18:00:00Z' }),
      etag: chainedEtag,
    });
    const estimationSpy = jest.spyOn(taskApi, 'patchTaskEstimation').mockResolvedValueOnce({
      data: makeTask({ version: 3, storyPoints: 13 }),
      etag: finalEtag,
    });
    const onSaved = jest.fn();

    const { getByTestId } = await renderWithProviders(
      <ScheduleEstimationSheet
        visible
        onClose={jest.fn()}
        taskId={TASK_ID}
        taskKey="T-104"
        etag={initialEtag}
        startDate="2026-12-10T00:00:00Z"
        dueDate="2026-12-20T18:00:00Z"
        issueType="TASK"
        storyPoints={5}
        onSaved={onSaved}
        testID="mod23"
      />,
    );

    for (const point of [1, 2, 3, 5, 8, 13, 21]) {
      expect(getByTestId(`mod23-points-${point}`)).toBeTruthy();
    }

    await fireEvent.press(getByTestId('mod23-day-2026-12-22'));
    await fireEvent.press(getByTestId('mod23-points-13'));
    await fireEvent.press(getByTestId('mod23-save'));

    await waitFor(() => {
      expect(scheduleSpy).toHaveBeenCalledWith(
        TASK_ID,
        { dueDate: '2026-12-22T18:00:00Z' },
        initialEtag,
      );
      expect(estimationSpy).toHaveBeenCalledWith(
        TASK_ID,
        { storyPoints: 13 },
        chainedEtag,
      );
      expect(onSaved).toHaveBeenCalledWith(
        expect.objectContaining({
          dueDate: '2026-12-22T18:00:00Z',
          storyPoints: 13,
          nextEtag: finalEtag,
        }),
      );
    });
  });
});

describe('MOD-28 TaskConfirmModal', () => {
  it('renders all 3 variants cleanly and invokes handlers', async () => {
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    const onSecondary = jest.fn();

    const { rerender, getByText, getByTestId } = await renderWithProviders(
      <TaskConfirmModal
        visible
        variant="delete-task"
        taskKey="T-104"
        onCancel={onCancel}
        onConfirm={onConfirm}
        testID="mod28"
      />,
    );
    expect(getByText('Xóa thẻ T-104?')).toBeTruthy();
    await fireEvent.press(getByTestId('mod28-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    await rerender(
      <QueryClientProvider client={createTestQueryClient()}>
        <DevFlowThemeProvider forcedScheme="dark">
          <TaskConfirmModal
            visible
            variant="delete-comment"
            onCancel={onCancel}
            onConfirm={onConfirm}
            testID="mod28"
          />
        </DevFlowThemeProvider>
      </QueryClientProvider>,
    );
    expect(getByText('Xóa bình luận?')).toBeTruthy();

    await rerender(
      <QueryClientProvider client={createTestQueryClient()}>
        <DevFlowThemeProvider forcedScheme="dark">
          <TaskConfirmModal
            visible
            variant="discard-or-archive"
            onCancel={onCancel}
            onConfirm={onConfirm}
            onSecondaryAction={onSecondary}
            testID="mod28"
          />
        </DevFlowThemeProvider>
      </QueryClientProvider>,
    );
    expect(getByText('Lưu trữ hoặc bỏ nháp')).toBeTruthy();
    await fireEvent.press(getByTestId('mod28-secondary'));
    expect(onSecondary).toHaveBeenCalledTimes(1);
  });
});

describe('TaskDetailShell integration', () => {
  it('refreshes a clean draft on a remote update so the next save keeps the new assignees', async () => {
    const getTaskSpy = jest.spyOn(taskApi, 'getTaskWithEtag').mockResolvedValue({
      data: makeTask({ version: 1, title: 'Tiêu đề gốc', assigneeIds: [USER_OTHER] }),
      etag: `"task-${TASK_ID}-v1"`,
    });
    const updateSpy = jest
      .spyOn(taskApi, 'updateTask')
      .mockRejectedValue(new ApiError('Down', 503, { status: 503 }));

    const { getByTestId, queryByTestId } = await renderWithProviders(
      <TaskDetailShell taskId={TASK_ID} onClose={jest.fn()} testID="shell" />,
    );
    await waitFor(() => {
      expect(getByTestId('shell-overview-tab-title-input').props.value).toBe('Tiêu đề gốc');
    });

    getTaskSpy.mockResolvedValue({
      data: makeTask({
        version: 2,
        title: 'Đồng đội đã sửa',
        assigneeIds: [USER_OTHER, USER_ME],
      }),
      etag: `"task-${TASK_ID}-v2"`,
    });
    await act(async () => {
      capturedRealtimeCallbacks?.onActiveTaskMutated?.(TASK_ID, {
        schemaVersion: 1,
        eventId: 'evt-clean',
        type: 'CARD_UPDATED',
        boardId: BOARD_ID,
        occurredAt: '2026-12-10T09:00:00Z',
        correlationId: 'corr-clean',
        actorId: USER_OTHER,
        data: {
          taskId: TASK_ID,
          columnId: COL_PROGRESS,
          sourceColumnId: null,
          destinationColumnId: null,
          fromPosition: null,
          toPosition: null,
          affectedColumnIds: [],
          changedFields: ['title', 'assigneeIds'],
          refresh: ['TASK_DETAIL'],
        },
      });
    });

    await waitFor(() => {
      expect(getByTestId('shell-overview-tab-title-input').props.value).toBe('Đồng đội đã sửa');
    });
    expect(queryByTestId('shell-overview-tab-remote-update-banner')).toBeNull();

    await fireEvent.changeText(getByTestId('shell-overview-tab-title-input'), 'Tôi sửa tiếp');
    await fireEvent.press(getByTestId('shell-overview-tab-save-button'));
    await waitFor(() => expect(updateSpy).toHaveBeenCalled());
    expect(updateSpy.mock.calls[0][0]).toBe(TASK_ID);
    expect(updateSpy.mock.calls[0]).toContainEqual(
      expect.objectContaining({
        title: 'Tôi sửa tiếp',
        assigneeIds: [USER_OTHER, USER_ME],
      }),
    );
  });

  it('drops the update notice when the realtime echo of our own save arrives before the response', async () => {
    const task = makeTask({ version: 1, title: 'Tiêu đề gốc' });
    jest
      .spyOn(taskApi, 'getTaskWithEtag')
      .mockResolvedValue({ data: task, etag: `"task-${TASK_ID}-v1"` });
    let resolveSave: (value: Awaited<ReturnType<typeof taskApi.updateTask>>) => void = () => {};
    const updateSpy = jest.spyOn(taskApi, 'updateTask').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );

    const { getByTestId, queryByTestId } = await renderWithProviders(
      <TaskDetailShell taskId={TASK_ID} onClose={jest.fn()} testID="shell" />,
    );
    await waitFor(() => expect(getByTestId('shell-overview-tab-title-input')).toBeTruthy());
    await fireEvent.changeText(getByTestId('shell-overview-tab-title-input'), 'Tôi vừa sửa');
    await fireEvent.press(getByTestId('shell-overview-tab-save-button'));
    await waitFor(() => expect(updateSpy).toHaveBeenCalled());

    await act(async () => {
      capturedRealtimeCallbacks?.onActiveTaskMutated?.(TASK_ID, {
        schemaVersion: 1,
        eventId: 'evt-echo',
        type: 'CARD_UPDATED',
        boardId: BOARD_ID,
        occurredAt: '2026-12-10T09:00:00Z',
        correlationId: 'corr-echo',
        actorId: USER_ME,
        data: {
          taskId: TASK_ID,
          columnId: COL_PROGRESS,
          sourceColumnId: null,
          destinationColumnId: null,
          fromPosition: null,
          toPosition: null,
          affectedColumnIds: [],
          changedFields: ['title'],
          refresh: ['TASK_DETAIL'],
        },
      });
    });
    expect(getByTestId('shell-overview-tab-remote-update-banner')).toBeTruthy();

    await act(async () => {
      resolveSave({
        data: makeTask({ version: 2, title: 'Tôi vừa sửa' }),
        etag: `"task-${TASK_ID}-v2"`,
      });
    });
    await waitFor(() =>
      expect(queryByTestId('shell-overview-tab-remote-update-banner')).toBeNull(),
    );
    expect(getByTestId('shell-overview-tab-title-input').props.value).toBe('Tôi vừa sửa');
  });

  it('renders canonical 4 tabs, guards dirty exit via MOD-28, protects draft on STOMP CARD_UPDATED, and copies draft on conflict', async () => {
    const task = makeTask({ version: 1, title: 'Tiêu đề gốc' });
    const etag = `"task-${TASK_ID}-v1"`;
    jest.spyOn(taskApi, 'getTaskWithEtag').mockResolvedValue({ data: task, etag });
    jest.spyOn(taskApi, 'watchTask').mockResolvedValue({
      taskId: TASK_ID,
      watcherCount: 4,
      watching: true,
      watcherIds: [USER_ME],
    });
    jest.spyOn(taskApi, 'updateTask').mockRejectedValueOnce(
      new ApiError('Conflict', 412, { status: 412, code: 'TASK_CHANGED' }),
    );
    const onClose = jest.fn();

    const { getByTestId, getByText } = await renderWithProviders(
      <TaskDetailShell taskId={TASK_ID} onClose={onClose} testID="shell" />,
    );

    await waitFor(() => {
      expect(getByTestId('shell-task-key')).toBeTruthy();
      expect(getByTestId('shell-overview-tab-title-input')).toBeTruthy();
    });

    // Verify canonical Figma PG-06 tab labels
    expect(getByText('Tổng quan')).toBeTruthy();
    expect(getByText(/Tiến độ, tệp/)).toBeTruthy();
    expect(getByText('Trao đổi')).toBeTruthy();
    expect(getByText('Mã nguồn')).toBeTruthy();

    // Optimistic watcher toggle
    await fireEvent.press(getByTestId('shell-watcher-button'));
    await waitFor(() => {
      expect(taskApi.watchTask).toHaveBeenCalledWith(TASK_ID);
    });

    // Dirty the draft
    await fireEvent.changeText(
      getByTestId('shell-overview-tab-title-input'),
      'Bản nháp đang soạn',
    );

    // STOMP CARD_UPDATED must NOT overwrite user's draft; shows remote banner instead
    expect(subscribeToBoardRealtime).toHaveBeenCalled();
    await act(async () => {
      capturedRealtimeCallbacks?.onActiveTaskMutated?.(TASK_ID, {
        schemaVersion: 1,
        eventId: 'evt-1',
        type: 'CARD_UPDATED',
        boardId: BOARD_ID,
        occurredAt: '2026-12-10T09:00:00Z',
        correlationId: 'corr-1',
        actorId: USER_OTHER,
        data: {
          taskId: TASK_ID,
          columnId: COL_PROGRESS,
          sourceColumnId: null,
          destinationColumnId: null,
          fromPosition: null,
          toPosition: null,
          affectedColumnIds: [],
          changedFields: ['title'],
          refresh: ['TASK_DETAIL'],
        },
      });
    });

    await waitFor(() => {
      expect(getByTestId('shell-overview-tab-remote-update-banner')).toBeTruthy();
    });
    expect(getByTestId('shell-overview-tab-title-input').props.value).toBe(
      'Bản nháp đang soạn',
    );

    // HTTP 412 opens EtagConflictDialog and copies draft to clipboard
    await fireEvent.press(getByTestId('shell-overview-tab-save-button'));
    await waitFor(() => {
      expect(getByTestId('shell-conflict-dialog')).toBeTruthy();
    });
    await fireEvent.press(getByTestId('shell-conflict-dialog-copy'));
    await waitFor(() => {
      expect(mockSetStringAsync).toHaveBeenCalledWith(
        expect.stringContaining('Bản nháp đang soạn'),
      );
    });

    // Close conflict modal backdrop, then tap X -> intercepted by MOD-28 discard-or-archive
    await fireEvent.press(
      getByTestId('shell-conflict-dialog-backdrop', { includeHiddenElements: true }),
    );
    await fireEvent.press(getByTestId('shell-close-button'));
    await waitFor(() => {
      expect(getByTestId('shell-confirm-modal')).toBeTruthy();
    });
    expect(onClose).not.toHaveBeenCalled();

    await fireEvent.press(getByTestId('shell-confirm-modal-confirm'));
    expect(mockDisablePrevention).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each(['locked', 'unauthenticated'] as const)(
    'lets the auth guard leave a dirty task when the session is %s',
    async (status) => {
      jest.spyOn(taskApi, 'getTaskWithEtag').mockResolvedValue({
        data: makeTask({ version: 1, title: 'Tiêu đề gốc' }),
        etag: `"task-${TASK_ID}-v1"`,
      });
      const { getByTestId } = await renderWithProviders(
        <TaskDetailShell taskId={TASK_ID} onClose={jest.fn()} testID="shell" />,
      );
      await waitFor(() => {
        expect(getByTestId('shell-overview-tab-title-input')).toBeTruthy();
      });
      await fireEvent.changeText(getByTestId('shell-overview-tab-title-input'), 'Nháp');
      await waitFor(() => {
        expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(true);
      });

      await act(async () => {
        useAuthStore.setState({ status });
      });

      expect(jest.mocked(usePreventRemove).mock.lastCall?.[0]).toBe(false);
      expect(getByTestId('shell-overview-tab-title-input').props.value).toBe('Nháp');
    },
  );

  describe('when the task was saved on the device earlier', () => {
    const savedTask = {
      data: makeTask({ version: 1, title: 'Bản đã lưu trên máy' }),
      etag: `"task-${TASK_ID}-v1"`,
    };

    function clientWithSavedTask(): QueryClient {
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false, gcTime: Infinity } },
      });
      client.setQueryData(queryKeys.tasks.detail(TASK_ID), savedTask);
      return client;
    }

    it('shows the saved copy when the server cannot be reached', async () => {
      jest
        .spyOn(taskApi, 'getTaskWithEtag')
        .mockRejectedValue(new ApiError('Offline', 0, { status: 0 }));
      const { findByTestId, queryByTestId } = await renderWithProviders(
        <TaskDetailShell taskId={TASK_ID} onClose={jest.fn()} testID="shell" />,
        clientWithSavedTask(),
      );

      const titleInput = await findByTestId('shell-overview-tab-title-input');
      expect(titleInput.props.value).toBe('Bản đã lưu trên máy');
      expect(queryByTestId('shell-error')).toBeNull();
    });

    it.each([403, 404])('hides the saved copy when the server answers %i', async (status) => {
      jest
        .spyOn(taskApi, 'getTaskWithEtag')
        .mockRejectedValue(new ApiError('Refused', status, { status }));
      const { findByTestId, queryByTestId } = await renderWithProviders(
        <TaskDetailShell taskId={TASK_ID} onClose={jest.fn()} testID="shell" />,
        clientWithSavedTask(),
      );

      expect(await findByTestId('shell-error')).toBeTruthy();
      expect(queryByTestId('shell-overview-tab-title-input')).toBeNull();
    });

    it('keeps text typed on the saved copy when the connection returns', async () => {
      useSyncStore.setState({ syncState: 'offline' });
      const getTaskSpy = jest
        .spyOn(taskApi, 'getTaskWithEtag')
        .mockRejectedValue(new ApiError('Offline', 0, { status: 0 }));
      const { findByTestId, getByTestId } = await renderWithProviders(
        <TaskDetailShell taskId={TASK_ID} onClose={jest.fn()} testID="shell" />,
        clientWithSavedTask(),
      );
      await fireEvent.changeText(
        await findByTestId('shell-overview-tab-title-input'),
        'Đang gõ dở',
      );

      const callsBefore = getTaskSpy.mock.calls.length;
      getTaskSpy.mockResolvedValue({
        data: makeTask({ version: 2, title: 'Bản mới trên máy chủ' }),
        etag: `"task-${TASK_ID}-v2"`,
      });
      await act(async () => {
        useSyncStore.setState({ syncState: 'online' });
      });

      await waitFor(() => expect(getTaskSpy.mock.calls.length).toBeGreaterThan(callsBefore));
      expect(await findByTestId('shell-overview-tab-remote-update-banner')).toBeTruthy();
      expect(getByTestId('shell-overview-tab-title-input').props.value).toBe('Đang gõ dở');
    });
  });
});
