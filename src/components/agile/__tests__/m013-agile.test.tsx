import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import {
  BurndownChartCard,
  CfdChartCard,
  DurationReportCard,
  WorkloadCard,
} from '@/components/agile/agile-charts';
import { buildReorderRequest } from '@/components/agile/backlog-reorder-list';
import { PlanningScreen } from '@/components/agile/planning-screen';
import { ReportsScreen } from '@/components/agile/reports-screen';
import { SprintLifecycleModal } from '@/components/agile/sprint-lifecycle-modal';
import { agileApi } from '@/lib/agile-api';
import { authApi } from '@/lib/api-client';
import { boardApi } from '@/lib/board-api';
import { ApiError } from '@/lib/problem-detail';
import { taskApi } from '@/lib/task-api';
import { useBoardStore } from '@/stores/board-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme/theme-provider';
import type {
  BacklogResponse,
  BacklogTaskItem,
  BurndownReportResponse,
  CfdReportResponse,
  DurationReportResponse,
  SprintResponse,
  WorkloadReportResponse,
} from '@/types/agile';
import type { BoardResponse } from '@/types/board';

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const makeChain = () => {
    const chain: Record<string, (...args: unknown[]) => unknown> = {};
    const self = () => chain;
    chain.enabled = self;
    chain.activeOffsetY = self;
    chain.failOffsetX = self;
    chain.onBegin = self;
    chain.onUpdate = self;
    chain.onEnd = self;
    chain.onFinalize = self;
    return chain;
  };
  return {
    GestureHandlerRootView: View,
    GestureDetector: ({ children }: { children?: ReactNode }) => children ?? null,
    Gesture: {
      Pan: () => makeChain(),
      Tap: () => ({
        onStart: () => ({}),
        onEnd: () => ({}),
      }),
    },
    Directions: {},
    State: {},
    PanGestureHandler: View,
    TapGestureHandler: View,
    LongPressGestureHandler: View,
    ScrollView: View,
    FlatList: View,
    TouchableOpacity: View,
  };
});

jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof import('expo-router')>('expo-router'),
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useLocalSearchParams: () => ({}),
}));

jest.mock('@/lib/stomp-client', () => ({
  stompClient: {
    subscribeBoard: jest.fn(() => jest.fn()),
  },
}));

jest.mock('@/lib/agile-api', () => ({
  agileApi: {
    getBacklog: jest.fn(),
    reorderBacklogTask: jest.fn(),
    listSprints: jest.fn(),
    createSprint: jest.fn(),
    updateSprint: jest.fn(),
    assignSprintTasks: jest.fn(),
    removeSprintTask: jest.fn(),
    startSprint: jest.fn(),
    completeSprint: jest.fn(),
    getBurndownReport: jest.fn(),
    getCfdReport: jest.fn(),
    getCycleTimeReport: jest.fn(),
    getLeadTimeReport: jest.fn(),
    getWorkloadReport: jest.fn(),
  },
}));

jest.mock('@/lib/board-api', () => ({
  boardApi: {
    getBoard: jest.fn(),
    listBoardLabels: jest.fn(),
    listWorkspaceBoards: jest.fn(),
  },
}));

jest.mock('@/lib/api-client', () => ({
  authApi: {
    getWorkspaces: jest.fn(),
  },
  apiClient: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn(),
  },
  apiRequest: jest.fn(),
}));

jest.mock('@/lib/task-api', () => ({
  taskApi: {
    searchWorkspaceMembers: jest.fn(),
  },
}));

const mockedAgileApi = agileApi as jest.Mocked<typeof agileApi>;
const mockedBoardApi = boardApi as jest.Mocked<typeof boardApi>;
const mockedAuthApi = authApi as jest.Mocked<typeof authApi>;
const mockedTaskApi = taskApi as jest.Mocked<typeof taskApi>;

const BOARD_ID = 'board-111';
const WS_ID = 'ws-111';

const SAMPLE_BOARD: BoardResponse = {
  id: BOARD_ID,
  workspaceId: WS_ID,
  name: 'Mobile Core',
  description: null,
  archived: false,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  columns: [
    {
      id: 'col-1',
      boardId: BOARD_ID,
      name: 'To Do',
      position: 0,
      statusCategory: 'TODO',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
      wipLimit: null,
    },
  ],
};

function makeBacklogTask(id: string, taskKey: string, title: string, points: number | null = 3): BacklogTaskItem {
  return {
    id,
    taskKey,
    columnId: 'col-1',
    columnName: 'To Do',
    statusCategory: 'TODO',
    title,
    priority: 'MEDIUM',
    issueType: 'TASK',
    storyPoints: points,
    assigneeId: null,
    assigneeIds: [],
    dueDate: null,
    sprintId: null,
    backlogRank: `a${id}`,
    labels: [],
    blockedByCount: 0,
    blocked: false,
    checklistCompleted: 0,
    checklistTotal: 0,
    attachmentCount: 0,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

function makeSprint(overrides: Partial<SprintResponse> = {}): SprintResponse {
  return {
    id: 'sprint-active',
    boardId: BOARD_ID,
    name: 'Sprint 14',
    goal: 'Ship agile planning',
    status: 'ACTIVE',
    startDate: '2026-12-09',
    endDate: '2026-12-23',
    startedAt: '2026-12-09T00:00:00Z',
    completedAt: null,
    createdBy: 'u-1',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-09T00:00:00Z',
    totalTaskCount: 5,
    doneTaskCount: 2,
    totalStoryPoints: 18,
    doneStoryPoints: 8,
    tasks: [],
    ...overrides,
  };
}

const activeClients: QueryClient[] = [];

async function renderWithClient(ui: ReactNode, scheme: 'dark' | 'light' = 'dark') {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeClients.push(client);
  const view = await render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider forcedScheme={scheme}>{ui}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
  return { client, ...view };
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

  mockedBoardApi.getBoard.mockResolvedValue(SAMPLE_BOARD);
  mockedBoardApi.listBoardLabels.mockResolvedValue([]);
  mockedAuthApi.getWorkspaces.mockResolvedValue([
    { id: WS_ID, name: 'DevFlow', slug: 'devflow', role: 'ADMIN', createdAt: '', defaultBoardId: BOARD_ID },
  ]);
  mockedTaskApi.searchWorkspaceMembers.mockResolvedValue({
    items: [],
    page: 0,
    size: 50,
    totalElements: 0,
    totalPages: 0,
  });
});

describe('M-013 Agile Backlog, Sprints & Reports', () => {
  it('buildReorderRequest computes exact previousTaskId/nextTaskId neighbors', () => {
    const items = [
      makeBacklogTask('t1', 'T-1', 'First'),
      makeBacklogTask('t2', 'T-2', 'Second'),
      makeBacklogTask('t3', 'T-3', 'Third'),
    ];
    expect(buildReorderRequest(items, 2, 0)).toEqual({
      taskId: 't3',
      previousTaskId: null,
      nextTaskId: 't1',
    });
    expect(buildReorderRequest(items, 0, 1)).toEqual({
      taskId: 't1',
      previousTaskId: 't2',
      nextTaskId: 't3',
    });
    expect(buildReorderRequest(items, 1, 1)).toBeNull();
  });

  it('optimistically reorders backlog and rolls back when PATCH /backlog/rank fails', async () => {
    const initialBacklog: BacklogResponse = {
      boardId: BOARD_ID,
      workspaceId: WS_ID,
      totalCount: 2,
      totalStoryPoints: 8,
      items: [
        makeBacklogTask('t1', 'T-1', 'First item', 3),
        makeBacklogTask('t2', 'T-2', 'Second item', 5),
      ],
    };
    mockedAgileApi.listSprints.mockResolvedValue([]);
    mockedAgileApi.getBacklog.mockResolvedValue(initialBacklog);

    let rejectReorder: ((err: Error) => void) | undefined;
    mockedAgileApi.reorderBacklogTask.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectReorder = reject;
        }),
    );

    const { getByTestId, findByTestId } = await renderWithClient(<PlanningScreen boardId={BOARD_ID} />);
    await findByTestId('backlog-reorder-list-row-t1');

    await fireEvent.press(getByTestId('backlog-reorder-list-move-down-t1'));

    await waitFor(() => {
      expect(mockedAgileApi.reorderBacklogTask).toHaveBeenCalledWith(BOARD_ID, {
        taskId: 't1',
        previousTaskId: 't2',
        nextTaskId: null,
      });
    });

    // Reject PATCH -> verify rollback & error banner
    rejectReorder?.(new ApiError('Server error', 500));

    await findByTestId('planning-banner');
    expect(getByTestId('planning-banner')).toHaveTextContent(/hoàn tác/);
  });

  it('enforces single active sprint guard in MOD-30 and supports carryover selection on complete', async () => {
    const active = makeSprint({ id: 's-active', name: 'Sprint 14', status: 'ACTIVE' });
    const planned1 = makeSprint({
      id: 's-plan-1',
      name: 'Sprint 15',
      status: 'PLANNED',
      totalTaskCount: 0,
      doneTaskCount: 0,
    });
    const onConfirmStart = jest.fn();
    const onConfirmComplete = jest.fn();

    // Start mode while active sprint exists -> warning shown & confirm disabled
    const startView = await renderWithClient(
      <SprintLifecycleModal
        visible
        mode="start"
        sprint={planned1}
        activeSprint={active}
        plannedSprints={[planned1]}
        onClose={jest.fn()}
        onConfirmStart={onConfirmStart}
        onConfirmComplete={onConfirmComplete}
      />,
    );

    expect(startView.getByTestId('sprint-lifecycle-modal-active-guard-banner')).toBeTruthy();
    await fireEvent.press(startView.getByTestId('sprint-lifecycle-modal-start-confirm'));
    expect(onConfirmStart).not.toHaveBeenCalled();
    await startView.unmount();

    // Complete mode -> choose MOVE_TO_NEXT_SPRINT & target Sprint 15
    const completeView = await renderWithClient(
      <SprintLifecycleModal
        visible
        mode="complete"
        sprint={active}
        activeSprint={active}
        plannedSprints={[planned1]}
        onClose={jest.fn()}
        onConfirmStart={onConfirmStart}
        onConfirmComplete={onConfirmComplete}
      />,
    );

    await fireEvent.press(completeView.getByTestId('sprint-lifecycle-modal-radio-next-sprint'));
    await fireEvent.press(completeView.getByTestId('sprint-lifecycle-modal-target-s-plan-1'));
    await fireEvent.press(completeView.getByTestId('sprint-lifecycle-modal-complete-confirm'));

    expect(onConfirmComplete).toHaveBeenCalledWith({
      sprintId: 's-active',
      unfinishedAction: 'MOVE_TO_NEXT_SPRINT',
      targetSprintId: 's-plan-1',
    });
  });

  it('renders empty and zero-point Burndown/CFD/Duration charts safely without crashing', async () => {
    const emptyBurndown: BurndownReportResponse = {
      boardId: BOARD_ID,
      sprintId: null,
      sprintName: null,
      sprintStatus: null,
      startDate: null,
      endDate: null,
      generatedAt: '2026-12-10T00:00:00Z',
      totalTasks: 0,
      completedTasks: 0,
      totalStoryPoints: 0,
      completedStoryPoints: 0,
      series: [],
    };
    const zeroPointBurndown: BurndownReportResponse = {
      ...emptyBurndown,
      sprintName: 'Zero Points Sprint',
      totalTasks: 3,
      series: [
        {
          date: '2026-12-09',
          idealRemainingPoints: 0,
          actualRemainingPoints: 0,
          idealRemainingTasks: 3,
          actualRemainingTasks: 3,
        },
        {
          date: '2026-12-10',
          idealRemainingPoints: 0,
          actualRemainingPoints: 0,
          idealRemainingTasks: 1.5,
          actualRemainingTasks: 2,
        },
      ],
    };
    const emptyCfd: CfdReportResponse = {
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '2026-12-10T00:00:00Z',
      windowDays: 14,
      series: [],
    };
    const emptyDuration: DurationReportResponse = {
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '2026-12-10T00:00:00Z',
      windowDays: 30,
      completedCount: 0,
      averageHours: 0,
      medianHours: 0,
      p85Hours: 0,
      histogram: [],
    };

    const { getByTestId, rerender } = await renderWithClient(
      <>
        <BurndownChartCard report={emptyBurndown} mode="points" onChangeMode={jest.fn()} />
        <CfdChartCard report={emptyCfd} windowDays={14} />
        <DurationReportCard
          cycleTime={emptyDuration}
          leadTime={emptyDuration}
          windowDays={30}
          activeTab="cycle"
          onChangeTab={jest.fn()}
        />
      </>,
      'light',
    );

    expect(getByTestId('burndown-chart-card-empty')).toBeTruthy();
    expect(getByTestId('cfd-chart-card-empty')).toBeTruthy();
    expect(getByTestId('duration-report-card-empty')).toBeTruthy();

    await rerender(
      <QueryClientProvider client={new QueryClient()}>
        <DevFlowThemeProvider forcedScheme="dark">
          <BurndownChartCard report={zeroPointBurndown} mode="points" onChangeMode={jest.fn()} />
        </DevFlowThemeProvider>
      </QueryClientProvider>,
    );
    expect(getByTestId('burndown-chart-card-zero-points')).toBeTruthy();
  });

  it('flags overloaded members in WorkloadCard and applies custom MOD-31 thresholds on SCR-22', async () => {
    const workload: WorkloadReportResponse = {
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '2026-12-10T00:00:00Z',
      maxTasksThreshold: 5,
      maxPointsThreshold: 13,
      totalActiveTasks: 9,
      totalActiveStoryPoints: 25,
      unassignedTaskCount: 1,
      unassignedStoryPoints: 2,
      unassignedOverdueCount: 0,
      overloadedMemberCount: 1,
      members: [
        {
          assigneeId: 'u-over',
          assigneeName: 'An Nguyen',
          taskCount: 6,
          storyPoints: 18,
          overdueCount: 1,
          overloaded: true,
        },
        {
          assigneeId: 'u-ok',
          assigneeName: 'Binh Le',
          taskCount: 2,
          storyPoints: 5,
          overdueCount: 0,
          overloaded: false,
        },
      ],
    };

    const card = await renderWithClient(
      <WorkloadCard report={workload} maxTasksThreshold={5} maxPointsThreshold={13} />,
    );
    expect(card.getByTestId('workload-card-overload-u-over')).toBeTruthy();
    expect(card.queryByTestId('workload-card-overload-u-ok')).toBeNull();
    await card.unmount();

    mockedAgileApi.listSprints.mockResolvedValue([]);
    mockedAgileApi.getBurndownReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      sprintName: null,
      sprintStatus: null,
      startDate: null,
      endDate: null,
      generatedAt: '',
      totalTasks: 0,
      completedTasks: 0,
      totalStoryPoints: 0,
      completedStoryPoints: 0,
      series: [],
    });
    mockedAgileApi.getCfdReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '',
      windowDays: 14,
      series: [],
    });
    mockedAgileApi.getCycleTimeReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '',
      windowDays: 14,
      completedCount: 0,
      averageHours: 0,
      medianHours: 0,
      p85Hours: 0,
      histogram: [],
    });
    mockedAgileApi.getLeadTimeReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '',
      windowDays: 14,
      completedCount: 0,
      averageHours: 0,
      medianHours: 0,
      p85Hours: 0,
      histogram: [],
    });
    mockedAgileApi.getWorkloadReport.mockResolvedValue(workload);

    const screen = await renderWithClient(<ReportsScreen boardId={BOARD_ID} />);
    await screen.findByTestId('reports-chip-thresholds');

    await fireEvent.press(screen.getByTestId('reports-chip-thresholds'));
    await fireEvent.changeText(screen.getByTestId('reports-filter-sheet-max-tasks'), '3');
    await fireEvent.changeText(screen.getByTestId('reports-filter-sheet-max-points'), '8');
    await fireEvent.press(screen.getByTestId('reports-filter-sheet-apply'));

    await waitFor(() => {
      expect(mockedAgileApi.getWorkloadReport).toHaveBeenCalledWith(
        BOARD_ID,
        { sprintId: null, maxTasks: 3, maxPoints: 8 },
        expect.anything(),
      );
    });
  });

  it('resolves workspace and active board when ReportsScreen reloads without boardId', async () => {
    useWorkspaceStore.getState().reset();
    useBoardStore.getState().reset();
    mockedAuthApi.getWorkspaces.mockResolvedValue([
      {
        id: WS_ID,
        name: 'QA WS',
        slug: 'qa-ws',
        role: 'OWNER',
        createdAt: '2026-12-01T00:00:00Z',
        defaultBoardId: null,
      },
    ]);
    mockedBoardApi.listWorkspaceBoards.mockResolvedValue({
      items: [SAMPLE_BOARD],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    } as never);
    mockedBoardApi.getBoard.mockResolvedValue(SAMPLE_BOARD);
    mockedBoardApi.listBoardLabels.mockResolvedValue([]);
    mockedTaskApi.searchWorkspaceMembers.mockResolvedValue({
      items: [],
      page: 0,
      size: 50,
      totalElements: 0,
      totalPages: 0,
    });
    mockedAgileApi.listSprints.mockResolvedValue([]);
    mockedAgileApi.getBurndownReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      sprintName: null,
      sprintStatus: null,
      startDate: null,
      endDate: null,
      generatedAt: '',
      totalTasks: 0,
      completedTasks: 0,
      totalStoryPoints: 0,
      completedStoryPoints: 0,
      series: [],
    });
    mockedAgileApi.getCfdReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '',
      windowDays: 14,
      series: [],
    });
    mockedAgileApi.getCycleTimeReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '',
      windowDays: 14,
      completedCount: 0,
      averageHours: 0,
      medianHours: 0,
      p85Hours: 0,
      histogram: [],
    });
    mockedAgileApi.getLeadTimeReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '',
      windowDays: 14,
      completedCount: 0,
      averageHours: 0,
      medianHours: 0,
      p85Hours: 0,
      histogram: [],
    });
    mockedAgileApi.getWorkloadReport.mockResolvedValue({
      boardId: BOARD_ID,
      sprintId: null,
      generatedAt: '',
      maxTasksThreshold: 5,
      maxPointsThreshold: 13,
      totalActiveTasks: 0,
      totalActiveStoryPoints: 0,
      unassignedTaskCount: 0,
      unassignedStoryPoints: 0,
      unassignedOverdueCount: 0,
      overloadedMemberCount: 0,
      members: [],
    });

    const screen = await renderWithClient(<ReportsScreen />);
    await waitFor(() => {
      expect(mockedAuthApi.getWorkspaces).toHaveBeenCalled();
      expect(mockedBoardApi.listWorkspaceBoards).toHaveBeenCalledWith(
        WS_ID,
        { size: 20 },
        expect.anything(),
      );
      expect(mockedBoardApi.getBoard).toHaveBeenCalledWith(BOARD_ID, expect.anything());
    });
    await screen.findByTestId('reports-chip-thresholds');
  });

  it('formats sprint date ranges as DD/MM in Vietnamese and MM/DD in English', async () => {
    useWorkspaceStore.getState().setActiveWorkspace(WS_ID);
    useWorkspaceStore.getState().setActiveBoard(BOARD_ID);
    useBoardStore.getState().setActiveBoard(BOARD_ID, WS_ID);
    mockedBoardApi.getBoard.mockResolvedValue(SAMPLE_BOARD);
    mockedBoardApi.listBoardLabels.mockResolvedValue([]);
    mockedAuthApi.getWorkspaces.mockResolvedValue([
      {
        id: WS_ID,
        name: 'QA WS',
        slug: 'qa-ws',
        role: 'OWNER',
        createdAt: '2026-12-01T00:00:00Z',
        defaultBoardId: null,
      },
    ]);
    mockedTaskApi.searchWorkspaceMembers.mockResolvedValue({
      items: [],
      page: 0,
      size: 50,
      totalElements: 0,
      totalPages: 0,
    });
    mockedAgileApi.listSprints.mockResolvedValue([makeSprint()]);
    mockedAgileApi.getBacklog.mockResolvedValue({
      boardId: BOARD_ID,
      workspaceId: WS_ID,
      totalCount: 0,
      totalStoryPoints: 0,
      items: [],
    });

    await useLocaleStore.getState().setLocale('vi');
    const viScreen = await renderWithClient(<PlanningScreen boardId={BOARD_ID} />);
    await viScreen.findByText(/09\/12 – 23\/12/);
    await viScreen.unmount();

    await useLocaleStore.getState().setLocale('en');
    const enScreen = await renderWithClient(<PlanningScreen boardId={BOARD_ID} />);
    await enScreen.findByText(/12\/09 – 12\/23/);
    await enScreen.unmount();
    await useLocaleStore.getState().setLocale('vi');
  });
});
