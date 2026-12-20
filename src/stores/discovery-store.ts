import { create } from 'zustand';

import { useAuthStore } from '@/stores/auth-store';
import {
  DISCOVERY_LIMITS,
  type MyTaskQuickFilter,
  type MyTasksFilters,
} from '@/types/discovery';

export function createDefaultMyTasksFilters(): MyTasksFilters {
  return {
    workspaceId: null,
    status: null,
    priority: null,
    dueFrom: null,
    dueTo: null,
    sort: 'dueDate',
    direction: 'asc',
    blockedOnly: false,
  };
}

function buildScopeKey(userId: string | null, workspaceId: string | null): string {
  return `${userId ?? 'anon'}:${workspaceId ?? 'none'}`;
}

export interface DiscoveryStoreState {
  currentUserId: string | null;
  quickFilter: MyTaskQuickFilter;
  filters: MyTasksFilters;
  /** Strictly in-memory per user/workspace — NEVER persisted to disk. */
  recentSearchesByScope: Record<string, string[]>;

  syncUser: (userId: string | null) => void;
  setQuickFilter: (quickFilter: MyTaskQuickFilter) => void;
  setFilters: (filters: MyTasksFilters) => void;
  patchFilters: (patch: Partial<MyTasksFilters>) => void;
  resetFilters: () => void;

  addRecentSearch: (workspaceId: string | null, rawQuery: string) => void;
  getRecentSearches: (workspaceId: string | null) => string[];
  clearRecentSearches: (workspaceId: string | null) => void;
  resetAll: () => void;
}

function buildInitialState(userId: string | null = null) {
  return {
    currentUserId: userId,
    quickFilter: 'all' as MyTaskQuickFilter,
    filters: createDefaultMyTasksFilters(),
    recentSearchesByScope: {} as Record<string, string[]>,
  };
}

export const useDiscoveryStore = create<DiscoveryStoreState>((set, get) => ({
  ...buildInitialState(useAuthStore.getState().user?.id ?? null),

  syncUser: (userId) => {
    const current = get().currentUserId;
    if (current === userId) {
      return;
    }
    set(buildInitialState(userId));
  },

  setQuickFilter: (quickFilter) =>
    set((state) => ({
      quickFilter,
      filters: {
        ...state.filters,
        blockedOnly: quickFilter === 'blocked',
      },
    })),

  setFilters: (filters) =>
    set({
      filters: { ...filters },
      quickFilter: filters.blockedOnly ? 'blocked' : 'all',
    }),

  patchFilters: (patch) =>
    set((state) => {
      const next: MyTasksFilters = { ...state.filters, ...patch };
      return {
        filters: next,
        quickFilter:
          patch.blockedOnly !== undefined
            ? patch.blockedOnly
              ? 'blocked'
              : state.quickFilter === 'blocked'
                ? 'all'
                : state.quickFilter
            : state.quickFilter,
      };
    }),

  resetFilters: () =>
    set({
      quickFilter: 'all',
      filters: createDefaultMyTasksFilters(),
    }),

  addRecentSearch: (workspaceId, rawQuery) => {
    const trimmed = rawQuery.trim();
    if (trimmed.length === 0 || !workspaceId) {
      return;
    }
    const scopeKey = buildScopeKey(get().currentUserId, workspaceId);
    const normalized = trimmed.toLowerCase();
    set((state) => {
      const existing = state.recentSearchesByScope[scopeKey] ?? [];
      const deduped = [
        trimmed,
        ...existing.filter((item) => item.toLowerCase() !== normalized),
      ].slice(0, DISCOVERY_LIMITS.MAX_RECENT_SEARCHES);
      return {
        recentSearchesByScope: {
          ...state.recentSearchesByScope,
          [scopeKey]: deduped,
        },
      };
    });
  },

  getRecentSearches: (workspaceId) => {
    if (!workspaceId) {
      return [];
    }
    const scopeKey = buildScopeKey(get().currentUserId, workspaceId);
    return get().recentSearchesByScope[scopeKey] ?? [];
  },

  clearRecentSearches: (workspaceId) => {
    if (!workspaceId) {
      return;
    }
    const scopeKey = buildScopeKey(get().currentUserId, workspaceId);
    set((state) => {
      if (!(scopeKey in state.recentSearchesByScope)) {
        return state;
      }
      const next = { ...state.recentSearchesByScope };
      delete next[scopeKey];
      return { recentSearchesByScope: next };
    });
  },

  resetAll: () => set(buildInitialState(null)),
}));

/** Explicit reset helper for `auth-store.ts` `resetPerUserState()`. */
export function resetDiscoveryStore(): void {
  useDiscoveryStore.getState().resetAll();
}

// Defensive wipe whenever authenticated user changes or signs out.
useAuthStore.subscribe((state, prevState) => {
  const prevUserId = prevState.user?.id ?? null;
  const nextUserId = state.user?.id ?? null;
  if (prevUserId !== nextUserId) {
    useDiscoveryStore.getState().syncUser(nextUserId);
  }
});
