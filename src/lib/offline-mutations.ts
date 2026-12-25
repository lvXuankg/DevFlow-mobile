import { getOfflineCopy } from '@/i18n/offline-copy';
import { notificationApi } from '@/lib/notification-api';
import {
  discardOutboxItem,
  executeOrQueue,
  type OfflineAwareResult,
} from '@/lib/offline-sync-engine';
import { taskApi } from '@/lib/task-api';
import { useLocaleStore } from '@/stores/locale-store';
import { OutboxFullError, type OutboxItem } from '@/stores/offline-outbox-store';
import { useSyncStore } from '@/stores/sync-store';
import type {
  CreateTaskCommentRequest,
  TaskChecklistItemResponse,
  TaskCommentWithEtag,
  TaskWithEtag,
  UpdateChecklistItemRequest,
  UpdateTaskRequest,
} from '@/types/task';

/**
 * Offline-aware wrappers (M-019) for the whitelisted mutations. Each returns
 * `{status:'sent', data}` when the request reached the server, or `{status:'queued', item}`
 * when it was saved to the outbox. Callers must use `networkMode: 'always'` on the mutation so
 * TanStack Query does not pause the `mutationFn` while offline.
 */

const encode = encodeURIComponent;
const PREVIEW_MAX_LENGTH = 140;

function truncatePreview(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > PREVIEW_MAX_LENGTH ? `${trimmed.slice(0, PREVIEW_MAX_LENGTH - 1)}…` : trimmed;
}

/** Shows the "saved on device" toast; Undo discards the queued entry. */
export function notifyOutboxQueued(item: OutboxItem): void {
  const copy = getOfflineCopy(useLocaleStore.getState().locale);
  useSyncStore.getState().showUndoToast({
    message: copy.queuedToast,
    onUndo: () => {
      discardOutboxItem(item.id);
    },
  });
}

export function getOutboxFullMessage(): string {
  return getOfflineCopy(useLocaleStore.getState().locale).outboxFull;
}

export function isOutboxFullError(error: unknown): error is OutboxFullError {
  return error instanceof OutboxFullError;
}

export function offlineUpdateTask(
  taskId: string,
  request: UpdateTaskRequest,
  ifMatch: string,
  entityLabel?: string | null,
): Promise<OfflineAwareResult<TaskWithEtag>> {
  return executeOrQueue(
    {
      kind: 'task.update',
      entityKey: `task:${taskId}`,
      entityLabel: entityLabel ?? null,
      preview: request.title ? truncatePreview(request.title) : null,
      method: 'PUT',
      path: `/api/v1/tasks/${encode(taskId)}`,
      body: request,
      baseEtag: ifMatch,
    },
    () => taskApi.updateTask(taskId, request, ifMatch),
  );
}

export function offlineCreateTaskComment(
  taskId: string,
  request: CreateTaskCommentRequest,
  entityLabel?: string | null,
): Promise<OfflineAwareResult<TaskCommentWithEtag>> {
  return executeOrQueue(
    {
      kind: 'comment.create',
      entityKey: `task:${taskId}:comments`,
      entityLabel: entityLabel ?? null,
      preview: truncatePreview(request.content),
      method: 'POST',
      path: `/api/v1/tasks/${encode(taskId)}/comments`,
      body: request,
    },
    () => taskApi.createTaskComment(taskId, request),
  );
}

export function offlineUpdateTaskComment(
  taskId: string,
  commentId: string,
  content: string,
  ifMatch: string,
  entityLabel?: string | null,
): Promise<OfflineAwareResult<TaskCommentWithEtag>> {
  return executeOrQueue(
    {
      kind: 'comment.update',
      entityKey: `task:${taskId}:comments`,
      entityLabel: entityLabel ?? null,
      preview: truncatePreview(content),
      method: 'PATCH',
      path: `/api/v1/tasks/${encode(taskId)}/comments/${encode(commentId)}`,
      body: { content },
      baseEtag: ifMatch,
    },
    () => taskApi.updateTaskComment(taskId, commentId, { content }, ifMatch),
  );
}

export function offlineCreateChecklistItem(
  taskId: string,
  title: string,
  entityLabel?: string | null,
): Promise<OfflineAwareResult<TaskChecklistItemResponse>> {
  const cleaned = title.trim();
  return executeOrQueue(
    {
      kind: 'checklist.create',
      entityKey: `task:${taskId}:checklist`,
      entityLabel: entityLabel ?? null,
      preview: truncatePreview(cleaned),
      method: 'POST',
      path: `/api/v1/tasks/${encode(taskId)}/checklist-items`,
      body: { title: cleaned },
    },
    () => taskApi.createChecklistItem(taskId, { title: cleaned }),
  );
}

export function offlineUpdateChecklistItem(
  taskId: string,
  itemId: string,
  request: UpdateChecklistItemRequest,
  entityLabel?: string | null,
): Promise<OfflineAwareResult<TaskChecklistItemResponse>> {
  return executeOrQueue(
    {
      kind: 'checklist.update',
      entityKey: `task:${taskId}:checklist`,
      entityLabel: entityLabel ?? null,
      preview: request.title ? truncatePreview(request.title) : null,
      method: 'PATCH',
      path: `/api/v1/tasks/${encode(taskId)}/checklist-items/${encode(itemId)}`,
      body: request,
    },
    () => taskApi.updateChecklistItem(taskId, itemId, request),
  );
}

export function offlineMarkNotificationRead(
  notificationId: string,
): Promise<OfflineAwareResult<Awaited<ReturnType<typeof notificationApi.markNotificationRead>>>> {
  return executeOrQueue(
    {
      kind: 'notification.read',
      entityKey: 'notifications',
      method: 'PATCH',
      path: `/api/v1/notifications/${encode(notificationId)}/read`,
    },
    () => notificationApi.markNotificationRead(notificationId),
  );
}

export function offlineMarkAllNotificationsRead(): Promise<
  OfflineAwareResult<Awaited<ReturnType<typeof notificationApi.markAllNotificationsRead>>>
> {
  return executeOrQueue(
    {
      kind: 'notification.readAll',
      entityKey: 'notifications',
      method: 'POST',
      path: '/api/v1/notifications/read-all',
    },
    () => notificationApi.markAllNotificationsRead(),
  );
}
