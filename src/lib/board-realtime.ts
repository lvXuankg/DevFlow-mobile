import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/lib/query-keys';
import { stompClient } from '@/lib/stomp-client';
import type { BoardPresenceResponse } from '@/types/board';
import type { BoardMutationMessage, BoardPresenceMessage } from '@/types/realtime';

const MAX_SEEN_EVENT_IDS = 300;
const seenEventsByQueryClient = new WeakMap<QueryClient, Set<string>>();

function getSeenEventIds(queryClient: QueryClient): Set<string> {
  let seen = seenEventsByQueryClient.get(queryClient);
  if (!seen) {
    seen = new Set<string>();
    seenEventsByQueryClient.set(queryClient, seen);
  }
  return seen;
}

function recordSeenEventId(seen: Set<string>, eventId: string): void {
  if (eventId.length === 0 || seen.has(eventId)) {
    return;
  }
  if (seen.size >= MAX_SEEN_EVENT_IDS) {
    const oldest = seen.values().next().value;
    if (typeof oldest === 'string') {
      seen.delete(oldest);
    }
  }
  seen.add(eventId);
}

export function clearBoardRealtimeSeenCache(queryClient?: QueryClient): void {
  if (queryClient) {
    seenEventsByQueryClient.delete(queryClient);
  }
}

export interface BoardRealtimeCallbacks {
  activeTaskId?: string | null;
  onBoardDeleted?: (boardId: string, event: BoardMutationMessage) => void;
  onActiveTaskMutated?: (taskId: string, event: BoardMutationMessage) => void;
  onTasksRemovedOrArchived?: (taskIds: readonly string[], event: BoardMutationMessage) => void;
  onPresenceUpdated?: (presence: BoardPresenceResponse) => void;
}

export interface ApplyBoardMutationResult {
  deduplicated: boolean;
  invalidatedTargets: string[];
}

function invalidateKey(
  queryClient: QueryClient,
  key: readonly unknown[],
  label: string,
  targets: Set<string>,
): void {
  targets.add(label);
  void queryClient.invalidateQueries({ queryKey: key });
}

/**
 * Idempotently routes a STOMP `/topic/boards/{boardId}` mutation event into
 * targeted TanStack Query invalidations and optional UI callbacks (dirty-draft
 * protection on active Task Detail, bulk selection pruning, board deletion).
 */
export function applyBoardMutationToCache(
  queryClient: QueryClient,
  event: BoardMutationMessage,
  callbacks: BoardRealtimeCallbacks = {},
): ApplyBoardMutationResult {
  if (!event || typeof event.boardId !== 'string' || event.boardId.length === 0) {
    return { deduplicated: false, invalidatedTargets: [] };
  }

  const seen = getSeenEventIds(queryClient);
  if (event.eventId && seen.has(event.eventId)) {
    return { deduplicated: true, invalidatedTargets: [] };
  }
  recordSeenEventId(seen, event.eventId ?? '');

  const { boardId, type, data } = event;
  const targets = new Set<string>();
  const refreshTargets = new Set(data?.refresh ?? []);
  const changedFields = new Set(data?.changedFields ?? []);
  const taskId = data?.taskId ?? null;

  if (type === 'BOARD_DELETED') {
    invalidateKey(queryClient, queryKeys.boards.all, 'boards', targets);
    callbacks.onBoardDeleted?.(boardId, event);
    return { deduplicated: false, invalidatedTargets: [...targets] };
  }

  if (type === 'BOARD_UPDATED' || refreshTargets.has('BOARD')) {
    invalidateKey(queryClient, queryKeys.boards.detail(boardId), 'board-detail', targets);
    invalidateKey(queryClient, queryKeys.boards.all, 'boards', targets);
  }

  if (
    type === 'COLUMN_CREATED' ||
    type === 'COLUMN_UPDATED' ||
    type === 'COLUMN_DELETED' ||
    type === 'COLUMN_REORDERED' ||
    refreshTargets.has('COLUMNS')
  ) {
    invalidateKey(queryClient, queryKeys.boards.columns(boardId), 'columns', targets);
    invalidateKey(queryClient, queryKeys.boards.detail(boardId), 'board-detail', targets);
    invalidateKey(queryClient, queryKeys.boards.scheduleRoot(boardId), 'schedule', targets);
    invalidateKey(queryClient, queryKeys.boards.progressRoot(boardId), 'progress', targets);
  }

  if (type === 'LABEL_CATALOG_CHANGED' || refreshTargets.has('LABEL_CATALOG')) {
    invalidateKey(queryClient, queryKeys.boards.labels(boardId), 'labels', targets);
    invalidateKey(
      queryClient,
      queryKeys.boards.columnTasksRoot(boardId),
      'column-tasks',
      targets,
    );
  }

  if (
    type === 'CARD_CREATED' ||
    type === 'CARD_UPDATED' ||
    type === 'CARD_DELETED' ||
    type === 'CARD_ARCHIVED' ||
    type === 'CARD_RESTORED' ||
    type === 'CARD_MOVED' ||
    type === 'CARD_REORDERED' ||
    type === 'CARD_LABELS_CHANGED' ||
    type === 'CARD_LINKS_CHANGED' ||
    type === 'CARD_CHECKLIST_CHANGED' ||
    type === 'CARD_ATTACHMENTS_CHANGED' ||
    type === 'BOARD_BULK_MUTATED' ||
    refreshTargets.has('TASK_LISTS')
  ) {
    const isCommentOnlyUpdate =
      type === 'CARD_UPDATED' &&
      !refreshTargets.has('TASK_LISTS') &&
      (changedFields.has('comments') || changedFields.has('commentReactions')) &&
      changedFields.size > 0 &&
      [...changedFields].every((f) => f === 'comments' || f === 'commentReactions');

    if (!isCommentOnlyUpdate) {
      invalidateKey(
        queryClient,
        queryKeys.boards.columnTasksRoot(boardId),
        'column-tasks',
        targets,
      );
      invalidateKey(queryClient, queryKeys.boards.scheduleRoot(boardId), 'schedule', targets);
      invalidateKey(queryClient, queryKeys.boards.progressRoot(boardId), 'progress', targets);
      invalidateKey(queryClient, queryKeys.boards.activityRoot(boardId), 'activity', targets);
    }
  }

  if (
    type === 'CARD_ARCHIVED' ||
    type === 'CARD_RESTORED' ||
    type === 'BOARD_BULK_MUTATED' ||
    refreshTargets.has('ARCHIVE_DRAWER')
  ) {
    invalidateKey(queryClient, queryKeys.boards.archived(boardId), 'archived', targets);
  }

  if (type === 'SPRINT_UPDATED' || refreshTargets.has('SPRINTS')) {
    invalidateKey(queryClient, queryKeys.sprints.byBoard(boardId), 'sprints', targets);
  }

  if (type === 'BACKLOG_UPDATED' || refreshTargets.has('BACKLOG')) {
    invalidateKey(queryClient, queryKeys.sprints.backlog(boardId), 'backlog', targets);
  }

  // Targeted Task Detail invalidations
  if (taskId) {
    const isActiveTask =
      callbacks.activeTaskId !== undefined &&
      callbacks.activeTaskId !== null &&
      callbacks.activeTaskId === taskId;

    if (isActiveTask) {
      callbacks.onActiveTaskMutated?.(taskId, event);
    }

    if (type === 'CARD_CHECKLIST_CHANGED') {
      invalidateKey(queryClient, queryKeys.tasks.checklist(taskId), 'task-checklist', targets);
      invalidateKey(queryClient, queryKeys.tasks.detail(taskId), 'task-detail', targets);
    } else if (type === 'CARD_LINKS_CHANGED') {
      invalidateKey(queryClient, queryKeys.tasks.links(taskId), 'task-links', targets);
      invalidateKey(queryClient, queryKeys.tasks.detail(taskId), 'task-detail', targets);
    } else if (type === 'CARD_ATTACHMENTS_CHANGED') {
      invalidateKey(
        queryClient,
        queryKeys.tasks.attachments(taskId),
        'task-attachments',
        targets,
      );
      invalidateKey(queryClient, queryKeys.tasks.detail(taskId), 'task-detail', targets);
    } else if (
      type === 'CARD_UPDATED' &&
      (changedFields.has('comments') || changedFields.has('commentReactions'))
    ) {
      invalidateKey(queryClient, queryKeys.tasks.comments(taskId), 'task-comments', targets);
      invalidateKey(queryClient, queryKeys.tasks.activity(taskId), 'task-activity', targets);
    } else if (
      type === 'CARD_UPDATED' ||
      type === 'CARD_MOVED' ||
      type === 'CARD_LABELS_CHANGED' ||
      type === 'CARD_ARCHIVED' ||
      type === 'CARD_RESTORED' ||
      refreshTargets.has('TASK_DETAIL')
    ) {
      // Do not overwrite an active dirty task form — callers inspect `onActiveTaskMutated`.
      if (!isActiveTask || !callbacks.onActiveTaskMutated) {
        invalidateKey(queryClient, queryKeys.tasks.detail(taskId), 'task-detail', targets);
      }
      invalidateKey(queryClient, queryKeys.tasks.customFields(taskId), 'task-custom-fields', targets);
      invalidateKey(queryClient, queryKeys.tasks.activity(taskId), 'task-activity', targets);
    }

    if (type === 'CARD_DELETED' || type === 'CARD_ARCHIVED') {
      callbacks.onTasksRemovedOrArchived?.([taskId], event);
    }
  } else if (type === 'BOARD_BULK_MUTATED') {
    callbacks.onTasksRemovedOrArchived?.([], event);
  }

  return { deduplicated: false, invalidatedTargets: [...targets] };
}

/**
 * Updates the cached board presence snapshot from `/topic/boards/{boardId}/presence`.
 */
export function applyBoardPresenceToCache(
  queryClient: QueryClient,
  presence: BoardPresenceMessage,
): void {
  if (!presence || typeof presence.boardId !== 'string' || presence.boardId.length === 0) {
    return;
  }
  const normalized: BoardPresenceResponse = {
    boardId: presence.boardId,
    activeUserIds: Array.isArray(presence.activeUserIds) ? [...presence.activeUserIds] : [],
    memberCount:
      typeof presence.memberCount === 'number' && Number.isFinite(presence.memberCount)
        ? Math.max(0, Math.trunc(presence.memberCount))
        : 0,
    updatedAt: presence.updatedAt ?? new Date().toISOString(),
  };
  queryClient.setQueryData<BoardPresenceResponse>(
    queryKeys.boards.presence(presence.boardId),
    normalized,
  );
}

/**
 * Subscribes to both `/topic/boards/{boardId}` and `/topic/boards/{boardId}/presence`,
 * returning a single idempotent cleanup function for unmount / board switch.
 */
export function subscribeToBoardRealtime(
  queryClient: QueryClient,
  boardId: string,
  callbacks: BoardRealtimeCallbacks = {},
): () => void {
  if (!boardId || boardId.trim().length === 0) {
    return () => {};
  }

  const unsubBoard = stompClient.subscribeBoard(boardId, (event) => {
    applyBoardMutationToCache(queryClient, event, callbacks);
  });

  const unsubPresence = stompClient.subscribeBoardPresence(boardId, (presence) => {
    applyBoardPresenceToCache(queryClient, presence);
    callbacks.onPresenceUpdated?.(presence);
  });

  let disposed = false;
  return () => {
    if (disposed) {
      return;
    }
    disposed = true;
    unsubBoard();
    unsubPresence();
  };
}
