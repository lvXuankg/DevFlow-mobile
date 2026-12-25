import type {
  ColumnStatusCategory,
  TaskIssueType,
  TaskLabelRef,
  TaskPriority,
} from '@/types/board';

export const AGILE_LIMITS = {
  MAX_SPRINT_NAME_LENGTH: 120,
  MAX_SPRINT_GOAL_LENGTH: 1_000,
  MAX_SPRINT_ASSIGN_BATCH: 200,
  MAX_SPRINTS_PER_BOARD: 500,
  DEFAULT_SPRINT_DAYS: 14,
  MIN_REPORT_WINDOW_DAYS: 7,
  MAX_REPORT_WINDOW_DAYS: 90,
  DEFAULT_CFD_WINDOW_DAYS: 14,
  DEFAULT_DURATION_WINDOW_DAYS: 30,
  DEFAULT_MAX_TASKS_THRESHOLD: 5,
  DEFAULT_MAX_POINTS_THRESHOLD: 13,
  MAX_THRESHOLD_TASKS: 500,
  MAX_THRESHOLD_POINTS: 1_000,
} as const;

export const REPORT_WINDOW_OPTIONS = [7, 14, 30] as const;
export type ReportWindowOption = (typeof REPORT_WINDOW_OPTIONS)[number];

export type SprintStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED';

export type SprintUnfinishedAction =
  | 'MOVE_TO_BACKLOG'
  | 'MOVE_TO_NEXT_SPRINT';

/** Mirror of `io.devflow.board.api.BacklogTaskItem`. */
export interface BacklogTaskItem {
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
  dueDate: string | null;
  sprintId: string | null;
  backlogRank: string | null;
  labels: TaskLabelRef[];
  blockedByCount: number;
  blocked: boolean;
  checklistCompleted: number;
  checklistTotal: number;
  attachmentCount: number;
  createdAt: string;
  updatedAt: string;
}

/** Mirror of `io.devflow.board.api.BacklogResponse`. */
export interface BacklogResponse {
  boardId: string;
  workspaceId: string;
  totalCount: number;
  totalStoryPoints: number;
  items: BacklogTaskItem[];
}

/** Mirror of `io.devflow.board.api.ReorderBacklogTaskRequest`. */
export interface ReorderBacklogTaskRequest {
  taskId: string;
  previousTaskId: string | null;
  nextTaskId: string | null;
}

/** Mirror of `io.devflow.board.api.ReorderBacklogTaskResponse`. */
export interface ReorderBacklogTaskResponse {
  taskId: string;
  boardId: string;
  backlogRank: string;
  rebalanced: boolean;
}

/** Mirror of `io.devflow.board.api.SprintResponse`. */
export interface SprintResponse {
  id: string;
  boardId: string;
  name: string;
  goal: string | null;
  status: SprintStatus;
  startDate: string | null;
  endDate: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  totalTaskCount: number;
  doneTaskCount: number;
  totalStoryPoints: number;
  doneStoryPoints: number;
  tasks: BacklogTaskItem[];
}

/** Mirror of `io.devflow.board.api.CreateSprintRequest`. */
export interface CreateSprintRequest {
  name: string;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

/** Mirror of `io.devflow.board.internal.dto.PatchSprintRequest` (strict: no unknown fields). */
export interface PatchSprintRequest {
  name?: string;
  goal?: string | null;
  startDate?: string | null;
  endDate?: string | null;
}

/** Mirror of `io.devflow.board.api.AssignSprintTasksRequest`. */
export interface AssignSprintTasksRequest {
  taskIds: string[];
}

/** Mirror of `io.devflow.board.api.StartSprintRequest`. */
export interface StartSprintRequest {
  startDate?: string | null;
  endDate?: string | null;
  goal?: string | null;
}

/** Mirror of `io.devflow.board.api.CompleteSprintRequest`. */
export interface CompleteSprintRequest {
  unfinishedAction: SprintUnfinishedAction;
  targetSprintId?: string | null;
}

/** Mirror of `io.devflow.board.api.CompleteSprintResponse`. */
export interface CompleteSprintResponse {
  sprint: SprintResponse;
  completedTaskCount: number;
  completedStoryPoints: number;
  movedTaskCount: number;
  movedStoryPoints: number;
  unfinishedAction: SprintUnfinishedAction;
  targetSprintId: string | null;
}

/** Mirror of `io.devflow.board.api.BurndownDayPoint`. */
export interface BurndownDayPoint {
  date: string;
  idealRemainingPoints: number;
  actualRemainingPoints: number | null;
  idealRemainingTasks: number;
  actualRemainingTasks: number | null;
}

/** Mirror of `io.devflow.board.api.BurndownReportResponse`. */
export interface BurndownReportResponse {
  boardId: string;
  sprintId: string | null;
  sprintName: string | null;
  sprintStatus: SprintStatus | null;
  startDate: string | null;
  endDate: string | null;
  generatedAt: string;
  totalTasks: number;
  completedTasks: number;
  totalStoryPoints: number;
  completedStoryPoints: number;
  series: BurndownDayPoint[];
}

/** Mirror of `io.devflow.board.api.CfdDayPoint`. */
export interface CfdDayPoint {
  date: string;
  todoCount: number;
  inProgressCount: number;
  inReviewCount: number;
  doneCount: number;
}

/** Mirror of `io.devflow.board.api.CfdReportResponse`. */
export interface CfdReportResponse {
  boardId: string;
  sprintId: string | null;
  generatedAt: string;
  windowDays: number;
  series: CfdDayPoint[];
}

/** Mirror of `io.devflow.board.api.DurationHistogramBucket`. */
export interface DurationHistogramBucket {
  label: string;
  minHours: number;
  maxHours: number | null;
  count: number;
}

/** Mirror of `io.devflow.board.api.DurationReportResponse`. */
export interface DurationReportResponse {
  boardId: string;
  sprintId: string | null;
  generatedAt: string;
  windowDays: number;
  completedCount: number;
  averageHours: number;
  medianHours: number;
  p85Hours: number;
  histogram: DurationHistogramBucket[];
}

/** Mirror of `io.devflow.board.api.WorkloadMemberItem`. */
export interface WorkloadMemberItem {
  assigneeId: string;
  assigneeName: string;
  taskCount: number;
  storyPoints: number;
  overdueCount: number;
  overloaded: boolean;
}

/** Mirror of `io.devflow.board.api.WorkloadReportResponse`. */
export interface WorkloadReportResponse {
  boardId: string;
  sprintId: string | null;
  generatedAt: string;
  maxTasksThreshold: number;
  maxPointsThreshold: number;
  totalActiveTasks: number;
  totalActiveStoryPoints: number;
  unassignedTaskCount: number;
  unassignedStoryPoints: number;
  unassignedOverdueCount: number;
  overloadedMemberCount: number;
  members: WorkloadMemberItem[];
}

export interface ReportsFilterState {
  sprintId: string | null;
  windowDays: ReportWindowOption;
  maxTasks: number;
  maxPoints: number;
}

export type BurndownMetricMode = 'points' | 'tasks';
