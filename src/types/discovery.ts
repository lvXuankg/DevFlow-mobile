import type { ColumnStatusCategory, TaskPriority } from '@/types/board';

export const DISCOVERY_LIMITS = {
  MIN_QUERY_CODE_POINTS: 3,
  MAX_QUERY_CODE_POINTS: 120,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 50,
  MAX_OFFSET: 10_000,
  MAX_RECENT_SEARCHES: 10,
  SEARCH_DEBOUNCE_MS: 300,
  DUE_SOON_DAYS: 7,
} as const;

export const TASK_KEY_EXACT_REGEX = /^[Tt]-(\d{3,4})$/;

export type MyTaskSortKey = 'dueDate' | 'priority' | 'status';

export type MyTaskSortDirection = 'asc' | 'desc';

export type MyTaskQuickFilter =
  | 'all'
  | 'overdue'
  | 'highPriority'
  | 'blocked'
  | 'byWorkspace'
  | 'dueSoon';

/** Mirror of `io.devflow.board.api.MyTaskItem`. */
export interface MyTaskItem {
  taskId: string;
  taskKey: string | null;
  title: string;
  columnId: string;
  boardId: string;
  boardName: string;
  workspaceId: string;
  workspaceName: string | null;
  status: ColumnStatusCategory;
  priority: TaskPriority;
  dueDate: string | null;
  /** The task still has at least one unfinished blocker. */
  blocked: boolean;
}

/** Mirror of `io.devflow.board.api.MyTaskPageResponse`. */
export interface MyTaskPageResponse {
  items: MyTaskItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Mirror of `io.devflow.board.api.WorkspaceTaskSearchItem`. */
export interface WorkspaceTaskSearchItem {
  taskId: string;
  workspaceId: string;
  boardId: string;
  boardName: string;
  taskKey: string | null;
  title: string;
  status: ColumnStatusCategory;
  priority: TaskPriority;
  dueDate: string | null;
}

/** Mirror of `io.devflow.board.api.WorkspaceTaskSearchPageResponse`. */
export interface WorkspaceTaskSearchPageResponse {
  items: WorkspaceTaskSearchItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface MyTasksFilters {
  workspaceId: string | null;
  status: ColumnStatusCategory | null;
  priority: TaskPriority | null;
  blockedOnly: boolean;
  dueFrom: string | null;
  dueTo: string | null;
  sort: MyTaskSortKey;
  direction: MyTaskSortDirection;
}

export interface MyTasksQueryParams {
  workspaceId?: string | null;
  priority?: TaskPriority | null;
  status?: ColumnStatusCategory | null;
  /** `true` keeps only blocked tasks; omit it to return every task. */
  blocked?: boolean | null;
  dueFrom?: string | null;
  dueTo?: string | null;
  sort?: MyTaskSortKey;
  direction?: MyTaskSortDirection;
  page?: number;
  size?: number;
}

export interface SearchValidationResult {
  valid: boolean;
  trimmed: string;
  codePointCount: number;
  isExactKey: boolean;
  exactKeyNormalized: string | null;
  reason: 'empty' | 'too_short' | 'too_long' | null;
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
}
