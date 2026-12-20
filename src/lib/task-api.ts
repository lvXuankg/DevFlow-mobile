import { apiClient } from '@/lib/api-client';
import {
  confirmTaskAttachment,
  presignTaskAttachment,
  uploadTaskAttachment,
  uploadToPresignedUrl,
  validateAttachmentCandidate,
} from '@/lib/file-upload';
import type {
  TaskAttachmentDownloadResponse,
  TaskAttachmentListResponse,
} from '@/types/attachment';
import type { BoardActivityPageResponse } from '@/types/board';
import {
  COMMENT_REACTION_EMOJIS,
  type CommentReactionEmoji,
  type CommentReactionsResponse,
  type CreateChecklistItemRequest,
  type CreateTaskCommentRequest,
  type CreateTaskFromTemplateRequest,
  type CreateTaskLinkRequest,
  type CreateTaskRequest,
  type MoveTaskRequest,
  type PatchTaskEstimationRequest,
  type PatchTaskScheduleRequest,
  type TaskAttachmentDisposition,
  type TaskChecklistItemResponse,
  type TaskCommentPageResponse,
  type TaskCommentResponse,
  type TaskCommentWithEtag,
  type TaskCustomFieldsResponse,
  type TaskLinkResponse,
  type TaskLinksResponse,
  type TaskMoveResponse,
  type TaskResponse,
  type TaskWatchersResponse,
  type TaskWithEtag,
  type UpdateChecklistItemRequest,
  type UpdateTaskCommentRequest,
  type UpdateTaskCustomFieldValuesRequest,
  type UpdateTaskRequest,
  type WorkspaceMemberPageResponse,
  type WorkspaceTaskSearchPageResponse,
} from '@/types/task';

const MAX_PAGE = 10_000;
const ALLOWED_REACTION_SET: ReadonlySet<string> = new Set<string>(COMMENT_REACTION_EMOJIS);

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function buildQuery(
  entries: readonly (readonly [string, string | number | boolean | null | undefined])[],
): string {
  const parts: string[] = [];
  for (const [key, value] of entries) {
    if (value === undefined || value === null) {
      continue;
    }
    const serialized = String(value);
    if (serialized.length === 0) {
      continue;
    }
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(serialized)}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

/** Formats a strong quoted ETag matching backend `TaskController.taskEtag`. */
export function formatTaskEtag(taskId: string, version: number): string {
  return `"task-${taskId}-v${Math.max(0, Math.trunc(version))}"`;
}

/** Formats a strong quoted ETag matching backend `TaskController.commentEtag`. */
export function formatCommentEtag(commentId: string, version: number): string {
  return `"comment-${commentId}-v${Math.max(0, Math.trunc(version))}"`;
}

/** Ensures an `If-Match` value is a strong quoted ETag (never weak `W/`). */
export function ensureStrongIfMatch(etag: string): string {
  const trimmed = etag.trim();
  if (trimmed.length === 0) {
    throw new Error('If-Match ETag must not be empty.');
  }
  if (trimmed.startsWith('W/') || trimmed.startsWith('w/')) {
    throw new Error('Weak ETags are not accepted for If-Match mutations.');
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed;
  }
  return `"${trimmed.replace(/"/g, '')}"`;
}

export function isValidCommentReactionEmoji(value: string): value is CommentReactionEmoji {
  return ALLOWED_REACTION_SET.has(value);
}

// ---------------------------------------------------------------------------
// Task CRUD, ETag optimistic locking, move, archive & search
// ---------------------------------------------------------------------------

export async function getTaskWithEtag(
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskWithEtag> {
  const response = await apiClient.getWithMeta<TaskResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}`,
    signal,
  );
  return {
    data: response.data,
    etag: response.etag ?? formatTaskEtag(response.data.id, response.data.version),
  };
}

export function createTask(
  columnId: string,
  request: CreateTaskRequest,
  signal?: AbortSignal,
): Promise<TaskResponse> {
  return apiClient.post<TaskResponse>(
    `/api/v1/columns/${encodeURIComponent(columnId)}/tasks`,
    request,
    signal,
  );
}

export function createTaskFromTemplate(
  columnId: string,
  request: CreateTaskFromTemplateRequest,
  signal?: AbortSignal,
): Promise<TaskResponse> {
  return apiClient.post<TaskResponse>(
    `/api/v1/columns/${encodeURIComponent(columnId)}/tasks/from-template`,
    request,
    signal,
  );
}

/**
 * Replaces editable task metadata via `PUT /api/v1/tasks/{taskId}` with required `If-Match`.
 * Omitted `startDate`/`issueType`/`storyPoints` preserve existing values on the server.
 */
export async function updateTask(
  taskId: string,
  request: UpdateTaskRequest,
  ifMatch: string,
  signal?: AbortSignal,
): Promise<TaskWithEtag> {
  const response = await apiClient.putWithMeta<TaskResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}`,
    request,
    { ifMatch: ensureStrongIfMatch(ifMatch), signal },
  );
  return {
    data: response.data,
    etag: response.etag ?? formatTaskEtag(response.data.id, response.data.version),
  };
}

/**
 * Updates only estimation fields (`issueType`, `storyPoints`) via `PATCH /api/v1/tasks/{taskId}`
 * with required `If-Match`.
 */
export async function patchTaskEstimation(
  taskId: string,
  request: PatchTaskEstimationRequest,
  ifMatch: string,
  signal?: AbortSignal,
): Promise<TaskWithEtag> {
  const response = await apiClient.patchWithMeta<TaskResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}`,
    request,
    { ifMatch: ensureStrongIfMatch(ifMatch), signal },
  );
  return {
    data: response.data,
    etag: response.etag ?? formatTaskEtag(response.data.id, response.data.version),
  };
}

/**
 * Updates task schedule dates (`startDate`, `dueDate`) via `PATCH /api/v1/tasks/{taskId}/schedule`
 * with required `If-Match`. Explicit `null` clears the field.
 */
export async function patchTaskSchedule(
  taskId: string,
  request: PatchTaskScheduleRequest,
  ifMatch: string,
  signal?: AbortSignal,
): Promise<TaskWithEtag> {
  const payload: PatchTaskScheduleRequest = {};
  if ('startDate' in request) {
    payload.startDate = request.startDate;
  }
  if ('dueDate' in request) {
    payload.dueDate = request.dueDate;
  }
  const response = await apiClient.patchWithMeta<TaskResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/schedule`,
    payload,
    { ifMatch: ensureStrongIfMatch(ifMatch), signal },
  );
  return {
    data: response.data,
    etag: response.etag ?? formatTaskEtag(response.data.id, response.data.version),
  };
}

export function moveTask(
  taskId: string,
  request: MoveTaskRequest,
  signal?: AbortSignal,
): Promise<TaskMoveResponse> {
  return apiClient.patch<TaskMoveResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/move`,
    {
      columnId: request.columnId,
      position: Math.max(0, Math.trunc(request.position)),
    },
    signal,
  );
}

export async function archiveTask(
  taskId: string,
  ifMatch: string,
  signal?: AbortSignal,
): Promise<TaskWithEtag> {
  const response = await apiClient.putWithMeta<TaskResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/archive`,
    undefined,
    { ifMatch: ensureStrongIfMatch(ifMatch), signal },
  );
  return {
    data: response.data,
    etag: response.etag ?? formatTaskEtag(response.data.id, response.data.version),
  };
}

export async function restoreTask(
  taskId: string,
  ifMatch: string,
  signal?: AbortSignal,
): Promise<TaskWithEtag> {
  const response = await apiClient.deleteWithMeta<TaskResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/archive`,
    { ifMatch: ensureStrongIfMatch(ifMatch), signal },
  );
  return {
    data: response.data,
    etag: response.etag ?? formatTaskEtag(response.data.id, response.data.version),
  };
}

export function deleteTask(taskId: string, signal?: AbortSignal): Promise<void> {
  return apiClient.delete<void>(`/api/v1/tasks/${encodeURIComponent(taskId)}`, signal);
}

export function attachTaskLabel(
  taskId: string,
  labelId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.put<void>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/labels/${encodeURIComponent(labelId)}`,
    undefined,
    signal,
  );
}

export function detachTaskLabel(
  taskId: string,
  labelId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/labels/${encodeURIComponent(labelId)}`,
    signal,
  );
}

// ---------------------------------------------------------------------------
// Custom fields
// ---------------------------------------------------------------------------

export function getTaskCustomFields(
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskCustomFieldsResponse> {
  return apiClient.get<TaskCustomFieldsResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/custom-fields`,
    signal,
  );
}

/** Sends strictly `{ values: [{ fieldId, value }] }` per backend custom deserializer. */
export function updateTaskCustomFields(
  taskId: string,
  request: UpdateTaskCustomFieldValuesRequest,
  signal?: AbortSignal,
): Promise<TaskCustomFieldsResponse> {
  const payload: UpdateTaskCustomFieldValuesRequest = {
    values: request.values.map((entry) => ({
      fieldId: entry.fieldId,
      value: entry.value,
    })),
  };
  return apiClient.put<TaskCustomFieldsResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/custom-fields`,
    payload,
    signal,
  );
}

// ---------------------------------------------------------------------------
// Checklists
// ---------------------------------------------------------------------------

export function listChecklistItems(
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskChecklistItemResponse[]> {
  return apiClient.get<TaskChecklistItemResponse[]>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/checklist-items`,
    signal,
  );
}

export function createChecklistItem(
  taskId: string,
  request: CreateChecklistItemRequest,
  signal?: AbortSignal,
): Promise<TaskChecklistItemResponse> {
  return apiClient.post<TaskChecklistItemResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/checklist-items`,
    { title: request.title.trim() },
    signal,
  );
}

export function updateChecklistItem(
  taskId: string,
  itemId: string,
  request: UpdateChecklistItemRequest,
  signal?: AbortSignal,
): Promise<TaskChecklistItemResponse> {
  return apiClient.patch<TaskChecklistItemResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/checklist-items/${encodeURIComponent(itemId)}`,
    request,
    signal,
  );
}

export function deleteChecklistItem(
  taskId: string,
  itemId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/checklist-items/${encodeURIComponent(itemId)}`,
    signal,
  );
}

// ---------------------------------------------------------------------------
// Dependency links
// ---------------------------------------------------------------------------

export function getTaskLinks(
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskLinksResponse> {
  return apiClient.get<TaskLinksResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/links`,
    signal,
  );
}

export function createTaskLink(
  taskId: string,
  request: CreateTaskLinkRequest,
  signal?: AbortSignal,
): Promise<TaskLinkResponse> {
  return apiClient.post<TaskLinkResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/links`,
    {
      direction: request.direction,
      targetTaskId: request.targetTaskId,
    },
    signal,
  );
}

export function deleteTaskLink(
  taskId: string,
  linkId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/links/${encodeURIComponent(linkId)}`,
    signal,
  );
}

// ---------------------------------------------------------------------------
// Attachments (reuses existing `src/lib/file-upload.ts` 3-phase S3 pipeline)
// ---------------------------------------------------------------------------

export function listTaskAttachments(
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskAttachmentListResponse> {
  return apiClient.get<TaskAttachmentListResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/attachments`,
    signal,
  );
}

export function getAttachmentDownloadUrl(
  attachmentId: string,
  disposition: TaskAttachmentDisposition = 'attachment',
  signal?: AbortSignal,
): Promise<TaskAttachmentDownloadResponse> {
  return apiClient.get<TaskAttachmentDownloadResponse>(
    `/api/v1/attachments/${encodeURIComponent(attachmentId)}/download?disposition=${disposition}`,
    signal,
  );
}

export function deleteTaskAttachment(
  attachmentId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/attachments/${encodeURIComponent(attachmentId)}`,
    signal,
  );
}

// ---------------------------------------------------------------------------
// Watchers
// ---------------------------------------------------------------------------

export function getTaskWatchers(
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskWatchersResponse> {
  return apiClient.get<TaskWatchersResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/watchers`,
    signal,
  );
}

export function watchTask(
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskWatchersResponse> {
  return apiClient.post<TaskWatchersResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/watchers`,
    undefined,
    signal,
  );
}

export function unwatchTask(
  taskId: string,
  signal?: AbortSignal,
): Promise<TaskWatchersResponse> {
  return apiClient.delete<TaskWatchersResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/watchers`,
    signal,
  );
}

// ---------------------------------------------------------------------------
// Comments, reactions (PR #91) & activity
// ---------------------------------------------------------------------------

export interface PaginationParams {
  page?: number;
  size?: number;
}

export function listTaskComments(
  taskId: string,
  params: PaginationParams = {},
  signal?: AbortSignal,
): Promise<TaskCommentPageResponse> {
  const qs = buildQuery([
    ['page', clampInt(params.page ?? 0, 0, MAX_PAGE)],
    ['size', clampInt(params.size ?? 20, 1, 100)],
  ]);
  return apiClient.get<TaskCommentPageResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/comments${qs}`,
    signal,
  );
}

export async function createTaskComment(
  taskId: string,
  request: CreateTaskCommentRequest,
  signal?: AbortSignal,
): Promise<TaskCommentWithEtag> {
  const response = await apiClient.postWithMeta<TaskCommentResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/comments`,
    request,
    signal,
  );
  return {
    data: response.data,
    etag: response.etag ?? formatCommentEtag(response.data.id, response.data.version),
  };
}

export async function updateTaskComment(
  taskId: string,
  commentId: string,
  request: UpdateTaskCommentRequest,
  ifMatch: string,
  signal?: AbortSignal,
): Promise<TaskCommentWithEtag> {
  const response = await apiClient.patchWithMeta<TaskCommentResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`,
    { content: request.content },
    { ifMatch: ensureStrongIfMatch(ifMatch), signal },
  );
  return {
    data: response.data,
    etag: response.etag ?? formatCommentEtag(response.data.id, response.data.version),
  };
}

export function deleteTaskComment(
  taskId: string,
  commentId: string,
  ifMatch: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}`,
    { ifMatch: ensureStrongIfMatch(ifMatch), signal },
  );
}

export function addCommentReaction(
  taskId: string,
  commentId: string,
  emoji: CommentReactionEmoji,
  signal?: AbortSignal,
): Promise<CommentReactionsResponse> {
  if (!isValidCommentReactionEmoji(emoji)) {
    throw new Error(`Unsupported comment reaction emoji: ${String(emoji)}`);
  }
  return apiClient.post<CommentReactionsResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}/reactions`,
    { emoji },
    signal,
  );
}

export function removeCommentReaction(
  taskId: string,
  commentId: string,
  emoji: CommentReactionEmoji,
  signal?: AbortSignal,
): Promise<CommentReactionsResponse> {
  if (!isValidCommentReactionEmoji(emoji)) {
    throw new Error(`Unsupported comment reaction emoji: ${String(emoji)}`);
  }
  return apiClient.delete<CommentReactionsResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/comments/${encodeURIComponent(commentId)}/reactions/${encodeURIComponent(emoji)}`,
    signal,
  );
}

export function getTaskActivity(
  taskId: string,
  params: PaginationParams = {},
  signal?: AbortSignal,
): Promise<BoardActivityPageResponse> {
  const qs = buildQuery([
    ['page', clampInt(params.page ?? 0, 0, MAX_PAGE)],
    ['size', clampInt(params.size ?? 20, 1, 50)],
  ]);
  return apiClient.get<BoardActivityPageResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/activity${qs}`,
    signal,
  );
}

// ---------------------------------------------------------------------------
// Workspace members & task search (pickers for MOD-21, MOD-24, MOD-25)
// ---------------------------------------------------------------------------

export interface WorkspaceMemberSearchParams extends PaginationParams {
  q?: string;
}

export function searchWorkspaceMembers(
  workspaceId: string,
  params: WorkspaceMemberSearchParams = {},
  signal?: AbortSignal,
): Promise<WorkspaceMemberPageResponse> {
  const qs = buildQuery([
    ['q', params.q?.trim()],
    ['page', clampInt(params.page ?? 0, 0, MAX_PAGE)],
    ['size', clampInt(params.size ?? 20, 1, 100)],
  ]);
  return apiClient.get<WorkspaceMemberPageResponse>(
    `/api/v1/auth/workspaces/${encodeURIComponent(workspaceId)}/members${qs}`,
    signal,
  );
}

export function searchWorkspaceTasks(
  workspaceId: string,
  q: string,
  params: PaginationParams = {},
  signal?: AbortSignal,
): Promise<WorkspaceTaskSearchPageResponse> {
  const qs = buildQuery([
    ['q', q.trim()],
    ['page', clampInt(params.page ?? 0, 0, MAX_PAGE)],
    ['size', clampInt(params.size ?? 20, 1, 100)],
  ]);
  return apiClient.get<WorkspaceTaskSearchPageResponse>(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/tasks/search${qs}`,
    signal,
  );
}

export const taskApi = {
  formatTaskEtag,
  formatCommentEtag,
  ensureStrongIfMatch,
  getTaskWithEtag,
  createTask,
  createTaskFromTemplate,
  updateTask,
  patchTaskEstimation,
  patchTaskSchedule,
  moveTask,
  archiveTask,
  restoreTask,
  deleteTask,
  attachTaskLabel,
  detachTaskLabel,
  getTaskCustomFields,
  updateTaskCustomFields,
  listChecklistItems,
  createChecklistItem,
  updateChecklistItem,
  deleteChecklistItem,
  getTaskLinks,
  createTaskLink,
  deleteTaskLink,
  listTaskAttachments,
  getAttachmentDownloadUrl,
  deleteTaskAttachment,
  presignTaskAttachment,
  uploadToPresignedUrl,
  confirmTaskAttachment,
  uploadTaskAttachment,
  validateAttachmentCandidate,
  getTaskWatchers,
  watchTask,
  unwatchTask,
  listTaskComments,
  createTaskComment,
  updateTaskComment,
  deleteTaskComment,
  addCommentReaction,
  removeCommentReaction,
  getTaskActivity,
  searchWorkspaceMembers,
  searchWorkspaceTasks,
};
