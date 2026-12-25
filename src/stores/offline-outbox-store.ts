import * as Crypto from 'expo-crypto';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { persistentStorage } from '@/lib/persistent-storage';

/** AsyncStorage key of the persisted offline mutation outbox. */
export const OFFLINE_OUTBOX_STORAGE_KEY = 'devflow-offline-outbox-v1';

/** Hard safety cap on queued offline mutations. */
export const OFFLINE_OUTBOX_MAX_ITEMS = 100;

export type OutboxStatus = 'PENDING' | 'SYNCING' | 'CONFLICT_412' | 'UNCERTAIN' | 'FAILED';

export type OutboxMethod = 'POST' | 'PUT' | 'PATCH';

/** Whitelisted mutation kinds that may be queued offline (see `offline-outbox-policy.ts`). */
export type OutboxMutationKind =
  | 'task.update'
  | 'task.estimation'
  | 'task.schedule'
  | 'comment.create'
  | 'comment.update'
  | 'checklist.create'
  | 'checklist.update'
  | 'notification.read'
  | 'notification.readAll';

/** Server-side comparison data loaded after an HTTP 412 for `MOD-44`. */
export interface OutboxServerSnapshot {
  title?: string | null;
  content?: string | null;
  updatedAt?: string | null;
  version?: number | null;
}

export interface OutboxItem {
  id: string;
  idempotencyKey: string;
  kind: OutboxMutationKind;
  /** FIFO lane key, e.g. `task:<id>` or `notifications`. */
  entityKey: string;
  /** Short human label for the target (e.g. task key `T-104`). */
  entityLabel: string | null;
  /** Optional user-entered preview (comment/checklist text) shown in the queue. */
  preview: string | null;
  method: OutboxMethod;
  path: string;
  body: unknown;
  /** ETag the local change was based on (`If-Match`). */
  baseEtag: string | null;
  createdAt: string;
  updatedAt: string;
  attemptCount: number;
  status: OutboxStatus;
  errorCode: string | null;
  correlationId: string | null;
  serverEtag: string | null;
  serverSnapshot: OutboxServerSnapshot | null;
}

export interface EnqueueOutboxInput {
  kind: OutboxMutationKind;
  entityKey: string;
  entityLabel?: string | null;
  preview?: string | null;
  method: OutboxMethod;
  path: string;
  body?: unknown;
  baseEtag?: string | null;
  idempotencyKey?: string;
}

export type OutboxPauseReason = 'RATE_LIMITED' | 'AUTH_REQUIRED' | null;

export interface OfflineOutboxState {
  items: OutboxItem[];
  pausedUntil: number | null;
  pauseReason: OutboxPauseReason;
  hasHydrated: boolean;
  enqueue: (input: EnqueueOutboxInput) => OutboxItem | null;
  updateItem: (id: string, patch: Partial<Omit<OutboxItem, 'id'>>) => void;
  removeItem: (id: string) => void;
  clear: () => void;
  setPause: (pausedUntil: number | null, reason: OutboxPauseReason) => void;
  markHydrated: () => void;
  reset: () => void;
}

export class OutboxFullError extends Error {
  constructor() {
    super('Offline outbox is full.');
    this.name = 'OutboxFullError';
  }
}

function generateOutboxId(prefix: string): string {
  try {
    if (typeof Crypto.randomUUID === 'function') {
      return Crypto.randomUUID();
    }
  } catch {
    // Fallback below for environments without randomUUID.
  }
  const time = Date.now().toString(16);
  const rand = Math.random().toString(16).slice(2, 10);
  return `${prefix}-${time}-${rand}`;
}

/**
 * Crash recovery applied on hydrate: an item stuck in `SYNCING` means the app died mid-request.
 * `POST` may already have been applied server-side → `UNCERTAIN` (never blind resend);
 * `PUT`/`PATCH` are guarded by `If-Match`/idempotent → safe to retry as `PENDING`.
 */
export function recoverInterruptedOutboxItems(items: readonly OutboxItem[]): OutboxItem[] {
  return items.map((item) => {
    if (item.status !== 'SYNCING') {
      return item;
    }
    const nextStatus: OutboxStatus =
      item.method === 'POST' && item.kind !== 'notification.readAll' ? 'UNCERTAIN' : 'PENDING';
    return {
      ...item,
      status: nextStatus,
      errorCode: nextStatus === 'UNCERTAIN' ? 'INTERRUPTED' : item.errorCode,
      updatedAt: new Date().toISOString(),
    };
  });
}

function isActiveForCoalescing(item: OutboxItem): boolean {
  return item.status === 'PENDING';
}

const INITIAL_OUTBOX_STATE = {
  items: [] as OutboxItem[],
  pausedUntil: null as number | null,
  pauseReason: null as OutboxPauseReason,
};

export const useOfflineOutboxStore = create<OfflineOutboxState>()(
  persist(
    (set, get) => ({
      ...INITIAL_OUTBOX_STATE,
      hasHydrated: false,

      enqueue: (input) => {
        const nowIso = new Date().toISOString();
        const { items } = get();

        // Coalesce repeated non-POST edits of the same resource while still pending:
        // keep the original `baseEtag` (so 412 still detects concurrent edits) and the
        // latest body; `read-all` collapses into a single entry.
        if (input.method !== 'POST' || input.kind === 'notification.readAll') {
          const existing = items.find(
            (item) =>
              isActiveForCoalescing(item) &&
              item.kind === input.kind &&
              item.method === input.method &&
              item.path === input.path,
          );
          if (existing) {
            const merged: OutboxItem = {
              ...existing,
              body:
                existing.body !== null &&
                typeof existing.body === 'object' &&
                input.body !== null &&
                typeof input.body === 'object' &&
                !Array.isArray(input.body)
                  ? { ...(existing.body as Record<string, unknown>), ...(input.body as Record<string, unknown>) }
                  : input.body,
              preview: input.preview ?? existing.preview,
              entityLabel: input.entityLabel ?? existing.entityLabel,
              updatedAt: nowIso,
            };
            set({ items: items.map((item) => (item.id === existing.id ? merged : item)) });
            return merged;
          }
        }

        if (items.length >= OFFLINE_OUTBOX_MAX_ITEMS) {
          return null;
        }

        const item: OutboxItem = {
          id: generateOutboxId('outbox'),
          idempotencyKey: input.idempotencyKey ?? generateOutboxId('idem'),
          kind: input.kind,
          entityKey: input.entityKey,
          entityLabel: input.entityLabel ?? null,
          preview: input.preview ?? null,
          method: input.method,
          path: input.path,
          body: input.body ?? null,
          baseEtag: input.baseEtag ?? null,
          createdAt: nowIso,
          updatedAt: nowIso,
          attemptCount: 0,
          status: 'PENDING',
          errorCode: null,
          correlationId: null,
          serverEtag: null,
          serverSnapshot: null,
        };
        set({ items: [...items, item] });
        return item;
      },

      updateItem: (id, patch) =>
        set((state) => ({
          items: state.items.map((item) =>
            item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
          ),
        })),

      removeItem: (id) =>
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
        })),

      clear: () => set({ items: [], pausedUntil: null, pauseReason: null }),

      setPause: (pausedUntil, reason) => set({ pausedUntil, pauseReason: reason }),

      markHydrated: () => set({ hasHydrated: true }),

      reset: () => set({ ...INITIAL_OUTBOX_STATE }),
    }),
    {
      name: OFFLINE_OUTBOX_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => persistentStorage),
      partialize: (state) => ({ items: state.items }),
      merge: (persisted, current) => {
        const persistedItems =
          persisted !== null &&
          typeof persisted === 'object' &&
          Array.isArray((persisted as { items?: unknown }).items)
            ? ((persisted as { items: OutboxItem[] }).items ?? [])
            : [];
        return {
          ...current,
          items: recoverInterruptedOutboxItems(persistedItems).slice(0, OFFLINE_OUTBOX_MAX_ITEMS),
        };
      },
      onRehydrateStorage: () => (state) => {
        state?.markHydrated();
        if (!state) {
          useOfflineOutboxStore.setState({ hasHydrated: true });
        }
      },
    },
  ),
);

/** Items that need the user's decision (`MOD-44`). */
export function selectOutboxAttentionItems(state: Pick<OfflineOutboxState, 'items'>): OutboxItem[] {
  return state.items.filter(
    (item) =>
      item.status === 'CONFLICT_412' || item.status === 'UNCERTAIN' || item.status === 'FAILED',
  );
}

/** Clears the in-memory outbox and its AsyncStorage copy (sign-out / account switch / GDPR). */
export async function clearOfflineOutbox(): Promise<void> {
  useOfflineOutboxStore.getState().reset();
  try {
    await useOfflineOutboxStore.persist.clearStorage();
  } catch {
    // Ignore storage failures; the in-memory state is already empty.
  }
}
