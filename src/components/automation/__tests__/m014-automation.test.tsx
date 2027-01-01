import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import {
  emptyActionConfig,
  emptyTriggerConfig,
  inferCadencePreset,
  resolveBackendRecurrence,
  validateRuleForm,
} from '@/components/automation/automation-helpers';
import { AutomationScreen } from '@/components/automation/automation-screen';
import { ExecutionLogSheet } from '@/components/automation/execution-log-sheet';
import { RuleBuilderSheet } from '@/components/automation/rule-builder-sheet';
import { TaskTemplateEditorSheet } from '@/components/automation/task-template-editor-sheet';
import { getAgileCopy } from '@/i18n/agile-copy';
import { apiClient, authApi } from '@/lib/api-client';
import { automationApi, listAutomationExecutions } from '@/lib/automation-api';
import { boardApi } from '@/lib/board-api';
import { taskApi } from '@/lib/task-api';
import { useBoardStore } from '@/stores/board-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme/theme-provider';
import {
  AUTOMATION_ACTION_TYPES,
  AUTOMATION_LIMITS,
  AUTOMATION_TRIGGER_TYPES,
  type BoardAutomationExecutionResponse,
  type BoardAutomationRuleResponse,
} from '@/types/automation';
import type { BoardLabelResponse, BoardResponse, ColumnResponse } from '@/types/board';

jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof import('expo-router')>('expo-router'),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    dismissTo: jest.fn(),
    back: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('@/lib/stomp-client', () => ({
  stompClient: {
    subscribeBoard: jest.fn(() => jest.fn()),
  },
}));

jest.mock('@/lib/api-client', () => ({
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
  authApi: {
    getWorkspaces: jest.fn(),
  },
}));

jest.mock('@/lib/board-api', () => {
  const listTaskTemplates = jest.fn();
  const createTaskTemplate = jest.fn();
  const updateTaskTemplate = jest.fn();
  const deleteTaskTemplate = jest.fn();
  return {
    listTaskTemplates,
    createTaskTemplate,
    updateTaskTemplate,
    deleteTaskTemplate,
    boardApi: {
      getBoard: jest.fn(),
      listBoardLabels: jest.fn(),
      listTaskTemplates,
      createTaskTemplate,
      updateTaskTemplate,
      deleteTaskTemplate,
    },
  };
});

jest.mock('@/lib/task-api', () => {
  const createTaskFromTemplate = jest.fn();
  return {
    createTaskFromTemplate,
    taskApi: {
      searchWorkspaceMembers: jest.fn(),
      createTaskFromTemplate,
    },
  };
});

const mockedApiClient = apiClient as jest.Mocked<typeof apiClient>;
const mockedAuthApi = authApi as jest.Mocked<typeof authApi>;
const mockedBoardApi = boardApi as jest.Mocked<typeof boardApi>;
const mockedTaskApi = taskApi as jest.Mocked<typeof taskApi>;

const BOARD_ID = 'board-auto-1';
const WS_ID = 'ws-auto-1';

const COLUMNS: ColumnResponse[] = [
  {
    id: 'col-todo',
    boardId: BOARD_ID,
    name: 'To Do',
    position: 0,
    statusCategory: 'TODO',
    createdAt: '',
    updatedAt: '',
    wipLimit: null,
  },
  {
    id: 'col-review',
    boardId: BOARD_ID,
    name: 'In Review',
    position: 1,
    statusCategory: 'IN_REVIEW',
    createdAt: '',
    updatedAt: '',
    wipLimit: null,
  },
];

const LABELS: BoardLabelResponse[] = [
  { id: 'lbl-bug', boardId: BOARD_ID, name: 'Bug', color: '#FB7185' },
];

const BOARD: BoardResponse = {
  id: BOARD_ID,
  workspaceId: WS_ID,
  name: 'Core Board',
  description: null,
  archived: false,
  createdAt: '',
  updatedAt: '',
  columns: COLUMNS,
};

const SAMPLE_RULE: BoardAutomationRuleResponse = {
  id: 'rule-1',
  boardId: BOARD_ID,
  name: 'Auto Urgent',
  enabled: true,
  triggerType: 'TASK_MOVED_TO_COLUMN',
  triggerConfig: { ...emptyTriggerConfig(), columnId: 'col-review' },
  actionType: 'SET_PRIORITY',
  actionConfig: { ...emptyActionConfig(), priority: 'URGENT' },
  createdBy: 'u-admin',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

const activeClients: QueryClient[] = [];

async function renderWithClient(ui: ReactNode, scheme: 'dark' | 'light' = 'dark') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider forcedScheme={scheme}>{ui}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  while (activeClients.length > 0) {
    activeClients.pop()?.clear();
  }
});

beforeEach(() => {
  jest.clearAllMocks();
  useLocaleStore.setState({ locale: 'vi', isHydrated: true });
  useWorkspaceStore.setState({ activeWorkspaceId: WS_ID, activeBoardId: BOARD_ID });
  useBoardStore.setState({ activeWorkspaceId: WS_ID, activeBoardId: BOARD_ID });

  mockedBoardApi.getBoard.mockResolvedValue(BOARD);
  mockedBoardApi.listBoardLabels.mockResolvedValue(LABELS);
  mockedBoardApi.listTaskTemplates.mockResolvedValue([]);
  mockedTaskApi.searchWorkspaceMembers.mockResolvedValue({
    items: [{ userId: 'u-1', fullName: 'Minh Tran', avatarUrl: null, role: 'ADMIN' }],
    page: 0,
    size: 50,
    totalElements: 1,
    totalPages: 1,
  });
  mockedApiClient.get.mockImplementation(async (url: string) => {
    if (url.endsWith('/automation-rules')) return [SAMPLE_RULE];
    if (url.endsWith('/recurring-tasks')) return [];
    if (url.endsWith('/automation-rules/executions')) return [];
    return [];
  });
});

describe('M-014 Board Automation, Templates & Recurring', () => {
  it('enforces RBAC read-only mode on SCR-23 for MEMBER role', async () => {
    mockedAuthApi.getWorkspaces.mockResolvedValue([
      { id: WS_ID, name: 'DevFlow', slug: 'df', role: 'MEMBER', createdAt: '', defaultBoardId: BOARD_ID },
    ]);

    const view = await renderWithClient(<AutomationScreen boardId={BOARD_ID} />);
    const banner = await view.findByTestId('automation-rbac-readonly-banner');
    expect(banner).toBeTruthy();

    // Wait for rule card to render from query
    const toggle = await view.findByTestId('automation-rule-toggle-rule-1');
    expect(toggle.props.accessibilityState?.disabled).toBe(true);

    // Mutating controls are hidden or disabled for MEMBER
    expect(view.queryByTestId('automation-new-rule-btn')).toBeNull();
    expect(view.queryByTestId('automation-rule-edit-rule-1')).toBeNull();
    expect(view.queryByTestId('automation-rule-delete-rule-1')).toBeNull();
  });

  it('validates all 6x5 trigger and action combinations strictly matching backend rules', () => {
    const copy = getAgileCopy('vi');
    const validLabelIds = new Set(['lbl-bug']);

    // All 6 triggers × 5 actions with valid drafts must succeed and keep only allowed keys non-null
    for (const triggerType of AUTOMATION_TRIGGER_TYPES) {
      for (const actionType of AUTOMATION_ACTION_TYPES) {
        const res = validateRuleForm(
          {
            name: `Rule ${triggerType} -> ${actionType}`,
            triggerType,
            triggerDraft: {
              columnId: 'col-todo',
              statusCategory: 'IN_REVIEW',
              priority: 'HIGH',
              assigneeId: 'u-1',
            },
            actionType,
            actionDraft: {
              columnId: 'col-review',
              priority: 'URGENT',
              assigneeId: 'u-1',
              labelId: 'lbl-bug',
              content: 'Auto comment body',
            },
            existingLabelIds: validLabelIds,
          },
          copy,
        );
        expect(res.ok).toBe(true);
        if (res.ok && (triggerType === 'TASK_CREATED' || triggerType === 'CHECKLIST_COMPLETED')) {
          expect(res.triggerConfig).toEqual(emptyTriggerConfig());
        }
      }
    }

    // Missing required config fails
    expect(
      validateRuleForm(
        {
          name: 'Bad label',
          triggerType: 'TASK_CREATED',
          triggerDraft: { columnId: null, statusCategory: null, priority: null, assigneeId: null },
          actionType: 'ADD_LABEL',
          actionDraft: { columnId: null, priority: null, assigneeId: null, labelId: 'missing', content: '' },
          existingLabelIds: validLabelIds,
        },
        copy,
      ).ok,
    ).toBe(false);

    // Comment > 1000 chars fails
    expect(
      validateRuleForm(
        {
          name: 'Long comment',
          triggerType: 'TASK_CREATED',
          triggerDraft: { columnId: null, statusCategory: null, priority: null, assigneeId: null },
          actionType: 'ADD_COMMENT',
          actionDraft: {
            columnId: null,
            priority: null,
            assigneeId: null,
            labelId: null,
            content: 'a'.repeat(AUTOMATION_LIMITS.MAX_COMMENT_LENGTH + 1),
          },
          existingLabelIds: validLabelIds,
        },
        copy,
      ).ok,
    ).toBe(false);
  });

  it('shows max 50 rule limit guard and max-depth=3 note in MOD-32', async () => {
    const view = await renderWithClient(
      <RuleBuilderSheet
        visible
        rule={null}
        existingRuleCount={50}
        columns={COLUMNS}
        labels={LABELS}
        members={[]}
        onClose={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );
    expect(view.getByTestId('rule-builder-sheet-limit-banner')).toBeTruthy();
    expect(view.getByTestId('rule-builder-sheet-loop-guard-note')).toBeTruthy();
    expect(view.getByTestId('rule-builder-sheet-save').props.accessibilityState?.disabled).toBe(
      true,
    );
  });

  it('calls EXACT board-level /automation-rules/executions path and renders LOOP_GUARD badge in MOD-33', async () => {
    const executions: BoardAutomationExecutionResponse[] = [
      {
        id: 'exec-1',
        boardId: BOARD_ID,
        ruleId: 'rule-1',
        ruleName: 'Auto Urgent',
        triggerTaskId: 'task-12345678',
        depth: 3,
        status: 'SKIPPED_DEPTH_LIMIT',
        reason: 'Đã dừng để tránh lặp lại.',
        executedAt: '2026-12-10T10:00:00Z',
      },
      {
        id: 'exec-2',
        boardId: BOARD_ID,
        ruleId: 'rule-1',
        ruleName: 'Auto Urgent',
        triggerTaskId: 'task-87654321',
        depth: 1,
        status: 'SUCCEEDED',
        reason: null,
        executedAt: '2026-12-10T09:00:00Z',
      },
    ];
    mockedApiClient.get.mockResolvedValue(executions);

    // Direct API path contract check
    await listAutomationExecutions(BOARD_ID);
    expect(mockedApiClient.get).toHaveBeenCalledWith(
      `/api/v1/boards/${BOARD_ID}/automation-rules/executions`,
      undefined,
    );
    expect(mockedApiClient.get.mock.calls[0]?.[0]).not.toMatch(/rule-1\/executions/);

    const view = await renderWithClient(
      <ExecutionLogSheet visible boardId={BOARD_ID} onClose={jest.fn()} />,
    );
    await waitFor(() => {
      expect(view.getByTestId('execution-log-sheet-status-exec-1')).toHaveTextContent(
        /LOOP_GUARD/,
      );
      expect(view.getByTestId('execution-log-sheet-status-exec-2')).toHaveTextContent(/SUCCESS/);
      expect(view.getByTestId('execution-log-sheet-reason-exec-1')).toHaveTextContent(
        /tránh lặp lại/,
      );
    });
  });

  it('enforces max 20 inline checklist items in MOD-34 TaskTemplateEditorSheet', async () => {
    const view = await renderWithClient(
      <TaskTemplateEditorSheet
        visible
        template={null}
        onClose={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );

    const input = view.getByTestId('task-template-editor-sheet-checklist-input');
    const addBtn = view.getByTestId('task-template-editor-sheet-checklist-add');

    for (let i = 1; i <= 20; i += 1) {
      await fireEvent.changeText(input, `Step ${i}`);
      await fireEvent.press(addBtn);
    }

    expect(view.getByTestId('task-template-editor-sheet-checklist-counter')).toHaveTextContent(
      /20\/20/,
    );
    expect(view.getByTestId('task-template-editor-sheet-checklist-max-warning')).toBeTruthy();

    // Remove one item -> counter drops to 19/20 and warning disappears
    await fireEvent.press(view.getByTestId('task-template-editor-sheet-checklist-remove-0'));
    expect(view.getByTestId('task-template-editor-sheet-checklist-counter')).toHaveTextContent(
      /19\/20/,
    );
    expect(view.queryByTestId('task-template-editor-sheet-checklist-max-warning')).toBeNull();
  });

  it('maps BIWEEKLY preset cleanly to backend WEEKLY + intervalValue=2', () => {
    const mapped = resolveBackendRecurrence({
      preset: 'BIWEEKLY',
      dailyInterval: 1,
      dayOfWeek: 3,
      dayOfMonth: 15,
    });
    expect(mapped).toEqual({
      cadence: 'WEEKLY',
      intervalValue: 2,
      dayOfWeek: 3,
      dayOfMonth: null,
    });
    expect(inferCadencePreset('WEEKLY', 2)).toBe('BIWEEKLY');
    expect(inferCadencePreset('WEEKLY', 1)).toBe('WEEKLY');
    expect(typeof automationApi.createRecurringTask).toBe('function');
  });
});
