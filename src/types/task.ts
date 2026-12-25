import type {
  ColumnStatusCategory,
  CustomFieldType,
  TaskIssueType,
  TaskLabelRef,
  TaskPriority,
} from '@/types/board';

export const TASK_LIMITS = {
  MAX_CHECKLIST_ITEMS: 50,
  MAX_CHECKLIST_TITLE_LENGTH: 255,
  MAX_LINKS_PER_DIRECTION: 25,
  MAX_WATCHERS: 100,
  MAX_COMMENT_LENGTH: 5_000,
  MAX_COMMENT_MENTIONS: 10,
  MAX_LABELS_PER_TASK: 10,
} as const;

export interface TaskResponse {
  id: string;
  taskKey: string;
  columnId: string;
  boardId: string;
  workspaceId: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  /** Primary assignee, always `assigneeIds[0]`. */
  assigneeId: string | null;
  assigneeIds: string[];
  dueDate: string | null;
  position: number;
  statusCategory: ColumnStatusCategory;
  createdAt: string;
  updatedAt: string;
  version: number;
  archived: boolean;
  archivedAt: string | null;
  archivedBy: string | null;
  labels: TaskLabelRef[];
  issueType: TaskIssueType;
  storyPoints: number | null;
  blockedByCount: number;
  blocked: boolean;
  checklistCompleted: number;
  checklistTotal: number;
  attachmentCount: number;
  sprintId: string | null;
  backlogRank: string | null;
  startDate: string | null;
}

export interface TaskWithEtag {
  data: TaskResponse;
  etag: string;
}

export interface CreateTaskRequest {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  assigneeIds?: string[];
  startDate?: string | null;
  dueDate?: string | null;
  issueType?: TaskIssueType;
  storyPoints?: number | null;
}

export interface CreateTaskFromTemplateRequest {
  templateId: string;
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  assigneeId?: string | null;
  dueDate?: string | null;
  issueType?: TaskIssueType;
  storyPoints?: number | null;
}

/**
 * Payload for `PUT /api/v1/tasks/{taskId}` (requires `If-Match`).
 * Omitted `startDate`, `issueType`, or `storyPoints` preserve existing values on the server.
 * `assigneeIds` is NOT preserved when omitted, so callers must always send the full list.
 */
export interface UpdateTaskRequest {
  title: string;
  description?: string | null;
  priority: TaskPriority;
  assigneeIds: string[];
  startDate?: string | null;
  dueDate?: string | null;
  issueType?: TaskIssueType;
  storyPoints?: number | null;
}

/**
 * Payload for `PATCH /api/v1/tasks/{taskId}` (estimation-only, requires `If-Match`).
 */
export interface PatchTaskEstimationRequest {
  issueType?: TaskIssueType;
  storyPoints?: number | null;
}

/**
 * Payload for `PATCH /api/v1/tasks/{taskId}/schedule` (requires `If-Match`).
 * Explicit `null` clears the corresponding date field.
 */
export interface PatchTaskScheduleRequest {
  startDate?: string | null;
  dueDate?: string | null;
}

export interface MoveTaskRequest {
  columnId: string;
  position: number;
}

export interface TaskMoveResponse {
  task: TaskResponse;
  sourceColumnId: string;
  destinationColumnId: string;
}

export interface TaskCustomFieldValueResponse {
  fieldId: string;
  name: string;
  fieldType: CustomFieldType;
  options: string[] | null;
  required: boolean;
  position: number;
  value: string | number | null;
  updatedAt: string | null;
}

export interface TaskCustomFieldsResponse {
  taskId: string;
  boardId: string;
  fields: TaskCustomFieldValueResponse[];
}

/** Wire format strictly enforced by `StrictUpdateTaskCustomFieldValuesRequestDeserializer`. */
export interface TaskCustomFieldValueEntry {
  fieldId: string;
  value: string | number | null;
}

export interface UpdateTaskCustomFieldValuesRequest {
  values: TaskCustomFieldValueEntry[];
}

export interface TaskChecklistItemResponse {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  position: number;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateChecklistItemRequest {
  title: string;
}

export interface UpdateChecklistItemRequest {
  title?: string;
  completed?: boolean;
  position?: number;
}

export type TaskLinkDirection = 'BLOCKS' | 'BLOCKED_BY';

export interface CreateTaskLinkRequest {
  direction: TaskLinkDirection;
  targetTaskId: string;
}

export interface TaskLinkItemResponse {
  linkId: string;
  taskId: string;
  taskKey: string;
  title: string;
  columnId: string;
  statusCategory: ColumnStatusCategory;
  issueType: TaskIssueType;
  storyPoints: number | null;
  archived: boolean;
  createdAt: string;
}

export interface TaskLinkResponse {
  id: string;
  boardId: string;
  blockerTaskId: string;
  blockedTaskId: string;
  direction: TaskLinkDirection;
  target: TaskLinkItemResponse;
  createdAt: string;
}

export interface TaskLinksResponse {
  taskId: string;
  blockedByCount: number;
  blocked: boolean;
  blocks: TaskLinkItemResponse[];
  blockedBy: TaskLinkItemResponse[];
}

export interface TaskWatchersResponse {
  taskId: string;
  watcherCount: number;
  watching: boolean;
  watcherIds: string[];
}

export interface TaskCommentMention {
  userId: string;
  start: number;
  end: number;
}

export const COMMENT_REACTION_EMOJIS = [
  'THUMBS_UP',
  'HEART',
  'LAUGH',
  'HOORAY',
  'ROCKET',
  'EYES',
] as const;

export type CommentReactionEmoji = (typeof COMMENT_REACTION_EMOJIS)[number];

export const COMMENT_REACTION_GLYPHS: Record<CommentReactionEmoji, string> = {
  THUMBS_UP: '👍',
  HEART: '❤️',
  LAUGH: '😄',
  HOORAY: '🎉',
  ROCKET: '🚀',
  EYES: '👀',
};

export interface CommentReactionSummary {
  emoji: CommentReactionEmoji;
  count: number;
  reactedByMe: boolean;
}

export interface CommentReactionsResponse {
  taskId: string;
  commentId: string;
  reactions: CommentReactionSummary[];
}

export interface TaskCommentResponse {
  id: string;
  taskId: string;
  authorId: string;
  content: string;
  mentions: TaskCommentMention[];
  createdAt: string;
  updatedAt: string;
  editedAt: string | null;
  version: number;
  reactions: CommentReactionSummary[];
}

export interface TaskCommentWithEtag {
  data: TaskCommentResponse;
  etag: string;
}

export interface TaskCommentPageResponse {
  items: TaskCommentResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface CreateTaskCommentRequest {
  content: string;
  mentions?: TaskCommentMention[];
}

export interface UpdateTaskCommentRequest {
  content: string;
}

export interface WorkspaceMemberSummary {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: string;
}

export interface WorkspaceMemberPageResponse {
  items: WorkspaceMemberSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface WorkspaceTaskSearchItem {
  taskId: string;
  workspaceId: string;
  boardId: string;
  boardName: string;
  taskKey: string;
  title: string;
  status: ColumnStatusCategory;
  priority: TaskPriority;
  dueDate: string | null;
}

export interface WorkspaceTaskSearchPageResponse {
  items: WorkspaceTaskSearchItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export type TaskAttachmentDisposition = 'attachment' | 'inline';
