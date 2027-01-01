import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';

import type { BoardSubNavKey } from '@/components/molecules';
import { agileQueryKeys } from '@/lib/agile-query-keys';
import { authApi } from '@/lib/api-client';
import { boardApi } from '@/lib/board-api';
import { applyBoardMutationToCache } from '@/lib/board-realtime';
import { queryKeys } from '@/lib/query-keys';
import { stompClient } from '@/lib/stomp-client';
import { taskApi } from '@/lib/task-api';
import { useBoardStore } from '@/stores/board-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import type { WorkspaceSummary } from '@/types/auth';
import type {
  BoardLabelResponse,
  BoardResponse,
  ColumnResponse,
} from '@/types/board';
import type { WorkspaceMemberSummary } from '@/types/task';

export interface AgileBoardContextValue {
  effectiveBoardId: string | null;
  effectiveWorkspaceId: string | null;
  board: BoardResponse | null;
  columns: readonly ColumnResponse[];
  labels: readonly BoardLabelResponse[];
  members: readonly WorkspaceMemberSummary[];
  workspaceRole: string | null;
  canManageAutomation: boolean;
  isBoardArchived: boolean;
  isLoadingBoard: boolean;
  onSelectSubNav: (section: BoardSubNavKey) => void;
  onBackToBoard: () => void;
  onOpenTask: (taskId: string) => void;
}

export function useAgileBoardContext(
  routeBoardId?: string,
  options: { invalidateReportsOnRealtime?: boolean } = {},
): AgileBoardContextValue {
  const router = useRouter();
  const queryClient = useQueryClient();

  const storeBoardId = useBoardStore((s) => s.activeBoardId);
  const storeWorkspaceId = useBoardStore((s) => s.activeWorkspaceId);
  const wsStoreBoardId = useWorkspaceStore((s) => s.activeBoardId);
  const wsStoreWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const explicitBoardId =
    routeBoardId && routeBoardId.trim().length > 0
      ? routeBoardId.trim()
      : storeBoardId ?? wsStoreBoardId ?? null;

  const knownWorkspaceId = storeWorkspaceId ?? wsStoreWorkspaceId ?? null;
  const workspacesQuery = useQuery<WorkspaceSummary[]>({
    queryKey: queryKeys.workspaces.list(),
    queryFn: ({ signal }) => authApi.getWorkspaces(signal),
    staleTime: 60_000,
  });

  const fallbackWorkspaceId =
    knownWorkspaceId ?? workspacesQuery.data?.[0]?.id ?? null;

  const fallbackBoardsQuery = useQuery({
    queryKey: fallbackWorkspaceId
      ? queryKeys.boards.byWorkspaceList(fallbackWorkspaceId, false, 0, 20)
      : ['boards', 'workspace', '__none__'],
    queryFn: ({ signal }) =>
      boardApi.listWorkspaceBoards(fallbackWorkspaceId!, { size: 20 }, signal),
    enabled: !explicitBoardId && Boolean(fallbackWorkspaceId),
    staleTime: 60_000,
  });

  const fallbackBoardId = useMemo(() => {
    const items = fallbackBoardsQuery.data?.items;
    if (!items || items.length === 0) {
      return null;
    }
    return (items.find((item) => !item.archived) ?? items[0]).id;
  }, [fallbackBoardsQuery.data]);

  const effectiveBoardId = explicitBoardId ?? fallbackBoardId;

  useEffect(() => {
    if (!explicitBoardId && fallbackBoardId) {
      if (fallbackWorkspaceId && !wsStoreWorkspaceId) {
        useWorkspaceStore.getState().setActiveWorkspace(fallbackWorkspaceId);
      }
      useWorkspaceStore.getState().setActiveBoard(fallbackBoardId);
      useBoardStore.getState().setActiveBoard(fallbackBoardId, fallbackWorkspaceId);
    }
  }, [explicitBoardId, fallbackBoardId, fallbackWorkspaceId, wsStoreWorkspaceId]);

  const boardQuery = useQuery<BoardResponse>({
    queryKey: effectiveBoardId
      ? queryKeys.boards.detail(effectiveBoardId)
      : ['boards', 'detail', '__none__'],
    queryFn: ({ signal }) => boardApi.getBoard(effectiveBoardId!, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const board = boardQuery.data ?? null;
  const effectiveWorkspaceId =
    board?.workspaceId ?? fallbackWorkspaceId ?? null;

  const labelsQuery = useQuery<BoardLabelResponse[]>({
    queryKey: effectiveBoardId
      ? queryKeys.boards.labels(effectiveBoardId)
      : ['boards', '__none__', 'labels'],
    queryFn: ({ signal }) => boardApi.listBoardLabels(effectiveBoardId!, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const membersQuery = useQuery({
    queryKey: effectiveWorkspaceId
      ? queryKeys.workspaces.membersSearch(effectiveWorkspaceId, '', 0, 50)
      : ['workspaces', '__none__', 'members'],
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(
        effectiveWorkspaceId!,
        { q: '', page: 0, size: 50 },
        signal,
      ),
    enabled: Boolean(effectiveWorkspaceId),
    staleTime: 60_000,
  });

  const workspaceRole = useMemo(() => {
    if (!effectiveWorkspaceId || !workspacesQuery.data) {
      return null;
    }
    const found = workspacesQuery.data.find((w) => w.id === effectiveWorkspaceId);
    return found?.role ?? null;
  }, [effectiveWorkspaceId, workspacesQuery.data]);

  const isBoardArchived = Boolean(board?.archived);
  const canManageAutomation =
    !isBoardArchived && (workspaceRole === 'OWNER' || workspaceRole === 'ADMIN');

  // Subscribe to `/topic/boards/{boardId}` for live Sprint/Backlog/Report invalidations.
  useEffect(() => {
    if (!effectiveBoardId) {
      return undefined;
    }
    const unsubscribe = stompClient.subscribeBoard(effectiveBoardId, (event) => {
      const result = applyBoardMutationToCache(queryClient, event);
      if (result.deduplicated) {
        return;
      }
      if (options.invalidateReportsOnRealtime) {
        const type = event.type;
        if (
          type === 'SPRINT_UPDATED' ||
          type === 'BACKLOG_UPDATED' ||
          type === 'CARD_CREATED' ||
          type === 'CARD_UPDATED' ||
          type === 'CARD_MOVED' ||
          type === 'CARD_DELETED' ||
          type === 'CARD_ARCHIVED' ||
          type === 'CARD_RESTORED' ||
          type === 'BOARD_BULK_MUTATED' ||
          event.data?.refresh?.includes('SPRINTS') ||
          event.data?.refresh?.includes('TASK_LISTS')
        ) {
          void queryClient.invalidateQueries({
            queryKey: agileQueryKeys.reports.boardRoot(effectiveBoardId),
          });
        }
      }
    });
    return () => {
      unsubscribe();
    };
  }, [effectiveBoardId, options.invalidateReportsOnRealtime, queryClient]);

  // The board stays mounted under these screens. Return to it instead of stacking a second copy,
  // which would rebuild every column and lose the scroll position.
  const onBackToBoard = useCallback(() => {
    router.dismissTo(
      effectiveBoardId
        ? { pathname: '/(tabs)/board', params: { boardId: effectiveBoardId } }
        : '/(tabs)/board',
    );
  }, [effectiveBoardId, router]);

  const onSelectSubNav = useCallback(
    (section: BoardSubNavKey) => {
      const qs = effectiveBoardId
        ? `?boardId=${encodeURIComponent(effectiveBoardId)}`
        : '';
      switch (section) {
        case 'board':
          onBackToBoard();
          break;
        case 'plan':
          router.replace(`/(tabs)/board/planning${qs}` as Href);
          break;
        case 'reports':
          router.replace(`/(tabs)/board/reports${qs}` as Href);
          break;
        case 'automation':
          router.replace(`/(tabs)/board/automation${qs}` as Href);
          break;
      }
    },
    [effectiveBoardId, onBackToBoard, router],
  );

  const onOpenTask = useCallback(
    (taskId: string) => {
      router.push({ pathname: '/tasks/[taskId]', params: { taskId } });
    },
    [router],
  );

  const sortedColumns = useMemo(() => {
    const cols = board?.columns ?? [];
    return [...cols].sort((a, b) => a.position - b.position);
  }, [board?.columns]);

  return {
    effectiveBoardId,
    effectiveWorkspaceId,
    board,
    columns: sortedColumns,
    labels: labelsQuery.data ?? [],
    members: membersQuery.data?.items ?? [],
    workspaceRole,
    canManageAutomation,
    isBoardArchived,
    isLoadingBoard:
      (!explicitBoardId &&
        ((!knownWorkspaceId && workspacesQuery.isLoading) ||
          fallbackBoardsQuery.isLoading)) ||
      (boardQuery.isLoading && Boolean(effectiveBoardId)),
    onSelectSubNav,
    onBackToBoard,
    onOpenTask,
  };
}
