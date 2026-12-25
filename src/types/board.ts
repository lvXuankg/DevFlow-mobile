import type { TaskColumnStatus, TaskPriority } from '@/types/notifications';

export type { TaskColumnStatus, TaskPriority };

export type ColumnStatusCategory = TaskColumnStatus;

export type TaskIssueType = 'TASK' | 'BUG' | 'FEATURE' | 'CHORE';

export const TASK_ISSUE_TYPES: readonly TaskIssueType[] = [
  'TASK',
  'BUG',
  'FEATURE',
  'CHORE',
] as const;

export const TASK_PRIORITIES: readonly TaskPriority[] = [
  'LOW',
  'MEDIUM',
  'HIGH',
  'URGENT',
] as const;

export const COLUMN_STATUS_CATEGORIES: readonly ColumnStatusCategory[] = [
  'TODO',
  'IN_PROGRESS',
  'IN_REVIEW',
  'DONE',
] as const;

export const STORY_POINT_OPTIONS = [1, 2, 3, 5, 8, 13, 21] as const;
export type StoryPointValue = (typeof STORY_POINT_OPTIONS)[number];

export type BoardViewMode = 'kanban' | 'list' | 'timeline' | 'calendar';

export const BOARD_LIMITS = {
  MIN_WIP_LIMIT: 1,
  MAX_WIP_LIMIT: 500,
  MAX_BOARD_NAME_LENGTH: 255,
  MAX_BOARD_DESCRIPTION_LENGTH: 10_000,
  MAX_COLUMN_NAME_LENGTH: 100,
  MAX_COLUMNS_PER_BOARD: 100,
  MAX_TASKS_PER_COLUMN: 1_000,
  MAX_BULK_TASKS: 50,
  MAX_LABELS_PER_BOARD: 50,
  MAX_LABELS_PER_TASK: 10,
  MAX_LABEL_NAME_LENGTH: 50,
  MAX_CUSTOM_FIELDS_PER_BOARD: 20,
  MAX_CUSTOM_FIELD_OPTIONS: 30,
  MAX_CUSTOM_FIELD_OPTION_LENGTH: 100,
  MAX_CUSTOM_FIELD_TEXT_LENGTH: 500,
  MAX_CUSTOM_FIELD_VALUES_BATCH: 50,
  MAX_TASK_TEMPLATES_PER_BOARD: 30,
  MAX_TEMPLATE_CHECKLIST_ITEMS: 20,
  MAX_FILTER_PRESETS_PER_SCOPE: 25,
  MAX_FILTER_LABEL_IDS: 20,
  MAX_EXPORT_TASKS: 5_000,
  MIN_PROGRESS_DAYS: 7,
  MAX_PROGRESS_DAYS: 90,
  MAX_SCHEDULE_RANGE_DAYS: 366,
  MAX_BATCH_TASK_IDS: 50,
} as const;

export const DEFAULT_BOARD_COLUMNS: readonly {
  readonly name: string;
  readonly statusCategory: ColumnStatusCategory;
}[] = [
  { name: 'Cần làm', statusCategory: 'TODO' },
  { name: 'Đang làm', statusCategory: 'IN_PROGRESS' },
  { name: 'Chờ duyệt', statusCategory: 'IN_REVIEW' },
  { name: 'Hoàn thành', statusCategory: 'DONE' },
] as const;

export interface BoardSummary {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BoardPageResponse {
  items: BoardSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ColumnResponse {
  id: string;
  boardId: string;
  name: string;
  position: number;
  statusCategory: ColumnStatusCategory;
  createdAt: string;
  updatedAt: string;
  wipLimit: number | null;
}

export interface BoardResponse {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  columns: ColumnResponse[];
}

export interface CreateBoardRequest {
  workspaceId: string;
  name: string;
  description?: string | null;
}

export interface UpdateBoardRequest {
  name?: string;
  description?: string | null;
  archived?: boolean;
}

export interface CreateColumnRequest {
  name: string;
  statusCategory: ColumnStatusCategory;
  wipLimit?: number | null;
}

export interface UpdateColumnRequest {
  name?: string;
  statusCategory?: ColumnStatusCategory;
  wipLimit?: number | null;
}

export interface ReorderColumnRequest {
  position: number;
}

export interface TaskLabelRef {
  id: string;
  name: string;
  color: string;
}

export interface TaskListItem {
  id: string;
  taskKey: string;
  columnId: string;
  title: string;
  priority: TaskPriority;
  assigneeId: string | null;
  assigneeIds: string[];
  dueDate: string | null;
  position: number;
  statusCategory: ColumnStatusCategory;
  updatedAt: string;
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

export interface TaskPageResponse {
  items: TaskListItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface ArchivedTaskItem {
  id: string;
  taskKey: string;
  columnId: string;
  title: string;
  archivedAt: string;
  version: number;
}

export interface ArchivedTaskPageResponse {
  items: ArchivedTaskItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  restoreAllowed: boolean;
}

export interface BoardLabelResponse {
  id: string;
  boardId: string;
  name: string;
  color: string;
}

export interface CreateBoardLabelRequest {
  name: string;
  color: string;
}

export interface UpdateBoardLabelRequest {
  name?: string;
  color?: string;
}

export type CustomFieldType = 'TEXT' | 'NUMBER' | 'SELECT' | 'DATE';

export const CUSTOM_FIELD_TYPES: readonly CustomFieldType[] = [
  'TEXT',
  'NUMBER',
  'SELECT',
  'DATE',
] as const;

export interface BoardCustomFieldResponse {
  id: string;
  boardId: string;
  name: string;
  fieldType: CustomFieldType;
  options: string[] | null;
  required: boolean;
  position: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBoardCustomFieldRequest {
  name: string;
  fieldType: CustomFieldType;
  options?: string[] | null;
  required?: boolean;
}

export interface UpdateBoardCustomFieldRequest {
  name?: string;
  fieldType?: CustomFieldType;
  options?: string[] | null;
  required?: boolean;
  position?: number;
}

export interface TaskTemplateResponse {
  id: string;
  boardId: string;
  name: string;
  descriptionTemplate: string | null;
  defaultIssueType: TaskIssueType;
  defaultPriority: TaskPriority;
  defaultStoryPoints: number | null;
  checklistItems: string[];
  builtIn: boolean;
  builtInKey: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskTemplateRequest {
  name: string;
  descriptionTemplate?: string | null;
  defaultIssueType?: TaskIssueType;
  defaultPriority?: TaskPriority;
  defaultStoryPoints?: number | null;
  checklistItems?: string[];
}

export interface UpdateTaskTemplateRequest {
  name?: string;
  descriptionTemplate?: string | null;
  defaultIssueType?: TaskIssueType;
  defaultPriority?: TaskPriority;
  defaultStoryPoints?: number | null;
  checklistItems?: string[];
}

export type FilterPresetScope = 'USER' | 'BOARD';
export type FilterDueOption = 'OVERDUE' | 'TODAY' | 'THIS_WEEK';

export interface BoardFilterCriteria {
  text?: string | null;
  assigneeId?: string | null;
  priority?: TaskPriority | null;
  labelIds?: string[];
  due?: FilterDueOption | null;
  issueType?: TaskIssueType | null;
  blockedOnly?: boolean | null;
}

export interface BoardFilterPresetResponse {
  id: string;
  boardId: string;
  ownerUserId: string | null;
  scope: FilterPresetScope;
  name: string;
  criteria: BoardFilterCriteria;
  createdAt: string;
  updatedAt: string;
}

export interface BoardFilterPresetListResponse {
  boardId: string;
  presets: BoardFilterPresetResponse[];
}

export interface CreateBoardFilterPresetRequest {
  name: string;
  scope: FilterPresetScope;
  criteria: BoardFilterCriteria;
}

export interface BoardPresenceResponse {
  boardId: string;
  activeUserIds: string[];
  memberCount: number;
  updatedAt: string;
}

export type BoardBulkActionType = 'MOVE' | 'ASSIGN' | 'PRIORITY' | 'ARCHIVE';
export type BulkTaskOutcomeStatus = 'SUCCEEDED' | 'FAILED';

export interface BoardBulkActionRequest {
  action: BoardBulkActionType;
  taskIds: string[];
  destinationColumnId?: string | null;
  /** Replaces all assignees; an empty list unassigns everyone. */
  assigneeIds?: string[];
  priority?: TaskPriority | null;
  archived?: boolean | null;
}

export interface BulkTaskItemResult {
  taskId: string;
  status: BulkTaskOutcomeStatus;
  errorCode: string | null;
  message: string | null;
}

export interface BoardBulkActionResponse {
  boardId: string;
  action: BoardBulkActionType;
  totalCount: number;
  succeededCount: number;
  failedCount: number;
  results: BulkTaskItemResult[];
}

export interface BoardScheduleColumnItem {
  columnId: string;
  name: string;
  statusCategory: ColumnStatusCategory;
  wipLimit: number | null;
  activeTaskCount: number;
  wipExceeded: boolean;
}

export interface BoardScheduleTaskItem {
  id: string;
  taskKey: string;
  columnId: string;
  columnName: string;
  statusCategory: ColumnStatusCategory;
  title: string;
  priority: TaskPriority;
  issueType: TaskIssueType;
  storyPoints: number | null;
  assigneeId: string | null;
  assigneeIds: string[];
  startDate: string | null;
  dueDate: string | null;
  position: number;
  version: number;
  updatedAt: string;
  labels: TaskLabelRef[];
  blockedByCount: number;
  blocked: boolean;
  blockedByTaskIds: string[];
}

export interface BoardScheduleResponse {
  boardId: string;
  workspaceId: string;
  from: string;
  to: string;
  generatedAt: string;
  unscheduledCount: number;
  truncated: boolean;
  columns: BoardScheduleColumnItem[];
  tasks: BoardScheduleTaskItem[];
}

export interface BoardProgressColumnMetric {
  columnId: string;
  name: string;
  statusCategory: ColumnStatusCategory;
  taskCount: number;
}

export interface BoardProgressPriorityMetric {
  priority: TaskPriority;
  totalCount: number;
  doneCount: number;
  pendingCount: number;
}

export interface BoardProgressDayPoint {
  date: string;
  createdCount: number;
  completedCount: number;
  gitAutoMovesCount: number;
}

export interface BoardProgressResponse {
  boardId: string;
  workspaceId: string;
  generatedAt: string;
  windowDays: number;
  totalTasks: number;
  doneTasks: number;
  pendingTasks: number;
  todoTasks: number;
  inProgressTasks: number;
  inReviewTasks: number;
  overdueTasks: number;
  unassignedTasks: number;
  completionRatePercent: number;
  columns: BoardProgressColumnMetric[];
  priorities: BoardProgressPriorityMetric[];
  dailySeries: BoardProgressDayPoint[];
}

export interface BoardActivityItem {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string;
  resourceLabel: string | null;
  actorId: string | null;
  cause: string | null;
  changedFields: string[];
  sourceColumnId: string | null;
  sourceColumnName: string | null;
  destinationColumnId: string | null;
  destinationColumnName: string | null;
  createdAt: string;
  commentId: string | null;
  commentOperation: string | null;
}

export interface BoardActivityPageResponse {
  items: BoardActivityItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export type BoardListSortKey = 'dueDate' | 'priority' | 'column' | 'updatedAt';
export type SortDirection = 'asc' | 'desc';

/**
 * Local board filter state extending server `BoardFilterCriteria` with
 * an optional column filter used across Kanban/List/Timeline/Calendar views.
 */
export interface ActiveBoardFilters extends BoardFilterCriteria {
  columnId?: string | null;
}
