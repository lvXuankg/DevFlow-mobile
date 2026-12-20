import { apiClient } from '@/lib/api-client';
import {
  createTaskTemplate,
  deleteTaskTemplate,
  listTaskTemplates,
  updateTaskTemplate,
} from '@/lib/board-api';
import { createTaskFromTemplate } from '@/lib/task-api';
import type {
  BoardAutomationExecutionResponse,
  BoardAutomationRuleResponse,
  CreateAutomationRuleRequest,
  CreateRecurringTaskRequest,
  PatchAutomationRuleRequest,
  PatchRecurringTaskRequest,
  RecurringTaskResponse,
} from '@/types/automation';

export {
  createTaskFromTemplate,
  createTaskTemplate,
  deleteTaskTemplate,
  listTaskTemplates,
  updateTaskTemplate,
};

export function listAutomationRules(
  boardId: string,
  signal?: AbortSignal,
): Promise<BoardAutomationRuleResponse[]> {
  return apiClient.get<BoardAutomationRuleResponse[]>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/automation-rules`,
    signal,
  );
}

/**
 * Exact board-level execution history endpoint per `BoardAutomationController.java:41`
 * (NEVER `/{ruleId}/executions`).
 */
export function listAutomationExecutions(
  boardId: string,
  signal?: AbortSignal,
): Promise<BoardAutomationExecutionResponse[]> {
  return apiClient.get<BoardAutomationExecutionResponse[]>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/automation-rules/executions`,
    signal,
  );
}

export function createAutomationRule(
  boardId: string,
  request: CreateAutomationRuleRequest,
  signal?: AbortSignal,
): Promise<BoardAutomationRuleResponse> {
  return apiClient.post<BoardAutomationRuleResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/automation-rules`,
    request,
    signal,
  );
}

export function updateAutomationRule(
  boardId: string,
  ruleId: string,
  request: PatchAutomationRuleRequest,
  signal?: AbortSignal,
): Promise<BoardAutomationRuleResponse> {
  return apiClient.patch<BoardAutomationRuleResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/automation-rules/${encodeURIComponent(ruleId)}`,
    request,
    signal,
  );
}

export function deleteAutomationRule(
  boardId: string,
  ruleId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/automation-rules/${encodeURIComponent(ruleId)}`,
    signal,
  );
}

export function listRecurringTasks(
  boardId: string,
  signal?: AbortSignal,
): Promise<RecurringTaskResponse[]> {
  return apiClient.get<RecurringTaskResponse[]>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/recurring-tasks`,
    signal,
  );
}

export function createRecurringTask(
  boardId: string,
  request: CreateRecurringTaskRequest,
  signal?: AbortSignal,
): Promise<RecurringTaskResponse> {
  return apiClient.post<RecurringTaskResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/recurring-tasks`,
    request,
    signal,
  );
}

export function updateRecurringTask(
  boardId: string,
  recurringTaskId: string,
  request: PatchRecurringTaskRequest,
  signal?: AbortSignal,
): Promise<RecurringTaskResponse> {
  return apiClient.patch<RecurringTaskResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/recurring-tasks/${encodeURIComponent(recurringTaskId)}`,
    request,
    signal,
  );
}

export function deleteRecurringTask(
  boardId: string,
  recurringTaskId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/recurring-tasks/${encodeURIComponent(recurringTaskId)}`,
    signal,
  );
}

export const automationApi = {
  listAutomationRules,
  listAutomationExecutions,
  createAutomationRule,
  updateAutomationRule,
  deleteAutomationRule,
  listTaskTemplates,
  createTaskTemplate,
  updateTaskTemplate,
  deleteTaskTemplate,
  createTaskFromTemplate,
  listRecurringTasks,
  createRecurringTask,
  updateRecurringTask,
  deleteRecurringTask,
};
