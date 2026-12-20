import type {
  ColumnStatusCategory,
  CreateTaskTemplateRequest,
  TaskIssueType,
  TaskPriority,
  TaskTemplateResponse,
  UpdateTaskTemplateRequest,
} from '@/types/board';
import type { CreateTaskFromTemplateRequest } from '@/types/task';

export type {
  CreateTaskFromTemplateRequest,
  CreateTaskTemplateRequest,
  TaskTemplateResponse,
  UpdateTaskTemplateRequest,
};

export const AUTOMATION_LIMITS = {
  MAX_RULES_PER_BOARD: 50,
  MAX_EXECUTION_HISTORY: 50,
  MAX_LOOP_DEPTH: 3,
  MAX_RULE_NAME_LENGTH: 120,
  MAX_COMMENT_LENGTH: 1_000,
  MAX_CUSTOM_TEMPLATES_PER_BOARD: 30,
  MAX_TEMPLATE_NAME_LENGTH: 120,
  MAX_TEMPLATE_DESCRIPTION_LENGTH: 10_000,
  MAX_TEMPLATE_CHECKLIST_ITEMS: 20,
  MAX_TEMPLATE_CHECKLIST_ITEM_LENGTH: 200,
  MAX_RECURRING_TASKS_PER_BOARD: 30,
  MAX_RECURRING_TITLE_LENGTH: 255,
  MAX_RECURRING_DESCRIPTION_LENGTH: 10_000,
  MAX_DAILY_INTERVAL: 30,
  MAX_WEEKLY_INTERVAL: 12,
  MAX_MONTHLY_INTERVAL: 12,
  MIN_DAY_OF_WEEK: 1,
  MAX_DAY_OF_WEEK: 7,
  MIN_DAY_OF_MONTH: 1,
  MAX_DAY_OF_MONTH: 28,
} as const;

export const AUTOMATION_TRIGGER_TYPES = [
  'TASK_CREATED',
  'TASK_MOVED_TO_COLUMN',
  'TASK_MOVED_TO_CATEGORY',
  'TASK_PRIORITY_CHANGED',
  'TASK_ASSIGNED',
  'CHECKLIST_COMPLETED',
] as const;

/** Mirror of `io.devflow.board.api.AutomationTriggerType`. */
export type AutomationTriggerType = (typeof AUTOMATION_TRIGGER_TYPES)[number];

export const AUTOMATION_ACTION_TYPES = [
  'MOVE_TO_COLUMN',
  'SET_PRIORITY',
  'ASSIGN_USER',
  'ADD_LABEL',
  'ADD_COMMENT',
] as const;

/** Mirror of `io.devflow.board.api.AutomationActionType`. */
export type AutomationActionType = (typeof AUTOMATION_ACTION_TYPES)[number];

/** Mirror of `io.devflow.board.api.AutomationExecutionStatus`. */
export type AutomationExecutionStatus =
  | 'SUCCEEDED'
  | 'FAILED'
  | 'SKIPPED_DEPTH_LIMIT';

/** Mirror of `io.devflow.board.api.AutomationTriggerConfig`. */
export interface AutomationTriggerConfig {
  columnId: string | null;
  statusCategory: ColumnStatusCategory | null;
  priority: TaskPriority | null;
  assigneeId: string | null;
}

/** Mirror of `io.devflow.board.api.AutomationActionConfig`. */
export interface AutomationActionConfig {
  columnId: string | null;
  priority: TaskPriority | null;
  assigneeId: string | null;
  labelId: string | null;
  content: string | null;
}

/** Mirror of `io.devflow.board.api.BoardAutomationRuleResponse`. */
export interface BoardAutomationRuleResponse {
  id: string;
  boardId: string;
  name: string;
  enabled: boolean;
  triggerType: AutomationTriggerType;
  triggerConfig: AutomationTriggerConfig;
  actionType: AutomationActionType;
  actionConfig: AutomationActionConfig;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Mirror of `io.devflow.board.api.BoardAutomationExecutionResponse`. */
export interface BoardAutomationExecutionResponse {
  id: string;
  boardId: string;
  ruleId: string | null;
  ruleName: string | null;
  triggerTaskId: string | null;
  depth: number;
  status: AutomationExecutionStatus;
  reason: string | null;
  executedAt: string;
}

/** Mirror of `io.devflow.board.api.CreateAutomationRuleRequest`. */
export interface CreateAutomationRuleRequest {
  name: string;
  enabled?: boolean;
  triggerType: AutomationTriggerType;
  triggerConfig: AutomationTriggerConfig;
  actionType: AutomationActionType;
  actionConfig: AutomationActionConfig;
}

/** Mirror of `io.devflow.board.internal.dto.PatchAutomationRuleRequest`. */
export interface PatchAutomationRuleRequest {
  name?: string;
  enabled?: boolean;
  triggerType?: AutomationTriggerType;
  triggerConfig?: AutomationTriggerConfig;
  actionType?: AutomationActionType;
  actionConfig?: AutomationActionConfig;
}

/** Mirror of `io.devflow.board.api.RecurringCadence` (note: no BIWEEKLY on backend; use WEEKLY + intervalValue=2). */
export type RecurringCadence = 'DAILY' | 'WEEKLY' | 'MONTHLY';

/** UI preset chips for `MOD-35`; `BIWEEKLY` maps to `{ cadence: 'WEEKLY', intervalValue: 2 }`. */
export type RecurringCadencePreset = 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';

/** Mirror of `io.devflow.board.api.RecurringTaskResponse`. */
export interface RecurringTaskResponse {
  id: string;
  boardId: string;
  columnId: string;
  templateId: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  issueType: TaskIssueType;
  storyPoints: number | null;
  assigneeId: string | null;
  cadence: RecurringCadence;
  intervalValue: number;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  nextRunAt: string;
  lastRunAt: string | null;
  enabled: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Mirror of `io.devflow.board.api.CreateRecurringTaskRequest`. */
export interface CreateRecurringTaskRequest {
  columnId: string;
  templateId?: string | null;
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  issueType?: TaskIssueType;
  storyPoints?: number | null;
  assigneeId?: string | null;
  cadence: RecurringCadence;
  intervalValue?: number;
  dayOfWeek?: number | null;
  dayOfMonth?: number | null;
  nextRunAt?: string | null;
  enabled?: boolean;
}

/** Mirror of `io.devflow.board.internal.dto.PatchRecurringTaskRequest`. */
export interface PatchRecurringTaskRequest {
  columnId?: string;
  templateId?: string | null;
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  issueType?: TaskIssueType;
  storyPoints?: number | null;
  assigneeId?: string | null;
  cadence?: RecurringCadence;
  intervalValue?: number;
  dayOfWeek?: number | null;
  dayOfMonth?: number | null;
  nextRunAt?: string | null;
  enabled?: boolean;
}

export type AutomationSubTab = 'rules' | 'templates' | 'recurring';
