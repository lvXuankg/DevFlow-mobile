import type { AgileCopy } from '@/i18n/agile-copy';
import {
  AUTOMATION_LIMITS,
  type AutomationActionConfig,
  type AutomationActionType,
  type AutomationTriggerConfig,
  type AutomationTriggerType,
  type RecurringCadence,
  type RecurringCadencePreset,
} from '@/types/automation';
import type {
  ColumnStatusCategory,
  TaskPriority,
} from '@/types/board';

export function emptyTriggerConfig(): AutomationTriggerConfig {
  return {
    columnId: null,
    statusCategory: null,
    priority: null,
    assigneeId: null,
  };
}

export function emptyActionConfig(): AutomationActionConfig {
  return {
    columnId: null,
    priority: null,
    assigneeId: null,
    labelId: null,
    content: null,
  };
}

export interface TriggerDraftValues {
  columnId: string | null;
  statusCategory: ColumnStatusCategory | null;
  priority: TaskPriority | null;
  assigneeId: string | null;
}

export interface ActionDraftValues {
  columnId: string | null;
  priority: TaskPriority | null;
  assigneeId: string | null;
  labelId: string | null;
  content: string;
}

/**
 * Validates and normalizes `triggerConfig` strictly matching
 * `BoardAutomationService.validateTriggerConfig` (no extraneous keys set).
 */
export function validateAndBuildTriggerConfig(
  triggerType: AutomationTriggerType,
  draft: TriggerDraftValues,
  copy: AgileCopy,
): { ok: true; config: AutomationTriggerConfig } | { ok: false; error: string } {
  switch (triggerType) {
    case 'TASK_CREATED':
    case 'CHECKLIST_COMPLETED':
      return { ok: true, config: emptyTriggerConfig() };
    case 'TASK_MOVED_TO_COLUMN':
      if (!draft.columnId) {
        return { ok: false, error: copy.automation.validationColumnRequired };
      }
      return {
        ok: true,
        config: {
          columnId: draft.columnId,
          statusCategory: null,
          priority: null,
          assigneeId: null,
        },
      };
    case 'TASK_MOVED_TO_CATEGORY':
      if (!draft.statusCategory) {
        return { ok: false, error: copy.automation.validationCategoryRequired };
      }
      return {
        ok: true,
        config: {
          columnId: null,
          statusCategory: draft.statusCategory,
          priority: null,
          assigneeId: null,
        },
      };
    case 'TASK_PRIORITY_CHANGED':
      if (!draft.priority) {
        return { ok: false, error: copy.automation.validationPriorityRequired };
      }
      return {
        ok: true,
        config: {
          columnId: null,
          statusCategory: null,
          priority: draft.priority,
          assigneeId: null,
        },
      };
    case 'TASK_ASSIGNED':
      return {
        ok: true,
        config: {
          columnId: null,
          statusCategory: null,
          priority: null,
          assigneeId: draft.assigneeId ?? null,
        },
      };
  }
}

/**
 * Validates and normalizes `actionConfig` strictly matching
 * `BoardAutomationService.validateActionConfig` (only the single required field is non-null).
 */
export function validateAndBuildActionConfig(
  actionType: AutomationActionType,
  draft: ActionDraftValues,
  existingLabelIds: ReadonlySet<string>,
  copy: AgileCopy,
): { ok: true; config: AutomationActionConfig } | { ok: false; error: string } {
  switch (actionType) {
    case 'MOVE_TO_COLUMN':
      if (!draft.columnId) {
        return { ok: false, error: copy.automation.validationColumnRequired };
      }
      return {
        ok: true,
        config: {
          columnId: draft.columnId,
          priority: null,
          assigneeId: null,
          labelId: null,
          content: null,
        },
      };
    case 'SET_PRIORITY':
      if (!draft.priority) {
        return { ok: false, error: copy.automation.validationPriorityRequired };
      }
      return {
        ok: true,
        config: {
          columnId: null,
          priority: draft.priority,
          assigneeId: null,
          labelId: null,
          content: null,
        },
      };
    case 'ASSIGN_USER':
      if (!draft.assigneeId) {
        return { ok: false, error: copy.automation.validationAssigneeRequired };
      }
      return {
        ok: true,
        config: {
          columnId: null,
          priority: null,
          assigneeId: draft.assigneeId,
          labelId: null,
          content: null,
        },
      };
    case 'ADD_LABEL':
      if (!draft.labelId || !existingLabelIds.has(draft.labelId)) {
        return { ok: false, error: copy.automation.validationLabelRequired };
      }
      return {
        ok: true,
        config: {
          columnId: null,
          priority: null,
          assigneeId: null,
          labelId: draft.labelId,
          content: null,
        },
      };
    case 'ADD_COMMENT': {
      const cleaned = draft.content.trim();
      if (cleaned.length === 0) {
        return { ok: false, error: copy.automation.validationCommentRequired };
      }
      if (Array.from(cleaned).length > AUTOMATION_LIMITS.MAX_COMMENT_LENGTH) {
        return { ok: false, error: copy.automation.validationCommentTooLong };
      }
      return {
        ok: true,
        config: {
          columnId: null,
          priority: null,
          assigneeId: null,
          labelId: null,
          content: cleaned,
        },
      };
    }
  }
}

export function validateRuleForm(
  params: {
    name: string;
    triggerType: AutomationTriggerType;
    triggerDraft: TriggerDraftValues;
    actionType: AutomationActionType;
    actionDraft: ActionDraftValues;
    existingLabelIds: ReadonlySet<string>;
  },
  copy: AgileCopy,
):
  | {
      ok: true;
      name: string;
      triggerConfig: AutomationTriggerConfig;
      actionConfig: AutomationActionConfig;
    }
  | { ok: false; error: string } {
  const trimmedName = params.name.trim();
  if (trimmedName.length === 0) {
    return { ok: false, error: copy.automation.validationRuleNameRequired };
  }
  if (Array.from(trimmedName).length > AUTOMATION_LIMITS.MAX_RULE_NAME_LENGTH) {
    return { ok: false, error: copy.automation.validationRuleNameTooLong };
  }

  const triggerRes = validateAndBuildTriggerConfig(
    params.triggerType,
    params.triggerDraft,
    copy,
  );
  if (!triggerRes.ok) {
    return triggerRes;
  }

  const actionRes = validateAndBuildActionConfig(
    params.actionType,
    params.actionDraft,
    params.existingLabelIds,
    copy,
  );
  if (!actionRes.ok) {
    return actionRes;
  }

  return {
    ok: true,
    name: trimmedName,
    triggerConfig: triggerRes.config,
    actionConfig: actionRes.config,
  };
}

/**
 * Maps UI cadence preset (`DAILY` / `WEEKLY` / `BIWEEKLY` / `MONTHLY`) to the
 * exact backend `RecurringCadence` + `intervalValue` contract.
 */
export function resolveBackendRecurrence(params: {
  preset: RecurringCadencePreset;
  dailyInterval: number;
  dayOfWeek: number;
  dayOfMonth: number;
}): {
  cadence: RecurringCadence;
  intervalValue: number;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
} {
  switch (params.preset) {
    case 'DAILY':
      return {
        cadence: 'DAILY',
        intervalValue: Math.max(1, Math.min(AUTOMATION_LIMITS.MAX_DAILY_INTERVAL, params.dailyInterval)),
        dayOfWeek: null,
        dayOfMonth: null,
      };
    case 'WEEKLY':
      return {
        cadence: 'WEEKLY',
        intervalValue: 1,
        dayOfWeek: Math.max(1, Math.min(7, params.dayOfWeek)),
        dayOfMonth: null,
      };
    case 'BIWEEKLY':
      return {
        cadence: 'WEEKLY',
        intervalValue: 2,
        dayOfWeek: Math.max(1, Math.min(7, params.dayOfWeek)),
        dayOfMonth: null,
      };
    case 'MONTHLY':
      return {
        cadence: 'MONTHLY',
        intervalValue: 1,
        dayOfWeek: null,
        dayOfMonth: Math.max(1, Math.min(28, params.dayOfMonth)),
      };
  }
}

export function inferCadencePreset(
  cadence: RecurringCadence,
  intervalValue: number,
): RecurringCadencePreset {
  if (cadence === 'WEEKLY' && intervalValue === 2) {
    return 'BIWEEKLY';
  }
  return cadence;
}

export function formatShortTimestamp(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}
