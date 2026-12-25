import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ArchivedCardsScreen } from '@/components/board/archived-cards-screen';
import { BoardCustomFieldsScreen } from '@/components/board/board-custom-fields-screen';
import { BoardExportScreen } from '@/components/board/board-export-screen';
import { BoardInsightsScreen } from '@/components/board/board-insights-screen';
import { BoardLabelsScreen } from '@/components/board/board-labels-screen';
import {
  BOARD_MORE_MENU_ITEMS,
  BoardMoreMenuSheet,
} from '@/components/board/board-more-menu-sheet';
import { BoardSettingsScreen } from '@/components/board/board-settings-screen';
import { CreateBoardModal } from '@/components/board/create-board-modal';
import { boardApi } from '@/lib/board-api';
import {
  buildSafeCsvContent,
  containsUnescapedCsvFormula,
  downloadAndShareExport,
  EXPORT_TIMEOUT_MS,
} from '@/lib/csv-export';
import { ApiError } from '@/lib/problem-detail';
import { formatTaskEtag, taskApi } from '@/lib/task-api';
import { useBoardStore } from '@/stores/board-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme/theme-provider';
import type {
  BoardCustomFieldResponse,
  BoardLabelResponse,
  BoardResponse,
} from '@/types/board';

jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: jest.fn().mockImplementation((_dir: unknown, name: string) => ({
    uri: `file:///cache/${name}`,
    exists: true,
    create: jest.fn(),
    write: jest.fn(async () => undefined),
    delete: jest.fn(),
  })),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));

jest.mock('@/lib/board-realtime', () => ({
  subscribeToBoardRealtime: jest.fn(() => jest.fn()),
}));

jest.mock('@/lib/csv-export', () => {
  const actual = jest.requireActual<typeof import('@/lib/csv-export')>('@/lib/csv-export');
  return {
    ...actual,
    downloadAndShareExport: jest.fn(),
  };
});

jest.mock('@/lib/board-api', () => ({
  boardExportPath: jest.requireActual('@/lib/board-api').boardExportPath,
  boardApi: {
    getBoard: jest.fn(),
    createBoardWithOptionalDefaults: jest.fn(),
    updateBoard: jest.fn(),
    deleteBoard: jest.fn(),
    listColumns: jest.fn(),
    listColumnTasks: jest.fn(),
    listArchivedTasks: jest.fn(),
    getBoardProgress: jest.fn(),
    getBoardActivity: jest.fn(),
    listBoardLabels: jest.fn(),
    createBoardLabel: jest.fn(),
    updateBoardLabel: jest.fn(),
    deleteBoardLabel: jest.fn(),
    listBoardCustomFields: jest.fn(),
    createBoardCustomField: jest.fn(),
    updateBoardCustomField: jest.fn(),
    deleteBoardCustomField: jest.fn(),
  },
}));

jest.mock('@/lib/task-api', () => {
  const actual = jest.requireActual<typeof import('@/lib/task-api')>('@/lib/task-api');
  return {
    ...actual,
    taskApi: {
      ...actual.taskApi,
      restoreTask: jest.fn(),
      searchWorkspaceMembers: jest.fn(),
    },
  };
});

const mockedBoardApi = boardApi as jest.Mocked<typeof boardApi>;
const mockedTaskApi = taskApi as jest.Mocked<typeof taskApi>;
const mockedDownloadAndShare = downloadAndShareExport as jest.MockedFunction<
  typeof downloadAndShareExport
>;

const activeQueryClients: QueryClient[] = [];

async function renderWithProviders(
  ui: ReactNode,
  scheme: 'dark' | 'light' = 'dark',
) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  activeQueryClients.push(client);
  return render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider forcedScheme={scheme}>{ui}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
}

function makeBoard(overrides: Partial<BoardResponse> = {}): BoardResponse {
  return {
    id: overrides.id ?? 'board-1',
    workspaceId: overrides.workspaceId ?? 'ws-1',
    name: overrides.name ?? 'Sprint 14',
    description: overrides.description ?? 'Mobile core sprint',
    archived: overrides.archived ?? false,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-10T00:00:00Z',
    columns: overrides.columns ?? [],
  };
}

describe('M-009 Board Admin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useWorkspaceStore.getState().reset();
    useBoardStore.getState().reset();
    mockedBoardApi.listColumns.mockResolvedValue([]);
    mockedBoardApi.listColumnTasks.mockResolvedValue({
      items: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    });
    mockedTaskApi.searchWorkspaceMembers.mockResolvedValue({
      items: [],
      page: 0,
      size: 100,
      totalElements: 0,
      totalPages: 0,
    });
  });

  afterEach(() => {
    for (const client of activeQueryClients.splice(0)) {
      client.clear();
    }
  });

  describe('MOD-13 BoardMoreMenuSheet', () => {
    it('renders exactly 9 rows in exact Figma order and dispatches selection', async () => {
      const onSelectDestination = jest.fn();
      const onClose = jest.fn();

      const expectedOrder = [
        { key: 'plan', label: 'Lên kế hoạch' },
        { key: 'reports', label: 'Báo cáo' },
        { key: 'automation', label: 'Tự động hóa' },
        { key: 'insights', label: 'Tiến độ và hoạt động' },
        { key: 'archived', label: 'Thẻ đã lưu trữ' },
        { key: 'labels', label: 'Nhãn' },
        { key: 'custom-fields', label: 'Trường tùy chỉnh' },
        { key: 'export', label: 'Xuất dữ liệu' },
        { key: 'settings', label: 'Cài đặt bảng' },
      ];

      expect(BOARD_MORE_MENU_ITEMS).toHaveLength(9);
      expect(BOARD_MORE_MENU_ITEMS.map((item) => ({ key: item.key, label: item.label }))).toEqual(
        expectedOrder,
      );

      const { getByTestId } = await renderWithProviders(
        <BoardMoreMenuSheet
          visible
          boardId="board-1"
          boardName="Sprint 14"
          onClose={onClose}
          onSelectDestination={onSelectDestination}
        />,
      );

      for (const item of expectedOrder) {
        expect(getByTestId(`board-more-menu-sheet-item-${item.key}`)).toBeTruthy();
      }

      await fireEvent.press(getByTestId('board-more-menu-sheet-item-custom-fields'));
      expect(onSelectDestination).toHaveBeenCalledWith('custom-fields');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  describe('MOD-14 BoardInsightsScreen', () => {
    it('renders 4 KPI cards, range switcher, and paginated activity tab', async () => {
      mockedBoardApi.getBoardProgress.mockResolvedValue({
        boardId: 'board-1',
        workspaceId: 'ws-1',
        generatedAt: '2026-12-20T00:00:00Z',
        windowDays: 14,
        totalTasks: 38,
        doneTasks: 26,
        pendingTasks: 12,
        todoTasks: 4,
        inProgressTasks: 6,
        inReviewTasks: 2,
        overdueTasks: 2,
        unassignedTasks: 1,
        completionRatePercent: 68,
        columns: [],
        priorities: [
          { priority: 'URGENT', totalCount: 4, doneCount: 2, pendingCount: 2 },
        ],
        dailySeries: [
          { date: '2026-12-19', createdCount: 3, completedCount: 2, gitAutoMovesCount: 1 },
          { date: '2026-12-20', createdCount: 1, completedCount: 4, gitAutoMovesCount: 0 },
        ],
      });

      mockedBoardApi.getBoardActivity.mockResolvedValueOnce({
        items: [
          {
            id: 'act-1',
            action: 'TASK_MOVED',
            resourceType: 'TASK',
            resourceId: 't-1',
            resourceLabel: 'T-104',
            actorId: 'u-1',
            cause: 'PR_MERGED',
            changedFields: ['columnId'],
            sourceColumnId: 'c-1',
            sourceColumnName: 'Đang làm',
            destinationColumnId: 'c-2',
            destinationColumnName: 'Hoàn thành',
            createdAt: '2026-12-20T03:00:00Z',
            commentId: null,
            commentOperation: null,
          },
        ],
        page: 0,
        size: 20,
        totalElements: 2,
        totalPages: 2,
      });

      const { getByTestId, getByText } = await renderWithProviders(
        <BoardInsightsScreen boardId="board-1" />,
        'light',
      );

      await waitFor(() => {
        expect(getByTestId('board-insights-screen-kpi-done')).toBeTruthy();
      });

      expect(getByText('68%')).toBeTruthy();
      expect(getByText('26/38 thẻ')).toBeTruthy();

      await fireEvent.press(getByTestId('board-insights-screen-range-30'));
      await waitFor(() => {
        expect(mockedBoardApi.getBoardProgress).toHaveBeenCalledWith(
          'board-1',
          30,
          expect.any(AbortSignal),
        );
      });

      await fireEvent.press(getByTestId('board-insights-screen-tab-activity'));
      await waitFor(() => {
        expect(getByText('Chuyển T-104: Đang làm → Hoàn thành')).toBeTruthy();
      });

      mockedBoardApi.getBoardActivity.mockResolvedValueOnce({
        items: [
          {
            id: 'act-2',
            action: 'TASK_CREATED',
            resourceType: 'TASK',
            resourceId: 't-2',
            resourceLabel: 'T-105',
            actorId: 'u-1',
            cause: null,
            changedFields: [],
            sourceColumnId: null,
            sourceColumnName: null,
            destinationColumnId: null,
            destinationColumnName: null,
            createdAt: '2026-12-20T02:00:00Z',
            commentId: null,
            commentOperation: null,
          },
        ],
        page: 1,
        size: 20,
        totalElements: 2,
        totalPages: 2,
      });

      await fireEvent.press(getByTestId('board-insights-screen-activity-load-more'));
      await waitFor(() => {
        expect(getByText('Tạo thẻ T-105')).toBeTruthy();
      });
    });
  });

  describe('MOD-15 CreateBoardModal', () => {
    it('creates board with optional 4 default columns or empty layout', async () => {
      const onCreated = jest.fn();
      const onClose = jest.fn();
      mockedBoardApi.createBoardWithOptionalDefaults.mockResolvedValue(
        makeBoard({ id: 'board-new', name: 'Release 1.0' }),
      );

      const { getByTestId, getByText } = await renderWithProviders(
        <CreateBoardModal
          visible
          workspaceId="ws-1"
          workspaceName="DevFlow Core"
          onClose={onClose}
          onCreated={onCreated}
        />,
      );

      expect(getByText('DevFlow Core')).toBeTruthy();

      await fireEvent.changeText(getByTestId('create-board-modal-name-input'), 'Release 1.0');
      await fireEvent.press(getByTestId('create-board-modal-layout-empty'));
      await fireEvent.press(getByTestId('create-board-modal-submit'));

      await waitFor(() => {
        expect(mockedBoardApi.createBoardWithOptionalDefaults).toHaveBeenCalledWith(
          { workspaceId: 'ws-1', name: 'Release 1.0', description: null },
          false,
          expect.any(AbortSignal),
        );
      });

      expect(onCreated).toHaveBeenCalledWith('board-new');
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('MOD-16 BoardSettingsScreen', () => {
    it('unlocks delete button only on exact board name match and clears activeBoardId', async () => {
      const onDeleted = jest.fn();
      useWorkspaceStore.getState().setActiveWorkspace('ws-1');
      useBoardStore.getState().setActiveBoard('board-1', 'ws-1');
      useWorkspaceStore.getState().setActiveBoard('board-1');

      mockedBoardApi.getBoard.mockResolvedValue(makeBoard({ name: 'Sprint 14' }));
      mockedBoardApi.deleteBoard.mockResolvedValue(undefined);

      const { getByTestId } = await renderWithProviders(
        <BoardSettingsScreen
          boardId="board-1"
          userRole="ADMIN"
          onDeleted={onDeleted}
        />,
      );

      await waitFor(() => {
        expect(getByTestId('board-settings-screen-delete-button')).toBeTruthy();
      });

      const deleteBtn = getByTestId('board-settings-screen-delete-button');
      const confirmInput = getByTestId('board-settings-screen-delete-confirm-input');

      expect(deleteBtn.props.accessibilityState.disabled).toBe(true);

      // Case mismatch & trailing space MUST stay locked.
      await fireEvent.changeText(confirmInput, 'sprint 14');
      expect(getByTestId('board-settings-screen-delete-button').props.accessibilityState.disabled).toBe(true);

      await fireEvent.changeText(confirmInput, 'Sprint 14 ');
      expect(getByTestId('board-settings-screen-delete-button').props.accessibilityState.disabled).toBe(true);

      // Exact match unlocks delete.
      await fireEvent.changeText(confirmInput, 'Sprint 14');
      expect(getByTestId('board-settings-screen-delete-button').props.accessibilityState.disabled).toBe(false);

      await fireEvent.press(getByTestId('board-settings-screen-delete-button'));
      await waitFor(() => {
        expect(mockedBoardApi.deleteBoard).toHaveBeenCalledWith('board-1');
      });

      expect(useBoardStore.getState().activeBoardId).toBeNull();
      expect(onDeleted).toHaveBeenCalledWith('board-1');
    });

    it('sends strictly { archived: false } when restoring an archived board', async () => {
      mockedBoardApi.getBoard.mockResolvedValue(makeBoard({ archived: true }));
      mockedBoardApi.updateBoard.mockResolvedValue(makeBoard({ archived: false }));

      const { getByTestId } = await renderWithProviders(
        <BoardSettingsScreen boardId="board-1" userRole="OWNER" />,
      );

      await waitFor(() => {
        expect(getByTestId('board-settings-screen-archived-banner')).toBeTruthy();
      });

      await fireEvent.press(getByTestId('board-settings-screen-archive-toggle'));
      await waitFor(() => {
        expect(mockedBoardApi.updateBoard).toHaveBeenCalledWith('board-1', { archived: false });
      });
    });

    it('hides Danger Zone for regular MEMBER role', async () => {
      mockedBoardApi.getBoard.mockResolvedValue(makeBoard());

      const { getByTestId, queryByTestId } = await renderWithProviders(
        <BoardSettingsScreen boardId="board-1" userRole="MEMBER" />,
      );

      await waitFor(() => {
        expect(getByTestId('board-settings-screen-readonly-banner')).toBeTruthy();
      });
      expect(queryByTestId('board-settings-screen-danger-zone')).toBeNull();
    });
  });

  describe('MOD-17 BoardLabelsScreen', () => {
    it('locks label creation at 50/50 cap', async () => {
      const fiftyLabels: BoardLabelResponse[] = Array.from({ length: 50 }, (_, index) => ({
        id: `lbl-${index}`,
        boardId: 'board-1',
        name: `Nhãn ${index + 1}`,
        color: '#6366F1',
      }));
      mockedBoardApi.listBoardLabels.mockResolvedValue(fiftyLabels);
      mockedBoardApi.getBoard.mockResolvedValue(makeBoard());

      const { getByTestId, getByText } = await renderWithProviders(
        <BoardLabelsScreen boardId="board-1" userRole="ADMIN" />,
      );

      await waitFor(() => {
        expect(getByTestId('board-labels-screen-limit-banner')).toBeTruthy();
      });

      expect(getByText('Nhãn (50/50)')).toBeTruthy();
      await fireEvent.changeText(getByTestId('board-labels-screen-new-name-input'), 'Extra');
      expect(getByTestId('board-labels-screen-create-button').props.accessibilityState.disabled).toBe(true);
    });

    it('creates label with uppercase hex swatch and surfaces 403 banner', async () => {
      mockedBoardApi.listBoardLabels.mockResolvedValue([
        { id: 'lbl-1', boardId: 'board-1', name: 'Bảo mật', color: '#6366F1' },
      ]);
      mockedBoardApi.getBoard.mockResolvedValue(makeBoard());
      mockedBoardApi.createBoardLabel.mockRejectedValueOnce(
        new ApiError('Forbidden', 403, { status: 403, code: 'ACCESS_DENIED' }),
      );

      const { getByTestId } = await renderWithProviders(
        <BoardLabelsScreen boardId="board-1" userRole="ADMIN" />,
      );

      await waitFor(() => {
        expect(getByTestId('board-labels-screen-item-lbl-1')).toBeTruthy();
      });

      await fireEvent.changeText(getByTestId('board-labels-screen-new-name-input'), 'Di động');
      await fireEvent.press(getByTestId('board-labels-screen-swatch-38BDF8'));
      await fireEvent.press(getByTestId('board-labels-screen-create-button'));

      await waitFor(() => {
        expect(mockedBoardApi.createBoardLabel).toHaveBeenCalledWith('board-1', {
          name: 'Di động',
          color: '#38BDF8',
        });
      });

      await waitFor(() => {
        expect(getByTestId('board-labels-screen-error-banner')).toBeTruthy();
      });
    });
  });

  describe('MOD-18 BoardCustomFieldsScreen', () => {
    it('renders all 4 field types and locks create CTA at 20/20 cap', async () => {
      const types = ['SELECT', 'NUMBER', 'DATE', 'TEXT'] as const;
      const twentyFields: BoardCustomFieldResponse[] = Array.from({ length: 20 }, (_, i) => ({
        id: `cf-${i}`,
        boardId: 'board-1',
        name: `Trường ${i + 1}`,
        fieldType: types[i % 4],
        options: types[i % 4] === 'SELECT' ? ['Prod', 'Staging'] : null,
        required: i === 0,
        position: i,
        createdBy: 'u-1',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      }));
      mockedBoardApi.listBoardCustomFields.mockResolvedValue(twentyFields);

      const { getByTestId, getByText, getAllByText } = await renderWithProviders(
        <BoardCustomFieldsScreen boardId="board-1" userRole="ADMIN" />,
      );

      await waitFor(() => {
        expect(getByTestId('board-custom-fields-screen-limit-banner')).toBeTruthy();
      });

      expect(getByText('Trường tùy chỉnh (20/20)')).toBeTruthy();
      expect(getAllByText('SELECT').length).toBeGreaterThan(0);
      expect(getAllByText('NUMBER').length).toBeGreaterThan(0);
      expect(getAllByText('DATE').length).toBeGreaterThan(0);
      expect(getAllByText('TEXT').length).toBeGreaterThan(0);
      expect(getByText('Bắt buộc')).toBeTruthy();
      expect(getByTestId('board-custom-fields-screen-create-button').props.accessibilityState.disabled).toBe(true);
    });

    it('validates non-empty and deduplicated options for SELECT field creation', async () => {
      mockedBoardApi.listBoardCustomFields.mockResolvedValue([]);
      mockedBoardApi.createBoardCustomField.mockResolvedValue({
        id: 'cf-new',
        boardId: 'board-1',
        name: 'Môi trường',
        fieldType: 'SELECT',
        options: ['Dev', 'Prod'],
        required: true,
        position: 0,
        createdBy: 'u-1',
        createdAt: '2026-12-01T00:00:00Z',
        updatedAt: '2026-12-01T00:00:00Z',
      });

      const { getByTestId, getByText } = await renderWithProviders(
        <BoardCustomFieldsScreen boardId="board-1" userRole="ADMIN" />,
      );

      await waitFor(() => {
        expect(getByTestId('board-custom-fields-screen-create-button')).toBeTruthy();
      });

      await fireEvent.press(getByTestId('board-custom-fields-screen-create-button'));
      await fireEvent.changeText(
        getByTestId('board-custom-fields-screen-sheet-name-input'),
        'Môi trường',
      );
      await fireEvent.press(getByTestId('board-custom-fields-screen-type-SELECT'));

      // Empty SELECT options fail validation.
      await fireEvent.press(getByTestId('board-custom-fields-screen-sheet-submit'));
      expect(getByText('Trường SELECT cần ít nhất 1 lựa chọn hợp lệ.')).toBeTruthy();

      // Add "Dev" then reject duplicate "dev".
      await fireEvent.changeText(getByTestId('board-custom-fields-screen-option-input'), 'Dev');
      await fireEvent.press(getByTestId('board-custom-fields-screen-option-add-button'));

      await fireEvent.changeText(getByTestId('board-custom-fields-screen-option-input'), 'dev');
      await fireEvent.press(getByTestId('board-custom-fields-screen-option-add-button'));
      expect(getByText('Lựa chọn này đã tồn tại.')).toBeTruthy();

      await fireEvent.changeText(getByTestId('board-custom-fields-screen-option-input'), 'Prod');
      await fireEvent.press(getByTestId('board-custom-fields-screen-option-add-button'));
      await fireEvent.press(getByTestId('board-custom-fields-screen-required-toggle'));
      await fireEvent.press(getByTestId('board-custom-fields-screen-sheet-submit'));

      await waitFor(() => {
        expect(mockedBoardApi.createBoardCustomField).toHaveBeenCalledWith('board-1', {
          name: 'Môi trường',
          fieldType: 'SELECT',
          required: true,
          options: ['Dev', 'Prod'],
        });
      });
    });
  });

  describe('MOD-19 ArchivedCardsScreen', () => {
    it('filters archived cards locally and restores with strong If-Match ETag', async () => {
      mockedBoardApi.listArchivedTasks.mockResolvedValue({
        items: [
          {
            id: 'task-1',
            taskKey: 'T-101',
            columnId: 'col-1',
            title: 'OAuth PKCE setup',
            archivedAt: '2026-12-19T00:00:00Z',
            version: 7,
          },
          {
            id: 'task-2',
            taskKey: 'T-102',
            columnId: 'col-1',
            title: 'Clean cache job',
            archivedAt: '2026-12-18T00:00:00Z',
            version: 3,
          },
        ],
        page: 0,
        size: 20,
        totalElements: 2,
        totalPages: 1,
        restoreAllowed: true,
      });

      mockedTaskApi.restoreTask.mockResolvedValue({
        data: {
          id: 'task-1',
          taskKey: 'T-101',
          columnId: 'col-1',
          boardId: 'board-1',
          workspaceId: 'ws-1',
          title: 'OAuth PKCE setup',
          description: null,
          priority: 'MEDIUM',
          assigneeId: null,
          assigneeIds: [],
          dueDate: null,
          position: 0,
          statusCategory: 'TODO',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-20T00:00:00Z',
          version: 8,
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
        },
        etag: formatTaskEtag('task-1', 8),
      });

      const { getByTestId, queryByTestId, getByText } = await renderWithProviders(
        <ArchivedCardsScreen boardId="board-1" />,
      );

      await waitFor(() => {
        expect(getByText('Thẻ đã lưu trữ (2)')).toBeTruthy();
      });

      await fireEvent.changeText(getByTestId('archived-cards-screen-search-input'), 'PKCE');
      expect(getByTestId('archived-cards-screen-item-task-1')).toBeTruthy();
      expect(queryByTestId('archived-cards-screen-item-task-2')).toBeNull();

      await fireEvent.press(getByTestId('archived-cards-screen-restore-task-1'));
      await waitFor(() => {
        expect(mockedTaskApi.restoreTask).toHaveBeenCalledWith(
          'task-1',
          formatTaskEtag('task-1', 7),
        );
      });
    });
  });

  describe('MOD-20 BoardExportScreen', () => {
    it('exports CSV with 60s timeout, default 30d window, and verifies CSV formula sanitization', async () => {
      mockedDownloadAndShare.mockResolvedValue({
        filename: 'board-sprint-14.csv',
        shared: true,
        platform: 'native',
      });

      const safeCsv = buildSafeCsvContent([['title'], ['=cmd|"/c calc"!A0']]);
      expect(containsUnescapedCsvFormula(safeCsv)).toBe(false);

      const { getByTestId, getByText } = await renderWithProviders(
        <BoardExportScreen boardId="board-12345678" />,
      );

      expect(getByText('7 ngày')).toBeTruthy();
      expect(getByText('30 ngày')).toBeTruthy();
      expect(getByText('60 ngày')).toBeTruthy();
      expect(getByText('90 ngày')).toBeTruthy();

      await fireEvent.press(getByTestId('board-export-screen-include-archived-toggle'));
      await fireEvent.press(getByTestId('board-export-screen-csv-button'));

      await waitFor(() => {
        expect(mockedDownloadAndShare).toHaveBeenCalledWith(
          expect.objectContaining({
            path: '/api/v1/boards/board-12345678/export/csv?days=30&includeArchived=true',
            format: 'csv',
            timeoutMs: EXPORT_TIMEOUT_MS,
            signal: expect.any(AbortSignal),
          }),
        );
      });

      expect(EXPORT_TIMEOUT_MS).toBe(60_000);
      await waitFor(() => {
        expect(getByText('Đã xuất tệp board-sprint-14.csv.')).toBeTruthy();
      });
    });

    it('aborts in-flight export cleanly on Cancel and surfaces 429 retry-after', async () => {
      let capturedSignal: AbortSignal | undefined;
      mockedDownloadAndShare.mockImplementationOnce(async ({ signal }) => {
        capturedSignal = signal;
        return new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        });
      });

      const { getByTestId, getByText, queryByTestId } = await renderWithProviders(
        <BoardExportScreen boardId="board-1" />,
      );

      await fireEvent.press(getByTestId('board-export-screen-pdf-button'));
      await waitFor(() => {
        expect(getByTestId('board-export-screen-cancel-button')).toBeTruthy();
      });

      await fireEvent.press(getByTestId('board-export-screen-cancel-button'));
      expect(capturedSignal?.aborted).toBe(true);

      await waitFor(() => {
        expect(getByText('Đã hủy xuất báo cáo.')).toBeTruthy();
      });
      expect(queryByTestId('board-export-screen-error-banner')).toBeNull();

      mockedDownloadAndShare.mockRejectedValueOnce(
        new ApiError('Too many requests', 429, {
          status: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfterSeconds: 42,
        }),
      );

      await fireEvent.press(getByTestId('board-export-screen-csv-button'));
      await waitFor(() => {
        expect(getByText('Bạn thao tác quá nhanh (429). Vui lòng thử lại sau 42 giây.')).toBeTruthy();
      });
    });
  });
});
