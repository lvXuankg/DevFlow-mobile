import { create } from 'zustand';

import { createEmptyBoardFilters } from '@/lib/board-filters';
import { useWorkspaceStore } from '@/stores/workspace-store';
import {
  BOARD_LIMITS,
  type ActiveBoardFilters,
  type BoardListSortKey,
  type BoardViewMode,
  type SortDirection,
} from '@/types/board';

export interface SelectionCapResult {
  selectedIds: string[];
  addedCount: number;
  capped: boolean;
}

export interface BoardStoreState {
  activeWorkspaceId: string | null;
  activeBoardId: string | null;
  activeView: BoardViewMode;
  activeFilters: ActiveBoardFilters;
  activeColumnIndex: number;
  listSortBy: BoardListSortKey;
  listSortDirection: SortDirection;
  selectedTaskIds: string[];

  setActiveBoard: (boardId: string | null, workspaceId?: string | null) => void;
  setActiveView: (view: BoardViewMode) => void;
  setActiveFilters: (filters: ActiveBoardFilters) => void;
  patchActiveFilters: (patch: Partial<ActiveBoardFilters>) => void;
  resetFilters: () => void;
  setActiveColumnIndex: (index: number) => void;
  setListSort: (sortBy: BoardListSortKey, direction?: SortDirection) => void;

  toggleTaskSelection: (taskId: string) => SelectionCapResult;
  selectTasksUpToCap: (taskIds: readonly string[]) => SelectionCapResult;
  setSelectedTaskIds: (taskIds: readonly string[]) => SelectionCapResult;
  pruneSelectedTaskIds: (removedIds: readonly string[]) => void;
  clearSelection: () => void;

  resetForWorkspace: (workspaceId: string | null) => void;
  reset: () => void;
}

function buildInitialState(workspaceId: string | null = null) {
  return {
    activeWorkspaceId: workspaceId,
    activeBoardId: null as string | null,
    activeView: 'kanban' as BoardViewMode,
    activeFilters: createEmptyBoardFilters(),
    activeColumnIndex: 0,
    listSortBy: 'dueDate' as BoardListSortKey,
    listSortDirection: 'asc' as SortDirection,
    selectedTaskIds: [] as string[],
  };
}

function dedupeCapIds(taskIds: readonly string[]): {
  ids: string[];
  capped: boolean;
} {
  const seen = new Set<string>();
  const unique: string[] = [];
  let capped = false;
  for (const rawId of taskIds) {
    const trimmed = rawId.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) {
      continue;
    }
    if (unique.length >= BOARD_LIMITS.MAX_BULK_TASKS) {
      capped = true;
      break;
    }
    seen.add(trimmed);
    unique.push(trimmed);
  }
  return { ids: unique, capped };
}

export const useBoardStore = create<BoardStoreState>((set, get) => ({
  ...buildInitialState(useWorkspaceStore.getState().activeWorkspaceId),

  setActiveBoard: (boardId, workspaceId) =>
    set((state) => {
      const nextWorkspaceId =
        workspaceId !== undefined ? workspaceId : state.activeWorkspaceId;
      const boardChanged = state.activeBoardId !== boardId;
      return {
        activeWorkspaceId: nextWorkspaceId,
        activeBoardId: boardId,
        ...(boardChanged
          ? {
              activeColumnIndex: 0,
              selectedTaskIds: [],
              activeFilters: createEmptyBoardFilters(),
            }
          : {}),
      };
    }),

  setActiveView: (view) => set({ activeView: view }),

  setActiveFilters: (filters) => set({ activeFilters: { ...filters } }),

  patchActiveFilters: (patch) =>
    set((state) => ({
      activeFilters: {
        ...state.activeFilters,
        ...patch,
      },
    })),

  resetFilters: () => set({ activeFilters: createEmptyBoardFilters() }),

  setActiveColumnIndex: (index) =>
    set({
      activeColumnIndex: Number.isFinite(index) ? Math.max(0, Math.trunc(index)) : 0,
    }),

  setListSort: (sortBy, direction) =>
    set((state) => ({
      listSortBy: sortBy,
      listSortDirection:
        direction ??
        (state.listSortBy === sortBy
          ? state.listSortDirection === 'asc'
            ? 'desc'
            : 'asc'
          : 'asc'),
    })),

  toggleTaskSelection: (taskId) => {
    const trimmed = taskId.trim();
    const current = get().selectedTaskIds;
    if (trimmed.length === 0) {
      return { selectedIds: current, addedCount: 0, capped: false };
    }
    if (current.includes(trimmed)) {
      const next = current.filter((id) => id !== trimmed);
      set({ selectedTaskIds: next });
      return { selectedIds: next, addedCount: 0, capped: false };
    }
    if (current.length >= BOARD_LIMITS.MAX_BULK_TASKS) {
      return { selectedIds: current, addedCount: 0, capped: true };
    }
    const next = [...current, trimmed];
    set({ selectedTaskIds: next });
    return { selectedIds: next, addedCount: 1, capped: false };
  },

  selectTasksUpToCap: (taskIds) => {
    const current = get().selectedTaskIds;
    const merged = dedupeCapIds([...current, ...taskIds]);
    const addedCount = merged.ids.length - current.length;
    set({ selectedTaskIds: merged.ids });
    return { selectedIds: merged.ids, addedCount: Math.max(0, addedCount), capped: merged.capped };
  },

  setSelectedTaskIds: (taskIds) => {
    const bounded = dedupeCapIds(taskIds);
    set({ selectedTaskIds: bounded.ids });
    return { selectedIds: bounded.ids, addedCount: bounded.ids.length, capped: bounded.capped };
  },

  pruneSelectedTaskIds: (removedIds) => {
    if (removedIds.length === 0) {
      return;
    }
    const removedSet = new Set(removedIds);
    set((state) => {
      const next = state.selectedTaskIds.filter((id) => !removedSet.has(id));
      return next.length === state.selectedTaskIds.length ? state : { selectedTaskIds: next };
    });
  },

  clearSelection: () =>
    set((state) => (state.selectedTaskIds.length === 0 ? state : { selectedTaskIds: [] })),

  resetForWorkspace: (workspaceId) => set(buildInitialState(workspaceId)),

  reset: () => set(buildInitialState(null)),
}));

// Automatically reset board UI state on workspace switch or logout (`useWorkspaceStore.reset()`).
useWorkspaceStore.subscribe((state, prevState) => {
  if (state.activeWorkspaceId !== prevState.activeWorkspaceId) {
    useBoardStore.getState().resetForWorkspace(state.activeWorkspaceId);
  }
});
