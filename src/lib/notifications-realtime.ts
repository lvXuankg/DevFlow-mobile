import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';

import { queryKeys, type NotificationListFilters } from '@/lib/query-keys';
import type {
  NotificationPage,
  NotificationResponse,
  UnreadCountResponse,
} from '@/types/notifications';
import type { RealtimeNotificationMessage } from '@/types/realtime';

/** Every type that has its own section in the triage inbox. */
const TRIAGE_INVALIDATING_TYPES: ReadonlySet<string> = new Set([
  'ci.task_failed',
  'ci.failure_summarized',
  'risk.deadline_flagged',
  'git.pr_opened',
  'task.comment_mentioned',
]);

const MAX_SEEN_CACHE_SIZE = 200;

interface SeenNotificationBuffers {
  ids: Set<string>;
  eventIds: Set<string>;
}

const seenByQueryClient = new WeakMap<QueryClient, SeenNotificationBuffers>();

function getSeenBuffers(queryClient: QueryClient): SeenNotificationBuffers {
  let buffers = seenByQueryClient.get(queryClient);
  if (!buffers) {
    buffers = {
      ids: new Set<string>(),
      eventIds: new Set<string>(),
    };
    seenByQueryClient.set(queryClient, buffers);
  }
  return buffers;
}

function recordBounded(set: Set<string>, value: string): void {
  if (value.length === 0) {
    return;
  }
  if (set.has(value)) {
    return;
  }
  if (set.size >= MAX_SEEN_CACHE_SIZE) {
    const oldest = set.values().next().value;
    if (typeof oldest === 'string') {
      set.delete(oldest);
    }
  }
  set.add(value);
}

export function clearRealtimeNotificationSeenCache(queryClient?: QueryClient): void {
  if (queryClient) {
    seenByQueryClient.delete(queryClient);
  }
}

export function isTriageInvalidatingNotificationType(type: string): boolean {
  return TRIAGE_INVALIDATING_TYPES.has(type);
}

function isNotificationPage(value: unknown): value is NotificationPage {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  return Array.isArray((value as NotificationPage).content);
}

function isInfiniteNotificationData(
  value: unknown,
): value is InfiniteData<NotificationPage> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const candidate = value as InfiniteData<NotificationPage>;
  return Array.isArray(candidate.pages);
}

function normalizeIncomingNotification(
  incoming: RealtimeNotificationMessage,
): NotificationResponse {
  return {
    id: incoming.id,
    eventId: incoming.eventId,
    workspaceId: incoming.workspaceId ?? null,
    type: incoming.type,
    title: incoming.title,
    content: incoming.content,
    referenceId: incoming.referenceId ?? null,
    isRead: Boolean(incoming.isRead),
    createdAt: incoming.createdAt,
    readAt: incoming.readAt ?? null,
  };
}

function extractListFilters(queryKey: QueryKey): NotificationListFilters {
  const maybeFilters = queryKey[2];
  if (typeof maybeFilters === 'object' && maybeFilters !== null && !Array.isArray(maybeFilters)) {
    return maybeFilters as NotificationListFilters;
  }
  return {};
}

function matchesItem(
  item: NotificationResponse,
  id: string,
  eventId: string,
): boolean {
  if (item.id === id) {
    return true;
  }
  if (eventId.length > 0 && item.eventId === eventId) {
    return true;
  }
  return false;
}

function pageContainsNotification(
  page: NotificationPage,
  id: string,
  eventId: string,
): boolean {
  return page.content.some((item) => matchesItem(item, id, eventId));
}

function cacheEntryContainsNotification(
  data: unknown,
  id: string,
  eventId: string,
): boolean {
  if (isInfiniteNotificationData(data)) {
    return data.pages.some(
      (page) => isNotificationPage(page) && pageContainsNotification(page, id, eventId),
    );
  }
  if (isNotificationPage(data)) {
    return pageContainsNotification(data, id, eventId);
  }
  return false;
}

function findNotificationInCache(
  queryClient: QueryClient,
  notificationId: string,
): NotificationResponse | undefined {
  const entries = queryClient.getQueriesData({
    queryKey: ['notifications', 'list'],
  });
  for (const [, data] of entries) {
    if (isInfiniteNotificationData(data)) {
      for (const page of data.pages) {
        if (!isNotificationPage(page)) {
          continue;
        }
        const match = page.content.find((item) => item.id === notificationId);
        if (match) {
          return match;
        }
      }
    } else if (isNotificationPage(data)) {
      const match = data.content.find((item) => item.id === notificationId);
      if (match) {
        return match;
      }
    }
  }
  return undefined;
}

function matchesListFilters(
  filters: NotificationListFilters,
  notification: NotificationResponse,
): boolean {
  if (filters.unreadOnly && notification.isRead) {
    return false;
  }
  if (filters.workspaceId && notification.workspaceId !== filters.workspaceId) {
    return false;
  }
  return true;
}

export interface NotificationCacheSnapshot {
  lists: (readonly [QueryKey, unknown])[];
  unreadCount: UnreadCountResponse | undefined;
}

export function snapshotNotificationCache(
  queryClient: QueryClient,
): NotificationCacheSnapshot {
  const lists = queryClient
    .getQueriesData({ queryKey: ['notifications', 'list'] })
    .map(([key, data]) => [key, data] as const);

  const unreadCount = queryClient.getQueryData<UnreadCountResponse>(
    queryKeys.notifications.unreadCount(),
  );

  return { lists, unreadCount };
}

export interface ApplyRealtimeNotificationResult {
  deduplicated: boolean;
  insertedLists: number;
  incrementedUnread: boolean;
  invalidatedTriage: boolean;
}

/**
 * Idempotently merges a STOMP `/user/queue/notifications` message into all cached
 * notification lists (`NotificationPage` and `InfiniteData<NotificationPage>`),
 * updates unread count without double-counting, and invalidates triage for types shown there.
 */
export function applyRealtimeNotificationToCache(
  queryClient: QueryClient,
  incoming: RealtimeNotificationMessage,
): ApplyRealtimeNotificationResult {
  const normalized = normalizeIncomingNotification(incoming);
  const id = normalized.id;
  const eventId = normalized.eventId;

  const listEntries = queryClient.getQueriesData({
    queryKey: ['notifications', 'list'],
  });

  const seenBuffers = getSeenBuffers(queryClient);
  const alreadyInLists = listEntries.some(([, data]) =>
    cacheEntryContainsNotification(data, id, eventId),
  );
  const alreadyInSeen =
    (id.length > 0 && seenBuffers.ids.has(id)) ||
    (eventId.length > 0 && seenBuffers.eventIds.has(eventId));
  const alreadySeen = alreadyInLists || alreadyInSeen;

  recordBounded(seenBuffers.ids, id);
  recordBounded(seenBuffers.eventIds, eventId);

  let insertedLists = 0;

  if (!alreadySeen) {
    for (const [queryKey, data] of listEntries) {
      const filters = extractListFilters(queryKey);
      if (!matchesListFilters(filters, normalized)) {
        continue;
      }

      if (isInfiniteNotificationData(data)) {
        if (data.pages.length === 0 || !isNotificationPage(data.pages[0])) {
          continue;
        }
        const firstPage = data.pages[0];
        const nextFirstPage: NotificationPage = {
          ...firstPage,
          content: [normalized, ...firstPage.content],
        };
        queryClient.setQueryData<InfiniteData<NotificationPage>>(queryKey, {
          ...data,
          pages: [nextFirstPage, ...data.pages.slice(1)],
        });
        insertedLists += 1;
      } else if (isNotificationPage(data)) {
        queryClient.setQueryData<NotificationPage>(queryKey, {
          ...data,
          content: [normalized, ...data.content],
        });
        insertedLists += 1;
      }
    }
  }

  let incrementedUnread = false;
  if (!alreadySeen && !normalized.isRead) {
    const unreadKey = queryKeys.notifications.unreadCount();
    const currentUnread = queryClient.getQueryData<UnreadCountResponse>(unreadKey);
    if (typeof currentUnread?.count === 'number') {
      queryClient.setQueryData<UnreadCountResponse>(unreadKey, {
        count: Math.max(0, currentUnread.count) + 1,
      });
      incrementedUnread = true;
    } else {
      void queryClient.invalidateQueries({ queryKey: unreadKey });
    }
  }

  const invalidatedTriage = isTriageInvalidatingNotificationType(normalized.type);
  if (invalidatedTriage) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.triage.all });
  }

  return {
    deduplicated: alreadySeen,
    insertedLists,
    incrementedUnread,
    invalidatedTriage,
  };
}

function mapCachedNotificationItems(
  queryClient: QueryClient,
  transform: (item: NotificationResponse) => NotificationResponse,
): void {
  const listEntries = queryClient.getQueriesData({
    queryKey: ['notifications', 'list'],
  });

  for (const [queryKey, data] of listEntries) {
    if (isInfiniteNotificationData(data)) {
      queryClient.setQueryData<InfiniteData<NotificationPage>>(queryKey, {
        ...data,
        pages: data.pages.map((page) =>
          isNotificationPage(page)
            ? { ...page, content: page.content.map(transform) }
            : page,
        ),
      });
    } else if (isNotificationPage(data)) {
      queryClient.setQueryData<NotificationPage>(queryKey, {
        ...data,
        content: data.content.map(transform),
      });
    }
  }
}

export function patchNotificationReadInCache(
  queryClient: QueryClient,
  notificationId: string,
  readAt: string = new Date().toISOString(),
): NotificationCacheSnapshot {
  const snapshot = snapshotNotificationCache(queryClient);
  const existing = findNotificationInCache(queryClient, notificationId);
  const wasUnread = Boolean(existing && !existing.isRead);

  mapCachedNotificationItems(queryClient, (item) =>
    item.id === notificationId && !item.isRead
      ? { ...item, isRead: true, readAt: item.readAt ?? readAt }
      : item,
  );

  if (wasUnread) {
    const unreadKey = queryKeys.notifications.unreadCount();
    queryClient.setQueryData<UnreadCountResponse>(unreadKey, (prev) => {
      if (typeof prev?.count !== 'number') {
        return prev;
      }
      return { count: Math.max(0, prev.count - 1) };
    });
  }

  return snapshot;
}

export function patchAllReadInCache(
  queryClient: QueryClient,
  readAt: string = new Date().toISOString(),
): NotificationCacheSnapshot {
  const snapshot = snapshotNotificationCache(queryClient);

  mapCachedNotificationItems(queryClient, (item) =>
    item.isRead ? item : { ...item, isRead: true, readAt: item.readAt ?? readAt },
  );

  const unreadKey = queryKeys.notifications.unreadCount();
  const currentUnread = queryClient.getQueryData<UnreadCountResponse>(unreadKey);
  if (typeof currentUnread?.count === 'number') {
    queryClient.setQueryData<UnreadCountResponse>(unreadKey, { count: 0 });
  }

  return snapshot;
}

export function removeNotificationFromCache(
  queryClient: QueryClient,
  notificationId: string,
): NotificationCacheSnapshot {
  const snapshot = snapshotNotificationCache(queryClient);
  const existing = findNotificationInCache(queryClient, notificationId);
  const wasUnread = Boolean(existing && !existing.isRead);

  const listEntries = queryClient.getQueriesData({
    queryKey: ['notifications', 'list'],
  });

  for (const [queryKey, data] of listEntries) {
    if (isInfiniteNotificationData(data)) {
      queryClient.setQueryData<InfiniteData<NotificationPage>>(queryKey, {
        ...data,
        pages: data.pages.map((page) =>
          isNotificationPage(page)
            ? {
                ...page,
                content: page.content.filter((item) => item.id !== notificationId),
              }
            : page,
        ),
      });
    } else if (isNotificationPage(data)) {
      queryClient.setQueryData<NotificationPage>(queryKey, {
        ...data,
        content: data.content.filter((item) => item.id !== notificationId),
      });
    }
  }

  if (wasUnread) {
    const unreadKey = queryKeys.notifications.unreadCount();
    queryClient.setQueryData<UnreadCountResponse>(unreadKey, (prev) => {
      if (typeof prev?.count !== 'number') {
        return prev;
      }
      return { count: Math.max(0, prev.count - 1) };
    });
  }

  return snapshot;
}

export function restoreNotificationInCache(
  queryClient: QueryClient,
  snapshot: NotificationCacheSnapshot,
): void {
  for (const [queryKey, data] of snapshot.lists) {
    queryClient.setQueryData(queryKey, data);
  }
  queryClient.setQueryData(
    queryKeys.notifications.unreadCount(),
    snapshot.unreadCount,
  );
}
