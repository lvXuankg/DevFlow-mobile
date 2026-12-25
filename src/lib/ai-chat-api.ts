import type { QueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import {
  AI_CHAT_LIMITS,
  type ProjectQueryAnswerDto,
  type ProjectQueryRequestDto,
  type ProposedTaskDto,
  type TaskBreakdownProposalDto,
  type TaskBreakdownRequestDto,
} from '@/types/ai-chat';
import type { TaskPriority } from '@/types/board';
import type { ChatStreamMessage } from '@/types/realtime';
import type { TaskResponse } from '@/types/task';

export const DEFAULT_RATE_LIMIT_SECONDS = AI_CHAT_LIMITS.RATE_LIMIT_FALLBACK_SECONDS;

export function parseProposalList(metadata: Record<string, unknown> | null | undefined): ProposedTaskDto[] {
  if (!metadata || !Array.isArray(metadata.proposals)) {
    return [];
  }

  const parsed: ProposedTaskDto[] = [];
  for (const entry of metadata.proposals) {
    if (typeof entry !== 'object' || entry === null) {
      continue;
    }
    const candidate = entry as Record<string, unknown>;
    if (typeof candidate.title !== 'string' || candidate.title.trim().length === 0) {
      continue;
    }
    const description =
      typeof candidate.description === 'string' ? candidate.description : '';
    const checklist = Array.isArray(candidate.checklist)
      ? candidate.checklist.filter(
          (item): item is string =>
            typeof item === 'string' && item.trim().length > 0,
        )
      : [];
    parsed.push({
      title: candidate.title.trim().slice(0, AI_CHAT_LIMITS.MAX_PROPOSED_TITLE_LENGTH),
      description: description.slice(0, AI_CHAT_LIMITS.MAX_PROPOSED_DESCRIPTION_LENGTH),
      checklist: checklist.slice(0, AI_CHAT_LIMITS.MAX_CHECKLIST_ITEMS),
    });
  }
  return parsed;
}

export function extractChatErrorCode(frame: Pick<ChatStreamMessage, 'metadata'>): string {
  const raw = frame.metadata?.code;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return 'AI_CHAT_FAILED';
}

export function extractChatRetryAfterSeconds(
  frame: Pick<ChatStreamMessage, 'metadata'>,
): number | undefined {
  const raw = frame.metadata?.retryAfterSeconds;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.ceil(raw);
  }
  return undefined;
}

export function isAiRateLimitCode(code: string | null | undefined): boolean {
  return code === 'RATE_LIMITED' || code === 'AI_RATE_LIMITED' || code === 'RATE_LIMIT_EXCEEDED';
}

export function resolveRetryAfterSeconds(error: unknown): number | undefined {
  if (error instanceof ApiError) {
    const retryAfter = error.problem?.retryAfterSeconds;
    if (typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter > 0) {
      return Math.ceil(retryAfter);
    }
    if (error.status === 429 || isAiRateLimitCode(error.code)) {
      return DEFAULT_RATE_LIMIT_SECONDS;
    }
  }
  return undefined;
}

/**
 * Calls `POST /api/v1/ai/task-breakdown` (T-032). Returns proposal only; never writes tasks.
 */
export function requestTaskBreakdown(
  request: TaskBreakdownRequestDto,
  signal?: AbortSignal,
): Promise<TaskBreakdownProposalDto> {
  return apiClient.post<TaskBreakdownProposalDto>(
    '/api/v1/ai/task-breakdown',
    {
      workspaceId: request.workspaceId,
      description: request.description.trim(),
    },
    { signal, timeoutMs: 30_000 },
  );
}

/**
 * Calls `POST /api/v1/ai/project-query` (T-033) as REST fallback when STOMP is unavailable.
 * Note: backend DTO expects `{ projectId, question }` (NOT `workspaceId`).
 */
export function requestProjectQuery(
  request: ProjectQueryRequestDto,
  signal?: AbortSignal,
): Promise<ProjectQueryAnswerDto> {
  return apiClient.post<ProjectQueryAnswerDto>(
    '/api/v1/ai/project-query',
    {
      projectId: request.projectId,
      question: request.question.trim().slice(0, AI_CHAT_LIMITS.MAX_PROJECT_QUERY_LENGTH),
    },
    { signal, timeoutMs: 30_000 },
  );
}

export interface CreateConfirmedProposalTaskInput {
  columnId: string;
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  storyPoints?: number | null;
  checklist?: readonly string[];
  signal?: AbortSignal;
}

export interface CreatedProposalTask {
  task: TaskResponse;
  /** Checklist titles the server did not save; the task itself exists. */
  failedChecklist: string[];
}

/**
 * Saves checklist items one by one so the server keeps their order.
 * Returns the titles that were not saved, so the caller can offer a retry.
 */
export async function saveProposalChecklist(
  taskId: string,
  items: readonly string[],
  signal?: AbortSignal,
): Promise<string[]> {
  const failed: string[] = [];
  for (const rawItem of items.slice(0, AI_CHAT_LIMITS.MAX_CHECKLIST_ITEMS)) {
    const title = rawItem.trim();
    if (title.length === 0) {
      continue;
    }
    try {
      await taskApi.createChecklistItem(taskId, { title }, signal);
    } catch {
      failed.push(title);
    }
  }
  return failed;
}

/**
 * Creates a task ONLY after explicit user confirmation via `POST /api/v1/columns/{columnId}/tasks`,
 * then its checklist. A checklist failure never rejects: it is reported in `failedChecklist`.
 */
export async function createConfirmedProposalTask(
  input: CreateConfirmedProposalTaskInput,
): Promise<CreatedProposalTask> {
  const title = input.title.trim().slice(0, AI_CHAT_LIMITS.MAX_PROPOSED_TITLE_LENGTH);
  const task = await taskApi.createTask(
    input.columnId,
    {
      title,
      description: input.description?.trim() ? input.description.trim() : null,
      priority: input.priority ?? 'MEDIUM',
      ...(input.storyPoints !== undefined ? { storyPoints: input.storyPoints } : {}),
    },
    input.signal,
  );

  const failedChecklist = await saveProposalChecklist(
    task.id,
    input.checklist ?? [],
    input.signal,
  );

  return { task, failedChecklist };
}

/**
 * Invalidates board columns/tasks, backlog, and my-tasks caches after confirming AI task creation.
 */
export async function invalidateCachesAfterProposalCreate(
  client: QueryClient,
  boardId: string | null,
): Promise<void> {
  const invalidations: Promise<unknown>[] = [
    client.invalidateQueries({ queryKey: ['tasks', 'me'] }),
  ];
  if (boardId) {
    invalidations.push(
      client.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) }),
      client.invalidateQueries({ queryKey: queryKeys.boards.columns(boardId) }),
      client.invalidateQueries({ queryKey: queryKeys.boards.detail(boardId) }),
      client.invalidateQueries({ queryKey: queryKeys.sprints.backlog(boardId) }),
      client.invalidateQueries({ queryKey: ['boards', boardId, 'backlog'] }),
    );
  }
  await Promise.allSettled(invalidations);
}

export const aiChatApi = {
  parseProposalList,
  extractChatErrorCode,
  extractChatRetryAfterSeconds,
  isAiRateLimitCode,
  resolveRetryAfterSeconds,
  requestTaskBreakdown,
  requestProjectQuery,
  createConfirmedProposalTask,
  saveProposalChecklist,
  invalidateCachesAfterProposalCreate,
};
