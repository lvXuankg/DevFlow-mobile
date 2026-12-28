import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import type { Query, QueryKey } from '@tanstack/react-query';
import type {
  PersistedClient,
  Persister,
  PersistQueryClientOptions,
} from '@tanstack/react-query-persist-client';

import { persistentStorage } from '@/lib/persistent-storage';
import { ApiError } from '@/lib/problem-detail';

/** AsyncStorage key holding the dehydrated, allowlisted TanStack Query read cache. */
export const OFFLINE_QUERY_CACHE_STORAGE_KEY = 'devflow-query-cache-v1';

/** Persisted read cache TTL (M-019 requires at most 24h). */
export const OFFLINE_QUERY_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Bumping this invalidates every previously persisted cache on upgrade. */
export const OFFLINE_QUERY_CACHE_BUSTER = 'm019-v1';

/**
 * Root segments that must never reach disk: auth/session payloads, PAT/webhook secrets
 * (`gitci`, `account`), Global Search and AI chat content.
 */
const DENIED_ROOTS = new Set(['auth', 'search', 'ai', 'gitci', 'account', 'security']);

/**
 * Returns `true` when a query key belongs to the offline read allowlist:
 * boards list/detail/columns/column-tasks, task detail and "My tasks".
 */
export function isPersistableQueryKey(queryKey: QueryKey): boolean {
  if (!Array.isArray(queryKey) || queryKey.length < 2) {
    return false;
  }
  const [root, second, third] = queryKey as readonly unknown[];
  if (typeof root !== 'string' || DENIED_ROOTS.has(root)) {
    return false;
  }

  if (root === 'boards') {
    if (second === 'workspace' || second === 'detail') {
      return true;
    }
    return third === 'columns' || third === 'column-tasks';
  }

  if (root === 'tasks') {
    return second === 'detail' || second === 'my-tasks' || second === 'me';
  }

  return false;
}

/** Network loss, timeout, rate limit or server fault: the data loaded earlier is still valid. */
export function isTransientError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500)
  );
}

/**
 * TanStack Query marks a query `error` when a refetch fails but keeps the data loaded earlier.
 * That data must survive losing the server. A refusal (401/403/404) still drops it.
 */
export function hasUsableData({ state }: Query): boolean {
  return (
    state.data !== undefined &&
    (state.status === 'success' || (state.status === 'error' && isTransientError(state.error)))
  );
}

/** Dehydrate filter: allowlisted key AND usable data. */
export function shouldPersistQuery(query: Query): boolean {
  return hasUsableData(query) && isPersistableQueryKey(query.queryKey);
}

/** Stores kept data as a plain success, so a restart does not restore a stale error with it. */
export function withoutRefetchErrors(client: PersistedClient): PersistedClient {
  return {
    ...client,
    clientState: {
      ...client.clientState,
      queries: client.clientState.queries.map((query) =>
        query.state.status === 'error'
          ? {
              ...query,
              state: {
                ...query.state,
                status: 'success' as const,
                error: null,
                fetchFailureCount: 0,
                fetchFailureReason: null,
              },
            }
          : query,
      ),
    },
  };
}

const storagePersister = createAsyncStoragePersister({
  storage: persistentStorage,
  key: OFFLINE_QUERY_CACHE_STORAGE_KEY,
  throttleTime: 1_000,
});

export const offlineQueryPersister: Persister = {
  ...storagePersister,
  persistClient: (client) => storagePersister.persistClient(withoutRefetchErrors(client)),
};

export const offlinePersistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: offlineQueryPersister,
  maxAge: OFFLINE_QUERY_CACHE_MAX_AGE_MS,
  buster: OFFLINE_QUERY_CACHE_BUSTER,
  dehydrateOptions: {
    shouldDehydrateQuery: shouldPersistQuery,
    shouldDehydrateMutation: () => false,
  },
};

/** Removes the persisted read cache from disk (sign-out, account switch, GDPR wipe). */
export async function clearPersistedQueryCache(): Promise<void> {
  try {
    await offlineQueryPersister.removeClient();
  } catch {
    // Fall through to a direct key removal below.
  }
  try {
    await persistentStorage.removeItem(OFFLINE_QUERY_CACHE_STORAGE_KEY);
  } catch {
    // Storage may be unavailable (e.g. SSR web export); nothing left to clear.
  }
}
