import NetInfo from '@react-native-community/netinfo';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

import { apiRequestWithMeta } from '@/lib/api-client';
import { isLegacyAssigneeBody, upgradeLegacyAssigneeBody } from '@/lib/assignees';
import { isIdempotentOutboxKind, resolveOutboxRoute } from '@/lib/offline-outbox-policy';
import { ApiError, isAbortError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import {
  formatCommentEtag,
  getTaskWithEtag,
  listChecklistItems,
  listTaskComments,
} from '@/lib/task-api';
import {
  OutboxFullError,
  selectOutboxAttentionItems,
  useOfflineOutboxStore,
  type EnqueueOutboxInput,
  type OutboxItem,
  type OutboxServerSnapshot,
  type OutboxStatus,
} from '@/stores/offline-outbox-store';
import { useSyncStore } from '@/stores/sync-store';

/** Default pause when a 429 arrives without `Retry-After`. */
const DEFAULT_RATE_LIMIT_PAUSE_SECONDS = 30;

export type OutboxSyncTrigger = 'reconnect' | 'foreground' | 'manual' | 'enqueue' | 'resume';

export interface OutboxSyncSummary {
  synced: number;
  conflicts: number;
  uncertain: number;
  failed: number;
  remaining: number;
  stoppedReason: 'offline' | 'rate_limited' | 'auth' | 'server' | 'network' | null;
}

let boundQueryClient: QueryClient | null = null;
let activeRun: Promise<OutboxSyncSummary> | null = null;
let resumeTimer: ReturnType<typeof setTimeout> | null = null;

function emptySummary(stoppedReason: OutboxSyncSummary['stoppedReason'] = null): OutboxSyncSummary {
  return {
    synced: 0,
    conflicts: 0,
    uncertain: 0,
    failed: 0,
    remaining: useOfflineOutboxStore.getState().items.length,
    stoppedReason,
  };
}

/** Mirrors queue size into `useSyncStore.pendingCount` for `SyncBanner`. */
export function syncOutboxIndicators(): void {
  const state = useOfflineOutboxStore.getState();
  useSyncStore.getState().setPendingCount(state.items.length);
  useSyncStore.getState().setAttentionCount(selectOutboxAttentionItems(state).length);
}

export function isNetworkOnline(): boolean {
  return onlineManager.isOnline();
}

function isNetworkLikeError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    (error.status === 0 || error.status === 408 || error.code === 'NETWORK_ERROR')
  );
}

function setItemStatus(
  id: string,
  status: OutboxStatus,
  patch: Partial<Omit<OutboxItem, 'id' | 'status'>> = {},
): void {
  useOfflineOutboxStore.getState().updateItem(id, { ...patch, status });
}

/** Query keys refreshed after an outbox entry settles (success or Accept Server). */
export function invalidateForOutboxItem(queryClient: QueryClient | null, item: OutboxItem): void {
  if (!queryClient) {
    return;
  }
  const route = resolveOutboxRoute(item.method, item.path, item.kind);
  const taskId = route?.primaryId ?? null;
  const invalidations: Promise<void>[] = [];

  switch (item.kind) {
    case 'task.update':
    case 'task.estimation':
    case 'task.schedule':
      if (taskId) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) }));
      }
      invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.boards.all }));
      invalidations.push(queryClient.invalidateQueries({ queryKey: ['tasks', 'my-tasks'] }));
      break;
    case 'comment.create':
    case 'comment.update':
      if (taskId) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.tasks.comments(taskId) }));
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.tasks.activity(taskId) }));
      }
      break;
    case 'checklist.create':
    case 'checklist.update':
      if (taskId) {
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.tasks.checklist(taskId) }));
        invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) }));
      }
      break;
    case 'notification.read':
    case 'notification.readAll':
      invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all }));
      invalidations.push(queryClient.invalidateQueries({ queryKey: queryKeys.triage.all }));
      break;
  }

  void Promise.allSettled(invalidations);
}

/** Loads the latest server version after an HTTP 412 so `MOD-44` can compare. */
async function loadServerSnapshot(
  item: OutboxItem,
): Promise<{ etag: string | null; snapshot: OutboxServerSnapshot | null }> {
  const route = resolveOutboxRoute(item.method, item.path, item.kind);
  const taskId = route?.primaryId;
  if (!taskId) {
    return { etag: null, snapshot: null };
  }

  if (item.kind === 'comment.update' && route?.secondaryId) {
    const commentId = route.secondaryId;
    for (let page = 0; page < 5; page += 1) {
      const response = await listTaskComments(taskId, { page, size: 50 });
      const match = response.items.find((comment) => comment.id === commentId);
      if (match) {
        return {
          etag: formatCommentEtag(match.id, match.version),
          snapshot: {
            content: match.content,
            updatedAt: match.updatedAt,
            version: match.version,
          },
        };
      }
      if (response.items.length < 50) {
        break;
      }
    }
    return { etag: null, snapshot: null };
  }

  const latest = await getTaskWithEtag(taskId);
  return {
    etag: latest.etag,
    snapshot: {
      title: latest.data.title,
      content: latest.data.description,
      updatedAt: latest.data.updatedAt,
      version: latest.data.version,
    },
  };
}

function scheduleResume(delayMs: number): void {
  if (resumeTimer !== null) {
    clearTimeout(resumeTimer);
  }
  resumeTimer = setTimeout(() => {
    resumeTimer = null;
    useOfflineOutboxStore.getState().setPause(null, null);
    void runOutboxSync({ trigger: 'resume' });
  }, Math.max(0, delayMs));
}

/** Picks the oldest `PENDING` item whose FIFO lane is not blocked by an earlier unresolved item. */
function pickNextItem(items: readonly OutboxItem[]): OutboxItem | null {
  const blockedLanes = new Set<string>();
  for (const item of items) {
    if (item.status === 'PENDING') {
      if (!blockedLanes.has(item.entityKey)) {
        return item;
      }
      continue;
    }
    blockedLanes.add(item.entityKey);
  }
  return null;
}

/** Entries queued by older app versions only know one assignee; merge with the server list first. */
async function resolveReplayBody(item: OutboxItem): Promise<unknown> {
  if (item.kind !== 'task.update' || !isLegacyAssigneeBody(item.body)) {
    return item.body ?? undefined;
  }
  const taskId = resolveOutboxRoute(item.method, item.path, item.kind)?.primaryId;
  if (!taskId) {
    return item.body;
  }
  const latest = await getTaskWithEtag(taskId);
  return upgradeLegacyAssigneeBody(item.body, latest.data);
}

async function sendItem(item: OutboxItem): Promise<void> {
  await apiRequestWithMeta<unknown>(item.path, {
    method: item.method,
    body: await resolveReplayBody(item),
    ifMatch: item.baseEtag ?? undefined,
    idempotencyKey: item.method === 'POST' ? item.idempotencyKey : undefined,
  });
}

async function drainQueue(): Promise<OutboxSyncSummary> {
  const summary = emptySummary();
  const store = useOfflineOutboxStore.getState();

  if (store.pausedUntil !== null && store.pausedUntil > Date.now()) {
    summary.stoppedReason = store.pauseReason === 'AUTH_REQUIRED' ? 'auth' : 'rate_limited';
    return summary;
  }
  if (store.pausedUntil !== null) {
    store.setPause(null, null);
  }

  for (let guard = 0; guard < 200; guard += 1) {
    if (!isNetworkOnline()) {
      summary.stoppedReason = 'offline';
      break;
    }

    const item = pickNextItem(useOfflineOutboxStore.getState().items);
    if (!item) {
      break;
    }

    setItemStatus(item.id, 'SYNCING', { attemptCount: item.attemptCount + 1, errorCode: null });

    try {
      await sendItem(item);
      useOfflineOutboxStore.getState().removeItem(item.id);
      summary.synced += 1;
      useSyncStore.getState().setLastSyncedAt(new Date().toISOString());
      invalidateForOutboxItem(boundQueryClient, item);
      continue;
    } catch (error) {
      if (isAbortError(error)) {
        setItemStatus(item.id, 'PENDING');
        summary.stoppedReason = 'network';
        break;
      }

      if (error instanceof ApiError && (error.status === 412 || error.status === 428)) {
        let serverEtag: string | null = null;
        let serverSnapshot: OutboxServerSnapshot | null = null;
        try {
          const latest = await loadServerSnapshot(item);
          serverEtag = latest.etag;
          serverSnapshot = latest.snapshot;
        } catch {
          // Keep the conflict; MOD-44 still offers both resolutions.
        }
        setItemStatus(item.id, 'CONFLICT_412', {
          errorCode: error.code ?? 'PRECONDITION_FAILED',
          correlationId: error.correlationId ?? null,
          serverEtag,
          serverSnapshot,
        });
        summary.conflicts += 1;
        continue;
      }

      if (error instanceof ApiError && error.status === 429) {
        const seconds = error.retryAfterSeconds ?? DEFAULT_RATE_LIMIT_PAUSE_SECONDS;
        setItemStatus(item.id, 'PENDING', { errorCode: error.code ?? 'RATE_LIMITED' });
        useOfflineOutboxStore.getState().setPause(Date.now() + seconds * 1000, 'RATE_LIMITED');
        scheduleResume(seconds * 1000);
        summary.stoppedReason = 'rate_limited';
        break;
      }

      if (error instanceof ApiError && error.status === 401) {
        // `apiRequestWithMeta` already attempted the single-flight refresh; pause until re-login.
        setItemStatus(item.id, 'PENDING', { errorCode: error.code ?? 'AUTH_REQUIRED' });
        useOfflineOutboxStore.getState().setPause(Number.MAX_SAFE_INTEGER, 'AUTH_REQUIRED');
        summary.stoppedReason = 'auth';
        break;
      }

      if (isNetworkLikeError(error)) {
        if (item.method === 'POST' && !isIdempotentOutboxKind(item.kind)) {
          setItemStatus(item.id, 'UNCERTAIN', { errorCode: error.code ?? 'NETWORK_ERROR' });
          summary.uncertain += 1;
          continue;
        }
        setItemStatus(item.id, 'PENDING', { errorCode: error.code ?? 'NETWORK_ERROR' });
        summary.stoppedReason = 'network';
        break;
      }

      if (error instanceof ApiError && error.status >= 500) {
        setItemStatus(item.id, 'PENDING', {
          errorCode: error.code ?? `HTTP_${error.status}`,
          correlationId: error.correlationId ?? null,
        });
        summary.stoppedReason = 'server';
        break;
      }

      setItemStatus(item.id, 'FAILED', {
        errorCode:
          error instanceof ApiError ? (error.code ?? `HTTP_${error.status}`) : 'CLIENT_ERROR',
        correlationId: error instanceof ApiError ? (error.correlationId ?? null) : null,
      });
      summary.failed += 1;
    }
  }

  summary.remaining = useOfflineOutboxStore.getState().items.length;
  return summary;
}

/**
 * Replays the outbox FIFO per `entityKey`. Single-flight: concurrent triggers share one run.
 */
export function runOutboxSync(
  options: { trigger?: OutboxSyncTrigger } = {},
): Promise<OutboxSyncSummary> {
  if (options.trigger === 'manual') {
    const { pauseReason } = useOfflineOutboxStore.getState();
    if (pauseReason === 'AUTH_REQUIRED') {
      useOfflineOutboxStore.getState().setPause(null, null);
    }
  }

  if (activeRun) {
    return activeRun;
  }

  if (useOfflineOutboxStore.getState().items.length === 0) {
    syncOutboxIndicators();
    return Promise.resolve(emptySummary());
  }

  activeRun = drainQueue()
    .catch(() => emptySummary('network'))
    .finally(() => {
      activeRun = null;
      syncOutboxIndicators();
    });
  return activeRun;
}

export type OfflineAwareResult<T> =
  | { status: 'sent'; data: T }
  | { status: 'queued'; item: OutboxItem };

/**
 * Executes a whitelisted mutation online, or queues it in the outbox when the device is offline
 * (or the request dropped before a response). Non-whitelisted paths always run online.
 *
 * Network failures on non-idempotent `POST`s are queued as `UNCERTAIN` (never auto-resent).
 */
export async function executeOrQueue<T>(
  input: EnqueueOutboxInput,
  send: () => Promise<T>,
): Promise<OfflineAwareResult<T>> {
  const route = resolveOutboxRoute(input.method, input.path, input.kind);
  if (!route) {
    return { status: 'sent', data: await send() };
  }

  const enqueue = (status: OutboxStatus, errorCode: string | null): OfflineAwareResult<T> => {
    const item = useOfflineOutboxStore.getState().enqueue({ ...input, entityKey: input.entityKey || route.entityKey });
    if (!item) {
      throw new OutboxFullError();
    }
    if (status !== 'PENDING' || errorCode) {
      useOfflineOutboxStore.getState().updateItem(item.id, { status, errorCode });
    }
    syncOutboxIndicators();
    return { status: 'queued', item: { ...item, status, errorCode } };
  };

  if (!isNetworkOnline()) {
    return enqueue('PENDING', null);
  }

  try {
    return { status: 'sent', data: await send() };
  } catch (error) {
    if (!isNetworkLikeError(error)) {
      throw error;
    }
    if (input.method === 'POST' && !route.idempotent) {
      return enqueue('UNCERTAIN', error.code ?? 'NETWORK_ERROR');
    }
    return enqueue('PENDING', error.code ?? 'NETWORK_ERROR');
  }
}

// ---------------------------------------------------------------------------
// MOD-44 resolutions
// ---------------------------------------------------------------------------

/** Keep Local: resend the local change with `If-Match` set to the latest server ETag. */
export async function resolveConflictKeepLocal(itemId: string): Promise<OutboxSyncSummary> {
  const store = useOfflineOutboxStore.getState();
  const item = store.items.find((entry) => entry.id === itemId);
  if (!item || item.status !== 'CONFLICT_412') {
    return emptySummary();
  }

  let serverEtag = item.serverEtag;
  if (!serverEtag) {
    const latest = await loadServerSnapshot(item);
    serverEtag = latest.etag;
  }
  store.updateItem(item.id, {
    status: 'PENDING',
    baseEtag: serverEtag ?? item.baseEtag,
    errorCode: null,
  });
  return runOutboxSync({ trigger: 'manual' });
}

/** Accept Server: drop the local delta and refresh caches with the server version. */
export function resolveConflictAcceptServer(itemId: string): void {
  const store = useOfflineOutboxStore.getState();
  const item = store.items.find((entry) => entry.id === itemId);
  if (!item) {
    return;
  }
  store.removeItem(item.id);
  invalidateForOutboxItem(boundQueryClient, item);
  syncOutboxIndicators();
  void runOutboxSync({ trigger: 'manual' });
}

export type UncertainVerification = 'applied' | 'not_applied' | 'unknown';

/**
 * "Kiểm tra lại" for `UNCERTAIN` POSTs: looks for the created resource on the server before
 * allowing a resend. Applied → drop the entry; not applied → re-queue as `PENDING` and sync.
 */
export async function verifyUncertainItem(itemId: string): Promise<UncertainVerification> {
  const store = useOfflineOutboxStore.getState();
  const item = store.items.find((entry) => entry.id === itemId);
  if (!item || item.status !== 'UNCERTAIN') {
    return 'unknown';
  }
  const route = resolveOutboxRoute(item.method, item.path, item.kind);
  const taskId = route?.primaryId;
  const body = (item.body ?? {}) as Record<string, unknown>;

  try {
    let applied = false;
    if (item.kind === 'comment.create' && taskId) {
      const content = typeof body.content === 'string' ? body.content.trim() : '';
      const page = await listTaskComments(taskId, { page: 0, size: 50 });
      const createdAfter = Date.parse(item.createdAt) - 60_000;
      applied = page.items.some(
        (comment) =>
          comment.content.trim() === content && Date.parse(comment.createdAt) >= createdAfter,
      );
    } else if (item.kind === 'checklist.create' && taskId) {
      const title = typeof body.title === 'string' ? body.title.trim() : '';
      const checklist = await listChecklistItems(taskId);
      applied = checklist.some((entry) => entry.title.trim() === title);
    } else {
      // Idempotent kinds are always safe to resend.
      applied = false;
    }

    if (applied) {
      store.removeItem(item.id);
      invalidateForOutboxItem(boundQueryClient, item);
      syncOutboxIndicators();
      return 'applied';
    }

    store.updateItem(item.id, { status: 'PENDING', errorCode: null });
    void runOutboxSync({ trigger: 'manual' });
    return 'not_applied';
  } catch {
    return 'unknown';
  }
}

/** Retry All: re-arms `FAILED`/`UNCERTAIN`-free entries and runs the queue. */
export function retryAllOutboxItems(): Promise<OutboxSyncSummary> {
  const store = useOfflineOutboxStore.getState();
  for (const item of store.items) {
    if (item.status === 'FAILED') {
      store.updateItem(item.id, { status: 'PENDING', errorCode: null });
    }
  }
  return runOutboxSync({ trigger: 'manual' });
}

/** Discards one entry and refreshes the affected queries so optimistic edits roll back. */
export function discardOutboxItem(itemId: string): void {
  const item = useOfflineOutboxStore.getState().items.find((entry) => entry.id === itemId);
  useOfflineOutboxStore.getState().removeItem(itemId);
  syncOutboxIndicators();
  if (item) {
    invalidateForOutboxItem(boundQueryClient, item);
  }
}

export function clearOutboxQueue(): void {
  useOfflineOutboxStore.getState().clear();
  syncOutboxIndicators();
}

// ---------------------------------------------------------------------------
// Lifecycle wiring
// ---------------------------------------------------------------------------

/**
 * Binds the engine to the app `QueryClient` and auto-replays on reconnect (NetInfo),
 * foreground (`AppState === 'active'`) and outbox hydration. Returns a cleanup function.
 */
export function startOfflineSyncEngine(queryClient: QueryClient): () => void {
  boundQueryClient = queryClient;

  const unsubscribeOutbox = useOfflineOutboxStore.subscribe((state, previous) => {
    if (state.items !== previous.items) {
      useSyncStore.getState().setPendingCount(state.items.length);
      useSyncStore.getState().setAttentionCount(selectOutboxAttentionItems(state).length);
    }
  });
  syncOutboxIndicators();

  const runIfHydrated = (trigger: OutboxSyncTrigger) => {
    if (useOfflineOutboxStore.getState().hasHydrated) {
      void runOutboxSync({ trigger });
    }
  };

  const unsubscribeHydration = useOfflineOutboxStore.persist.onFinishHydration(() => {
    syncOutboxIndicators();
    runIfHydrated('resume');
  });
  if (useOfflineOutboxStore.persist.hasHydrated()) {
    useOfflineOutboxStore.getState().markHydrated();
    runIfHydrated('resume');
  }

  let wasOnline = isNetworkOnline();
  const unsubscribeOnline = onlineManager.subscribe((online) => {
    if (online && !wasOnline) {
      runIfHydrated('reconnect');
    }
    wasOnline = online;
  });

  let unsubscribeNetInfo: (() => void) | null = null;
  if (process.env.EXPO_OS !== 'web' && typeof NetInfo.addEventListener === 'function') {
    unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      const online = state.isConnected === true && state.isInternetReachable !== false;
      if (online) {
        runIfHydrated('reconnect');
      }
    });
  }

  const appStateSubscription = AppState.addEventListener('change', (status: AppStateStatus) => {
    if (status === 'active') {
      runIfHydrated('foreground');
    }
  });

  return () => {
    unsubscribeOutbox();
    unsubscribeHydration();
    unsubscribeOnline();
    unsubscribeNetInfo?.();
    appStateSubscription.remove();
    if (resumeTimer !== null) {
      clearTimeout(resumeTimer);
      resumeTimer = null;
    }
    if (boundQueryClient === queryClient) {
      boundQueryClient = null;
    }
  };
}

/** Test helper: resets module-level engine state. */
export function __resetOfflineSyncEngineForTests(): void {
  activeRun = null;
  boundQueryClient = null;
  if (resumeTimer !== null) {
    clearTimeout(resumeTimer);
    resumeTimer = null;
  }
}

export function __bindQueryClientForTests(queryClient: QueryClient | null): void {
  boundQueryClient = queryClient;
}
