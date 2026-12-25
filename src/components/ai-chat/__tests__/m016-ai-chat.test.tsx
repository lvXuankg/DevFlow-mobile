import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react-native';
import type { ReactNode } from 'react';

import {
  AiChatScreen,
  AiTaskBreakdownSheet,
  TaskProposalCard,
} from '@/components/ai-chat';
import { apiClient, authApi } from '@/lib/api-client';
import {
  cancelAiChatStream,
  routeChatStreamFrame,
  sendAiChatMessage,
  subscribeAiChatStream,
} from '@/lib/ai-chat-realtime';
import { requestProjectQuery } from '@/lib/ai-chat-api';
import { boardApi } from '@/lib/board-api';
import { ApiError } from '@/lib/problem-detail';
import { stompClient } from '@/lib/stomp-client';
import { taskApi } from '@/lib/task-api';
import {
  assembleChunksBySeq,
  resetAiChatStore,
  useAiChatStore,
} from '@/stores/ai-chat-store';
import { useBoardStore } from '@/stores/board-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';
import type { WorkspaceSummary } from '@/types/auth';
import type { BoardPageResponse, ColumnResponse } from '@/types/board';
import type {
  ChatStreamMessage,
  RealtimeConnectionStatus,
} from '@/types/realtime';
import type { TaskResponse } from '@/types/task';

const WORKSPACES: WorkspaceSummary[] = [
  {
    id: 'ws-1',
    name: 'DevFlow Core',
    slug: 'devflow-core',
    role: 'OWNER',
    createdAt: '2026-01-01T00:00:00Z',
    defaultBoardId: 'board-1',
  },
];

const BOARDS: BoardPageResponse = {
  items: [
    {
      id: 'board-1',
      workspaceId: 'ws-1',
      name: 'Sprint Board',
      description: null,
      archived: false,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    },
  ],
  page: 0,
  size: 50,
  totalElements: 1,
  totalPages: 1,
};

const COLUMNS: ColumnResponse[] = [
  {
    id: 'col-todo',
    boardId: 'board-1',
    name: 'Cần làm',
    position: 0,
    statusCategory: 'TODO',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    wipLimit: null,
  },
  {
    id: 'col-doing',
    boardId: 'board-1',
    name: 'Đang làm',
    position: 1,
    statusCategory: 'IN_PROGRESS',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    wipLimit: null,
  },
];

function createMockTask(id: string, taskKey: string, title: string): TaskResponse {
  return {
    id,
    taskKey,
    columnId: 'col-todo',
    boardId: 'board-1',
    workspaceId: 'ws-1',
    title,
    description: null,
    priority: 'MEDIUM',
    assigneeId: null,
    assigneeIds: [],
    dueDate: null,
    position: 0,
    statusCategory: 'TODO',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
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
}

function createTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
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

describe('M-016 STOMP chunk assembly, routing & REST fallback contract', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    resetAiChatStore();
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
    useWorkspaceStore.setState({ activeWorkspaceId: 'ws-1', activeBoardId: 'board-1' });
    useBoardStore.setState({ activeWorkspaceId: 'ws-1', activeBoardId: 'board-1' });
  });

  it('assembles out-of-order chunks strictly by seq and ignores duplicate seq', () => {
    const turn = useAiChatStore.getState().beginTurn('ws-1', 'Tóm tắt sprint');
    useAiChatStore.getState().applyStreamChunk('ws-1', turn.conversationId, 2, 'world!');
    useAiChatStore.getState().applyStreamChunk('ws-1', turn.conversationId, 0, 'Hello ');
    useAiChatStore.getState().applyStreamChunk('ws-1', turn.conversationId, 1, 'dev ');
    // Duplicate seq 1 must be ignored.
    useAiChatStore.getState().applyStreamChunk('ws-1', turn.conversationId, 1, 'DUPLICATE ');

    const session = useAiChatStore.getState().sessionsByWorkspace['ws-1'];
    const assistant = session.messages.find((m) => m.id === turn.assistantMessageId);
    expect(assistant?.content).toBe('Hello dev world!');
    expect(assembleChunksBySeq({ 2: 'c', 0: 'a', 1: 'b' })).toBe('abc');

    useAiChatStore.getState().completeStream('ws-1', turn.conversationId, 3);
    const doneSession = useAiChatStore.getState().sessionsByWorkspace['ws-1'];
    expect(doneSession.isStreaming).toBe(false);
    expect(doneSession.messages.find((m) => m.id === turn.assistantMessageId)?.status).toBe(
      'complete',
    );
  });

  it('routes STOMP frames strictly for matching conversationId and delegates cancel/send to stompClient', () => {
    const onChunk = jest.fn();
    const onProposal = jest.fn();
    const onEnd = jest.fn();
    const onError = jest.fn();
    const handlers = { onChunk, onProposal, onEnd, onError };

    const wrongConvFrame: ChatStreamMessage = {
      conversationId: 'other-conv',
      seq: 0,
      type: 'CHUNK',
      content: 'ignored',
      metadata: null,
    };
    expect(routeChatStreamFrame(wrongConvFrame, 'conv-1', handlers)).toBe(false);
    expect(onChunk).not.toHaveBeenCalled();

    routeChatStreamFrame(
      {
        conversationId: 'conv-1',
        seq: 0,
        type: 'TASK_PROPOSAL',
        content: 'Gợi ý:',
        metadata: {
          proposals: [{ title: 'Subtask A', description: 'Desc', checklist: ['Step 1'] }],
        },
      },
      'conv-1',
      handlers,
    );
    expect(onProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        conversationId: 'conv-1',
        proposals: [{ title: 'Subtask A', description: 'Desc', checklist: ['Step 1'] }],
      }),
    );

    const subSpy = jest.spyOn(stompClient, 'subscribeChat').mockReturnValue(jest.fn());
    const sendSpy = jest.spyOn(stompClient, 'sendChatMessage').mockReturnValue(true);
    const cancelSpy = jest.spyOn(stompClient, 'cancelChat').mockReturnValue(true);

    subscribeAiChatStream(() => 'conv-1', handlers);
    expect(subSpy).toHaveBeenCalledTimes(1);

    sendAiChatMessage({ conversationId: 'conv-1', workspaceId: 'ws-1', message: 'Hi' });
    expect(sendSpy).toHaveBeenCalledWith({
      conversationId: 'conv-1',
      workspaceId: 'ws-1',
      message: 'Hi',
    });

    cancelAiChatStream('conv-1');
    expect(cancelSpy).toHaveBeenCalledWith('conv-1');
  });

  it('sends projectId (not workspaceId) to POST /api/v1/ai/project-query fallback', async () => {
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValue({
      answer: '3 tasks open.',
      totalTasks: 3,
      tasksListed: 3,
    });

    await requestProjectQuery({ projectId: 'ws-1', question: 'How many open?' });
    expect(postSpy).toHaveBeenCalledWith(
      '/api/v1/ai/project-query',
      { projectId: 'ws-1', question: 'How many open?' },
      expect.anything(),
    );
  });
});

describe('M-016 TaskProposalCard, SCR-26 & MOD-37 components', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    resetAiChatStore();
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
    useWorkspaceStore.setState({ activeWorkspaceId: 'ws-1', activeBoardId: 'board-1' });
    useBoardStore.setState({ activeWorkspaceId: 'ws-1', activeBoardId: 'board-1' });
    jest.spyOn(authApi, 'getWorkspaces').mockResolvedValue(WORKSPACES);
    jest.spyOn(boardApi, 'listWorkspaceBoards').mockResolvedValue(BOARDS);
    jest.spyOn(boardApi, 'listColumns').mockResolvedValue(COLUMNS);
  });

  it('TaskProposalCard prevents double-tap duplicate creation and displays created badge', async () => {
    const client = createTestClient();
    let resolveCreate!: () => void;
    const onCreateTask = jest.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveCreate = resolve;
        }),
    );

    const { getByTestId, rerender } = await renderWithProviders(
      <TaskProposalCard
        messageId="msg-1"
        proposals={[
          {
            id: 'p-1',
            title: 'Implement push token sync',
            description: 'Sync Expo push token on login',
            checklist: ['Register token'],
            priority: 'HIGH',
            storyPoints: 3,
            status: 'idle',
            createdTaskId: null,
            createdTaskKey: null,
            errorMessage: null,
            failedChecklist: [],
            checklistRetrying: false,
          },
        ]}
        columns={COLUMNS}
        targetColumnId="col-todo"
        onSelectTargetColumn={jest.fn()}
        onCreateTask={onCreateTask}
        onRetryChecklist={jest.fn()}
        onOpenBreakdown={jest.fn()}
      />,
      client,
    );

    // Double-tap while first promise is still in-flight -> ref lock allows only one invocation.
    const createBtn = getByTestId('task-proposal-card-create-p-1');
    await fireEvent.press(createBtn);
    await fireEvent.press(createBtn);
    expect(onCreateTask).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveCreate();
    });

    await rerender(
      <QueryClientProvider client={client}>
        <DevFlowThemeProvider>
          <TaskProposalCard
            messageId="msg-1"
            proposals={[
              {
                id: 'p-1',
                title: 'Implement push token sync',
                description: 'Sync Expo push token on login',
                checklist: ['Register token'],
                priority: 'HIGH',
                storyPoints: 3,
                status: 'created',
                createdTaskId: 'task-999',
                createdTaskKey: 'T-999',
                errorMessage: null,
                failedChecklist: [],
                checklistRetrying: false,
              },
            ]}
            columns={COLUMNS}
            targetColumnId="col-todo"
            onSelectTargetColumn={jest.fn()}
            onCreateTask={onCreateTask}
            onRetryChecklist={jest.fn()}
            onOpenBreakdown={jest.fn()}
          />
        </DevFlowThemeProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(getByTestId('task-proposal-card-created-p-1')).toBeTruthy());
  });

  it('SCR-26 handles cancel, AI_CHAT_BUSY, AI_CHAT_STREAMS_LIMIT, RATE_LIMITED (90s countdown), and mid-stream disconnect', async () => {
    const client = createTestClient();
    let chatCallback!: (frame: ChatStreamMessage) => void;
    let statusCallback!: (status: RealtimeConnectionStatus) => void;

    jest.spyOn(stompClient, 'isConnected').mockReturnValue(true);
    jest.spyOn(stompClient, 'getStatus').mockReturnValue('connected');
    jest.spyOn(stompClient, 'subscribeChat').mockImplementation((cb) => {
      chatCallback = cb;
      return jest.fn();
    });
    jest.spyOn(stompClient, 'subscribeStatus').mockImplementation((cb) => {
      statusCallback = cb;
      return jest.fn();
    });
    const sendSpy = jest.spyOn(stompClient, 'sendChatMessage').mockReturnValue(true);
    const cancelSpy = jest.spyOn(stompClient, 'cancelChat').mockReturnValue(true);

    const { getByTestId, queryByTestId } = await renderWithProviders(
      <AiChatScreen initialWorkspaceId="ws-1" initialBoardId="board-1" onClose={jest.fn()} />,
      client,
    );

    await waitFor(() => expect(getByTestId('ai-composer-input')).toBeTruthy());

    // Send & cancel active stream
    await fireEvent.changeText(getByTestId('ai-composer-input'), 'Test prompt');
    await fireEvent.press(getByTestId('ai-send-button'));
    expect(sendSpy).toHaveBeenCalledTimes(1);

    const convId = useAiChatStore.getState().sessionsByWorkspace['ws-1'].conversationId;
    await waitFor(() => expect(getByTestId('ai-stop-streaming-button')).toBeTruthy());
    await fireEvent.press(getByTestId('ai-stop-streaming-button'));
    expect(cancelSpy).toHaveBeenCalledWith(convId);

    // AI_CHAT_BUSY preserves drafted message
    await fireEvent.changeText(getByTestId('ai-composer-input'), 'Busy prompt');
    await fireEvent.press(getByTestId('ai-send-button'));
    await act(async () => {
      chatCallback({
        conversationId: convId,
        seq: -1,
        type: 'ERROR',
        content: 'busy',
        metadata: { code: 'AI_CHAT_BUSY' },
      });
    });
    await waitFor(() => expect(getByTestId('ai-error-banner')).toBeTruthy());
    expect(getByTestId('ai-composer-input').props.value).toBe('Busy prompt');

    // AI_CHAT_STREAMS_LIMIT
    await fireEvent.press(getByTestId('ai-send-button'));
    await act(async () => {
      chatCallback({
        conversationId: convId,
        seq: -1,
        type: 'ERROR',
        content: 'limit',
        metadata: { code: 'AI_CHAT_STREAMS_LIMIT' },
      });
    });
    await waitFor(() => expect(getByTestId('ai-error-banner')).toBeTruthy());

    // Mid-stream STOMP disconnect
    await fireEvent.press(getByTestId('ai-send-button'));
    await act(async () => {
      statusCallback('reconnecting');
    });
    await waitFor(() => expect(getByTestId('ai-rest-fallback-button')).toBeTruthy());

    // RATE_LIMITED -> 90s countdown banner disables Send
    await fireEvent.press(getByTestId('ai-send-button'));
    await act(async () => {
      chatCallback({
        conversationId: convId,
        seq: -1,
        type: 'ERROR',
        content: 'rate limited',
        metadata: { code: 'RATE_LIMITED' },
      });
    });
    await waitFor(() => expect(getByTestId('ai-rate-limit-banner')).toBeTruthy());
    expect(getByTestId('ai-send-button').props.accessibilityState.disabled).toBe(true);

    // RotateCcw creates new conversation UUID and clears messages
    await fireEvent.press(getByTestId('ai-new-conversation-button'));
    const nextConvId = useAiChatStore.getState().sessionsByWorkspace['ws-1'].conversationId;
    expect(nextConvId).not.toBe(convId);
    await waitFor(() => expect(queryByTestId('ai-welcome-state')).toBeTruthy());
  });

  it('MOD-37 fetches breakdown, allows editing, and batch-creates with per-item error reporting', async () => {
    const client = createTestClient();
    jest.spyOn(apiClient, 'post').mockResolvedValue({
      subtasks: [
        { title: 'Task One', description: 'First', checklist: [] },
        { title: 'Task Two', description: 'Second', checklist: [] },
        { title: 'Task Three', description: 'Third', checklist: [] },
      ],
    });

    const createTaskSpy = jest
      .spyOn(taskApi, 'createTask')
      .mockResolvedValueOnce(createMockTask('id-1', 'T-501', 'Task One Edited'))
      .mockRejectedValueOnce(new ApiError('Server error', 500))
      .mockResolvedValueOnce(createMockTask('id-3', 'T-503', 'Task Three'));

    const { getByTestId } = await renderWithProviders(
      <AiTaskBreakdownSheet
        visible
        onClose={jest.fn()}
        workspaceId="ws-1"
        boards={BOARDS.items}
        selectedBoardId="board-1"
        onSelectBoard={jest.fn()}
        columns={COLUMNS}
        selectedColumnId="col-todo"
        onSelectColumn={jest.fn()}
      />,
      client,
    );

    await waitFor(() =>
      expect(getByTestId('ai-breakdown-sheet-description-input')).toBeTruthy(),
    );
    await fireEvent.changeText(
      getByTestId('ai-breakdown-sheet-description-input'),
      'Build biometric app lock',
    );
    await fireEvent.press(getByTestId('ai-breakdown-sheet-analyze-button'));

    await waitFor(() => expect(getByTestId('ai-breakdown-sheet-proposals-list')).toBeTruthy());

    // Edit first card title, priority, story points
    await fireEvent.changeText(getByTestId('ai-breakdown-sheet-title-0'), 'Task One Edited');
    await fireEvent.press(getByTestId('ai-breakdown-sheet-priority-0-HIGH'));
    await fireEvent.press(getByTestId('ai-breakdown-sheet-points-0-5'));

    // Batch create all 3 (item 1 succeeds, item 2 fails, item 3 succeeds)
    await fireEvent.press(getByTestId('ai-breakdown-sheet-create-all'));

    await waitFor(() => expect(getByTestId('ai-breakdown-sheet-retry-failed')).toBeTruthy());
    expect(createTaskSpy).toHaveBeenCalledTimes(3);
    expect(createTaskSpy.mock.calls[0][1]).toMatchObject({
      title: 'Task One Edited',
      priority: 'HIGH',
      storyPoints: 5,
    });
    expect(getByTestId('ai-breakdown-sheet-added-0')).toBeTruthy();
    expect(getByTestId('ai-breakdown-sheet-item-error-1')).toBeTruthy();
    expect(getByTestId('ai-breakdown-sheet-added-2')).toBeTruthy();
  });

  it('MOD-37 reports checklist items that were not saved and saves only those again', async () => {
    const client = createTestClient();
    jest.spyOn(apiClient, 'post').mockResolvedValue({
      subtasks: [
        { title: 'Task One', description: '', checklist: ['Step A', 'Step B', 'Step C'] },
      ],
    });
    const createTaskSpy = jest
      .spyOn(taskApi, 'createTask')
      .mockResolvedValue(createMockTask('id-1', 'T-501', 'Task One'));
    createTaskSpy.mockClear();
    const checklistSpy = jest
      .spyOn(taskApi, 'createChecklistItem')
      .mockImplementation(async (_taskId, request) => {
        if (request.title === 'Step B') {
          throw new ApiError('Server error', 500);
        }
        return {} as Awaited<ReturnType<typeof taskApi.createChecklistItem>>;
      });

    const { getByTestId, queryByTestId } = await renderWithProviders(
      <AiTaskBreakdownSheet
        visible
        onClose={jest.fn()}
        workspaceId="ws-1"
        boards={BOARDS.items}
        selectedBoardId="board-1"
        onSelectBoard={jest.fn()}
        columns={COLUMNS}
        selectedColumnId="col-todo"
        onSelectColumn={jest.fn()}
        initialDescription="Build biometric app lock"
      />,
      client,
    );
    await fireEvent.press(getByTestId('ai-breakdown-sheet-analyze-button'));
    await waitFor(() => expect(getByTestId('ai-breakdown-sheet-add-0')).toBeTruthy());
    await fireEvent.press(getByTestId('ai-breakdown-sheet-add-0'));

    await waitFor(() =>
      expect(getByTestId('ai-breakdown-sheet-checklist-failed-0')).toHaveTextContent(
        /còn 1 mục kiểm tra chưa lưu được/,
      ),
    );
    expect(checklistSpy.mock.calls.map((call) => call[1].title)).toEqual([
      'Step A',
      'Step B',
      'Step C',
    ]);

    checklistSpy.mockClear();
    checklistSpy.mockResolvedValue({} as Awaited<ReturnType<typeof taskApi.createChecklistItem>>);
    await fireEvent.press(getByTestId('ai-breakdown-sheet-checklist-failed-0-retry'));

    await waitFor(() =>
      expect(queryByTestId('ai-breakdown-sheet-checklist-failed-0')).toBeNull(),
    );
    expect(checklistSpy.mock.calls.map((call) => call[1].title)).toEqual(['Step B']);
    expect(createTaskSpy).toHaveBeenCalledTimes(1);
  });
});
