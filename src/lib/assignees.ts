import type { TaskResponse } from '@/types/task';

/** Mirror of `TaskAssigneeReader.MAX_TASK_ASSIGNEES`. */
export const MAX_TASK_ASSIGNEES = 10;

/**
 * Assignee fields of any task DTO. `assigneeIds` is optional here only because query caches and
 * outbox entries persisted by older app versions may predate it.
 */
export interface TaskAssigneeFields {
  assigneeId: string | null;
  assigneeIds?: readonly string[] | null;
}

/** All assignees in server order; the first one is the primary assignee. */
export function readAssigneeIds(task: TaskAssigneeFields): string[] {
  if (Array.isArray(task.assigneeIds)) {
    return [...task.assigneeIds];
  }
  return task.assigneeId ? [task.assigneeId] : [];
}

/** Adds a person without dropping the current ones. Returns `null` when the limit is reached. */
export function addAssigneeId(current: readonly string[], userId: string): string[] | null {
  if (current.includes(userId)) {
    return [...current];
  }
  return current.length >= MAX_TASK_ASSIGNEES ? null : [...current, userId];
}

export function hasSameAssignees(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** Local patch keeping the legacy primary field consistent with the list. */
export function toAssigneeFields(
  assigneeIds: readonly string[],
): Pick<TaskResponse, 'assigneeId' | 'assigneeIds'> {
  return { assigneeId: assigneeIds[0] ?? null, assigneeIds: [...assigneeIds] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** `true` for `PUT /tasks/{id}` bodies queued before multi-assignee support. */
export function isLegacyAssigneeBody(body: unknown): body is Record<string, unknown> {
  return isRecord(body) && !Array.isArray(body.assigneeIds);
}

/**
 * Upgrades a legacy `PUT` body: replaying it as-is would make the server drop every assignee but
 * one. A legacy body cannot tell "removed" from "never knew about", so nobody is removed.
 */
export function upgradeLegacyAssigneeBody(
  body: Record<string, unknown>,
  latest: TaskAssigneeFields,
): Record<string, unknown> {
  const { assigneeId, ...rest } = body;
  const serverIds = readAssigneeIds(latest);
  const merged =
    typeof assigneeId === 'string' ? (addAssigneeId(serverIds, assigneeId) ?? serverIds) : serverIds;
  return { ...rest, assigneeIds: merged };
}
