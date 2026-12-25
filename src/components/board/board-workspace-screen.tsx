import { useNetInfo } from '@react-native-community/netinfo';
import {
  useQueries,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BoardCalendarView } from '@/components/board/board-calendar-view';
import {
  BoardEmptyStates,
  formatBoardTimestamp,
} from '@/components/board/board-empty-states';
import { BoardFilterSheet } from '@/components/board/board-filter-sheet';
import { BoardListView } from '@/components/board/board-list-view';
import { BoardMoreMenuSheet } from '@/components/board/board-more-menu-sheet';
import { BoardSwitcherSheet } from '@/components/board/board-switcher-sheet';
import { BoardTimelineView } from '@/components/board/board-timeline-view';
import { BulkActionSheet } from '@/components/board/bulk-action-sheet';
import { CardQuickActionsSheet } from '@/components/board/card-quick-actions-sheet';
import { ColumnSettingsSheet } from '@/components/board/column-settings-sheet';
import { CreateBoardModal } from '@/components/board/create-board-modal';
import { KanbanBoardView } from '@/components/board/kanban-board-view';
import { QuickCaptureSheet } from '@/components/board/quick-capture-sheet';
import {
  BoardSubNav,
  SyncBanner,
  TopAppBar,
  type BoardSubNavKey,
} from '@/components/molecules';
import { ScheduleEstimationSheet } from '@/components/task-detail/schedule-estimation-sheet';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Icon,
  type IconName,
} from '@/components/ui';
import { authApi } from '@/lib/api-client';
import { boardApi } from '@/lib/board-api';
import {
  countActiveBoardFilters,
  filterBoardTasks,
  toServerFilterCriteria,
} from '@/lib/board-filters';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import { API_BASE_URL } from '@/lib/env';
import { getErrorMessage } from '@/lib/error-messages';
import { gitciApi } from '@/lib/gitci-api';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { stompClient } from '@/lib/stomp-client';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useBoardStore } from '@/stores/board-store';
import { useLocaleStore } from '@/stores/locale-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import {
  COMPONENT_RADIUS,
  FONT_FAMILIES,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';
import type {
  ActiveBoardFilters,
  BoardBulkActionResponse,
  BoardBulkActionType,
  BoardFilterPresetResponse,
  BoardViewMode,
  ColumnResponse,
  TaskListItem,
  TaskPageResponse,
  TaskPriority,
} from '@/types/board';
import type { GitCiTaskSummary } from '@/types/gitci';
import type { BoardMoreMenuDestination } from '@/types/phase3-contracts';
import type { TaskWithEtag, WorkspaceMemberSummary } from '@/types/task';

const TASK_PAGE_SIZE = 20;

const BOARD_VIEW_MODES: readonly {
  readonly key: BoardViewMode;
  readonly labelKey:
    | 'nav.boardViews.kanban'
    | 'nav.boardViews.list'
    | 'nav.boardViews.timeline'
    | 'nav.boardViews.calendar';
}[] = [
  { key: 'kanban', labelKey: 'nav.boardViews.kanban' },
  { key: 'list', labelKey: 'nav.boardViews.list' },
  { key: 'timeline', labelKey: 'nav.boardViews.timeline' },
  { key: 'calendar', labelKey: 'nav.boardViews.calendar' },
];

type BoardAdminDestination = Exclude<
  BoardMoreMenuDestination,
  'plan' | 'reports' | 'automation'
>;

interface InlineNotice {
  tone: 'info' | 'success' | 'warning' | 'danger';
  message: string;
}

type ColumnTaskCacheSnapshot = [QueryKey, TaskPageResponse | undefined][];

export interface BoardWorkspaceScreenProps {
  boardId?: string;
  onOpenTask: (taskId: string) => void;
  onNavigateBoardSection?: (
    boardId: string | undefined,
    section: Exclude<BoardSubNavKey, 'board'>,
  ) => void;
  onNavigateBoardAdmin?: (boardId: string, destination: BoardAdminDestination) => void;
  onSwitchWorkspace?: () => void;
}

function getColumnTaskQueryKeyPrefix(boardId: string) {
  return queryKeys.boards.columnTasksRoot(boardId);
}

function isAdminRole(role: string | undefined): boolean {
  if (!role) {
    return false;
  }
  const upper = role.toUpperCase();
  return upper === 'OWNER' || upper === 'ADMIN';
}

function isViewerRole(role: string | undefined): boolean {
  return role?.toUpperCase() === 'VIEWER';
}

function restoreColumnTaskSnapshot(
  queryClient: ReturnType<typeof useQueryClient>,
  snapshot: ColumnTaskCacheSnapshot,
) {
  for (const [key, data] of snapshot) {
    queryClient.setQueryData(key, data);
  }
}

export function BoardWorkspaceScreen({
  boardId: routeBoardId,
  onOpenTask,
  onNavigateBoardSection,
  onNavigateBoardAdmin,
  onSwitchWorkspace,
}: BoardWorkspaceScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const netInfo = useNetInfo();

  const locale = useLocaleStore((state) => state.locale);
  const currentUserId = useAuthStore((state) => state.user?.id ?? null);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const syncState = useSyncStore((state) => state.syncState);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);
  const showUndoToast = useSyncStore((state) => state.showUndoToast);

  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((state) => state.setActiveWorkspace);
  const setWorkspaceActiveBoard = useWorkspaceStore((state) => state.setActiveBoard);

  const activeBoardId = useBoardStore((state) => state.activeBoardId);
  const activeView = useBoardStore((state) => state.activeView);
  const activeFilters = useBoardStore((state) => state.activeFilters);
  const activeColumnIndex = useBoardStore((state) => state.activeColumnIndex);
  const selectedTaskIds = useBoardStore((state) => state.selectedTaskIds);
  const setActiveBoard = useBoardStore((state) => state.setActiveBoard);
  const setActiveView = useBoardStore((state) => state.setActiveView);
  const setActiveFilters = useBoardStore((state) => state.setActiveFilters);
  const patchActiveFilters = useBoardStore((state) => state.patchActiveFilters);
  const resetFilters = useBoardStore((state) => state.resetFilters);
  const setActiveColumnIndex = useBoardStore((state) => state.setActiveColumnIndex);
  const setSelectedTaskIds = useBoardStore((state) => state.setSelectedTaskIds);
  const pruneSelectedTaskIds = useBoardStore((state) => state.pruneSelectedTaskIds);
  const clearSelection = useBoardStore((state) => state.clearSelection);

  const [activeSection, setActiveSection] = useState<BoardSubNavKey>('board');
  const [columnPagesByBoard, setColumnPagesByBoard] = useState<Record<string, Record<string, number>>>({});
  const [notice, setNotice] = useState<InlineNotice | null>(null);
  const [seedingColumns, setSeedingColumns] = useState(false);
  const [restoringBoard, setRestoringBoard] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);

  // Modal / Sheet visibility state
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [createBoardOpen, setCreateBoardOpen] = useState(false);
  const [quickCreateColumnId, setQuickCreateColumnId] = useState<string | null>(null);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [actionTask, setActionTask] = useState<TaskListItem | null>(null);
  const [columnSheetState, setColumnSheetState] = useState<{
    visible: boolean;
    column: ColumnResponse | null;
    index: number;
  }>({ visible: false, column: null, index: 0 });
  const [bulkActionSheet, setBulkActionSheet] = useState<BoardBulkActionType | null>(null);
  const [lastBulkResult, setLastBulkResult] = useState<BoardBulkActionResponse | null>(null);
  const [scheduleEditTarget, setScheduleEditTarget] = useState<TaskWithEtag | null>(null);

  const noticeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((tone: InlineNotice['tone'], message: string) => {
    if (noticeTimeoutRef.current !== null) {
      clearTimeout(noticeTimeoutRef.current);
      noticeTimeoutRef.current = null;
    }
    setNotice({ tone, message });
    noticeTimeoutRef.current = setTimeout(() => {
      setNotice(null);
      noticeTimeoutRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimeoutRef.current !== null) {
        clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, []);

  const isOffline = netInfo.isConnected === false || syncState === 'offline';

  // Sync deep-link / route boardId into store once per change.
  useEffect(() => {
    const trimmed = routeBoardId?.trim();
    if (trimmed && trimmed.length > 0 && trimmed !== activeBoardId) {
      setActiveBoard(trimmed, activeWorkspaceId);
      setWorkspaceActiveBoard(trimmed);
    }
  }, [activeBoardId, activeWorkspaceId, routeBoardId, setActiveBoard, setWorkspaceActiveBoard]);

  // 1. Workspaces query
  const workspacesQuery = useQuery({
    queryKey: queryKeys.workspaces.list(),
    queryFn: ({ signal }) => authApi.getWorkspaces(signal),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });

  const workspaces = useMemo(
    () => workspacesQuery.data ?? [],
    [workspacesQuery.data],
  );

  useEffect(() => {
    if (!activeWorkspaceId && workspaces.length > 0) {
      setActiveWorkspace(workspaces[0].id);
    }
  }, [activeWorkspaceId, setActiveWorkspace, workspaces]);

  const resolvedWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === activeWorkspaceId) ?? workspaces[0] ?? null,
    [activeWorkspaceId, workspaces],
  );
  const workspaceId = resolvedWorkspace?.id ?? activeWorkspaceId ?? null;
  const canManageBoard = isAdminRole(resolvedWorkspace?.role);
  const viewerOnly = isViewerRole(resolvedWorkspace?.role);

  // 2. Workspace boards list (active + archived)
  const boardsQuery = useQuery({
    queryKey: workspaceId
      ? queryKeys.boards.byWorkspaceList(workspaceId, true, 0, 100)
      : ['boards', 'none'],
    queryFn: ({ signal }) =>
      boardApi.listWorkspaceBoards(
        workspaceId ?? '',
        { page: 0, size: 100, includeArchived: true },
        signal,
      ),
    enabled: Boolean(isAuthenticated && workspaceId),
  });

  const boards = useMemo(
    () => boardsQuery.data?.items ?? [],
    [boardsQuery.data?.items],
  );

  useEffect(() => {
    if (boards.length === 0) {
      return;
    }
    const routeTarget = routeBoardId?.trim();
    if (routeTarget && boards.some((b) => b.id === routeTarget)) {
      if (activeBoardId !== routeTarget) {
        setActiveBoard(routeTarget, workspaceId);
        setWorkspaceActiveBoard(routeTarget);
      }
      return;
    }
    if (activeBoardId && boards.some((b) => b.id === activeBoardId)) {
      return;
    }
    const defaultBoard =
      (resolvedWorkspace?.defaultBoardId
        ? boards.find((b) => b.id === resolvedWorkspace.defaultBoardId && !b.archived)
        : undefined) ??
      boards.find((b) => !b.archived) ??
      boards[0];
    if (defaultBoard) {
      setActiveBoard(defaultBoard.id, workspaceId);
      setWorkspaceActiveBoard(defaultBoard.id);
    }
  }, [
    activeBoardId,
    boards,
    resolvedWorkspace?.defaultBoardId,
    routeBoardId,
    setActiveBoard,
    setWorkspaceActiveBoard,
    workspaceId,
  ]);

  const effectiveBoardId = activeBoardId ?? routeBoardId?.trim() ?? null;

  // 3. Board detail & columns
  const boardDetailQuery = useQuery({
    queryKey: effectiveBoardId
      ? queryKeys.boards.detail(effectiveBoardId)
      : ['boards', 'detail', 'none'],
    queryFn: ({ signal }) => boardApi.getBoard(effectiveBoardId ?? '', signal),
    enabled: Boolean(isAuthenticated && effectiveBoardId),
  });

  const columnsQuery = useQuery({
    queryKey: effectiveBoardId
      ? queryKeys.boards.columns(effectiveBoardId)
      : ['boards', 'columns', 'none'],
    queryFn: ({ signal }) => boardApi.listColumns(effectiveBoardId ?? '', signal),
    enabled: Boolean(isAuthenticated && effectiveBoardId),
  });

  const boardDetail = boardDetailQuery.data ?? null;
  const columns = useMemo<ColumnResponse[]>(() => {
    const source = columnsQuery.data ?? boardDetail?.columns ?? [];
    return [...source].sort((a, b) => a.position - b.position);
  }, [boardDetail?.columns, columnsQuery.data]);

  const isBoardArchived = Boolean(boardDetail?.archived);
  const isReadOnly = isBoardArchived || viewerOnly || isOffline;

  // 4. Members, labels, templates, filter presets, presence
  const membersQuery = useQuery({
    queryKey: workspaceId
      ? queryKeys.workspaces.membersSearch(workspaceId, '', 0, 100)
      : ['workspaces', 'members', 'none'],
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(workspaceId ?? '', { page: 0, size: 100 }, signal),
    enabled: Boolean(isAuthenticated && workspaceId),
    staleTime: 60_000,
  });

  const labelsQuery = useQuery({
    queryKey: effectiveBoardId
      ? queryKeys.boards.labels(effectiveBoardId)
      : ['boards', 'labels', 'none'],
    queryFn: ({ signal }) => boardApi.listBoardLabels(effectiveBoardId ?? '', signal),
    enabled: Boolean(isAuthenticated && effectiveBoardId),
  });

  const templatesQuery = useQuery({
    queryKey: effectiveBoardId
      ? queryKeys.boards.taskTemplates(effectiveBoardId)
      : ['boards', 'templates', 'none'],
    queryFn: ({ signal }) => boardApi.listTaskTemplates(effectiveBoardId ?? '', signal),
    enabled: Boolean(isAuthenticated && effectiveBoardId),
  });

  const filterPresetsQuery = useQuery({
    queryKey: effectiveBoardId
      ? queryKeys.boards.filterPresets(effectiveBoardId)
      : ['boards', 'filter-presets', 'none'],
    queryFn: ({ signal }) => boardApi.listFilterPresets(effectiveBoardId ?? '', signal),
    enabled: Boolean(isAuthenticated && effectiveBoardId),
  });

  const presenceQuery = useQuery({
    queryKey: effectiveBoardId
      ? queryKeys.boards.presence(effectiveBoardId)
      : ['boards', 'presence', 'none'],
    queryFn: ({ signal }) => boardApi.getBoardPresence(effectiveBoardId ?? '', signal),
    enabled: Boolean(isAuthenticated && effectiveBoardId && !isOffline),
  });

  const members = useMemo<WorkspaceMemberSummary[]>(
    () => membersQuery.data?.items ?? [],
    [membersQuery.data?.items],
  );
  const membersById = useMemo<Record<string, WorkspaceMemberSummary>>(() => {
    const map: Record<string, WorkspaceMemberSummary> = {};
    for (const member of members) {
      map[member.userId] = member;
    }
    return map;
  }, [members]);

  // 5. Per-column paginated tasks via useQueries (with AbortSignal)
  const boardColumnPages = useMemo(
    () => (effectiveBoardId ? (columnPagesByBoard[effectiveBoardId] ?? {}) : {}),
    [columnPagesByBoard, effectiveBoardId],
  );

  const pageQuerySpecs = useMemo(() => {
    if (!effectiveBoardId) {
      return [];
    }
    const specs: { columnId: string; page: number }[] = [];
    for (const col of columns) {
      const maxPage = boardColumnPages[col.id] ?? 0;
      for (let page = 0; page <= maxPage; page += 1) {
        specs.push({ columnId: col.id, page });
      }
    }
    return specs;
  }, [boardColumnPages, columns, effectiveBoardId]);

  const taskPageQueries = useQueries({
    queries: pageQuerySpecs.map((spec) => ({
      queryKey: queryKeys.boards.columnTasks(
        effectiveBoardId ?? '',
        spec.columnId,
        spec.page,
        TASK_PAGE_SIZE,
      ),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        boardApi.listColumnTasks(
          spec.columnId,
          { page: spec.page, size: TASK_PAGE_SIZE },
          signal,
        ),
      enabled: Boolean(isAuthenticated && effectiveBoardId),
    })),
  });

  const {
    tasksByColumnId,
    rawLoadedCountByColumnId,
    totalCountByColumnId,
    hasMoreByColumnId,
    loadingMoreByColumnId,
    allLoadedTaskIds,
    allFilteredTasks,
  } = useMemo(() => {
    const mergedRawByCol: Record<string, TaskListItem[]> = {};
    const seenIdsByCol: Record<string, Set<string>> = {};
    const totalByCol: Record<string, number> = {};
    const totalPagesByCol: Record<string, number> = {};
    const loadingMoreByCol: Record<string, boolean> = {};

    for (const col of columns) {
      mergedRawByCol[col.id] = [];
      seenIdsByCol[col.id] = new Set();
      totalByCol[col.id] = 0;
      totalPagesByCol[col.id] = 1;
      loadingMoreByCol[col.id] = false;
    }

    pageQuerySpecs.forEach((spec, idx) => {
      const result = taskPageQueries[idx];
      if (!result) {
        return;
      }
      if (spec.page > 0 && result.isFetching) {
        loadingMoreByCol[spec.columnId] = true;
      }
      const data = result.data;
      if (!data) {
        return;
      }
      totalByCol[spec.columnId] = data.totalElements;
      totalPagesByCol[spec.columnId] = Math.max(1, data.totalPages);
      const seen = seenIdsByCol[spec.columnId] ?? new Set<string>();
      const bucket = mergedRawByCol[spec.columnId] ?? [];
      for (const task of data.items) {
        if (!seen.has(task.id)) {
          seen.add(task.id);
          bucket.push(task);
        }
      }
      seenIdsByCol[spec.columnId] = seen;
      mergedRawByCol[spec.columnId] = bucket;
    });

    const filteredByCol: Record<string, TaskListItem[]> = {};
    const rawCountByCol: Record<string, number> = {};
    const hasMoreByCol: Record<string, boolean> = {};
    const allIds: string[] = [];
    const seenGlobalIds = new Set<string>();
    const combinedFiltered: TaskListItem[] = [];

    for (const col of columns) {
      const rawTasks = (mergedRawByCol[col.id] ?? []).sort(
        (a, b) => a.position - b.position,
      );
      rawCountByCol[col.id] = rawTasks.length;
      const maxLoadedPage = boardColumnPages[col.id] ?? 0;
      hasMoreByCol[col.id] =
        maxLoadedPage + 1 < (totalPagesByCol[col.id] ?? 1) &&
        rawTasks.length < (totalByCol[col.id] ?? rawTasks.length);

      const filtered = filterBoardTasks(rawTasks, activeFilters, {
        currentUserId,
      });
      filteredByCol[col.id] = filtered;
      for (const task of filtered) {
        combinedFiltered.push(task);
      }
      for (const task of rawTasks) {
        if (!seenGlobalIds.has(task.id)) {
          seenGlobalIds.add(task.id);
          allIds.push(task.id);
        }
      }
    }

    allIds.sort();

    return {
      tasksByColumnId: filteredByCol,
      rawLoadedCountByColumnId: rawCountByCol,
      totalCountByColumnId: totalByCol,
      hasMoreByColumnId: hasMoreByCol,
      loadingMoreByColumnId: loadingMoreByCol,
      allLoadedTaskIds: allIds,
      allFilteredTasks: combinedFiltered,
    };
  }, [activeFilters, boardColumnPages, columns, currentUserId, pageQuerySpecs, taskPageQueries]);

  // 6. Batch Git/PR/CI enrichment (max 50 UUIDs per request, no N+1!)
  const gitSummariesQuery = useQuery({
    queryKey: workspaceId
      ? queryKeys.gitci.taskSummaries(workspaceId, allLoadedTaskIds)
      : ['gitci', 'task-summaries', 'none'],
    queryFn: ({ signal }) =>
      gitciApi.getTaskGitSummariesBatched(workspaceId ?? '', allLoadedTaskIds, signal),
    enabled: Boolean(
      isAuthenticated &&
        workspaceId &&
        allLoadedTaskIds.length > 0 &&
        !isOffline,
    ),
    staleTime: 60_000,
    retry: false,
  });

  const gitSummariesByTaskId = useMemo<Record<string, GitCiTaskSummary>>(
    () => gitSummariesQuery.data ?? {},
    [gitSummariesQuery.data],
  );

  // 7. Watcher state for MOD-10 active card
  const watchersQuery = useQuery({
    queryKey: actionTask
      ? queryKeys.tasks.watchers(actionTask.id)
      : ['tasks', 'watchers', 'none'],
    queryFn: ({ signal }) => taskApi.getTaskWatchers(actionTask?.id ?? '', signal),
    enabled: Boolean(isAuthenticated && actionTask),
  });

  // 8. STOMP Realtime subscription (idempotent, cleaned up on unmount / board change)
  useEffect(() => {
    if (!isAuthenticated || !effectiveBoardId) {
      return undefined;
    }

    const unsubscribe = subscribeToBoardRealtime(queryClient, effectiveBoardId, {
      onBoardDeleted: (deletedBoardId) => {
        if (deletedBoardId === effectiveBoardId) {
          setActiveBoard(null, workspaceId);
          setWorkspaceActiveBoard(null);
          showNotice('warning', t('errors.codes.RESOURCE_NOT_FOUND'));
          void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
        }
      },
      onTasksRemovedOrArchived: (taskIds) => {
        if (taskIds.length > 0) {
          pruneSelectedTaskIds(taskIds);
        }
      },
    });

    return unsubscribe;
  }, [
    effectiveBoardId,
    isAuthenticated,
    pruneSelectedTaskIds,
    queryClient,
    setActiveBoard,
    setWorkspaceActiveBoard,
    showNotice,
    t,
    workspaceId,
  ]);

  const handleLoadMore = useCallback(
    (columnId: string) => {
      if (!effectiveBoardId) {
        return;
      }
      setColumnPagesByBoard((prev) => {
        const boardPages = prev[effectiveBoardId] ?? {};
        const nextPage = (boardPages[columnId] ?? 0) + 1;
        return {
          ...prev,
          [effectiveBoardId]: {
            ...boardPages,
            [columnId]: nextPage,
          },
        };
      });
    },
    [effectiveBoardId],
  );

  const handleRefreshAll = useCallback(async () => {
    if (!effectiveBoardId) {
      await boardsQuery.refetch();
      return;
    }
    await Promise.allSettled([
      boardDetailQuery.refetch(),
      columnsQuery.refetch(),
      queryClient.invalidateQueries({
        queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
      }),
      presenceQuery.refetch(),
      labelsQuery.refetch(),
    ]);
  }, [
    boardDetailQuery,
    boardsQuery,
    columnsQuery,
    effectiveBoardId,
    labelsQuery,
    presenceQuery,
    queryClient,
  ]);

  const handleReconnect = useCallback(async () => {
    setReconnecting(true);
    try {
      await stompClient.reconnectNow();
      await handleRefreshAll();
    } finally {
      setReconnecting(false);
    }
  }, [handleRefreshAll]);

  const handleSeedDefaultColumns = useCallback(async () => {
    if (!effectiveBoardId || isReadOnly) {
      return;
    }
    setSeedingColumns(true);
    try {
      await boardApi.seedDefaultBoardColumns(effectiveBoardId);
      await Promise.allSettled([
        queryClient.invalidateQueries({
          queryKey: queryKeys.boards.columns(effectiveBoardId),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.boards.detail(effectiveBoardId),
        }),
      ]);
    } catch (error) {
      showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
    } finally {
      setSeedingColumns(false);
    }
  }, [effectiveBoardId, isReadOnly, queryClient, showNotice, t]);

  const handleRestoreBoard = useCallback(async () => {
    if (!effectiveBoardId || !canManageBoard) {
      return;
    }
    setRestoringBoard(true);
    try {
      await boardApi.updateBoard(effectiveBoardId, { archived: false });
      await Promise.allSettled([
        queryClient.invalidateQueries({ queryKey: queryKeys.boards.all }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.boards.detail(effectiveBoardId),
        }),
      ]);
      showNotice('success', t('board.states.archivedRestoreCta'));
    } catch (error) {
      showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
    } finally {
      setRestoringBoard(false);
    }
  }, [canManageBoard, effectiveBoardId, queryClient, showNotice, t]);

  // MOD-10: Optimistic Move + 5s UndoToast
  const handleMoveTask = useCallback(
    async (task: TaskListItem, destinationColumnId: string) => {
      if (!effectiveBoardId || isReadOnly || task.columnId === destinationColumnId) {
        return;
      }
      const sourceColumnId = task.columnId;
      const sourcePosition = task.position;
      const destinationColumn = columns.find((c) => c.id === destinationColumnId);
      const destinationCategory = destinationColumn?.statusCategory ?? task.statusCategory;

      const snapshot = queryClient.getQueriesData<TaskPageResponse>({
        queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
      });

      // Optimistically move card in page caches
      for (const [key, data] of snapshot) {
        if (!data) {
          continue;
        }
        const keyColId = key[3];
        const keyMeta = key[4] as { page?: number } | undefined;
        if (keyColId === sourceColumnId) {
          const filtered = data.items.filter((item) => item.id !== task.id);
          if (filtered.length !== data.items.length) {
            queryClient.setQueryData<TaskPageResponse>(key, {
              ...data,
              items: filtered,
              totalElements: Math.max(0, data.totalElements - 1),
            });
          }
        } else if (keyColId === destinationColumnId && keyMeta?.page === 0) {
          const movedCard: TaskListItem = {
            ...task,
            columnId: destinationColumnId,
            statusCategory: destinationCategory,
            position: 0,
          };
          queryClient.setQueryData<TaskPageResponse>(key, {
            ...data,
            items: [movedCard, ...data.items.filter((item) => item.id !== task.id)],
            totalElements: data.totalElements + 1,
          });
        }
      }

      try {
        await taskApi.moveTask(task.id, {
          columnId: destinationColumnId,
          position: 0,
        });
        void queryClient.invalidateQueries({
          queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.boards.scheduleRoot(effectiveBoardId),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.boards.progressRoot(effectiveBoardId),
        });

        showUndoToast({
          message: t('board.quickActions.movedToast', {
            taskKey: task.taskKey,
            column: destinationColumn?.name ?? '',
          }),
          durationMs: 5000,
          onUndo: async () => {
            try {
              await taskApi.moveTask(task.id, {
                columnId: sourceColumnId,
                position: sourcePosition,
              });
              void queryClient.invalidateQueries({
                queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
              });
              void queryClient.invalidateQueries({
                queryKey: queryKeys.boards.scheduleRoot(effectiveBoardId),
              });
              void queryClient.invalidateQueries({
                queryKey: queryKeys.boards.progressRoot(effectiveBoardId),
              });
            } catch (undoError) {
              showNotice('danger', getErrorMessage(undoError) ?? t('errors.unknown'));
            }
          },
        });
      } catch (error) {
        restoreColumnTaskSnapshot(queryClient, snapshot);
        showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
      }
    },
    [columns, effectiveBoardId, isReadOnly, queryClient, showNotice, showUndoToast, t],
  );

  // MOD-10: Assign to me (fetches fresh ETag first for If-Match)
  const handleAssignToMe = useCallback(
    async (task: TaskListItem) => {
      if (!effectiveBoardId || !currentUserId || isReadOnly) {
        return;
      }
      try {
        const fresh = await taskApi.getTaskWithEtag(task.id);
        await taskApi.updateTask(
          task.id,
          {
            title: fresh.data.title,
            description: fresh.data.description,
            priority: fresh.data.priority,
            assigneeId: currentUserId,
            dueDate: fresh.data.dueDate,
          },
          fresh.etag,
        );
        void queryClient.invalidateQueries({
          queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.tasks.detail(task.id),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.boards.progressRoot(effectiveBoardId),
        });
      } catch (error) {
        if (error instanceof ApiError && (error.isPreconditionFailed || error.isPreconditionRequired)) {
          showNotice('warning', t('taskDetail.conflictBanner'));
          void queryClient.invalidateQueries({
            queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
          });
          void queryClient.invalidateQueries({
            queryKey: queryKeys.tasks.detail(task.id),
          });
          return;
        }
        showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
      }
    },
    [currentUserId, effectiveBoardId, isReadOnly, queryClient, showNotice, t],
  );

  // MOD-10: Toggle Watch
  const handleToggleWatch = useCallback(
    async (task: TaskListItem) => {
      const currentlyWatching = Boolean(watchersQuery.data?.watching);
      try {
        const next = currentlyWatching
          ? await taskApi.unwatchTask(task.id)
          : await taskApi.watchTask(task.id);
        queryClient.setQueryData(queryKeys.tasks.watchers(task.id), next);
      } catch (error) {
        showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
      }
    },
    [queryClient, showNotice, t, watchersQuery.data?.watching],
  );

  // MOD-10: Copy link
  const handleCopyTaskLink = useCallback(
    async (task: TaskListItem) => {
      const linkText = `${task.taskKey} — ${API_BASE_URL}/tasks/${task.id}`;
      try {
        await Clipboard.setStringAsync(linkText);
        showNotice('success', t('common.copied'));
      } catch {
        showNotice('warning', t('errors.unknown'));
      }
    },
    [showNotice, t],
  );

  // MOD-10: Archive task (fresh ETag + optimistic remove + 5s Undo via restore with new If-Match)
  const handleArchiveTask = useCallback(
    async (task: TaskListItem) => {
      if (!effectiveBoardId || isReadOnly) {
        return;
      }

      const snapshot = queryClient.getQueriesData<TaskPageResponse>({
        queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
      });

      try {
        const fresh = await taskApi.getTaskWithEtag(task.id);

        for (const [key, data] of snapshot) {
          if (!data) {
            continue;
          }
          const remaining = data.items.filter((item) => item.id !== task.id);
          if (remaining.length !== data.items.length) {
            queryClient.setQueryData<TaskPageResponse>(key, {
              ...data,
              items: remaining,
              totalElements: Math.max(0, data.totalElements - 1),
            });
          }
        }

        const archived = await taskApi.archiveTask(task.id, fresh.etag);
        pruneSelectedTaskIds([task.id]);

        void queryClient.invalidateQueries({
          queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.boards.archived(effectiveBoardId),
        });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.boards.progressRoot(effectiveBoardId),
        });

        showUndoToast({
          message: t('board.quickActions.archivedToast', { taskKey: task.taskKey }),
          durationMs: 5000,
          onUndo: async () => {
            try {
              await taskApi.restoreTask(task.id, archived.etag);
              void queryClient.invalidateQueries({
                queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
              });
              void queryClient.invalidateQueries({
                queryKey: queryKeys.boards.archived(effectiveBoardId),
              });
              void queryClient.invalidateQueries({
                queryKey: queryKeys.boards.progressRoot(effectiveBoardId),
              });
            } catch (undoError) {
              showNotice('danger', getErrorMessage(undoError) ?? t('errors.unknown'));
            }
          },
        });
      } catch (error) {
        restoreColumnTaskSnapshot(queryClient, snapshot);
        if (error instanceof ApiError && (error.isPreconditionFailed || error.isPreconditionRequired)) {
          showNotice('warning', t('taskDetail.conflictBanner'));
          void queryClient.invalidateQueries({
            queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
          });
          return;
        }
        showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
      }
    },
    [effectiveBoardId, isReadOnly, pruneSelectedTaskIds, queryClient, showNotice, showUndoToast, t],
  );

  // MOD-08 Saved Filter Presets CRUD
  const handleApplyPreset = useCallback(
    (preset: BoardFilterPresetResponse) => {
      setActiveFilters({
        ...preset.criteria,
        columnId: null,
      });
    },
    [setActiveFilters],
  );

  const handleSavePreset = useCallback(
    async (
      name: string,
      scope: 'USER' | 'BOARD',
      filters: ActiveBoardFilters,
    ) => {
      if (!effectiveBoardId) {
        return;
      }
      try {
        await boardApi.createFilterPreset(effectiveBoardId, {
          name,
          scope,
          criteria: toServerFilterCriteria(filters, currentUserId),
        });
        await queryClient.invalidateQueries({
          queryKey: queryKeys.boards.filterPresets(effectiveBoardId),
        });
      } catch (error) {
        showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
      }
    },
    [currentUserId, effectiveBoardId, queryClient, showNotice, t],
  );

  const handleDeletePreset = useCallback(
    async (presetId: string) => {
      if (!effectiveBoardId) {
        return;
      }
      try {
        await boardApi.deleteFilterPreset(effectiveBoardId, presetId);
        await queryClient.invalidateQueries({
          queryKey: queryKeys.boards.filterPresets(effectiveBoardId),
        });
      } catch (error) {
        showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
      }
    },
    [effectiveBoardId, queryClient, showNotice, t],
  );

  // MOD-11 Bulk Action submit
  const handleSubmitBulkAction = useCallback(
    async (payload: {
      action: BoardBulkActionType;
      destinationColumnId?: string | null;
      assigneeId?: string | null;
      priority?: TaskPriority | null;
      archived?: boolean;
    }) => {
      if (!effectiveBoardId || selectedTaskIds.length === 0) {
        return undefined;
      }
      const response = await boardApi.executeBulkAction(effectiveBoardId, {
        action: payload.action,
        taskIds: selectedTaskIds,
        destinationColumnId: payload.destinationColumnId,
        assigneeId: payload.assigneeId,
        priority: payload.priority,
        archived: payload.archived,
      });
      setLastBulkResult(response);
      void queryClient.invalidateQueries({
        queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.boards.scheduleRoot(effectiveBoardId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.boards.progressRoot(effectiveBoardId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.boards.archived(effectiveBoardId),
      });
      if (response.failedCount === 0) {
        clearSelection();
        setBulkActionSheet(null);
      }
      return response;
    },
    [clearSelection, effectiveBoardId, queryClient, selectedTaskIds],
  );

  // Timeline onEditSchedule -> fetch fresh ETag before opening MOD-23
  const handleOpenScheduleEditor = useCallback(
    async (taskId: string) => {
      try {
        const fresh = await taskApi.getTaskWithEtag(taskId);
        setScheduleEditTarget(fresh);
      } catch (error) {
        showNotice('danger', getErrorMessage(error) ?? t('errors.unknown'));
      }
    },
    [showNotice, t],
  );

  const handleSelectSubNav = useCallback(
    (section: BoardSubNavKey) => {
      if (section === 'board') {
        setActiveSection('board');
        return;
      }
      if (onNavigateBoardSection) {
        onNavigateBoardSection(effectiveBoardId ?? undefined, section);
        return;
      }
      setActiveSection(section);
    },
    [effectiveBoardId, onNavigateBoardSection],
  );

  // MOD-13 More Menu destination routing
  const handleSelectMoreDestination = useCallback(
    (destination: BoardMoreMenuDestination) => {
      setMoreMenuOpen(false);
      if (
        destination === 'plan' ||
        destination === 'reports' ||
        destination === 'automation'
      ) {
        if (onNavigateBoardSection) {
          onNavigateBoardSection(effectiveBoardId ?? undefined, destination);
          return;
        }
        setActiveSection(destination);
        showNotice('info', t('common.comingSoon'));
        return;
      }
      if (!effectiveBoardId) {
        return;
      }
      onNavigateBoardAdmin?.(effectiveBoardId, destination);
    },
    [effectiveBoardId, onNavigateBoardAdmin, onNavigateBoardSection, showNotice, t],
  );

  const handleSelectView = (nextView: BoardViewMode) => {
    if (nextView !== activeView && process.env.EXPO_OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    setActiveView(nextView);
  };

  const activeFilterCount = countActiveBoardFilters(activeFilters);
  const isUrgentQuickFilterActive = activeFilters.priority === 'URGENT';
  const presenceUserIds = presenceQuery.data?.activeUserIds ?? [];
  const visiblePresenceIds = presenceUserIds.slice(0, 3);
  const extraPresenceCount = Math.max(0, presenceUserIds.length - visiblePresenceIds.length);
  const boardTitle = boardDetail?.name ?? boards.find((b) => b.id === effectiveBoardId)?.name ?? t('board.title');
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);

  const renderNoticeBanner = () => {
    if (!notice) {
      return null;
    }
    const bgKey =
      notice.tone === 'success'
        ? 'successBg'
        : notice.tone === 'warning'
          ? 'warningBg'
          : notice.tone === 'danger'
            ? 'dangerBg'
            : 'infoBg';
    const fgKey =
      notice.tone === 'success'
        ? 'successFg'
        : notice.tone === 'warning'
          ? 'warningFg'
          : notice.tone === 'danger'
            ? 'dangerFg'
            : 'infoFg';

    return (
      <View
        accessibilityRole="alert"
        testID="board-inline-notice"
        style={[
          styles.noticeBanner,
          { backgroundColor: colors[bgKey], borderColor: colors[fgKey] },
        ]}>
        <AppText variant="bodySmall" color={colors[fgKey]} style={styles.flexOne}>
          {notice.message}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={() => setNotice(null)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Icon name="X" size={16} color={colors[fgKey]} />
        </Pressable>
      </View>
    );
  };

  const renderSubSectionPlaceholder = (
    icon: IconName,
    title: string,
    description: string,
    sectionKey: Exclude<BoardSubNavKey, 'board'>,
  ) => (
    <View style={styles.centeredScrollPadding}>
      <View
        testID={`board-section-${sectionKey}`}
        style={[
          styles.sectionPlaceholderCard,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View
          style={[
            styles.sectionIconBox,
            { backgroundColor: colors.brandPrimarySubtle },
          ]}>
          <Icon name={icon} size={24} color={colors.brandPrimary} />
        </View>
        <Badge label={t('common.comingSoon')} tone="brand" size="sm" />
        <AppText variant="displayMedium" tone="primary" align="center">
          {title}
        </AppText>
        <AppText variant="bodySmall" tone="muted" align="center">
          {description}
        </AppText>
      </View>
    </View>
  );

  const renderMainContent = () => {
    // Loading state (no cached boards yet)
    if (
      (workspacesQuery.isPending || boardsQuery.isPending) &&
      boards.length === 0 &&
      !boardDetail
    ) {
      if (isOffline) {
        return (
          <ScrollView contentContainerStyle={styles.centeredScrollPadding}>
            <BoardEmptyStates
              variant="offline"
              lastSyncedAt={lastSyncedAt}
              reconnecting={reconnecting}
              onRetry={() => {
                void handleReconnect();
              }}
            />
          </ScrollView>
        );
      }
      return (
        <View style={styles.loadingState} testID="board-loading">
          <ActivityIndicator size="large" color={colors.brandPrimary} />
          <AppText variant="bodySmall" tone="muted">
            {t('common.loading')}
          </AppText>
        </View>
      );
    }

    // Offline with zero cached data
    if (isOffline && boards.length === 0 && !boardDetail) {
      return (
        <ScrollView contentContainerStyle={styles.centeredScrollPadding}>
          <BoardEmptyStates
            variant="offline"
            lastSyncedAt={lastSyncedAt}
            reconnecting={reconnecting}
            onRetry={() => {
              void handleReconnect();
            }}
          />
        </ScrollView>
      );
    }

    // IDOR-safe RFC 7807 403 / 404 board detail error
    if (boardDetailQuery.isError && !boardDetail) {
      const errorMsg = getErrorMessage(boardDetailQuery.error) ?? t('errors.unknown');
      return (
        <ScrollView contentContainerStyle={styles.centeredScrollPadding}>
          <View
            accessibilityRole="alert"
            testID="board-error-state"
            style={[
              styles.sectionPlaceholderCard,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View
              style={[
                styles.sectionIconBox,
                { backgroundColor: colors.dangerBg },
              ]}>
              <Icon name="AlertCircle" size={24} color={colors.dangerFg} />
            </View>
            <AppText selectable variant="bodySmall" tone="danger" align="center">
              {errorMsg}
            </AppText>
            <View style={styles.errorActionsRow}>
              <Button
                label={t('common.retry')}
                variant="secondary"
                size="md"
                onPress={() => {
                  void boardDetailQuery.refetch();
                }}
              />
              {boards.length > 0 ? (
                <Button
                  label={t('board.switcher.title')}
                  variant="primary"
                  size="md"
                  onPress={() => setSwitcherOpen(true)}
                />
              ) : null}
            </View>
          </View>
        </ScrollView>
      );
    }

    // SCR-16 Variant 1: No boards in workspace
    if (!boardsQuery.isPending && boards.length === 0) {
      return (
        <ScrollView contentContainerStyle={styles.centeredScrollPadding}>
          <BoardEmptyStates
            variant="no-boards"
            onCreateBoard={() => setCreateBoardOpen(true)}
          />
        </ScrollView>
      );
    }

    // Sub-nav sections (Plan / Reports / Automation — Phase 4 placeholders)
    if (activeSection === 'plan') {
      return renderSubSectionPlaceholder(
        'Kanban',
        t('nav.boardSubNav.plan'),
        t('board.sections.planPlaceholder'),
        'plan',
      );
    }
    if (activeSection === 'reports') {
      return renderSubSectionPlaceholder(
        'BarChart',
        t('nav.boardSubNav.reports'),
        t('board.sections.reportsPlaceholder'),
        'reports',
      );
    }
    if (activeSection === 'automation') {
      return renderSubSectionPlaceholder(
        'Zap',
        t('nav.boardSubNav.automation'),
        t('board.sections.automationPlaceholder'),
        'automation',
      );
    }

    // SCR-16 Variant 2: Board exists, zero columns
    if (
      effectiveBoardId &&
      !columnsQuery.isPending &&
      !boardDetailQuery.isPending &&
      columns.length === 0
    ) {
      return (
        <ScrollView contentContainerStyle={styles.centeredScrollPadding}>
          {isBoardArchived ? (
            <BoardEmptyStates
              variant="archived"
              boardName={boardDetail?.name}
              canRestore={canManageBoard}
              restoring={restoringBoard}
              onRestoreBoard={() => {
                void handleRestoreBoard();
              }}
            />
          ) : null}
          <BoardEmptyStates
            variant="no-columns"
            boardName={boardDetail?.name}
            canCreateColumns={!isReadOnly}
            seeding={seedingColumns}
            onSeedDefaultColumns={() => {
              void handleSeedDefaultColumns();
            }}
            onAddFirstColumn={() =>
              setColumnSheetState({ visible: true, column: null, index: 0 })
            }
          />
        </ScrollView>
      );
    }

    return (
      <View style={styles.flexOne}>
        {/* SCR-16 Variant 3: Archived banner above read-only board */}
        {isBoardArchived ? (
          <View style={styles.horizontalPad}>
            <BoardEmptyStates
              variant="archived"
              boardName={boardDetail?.name}
              canRestore={canManageBoard}
              restoring={restoringBoard}
              onRestoreBoard={() => {
                void handleRestoreBoard();
              }}
            />
          </View>
        ) : null}

        {/* 4-Way View Switcher */}
        <View style={styles.horizontalPad}>
          <View
            accessibilityRole="tablist"
            testID="board-view-switcher"
            style={[
              styles.viewSwitcher,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            {BOARD_VIEW_MODES.map((mode) => {
              const isSelected = activeView === mode.key;
              const label = t(mode.labelKey);
              return (
                <Pressable
                  key={mode.key}
                  accessibilityRole="tab"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => handleSelectView(mode.key)}
                  testID={`board-view-tab-${mode.key}`}
                  style={({ pressed }) => [
                    styles.viewTab,
                    {
                      backgroundColor: isSelected
                        ? colors.bgSurfaceInteractive
                        : pressed
                          ? colors.bgSurfaceElevated
                          : 'transparent',
                    },
                  ]}>
                  <AppText
                    variant="bodySmall"
                    color={isSelected ? colors.brandPrimary : colors.textSecondary}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.25}
                    style={styles.viewTabLabel}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Compact Search / Filter / Urgent strip */}
        <View style={styles.filterStrip}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="Search" size={16} color={colors.textMuted} />
            <TextInput
              value={activeFilters.text ?? ''}
              onChangeText={(text) =>
                patchActiveFilters({ text: text.length > 0 ? text : null })
              }
              placeholder={t('board.searchPlaceholder')}
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel={t('board.searchPlaceholder')}
              testID="board-search-input"
              style={[styles.searchInput, { color: colors.textPrimary }]}
            />
            {activeFilters.text ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.clear')}
                onPress={() => patchActiveFilters({ text: null })}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                <Icon name="X" size={14} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              activeFilterCount > 0
                ? `${t('board.filterLabel')} (${activeFilterCount})`
                : t('board.filterLabel')
            }
            onPress={() => setFilterOpen(true)}
            testID="board-filter-chip"
            style={[
              styles.filterChip,
              {
                backgroundColor:
                  activeFilterCount > 0
                    ? colors.brandPrimarySubtle
                    : colors.bgSurface,
                borderColor:
                  activeFilterCount > 0
                    ? colors.brandPrimary
                    : colors.borderSubtle,
              },
            ]}>
            <Icon
              name="Filter"
              size={15}
              color={
                activeFilterCount > 0 ? colors.brandPrimary : colors.textSecondary
              }
            />
            <AppText
              variant="labelSmall"
              color={
                activeFilterCount > 0 ? colors.brandPrimary : colors.textSecondary
              }
              numberOfLines={1}
              style={styles.tabular}>
              {activeFilterCount > 0
                ? `${t('board.filterLabel')} (${activeFilterCount})`
                : t('board.filterLabel')}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: isUrgentQuickFilterActive }}
            onPress={() =>
              patchActiveFilters({
                priority: isUrgentQuickFilterActive ? null : 'URGENT',
              })
            }
            testID="board-quick-urgent-chip"
            style={[
              styles.filterChip,
              {
                backgroundColor: isUrgentQuickFilterActive
                  ? colors.dangerBg
                  : colors.bgSurface,
                borderColor: isUrgentQuickFilterActive
                  ? colors.dangerFg
                  : colors.borderSubtle,
              },
            ]}>
            <AppText
              variant="labelSmall"
              color={
                isUrgentQuickFilterActive ? colors.dangerFg : colors.textSecondary
              }
              numberOfLines={1}>
              {t('board.quickFilterUrgent')}
            </AppText>
          </Pressable>
        </View>

        {/* Active Board View */}
        {activeView === 'kanban' && effectiveBoardId ? (
          <KanbanBoardView
            boardId={effectiveBoardId}
            columns={columns}
            tasksByColumnId={tasksByColumnId}
            totalCountByColumnId={totalCountByColumnId}
            loadedCountByColumnId={rawLoadedCountByColumnId}
            hasMoreByColumnId={hasMoreByColumnId}
            loadingMoreByColumnId={loadingMoreByColumnId}
            membersById={membersById}
            gitSummariesByTaskId={gitSummariesByTaskId}
            currentUserId={currentUserId}
            activeColumnIndex={activeColumnIndex}
            readOnly={isReadOnly}
            offline={isOffline}
            refreshing={boardDetailQuery.isRefetching}
            onRefresh={() => {
              void handleRefreshAll();
            }}
            onActiveColumnIndexChange={setActiveColumnIndex}
            onLoadMore={handleLoadMore}
            onOpenTask={onOpenTask}
            onLongPressTask={(task) => setActionTask(task)}
            onOpenColumnSettings={(column, index) =>
              setColumnSheetState({ visible: true, column, index })
            }
            onAddColumn={() =>
              setColumnSheetState({ visible: true, column: null, index: columns.length })
            }
            onQuickAddTask={(columnId) => {
              setQuickCreateColumnId(columnId);
              setQuickCreateOpen(true);
            }}
            testID="board-kanban-view"
          />
        ) : null}

        {activeView === 'list' && effectiveBoardId ? (
          <BoardListView
            boardId={effectiveBoardId}
            columns={columns}
            tasks={allFilteredTasks}
            members={members}
            gitSummariesByTaskId={gitSummariesByTaskId}
            readOnly={isReadOnly}
            offline={isOffline}
            onOpenTask={onOpenTask}
            onOpenBulkAction={(action) => {
              setLastBulkResult(null);
              setBulkActionSheet(action);
            }}
            testID="board-list-view"
          />
        ) : null}

        {activeView === 'timeline' && effectiveBoardId ? (
          <BoardTimelineView
            boardId={effectiveBoardId}
            columns={columns}
            members={members}
            filters={activeFilters}
            readOnly={isReadOnly}
            offline={isOffline}
            onOpenTask={onOpenTask}
            onEditSchedule={(taskId) => {
              void handleOpenScheduleEditor(taskId);
            }}
            testID="board-timeline-view"
          />
        ) : null}

        {activeView === 'calendar' && effectiveBoardId ? (
          <BoardCalendarView
            boardId={effectiveBoardId}
            columns={columns}
            members={members}
            filters={activeFilters}
            readOnly={isReadOnly}
            offline={isOffline}
            onOpenTask={onOpenTask}
            testID="board-calendar-view"
          />
        ) : null}
      </View>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      {/* Compact 1-line TopAppBar + Live Presence stack + Filter dot + More */}
      <View
        style={[
          styles.topHeaderRow,
          {
            paddingTop: isGlobalSyncBannerVisible ? 0 : insets.top,
            backgroundColor: colors.bgCanvas,
          },
        ]}>
        <TopAppBar
          variant="board"
          title={boardTitle}
          statusDotColor={isBoardArchived ? colors.warningFg : colors.statusDone}
          onPressTitle={() => setSwitcherOpen(true)}
          titleAccessibilityLabel={t('nav.actions.openBoardSwitcher')}
          includeTopInset={false}
          rightActions={[]}
          backgroundColor="transparent"
          testID="board-top-bar"
          style={styles.topAppBarFlex}
        />

        <View style={styles.headerRightCluster}>
          {visiblePresenceIds.length > 0 ? (
            <View
              accessibilityLabel={`${presenceUserIds.length} active`}
              testID="board-presence-stack"
              style={styles.presenceStack}>
              {visiblePresenceIds.map((userId, index) => {
                const member = membersById[userId];
                return (
                  <View
                    key={userId}
                    style={[
                      styles.presenceAvatarWrap,
                      index > 0 ? styles.presenceOverlap : null,
                    ]}>
                    <Avatar
                      name={member?.fullName ?? userId.slice(0, 2).toUpperCase()}
                      uri={member?.avatarUrl}
                      size="xs"
                      tone={index % 2 === 0 ? 'emerald' : 'sky'}
                    />
                  </View>
                );
              })}
              {extraPresenceCount > 0 ? (
                <View
                  style={[
                    styles.presenceOverflowPill,
                    { backgroundColor: colors.bgSurfaceInteractive },
                  ]}>
                  <AppText variant="eyebrow" tone="secondary" style={styles.tabular}>
                    {`+${extraPresenceCount}`}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              activeFilterCount > 0
                ? `${t('common.filter')} (${activeFilterCount})`
                : t('common.filter')
            }
            onPress={() => setFilterOpen(true)}
            testID="board-top-bar-action-filter"
            style={({ pressed }) => [
              styles.headerIconButton,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <Icon
              name="Filter"
              size={18}
              color={activeFilterCount > 0 ? colors.brandPrimary : colors.textSecondary}
            />
            {activeFilterCount > 0 ? (
              <View
                testID="board-top-bar-filter-dot"
                style={[
                  styles.filterDot,
                  {
                    backgroundColor: colors.brandPrimary,
                    borderColor: colors.bgCanvas,
                  },
                ]}
              />
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('nav.actions.more')}
            onPress={() => setMoreMenuOpen(true)}
            testID="board-top-bar-action-more"
            style={({ pressed }) => [
              styles.headerIconButton,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <Icon name="MoreHorizontal" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>

      {/* Inline offline banner when showing cached board data */}
      {isOffline && (boards.length > 0 || boardDetail !== null) && !isGlobalSyncBannerVisible ? (
        <SyncBanner
          state="offline"
          lastSyncedAt={formatBoardTimestamp(lastSyncedAt, locale) ?? undefined}
          retryLabel={t('board.states.offlineRetryCta')}
          onRetry={() => {
            void handleReconnect();
          }}
          testID="board-offline-sync-banner"
        />
      ) : null}

      {/* Unified BoardSubNav directly below TopAppBar (plan §1.3) */}
      <View style={styles.subNavWrap}>
        <BoardSubNav
          activeSection={activeSection}
          onSelect={handleSelectSubNav}
          testID="board-screen-sub-nav"
        />
      </View>

      {renderNoticeBanner()}

      <View style={styles.flexOne}>{renderMainContent()}</View>

      {/* MOD-07 Workspace & Board Switcher */}
      <BoardSwitcherSheet
        visible={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        workspaceName={resolvedWorkspace?.name ?? t('workspace.title')}
        memberCount={members.length > 0 ? members.length : undefined}
        boards={boards}
        activeBoardId={effectiveBoardId}
        onSelectBoard={(nextBoardId) => {
          setActiveBoard(nextBoardId, workspaceId);
          setWorkspaceActiveBoard(nextBoardId);
          setActiveSection('board');
        }}
        onOpenCreateBoard={() => setCreateBoardOpen(true)}
        onSwitchWorkspace={() => onSwitchWorkspace?.()}
      />

      {/* MOD-08 Filter & Presets Sheet */}
      {effectiveBoardId ? (
        <BoardFilterSheet
          visible={filterOpen}
          onClose={() => setFilterOpen(false)}
          boardId={effectiveBoardId}
          columns={columns}
          labels={labelsQuery.data ?? []}
          members={members}
          currentUserId={currentUserId}
          filters={activeFilters}
          presets={filterPresetsQuery.data?.presets ?? []}
          canManageBoardPresets={canManageBoard}
          onApplyFilters={setActiveFilters}
          onResetFilters={resetFilters}
          onApplyPreset={handleApplyPreset}
          onSavePreset={(name, scope, filters) => {
            void handleSavePreset(name, scope, filters);
          }}
          onDeletePreset={(presetId) => {
            void handleDeletePreset(presetId);
          }}
        />
      ) : null}

      {/* MOD-09 Quick Capture & Task Templates */}
      {effectiveBoardId ? (
        <QuickCaptureSheet
          visible={quickCreateOpen}
          onClose={() => setQuickCreateOpen(false)}
          boardId={effectiveBoardId}
          columns={columns}
          defaultColumnId={quickCreateColumnId ?? columns[activeColumnIndex]?.id ?? null}
          templates={templatesQuery.data ?? []}
          members={members}
        />
      ) : null}

      {/* MOD-10 Card Quick Actions */}
      <CardQuickActionsSheet
        visible={actionTask !== null}
        onClose={() => setActionTask(null)}
        task={actionTask}
        columns={columns}
        currentUserId={currentUserId}
        isWatching={Boolean(watchersQuery.data?.watching)}
        readOnly={isReadOnly}
        onMoveToColumn={(task, columnId) => {
          void handleMoveTask(task, columnId);
        }}
        onAssignToMe={(task) => {
          void handleAssignToMe(task);
        }}
        onToggleWatch={(task) => {
          void handleToggleWatch(task);
        }}
        onCopyLink={(task) => {
          void handleCopyTaskLink(task);
        }}
        onArchiveTask={(task) => {
          void handleArchiveTask(task);
        }}
      />

      {/* MOD-11 Bulk Action Sheet */}
      {effectiveBoardId ? (
        <BulkActionSheet
          visible={bulkActionSheet !== null}
          onClose={() => setBulkActionSheet(null)}
          boardId={effectiveBoardId}
          action={bulkActionSheet}
          selectedTaskIds={selectedTaskIds}
          columns={columns}
          members={members}
          lastResult={lastBulkResult}
          onSubmit={handleSubmitBulkAction}
          onKeepFailedSelection={(failedTaskIds) => {
            setSelectedTaskIds(failedTaskIds);
            setBulkActionSheet(null);
          }}
        />
      ) : null}

      {/* MOD-12 Column Create / Edit / Reorder / Delete */}
      <ColumnSettingsSheet
        visible={columnSheetState.visible}
        onClose={() =>
          setColumnSheetState({ visible: false, column: null, index: 0 })
        }
        boardId={effectiveBoardId ?? undefined}
        column={columnSheetState.column}
        columnCount={columns.length}
        columnIndex={columnSheetState.index}
        taskCount={
          columnSheetState.column
            ? totalCountByColumnId[columnSheetState.column.id]
            : undefined
        }
        readOnly={isReadOnly}
      />

      {/* MOD-13 Board More Menu */}
      {effectiveBoardId ? (
        <BoardMoreMenuSheet
          visible={moreMenuOpen}
          onClose={() => setMoreMenuOpen(false)}
          boardId={effectiveBoardId}
          boardName={boardDetail?.name}
          archived={isBoardArchived}
          onSelectDestination={handleSelectMoreDestination}
        />
      ) : null}

      {/* MOD-15 Create Board Modal */}
      {workspaceId ? (
        <CreateBoardModal
          visible={createBoardOpen}
          onClose={() => setCreateBoardOpen(false)}
          workspaceId={workspaceId}
          workspaceName={resolvedWorkspace?.name ?? t('workspace.title')}
          onCreated={(newBoardId) => {
            setActiveBoard(newBoardId, workspaceId);
            setWorkspaceActiveBoard(newBoardId);
            setActiveSection('board');
            void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
          }}
        />
      ) : null}

      {/* MOD-23 Schedule & Estimation Sheet (opened from Timeline with fresh ETag) */}
      {scheduleEditTarget ? (
        <ScheduleEstimationSheet
          visible
          onClose={() => setScheduleEditTarget(null)}
          taskId={scheduleEditTarget.data.id}
          taskKey={scheduleEditTarget.data.taskKey}
          etag={scheduleEditTarget.etag}
          startDate={scheduleEditTarget.data.startDate}
          dueDate={scheduleEditTarget.data.dueDate}
          issueType={scheduleEditTarget.data.issueType}
          storyPoints={scheduleEditTarget.data.storyPoints}
          readOnly={isReadOnly}
          onSaved={() => {
            if (effectiveBoardId) {
              void queryClient.invalidateQueries({
                queryKey: getColumnTaskQueryKeyPrefix(effectiveBoardId),
              });
              void queryClient.invalidateQueries({
                queryKey: queryKeys.boards.scheduleRoot(effectiveBoardId),
              });
              void queryClient.invalidateQueries({
                queryKey: queryKeys.boards.progressRoot(effectiveBoardId),
              });
            }
            void queryClient.invalidateQueries({
              queryKey: queryKeys.tasks.detail(scheduleEditTarget.data.id),
            });
            setScheduleEditTarget(null);
          }}
          onConflict={() => {
            showNotice('warning', t('taskDetail.conflictBanner'));
            void taskApi
              .getTaskWithEtag(scheduleEditTarget.data.id)
              .then((fresh) => setScheduleEditTarget(fresh))
              .catch(() => setScheduleEditTarget(null));
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: SPACING.sm,
  },
  topAppBarFlex: {
    flex: 1,
    minWidth: 0,
  },
  headerRightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  presenceStack: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 4,
  },
  presenceAvatarWrap: {
    borderRadius: RADIUS.full,
  },
  presenceOverlap: {
    marginLeft: -6,
  },
  presenceOverflowPill: {
    marginLeft: -4,
    minWidth: 22,
    height: 20,
    borderRadius: RADIUS.full,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerIconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
  },
  subNavWrap: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  horizontalPad: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  viewSwitcher: {
    width: '100%',
    height: 44,
    borderRadius: COMPONENT_RADIUS.switcher,
    padding: SPACING.xs,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xxs,
    borderCurve: 'continuous',
  },
  viewTab: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: COMPONENT_RADIUS.pill,
    paddingHorizontal: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  viewTabLabel: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  filterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  searchBox: {
    flex: 1,
    minWidth: 0,
    height: 40,
    borderRadius: COMPONENT_RADIUS.chip,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderCurve: 'continuous',
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontFamily: FONT_FAMILIES.sansRegular,
    paddingVertical: 0,
  },
  filterChip: {
    height: 40,
    borderRadius: COMPONENT_RADIUS.chip,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
    borderCurve: 'continuous',
  },
  noticeBanner: {
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderCurve: 'continuous',
  },
  loadingState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  centeredScrollPadding: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 120,
    gap: SPACING.md,
  },
  sectionPlaceholderCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING['2xl'],
    alignItems: 'center',
    gap: SPACING.md,
    borderCurve: 'continuous',
  },
  sectionIconBox: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
