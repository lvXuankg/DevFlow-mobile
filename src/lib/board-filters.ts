import { readAssigneeIds } from '@/lib/assignees';
import type {
  ActiveBoardFilters,
  BoardFilterCriteria,
  BoardListSortKey,
  ColumnStatusCategory,
  SortDirection,
  TaskListItem,
  TaskPriority,
} from '@/types/board';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

const STATUS_RANK: Record<ColumnStatusCategory, number> = {
  TODO: 0,
  IN_PROGRESS: 1,
  IN_REVIEW: 2,
  DONE: 3,
};

export interface FilterContext {
  currentUserId?: string | null;
  now?: Date;
}

export function createEmptyBoardFilters(): ActiveBoardFilters {
  return {
    text: null,
    columnId: null,
    assigneeId: null,
    priority: null,
    labelIds: [],
    due: null,
    issueType: null,
    blockedOnly: false,
  };
}

export function normalizeBoardFilters(filters: ActiveBoardFilters): ActiveBoardFilters {
  const trimmedText = typeof filters.text === 'string' ? filters.text.trim() : '';
  const uniqueLabels = filters.labelIds ? [...new Set(filters.labelIds.filter(Boolean))] : [];
  return {
    text: trimmedText.length > 0 ? trimmedText : null,
    columnId: filters.columnId && filters.columnId.trim().length > 0 ? filters.columnId : null,
    assigneeId:
      filters.assigneeId && filters.assigneeId.trim().length > 0 ? filters.assigneeId : null,
    priority: filters.priority ?? null,
    labelIds: uniqueLabels,
    due: filters.due ?? null,
    issueType: filters.issueType ?? null,
    blockedOnly: Boolean(filters.blockedOnly),
  };
}

/**
 * Counts how many of the 7+ filter criteria are currently active.
 */
export function countActiveBoardFilters(filters: ActiveBoardFilters): number {
  const normalized = normalizeBoardFilters(filters);
  let count = 0;
  if (normalized.text) count += 1;
  if (normalized.columnId) count += 1;
  if (normalized.assigneeId) count += 1;
  if (normalized.priority) count += 1;
  if (normalized.labelIds && normalized.labelIds.length > 0) count += 1;
  if (normalized.due) count += 1;
  if (normalized.issueType) count += 1;
  if (normalized.blockedOnly) count += 1;
  return count;
}

export function hasActiveBoardFilters(filters: ActiveBoardFilters): boolean {
  return countActiveBoardFilters(filters) > 0;
}

/**
 * Converts local `ActiveBoardFilters` to strict server `BoardFilterCriteria`,
 * stripping client-only `columnId` and resolving `'me'` to `currentUserId`.
 */
export function toServerFilterCriteria(
  filters: ActiveBoardFilters,
  currentUserId?: string | null,
): BoardFilterCriteria {
  const normalized = normalizeBoardFilters(filters);
  const criteria: BoardFilterCriteria = {};

  if (normalized.text) {
    criteria.text = normalized.text;
  }
  if (normalized.assigneeId) {
    if (normalized.assigneeId === 'me') {
      if (currentUserId) {
        criteria.assigneeId = currentUserId;
      }
    } else {
      criteria.assigneeId = normalized.assigneeId;
    }
  }
  if (normalized.priority) {
    criteria.priority = normalized.priority;
  }
  if (normalized.labelIds && normalized.labelIds.length > 0) {
    criteria.labelIds = normalized.labelIds;
  }
  if (normalized.due) {
    criteria.due = normalized.due;
  }
  if (normalized.issueType) {
    criteria.issueType = normalized.issueType;
  }
  if (normalized.blockedOnly) {
    criteria.blockedOnly = true;
  }

  return criteria;
}

function getLocalDayBounds(now: Date): {
  startOfToday: number;
  endOfToday: number;
  endOfWeek: number;
} {
  const startOfTodayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfTodayDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    23,
    59,
    59,
    999,
  );
  // Monday-first week ending Sunday 23:59:59.999 local time.
  const dayOfWeek = startOfTodayDate.getDay();
  const offsetToSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
  const endOfWeekDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + offsetToSunday,
    23,
    59,
    59,
    999,
  );
  return {
    startOfToday: startOfTodayDate.getTime(),
    endOfToday: endOfTodayDate.getTime(),
    endOfWeek: endOfWeekDate.getTime(),
  };
}

export function isTaskOverdue(
  task: Pick<TaskListItem, 'dueDate' | 'statusCategory'>,
  now: Date = new Date(),
): boolean {
  if (!task.dueDate || task.statusCategory === 'DONE') {
    return false;
  }
  const dueMs = Date.parse(task.dueDate);
  if (!Number.isFinite(dueMs)) {
    return false;
  }
  return dueMs < now.getTime();
}

export function matchesBoardFilters(
  task: TaskListItem,
  filters: ActiveBoardFilters,
  context: FilterContext = {},
): boolean {
  const normalized = normalizeBoardFilters(filters);
  const now = context.now ?? new Date();

  // 1. Keyword search (taskKey or title)
  if (normalized.text) {
    const query = normalized.text.toLowerCase();
    const matchesKey = task.taskKey.toLowerCase().includes(query);
    const matchesTitle = task.title.toLowerCase().includes(query);
    if (!matchesKey && !matchesTitle) {
      return false;
    }
  }

  // 2. Column filter (client-side cross-view filter)
  if (normalized.columnId && task.columnId !== normalized.columnId) {
    return false;
  }

  // 3. Assignee filter ('unassigned' | 'me' | UUID)
  if (normalized.assigneeId) {
    const assigneeIds = readAssigneeIds(task);
    if (normalized.assigneeId === 'unassigned') {
      if (assigneeIds.length > 0) {
        return false;
      }
    } else if (normalized.assigneeId === 'me') {
      if (!context.currentUserId || !assigneeIds.includes(context.currentUserId)) {
        return false;
      }
    } else if (!assigneeIds.includes(normalized.assigneeId)) {
      return false;
    }
  }

  // 4. Priority
  if (normalized.priority && task.priority !== normalized.priority) {
    return false;
  }

  // 5. Labels (task must carry at least one selected label)
  if (normalized.labelIds && normalized.labelIds.length > 0) {
    const taskLabelIds = new Set(task.labels.map((label) => label.id));
    if (!normalized.labelIds.some((id) => taskLabelIds.has(id))) {
      return false;
    }
  }

  // 6. Due date window ('OVERDUE' | 'TODAY' | 'THIS_WEEK')
  if (normalized.due) {
    if (!task.dueDate) {
      return false;
    }
    const dueMs = Date.parse(task.dueDate);
    if (!Number.isFinite(dueMs)) {
      return false;
    }
    const { startOfToday, endOfToday, endOfWeek } = getLocalDayBounds(now);
    if (normalized.due === 'OVERDUE') {
      if (task.statusCategory === 'DONE' || dueMs >= now.getTime()) {
        return false;
      }
    } else if (normalized.due === 'TODAY') {
      if (dueMs < startOfToday || dueMs > endOfToday) {
        return false;
      }
    } else if (normalized.due === 'THIS_WEEK') {
      if (dueMs < startOfToday || dueMs > endOfWeek) {
        return false;
      }
    }
  }

  // 7. Issue type & blockedOnly
  if (normalized.issueType && task.issueType !== normalized.issueType) {
    return false;
  }

  if (normalized.blockedOnly && !task.blocked) {
    return false;
  }

  return true;
}

export function filterBoardTasks(
  tasks: readonly TaskListItem[],
  filters: ActiveBoardFilters,
  context: FilterContext = {},
): TaskListItem[] {
  if (!hasActiveBoardFilters(filters)) {
    return [...tasks];
  }
  return tasks.filter((task) => matchesBoardFilters(task, filters, context));
}

export interface SortBoardTasksOptions {
  sortBy: BoardListSortKey;
  direction?: SortDirection;
  columnPositionById?: Readonly<Record<string, number>>;
}

export function sortBoardTasks(
  tasks: readonly TaskListItem[],
  options: SortBoardTasksOptions,
): TaskListItem[] {
  const { sortBy, direction = 'asc', columnPositionById } = options;
  const multiplier = direction === 'desc' ? -1 : 1;

  return [...tasks].sort((a, b) => {
    let cmp = 0;

    switch (sortBy) {
      case 'dueDate': {
        const aMs = a.dueDate ? Date.parse(a.dueDate) : Number.NaN;
        const bMs = b.dueDate ? Date.parse(b.dueDate) : Number.NaN;
        const aValid = Number.isFinite(aMs);
        const bValid = Number.isFinite(bMs);
        // Tasks without due date always sink to the bottom regardless of direction.
        if (!aValid && !bValid) {
          cmp = 0;
        } else if (!aValid) {
          return 1;
        } else if (!bValid) {
          return -1;
        } else {
          cmp = aMs - bMs;
        }
        break;
      }
      case 'priority': {
        cmp = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        break;
      }
      case 'column': {
        const aPos = columnPositionById?.[a.columnId] ?? STATUS_RANK[a.statusCategory];
        const bPos = columnPositionById?.[b.columnId] ?? STATUS_RANK[b.statusCategory];
        cmp = aPos - bPos;
        if (cmp === 0) {
          cmp = a.position - b.position;
        }
        break;
      }
      case 'updatedAt': {
        const aMs = Date.parse(a.updatedAt);
        const bMs = Date.parse(b.updatedAt);
        cmp = (Number.isFinite(aMs) ? aMs : 0) - (Number.isFinite(bMs) ? bMs : 0);
        break;
      }
    }

    if (cmp !== 0) {
      return cmp * multiplier;
    }
    return a.taskKey.localeCompare(b.taskKey);
  });
}

export function filterAndSortBoardTasks(
  tasks: readonly TaskListItem[],
  filters: ActiveBoardFilters,
  sortOptions: SortBoardTasksOptions,
  context: FilterContext = {},
): TaskListItem[] {
  return sortBoardTasks(filterBoardTasks(tasks, filters, context), sortOptions);
}
