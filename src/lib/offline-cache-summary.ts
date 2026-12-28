import type { QueryClient } from '@tanstack/react-query';

import { isPersistableQueryKey, shouldPersistQuery } from '@/lib/offline-cache';

export interface OfflineCacheEntry {
  id: string;
  kind: 'board' | 'myTasks';
  title: string | null;
  taskCount: number;
  columnCount: number;
  updatedAt: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Counts list items in a cached payload (`T[]`, `{content}`, `{items}`, `{tasks}`, infinite `{pages}`). */
export function countCachedItems(data: unknown): number {
  if (Array.isArray(data)) {
    return data.length;
  }
  if (!isRecord(data)) {
    return 0;
  }
  if (Array.isArray(data.pages)) {
    return data.pages.reduce<number>((total, page) => total + countCachedItems(page), 0);
  }
  for (const field of ['content', 'items', 'tasks', 'columns'] as const) {
    const value = data[field];
    if (Array.isArray(value)) {
      return value.length;
    }
  }
  return 0;
}

function readName(data: unknown): string | null {
  if (!isRecord(data)) {
    return null;
  }
  const name = data.name ?? data.title;
  return typeof name === 'string' && name.trim() ? name : null;
}

/**
 * Summarises the allowlisted (persistable) queries currently in the cache for SCR-34.
 * Board entries group detail + columns + column-tasks by board id; My Tasks is one entry.
 */
export function summarizeOfflineCache(client: QueryClient): OfflineCacheEntry[] {
  const boards = new Map<string, OfflineCacheEntry>();
  const myTasksHolder: { entry: OfflineCacheEntry | null } = { entry: null };

  for (const query of client.getQueryCache().getAll()) {
    const key = query.queryKey;
    if (!shouldPersistQuery(query)) {
      continue;
    }
    const [root, second, third] = key;
    const updatedAt = query.state.dataUpdatedAt;

    if (root === 'tasks' && (second === 'my-tasks' || second === 'me')) {
      const count = countCachedItems(query.state.data);
      const previous = myTasksHolder.entry;
      myTasksHolder.entry = {
        id: 'my-tasks',
        kind: 'myTasks',
        title: null,
        taskCount: Math.max(previous?.taskCount ?? 0, count),
        columnCount: 0,
        updatedAt: Math.max(previous?.updatedAt ?? 0, updatedAt),
      };
      continue;
    }

    if (root !== 'boards') {
      continue;
    }

    let boardId: string | null = null;
    if (second === 'detail' && typeof third === 'string') {
      boardId = third;
    } else if (typeof second === 'string' && (third === 'columns' || third === 'column-tasks')) {
      boardId = second;
    }
    if (!boardId) {
      continue;
    }

    const entry =
      boards.get(boardId) ??
      ({
        id: boardId,
        kind: 'board',
        title: null,
        taskCount: 0,
        columnCount: 0,
        updatedAt: 0,
      } satisfies OfflineCacheEntry);

    if (second === 'detail') {
      entry.title = readName(query.state.data) ?? entry.title;
    } else if (third === 'columns') {
      entry.columnCount = countCachedItems(query.state.data);
    } else {
      entry.taskCount += countCachedItems(query.state.data);
    }
    entry.updatedAt = Math.max(entry.updatedAt, updatedAt);
    boards.set(boardId, entry);
  }

  const result = [...boards.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  if (myTasksHolder.entry) {
    result.push(myTasksHolder.entry);
  }
  return result;
}

/** Removes the allowlisted queries from memory (the persisted blob is cleared separately). */
export function removePersistableQueries(client: QueryClient): void {
  client.removeQueries({ predicate: (query) => isPersistableQueryKey(query.queryKey) });
}
