import { create } from 'zustand';

import type { SyncState } from '@/types/realtime';

export interface UndoToastPayload {
  id: string;
  message: string;
  actionLabel?: string;
  durationMs?: number;
  onUndo: () => void | Promise<void>;
  onDismiss?: () => void;
}

export type ShowUndoToastInput = Omit<UndoToastPayload, 'id'> & {
  id?: string;
};

export interface SyncStoreState {
  syncState: SyncState;
  pendingCount: number;
  /** Outbox entries needing a user decision (412 conflict / uncertain / failed) — M-019. */
  attentionCount: number;
  lastSyncedAt: string | null;
  undoToast: UndoToastPayload | null;
  setSyncState: (syncState: SyncState) => void;
  setPendingCount: (count: number) => void;
  setAttentionCount: (count: number) => void;
  incrementPendingCount: () => void;
  decrementPendingCount: () => void;
  setLastSyncedAt: (timestamp: string | null) => void;
  showUndoToast: (payload: ShowUndoToastInput) => string;
  dismissUndoToast: (id?: string) => void;
  reset: () => void;
}

let undoToastCounter = 0;

function createUndoToastId(): string {
  undoToastCounter += 1;
  return `undo-${Date.now()}-${undoToastCounter}`;
}

const INITIAL_SYNC_STATE = {
  syncState: 'online' as SyncState,
  pendingCount: 0,
  attentionCount: 0,
  lastSyncedAt: null as string | null,
  undoToast: null as UndoToastPayload | null,
};

export const useSyncStore = create<SyncStoreState>((set) => ({
  ...INITIAL_SYNC_STATE,

  setSyncState: (syncState) => set({ syncState }),

  setPendingCount: (count) =>
    set({
      pendingCount: Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0,
    }),

  setAttentionCount: (count) =>
    set({
      attentionCount: Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0,
    }),

  incrementPendingCount: () =>
    set((state) => ({
      pendingCount: state.pendingCount + 1,
    })),

  decrementPendingCount: () =>
    set((state) => ({
      pendingCount: Math.max(0, state.pendingCount - 1),
    })),

  setLastSyncedAt: (timestamp) => set({ lastSyncedAt: timestamp }),

  showUndoToast: (payload) => {
    const id = payload.id ?? createUndoToastId();
    set({
      undoToast: {
        ...payload,
        id,
      },
    });
    return id;
  },

  dismissUndoToast: (id) =>
    set((state) => {
      if (!state.undoToast) {
        return state;
      }
      if (id !== undefined && state.undoToast.id !== id) {
        return state;
      }
      return { undoToast: null };
    }),

  reset: () => set({ ...INITIAL_SYNC_STATE }),
}));

/**
 * `true` while `GlobalSyncBannerHost` renders (offline / reconnecting / outbox needs review),
 * so screens can skip the top safe-area inset the banner already consumes.
 */
export function selectIsGlobalSyncBannerVisible(
  state: Pick<SyncStoreState, 'syncState' | 'attentionCount'>,
): boolean {
  return state.syncState !== 'online' || state.attentionCount > 0;
}
