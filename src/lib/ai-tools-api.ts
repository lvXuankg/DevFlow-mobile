import { useQuery } from '@tanstack/react-query';

import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/problem-detail';
import { taskApi } from '@/lib/task-api';
import type {
  AiBoardDraft,
  AiChecklistProposal,
  AiTaskSummary,
  CreateBoardFromDraftRequest,
} from '@/types/ai-tools';
import type { BoardResponse } from '@/types/board';

/** The backend waits up to 20s for the model, so the default client timeout is too short. */
const AI_TIMEOUT_MS = 30_000;

export function requestTaskSummary(taskId: string, signal?: AbortSignal): Promise<AiTaskSummary> {
  return apiClient.post<AiTaskSummary>(
    `/api/v1/ai/tasks/${encodeURIComponent(taskId)}/summary`,
    undefined,
    { signal, timeoutMs: AI_TIMEOUT_MS },
  );
}

export function requestChecklistProposal(
  taskId: string,
  signal?: AbortSignal,
): Promise<AiChecklistProposal> {
  return apiClient.post<AiChecklistProposal>(
    `/api/v1/ai/tasks/${encodeURIComponent(taskId)}/checklist`,
    undefined,
    { signal, timeoutMs: AI_TIMEOUT_MS },
  );
}

export function requestBoardDraft(
  workspaceId: string,
  description: string,
  signal?: AbortSignal,
): Promise<AiBoardDraft> {
  return apiClient.post<AiBoardDraft>(
    '/api/v1/ai/board-drafts',
    { workspaceId, description: description.trim() },
    { signal, timeoutMs: AI_TIMEOUT_MS },
  );
}

/** `idempotencyKey` must be a canonical UUID; the same key and body never create a second board. */
export function createBoardFromDraft(
  workspaceId: string,
  request: CreateBoardFromDraftRequest,
  idempotencyKey: string,
): Promise<BoardResponse> {
  return apiClient.post<BoardResponse>(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/boards/from-draft`,
    request,
    { idempotencyKey },
  );
}

/**
 * True when the request may have reached the server without us learning the result
 * (timeout, dropped connection, 5xx). A 4xx is a definite "not saved".
 */
export function isUnknownOutcome(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status >= 500 || error.status < 400;
}

export interface SaveChecklistResult {
  saved: string[];
  failed: string[];
  error: unknown;
}

/**
 * Saves reviewed items one by one so the server keeps their order. Items already on the
 * task are skipped, which makes a retry after a lost response safe.
 */
export async function saveReviewedChecklist(
  taskId: string,
  titles: readonly string[],
): Promise<SaveChecklistResult> {
  const result: SaveChecklistResult = { saved: [], failed: [], error: null };
  let existing: Set<string>;
  try {
    existing = new Set((await taskApi.listChecklistItems(taskId)).map((item) => item.title.trim()));
  } catch (error) {
    return { saved: [], failed: [...titles], error };
  }

  for (const title of titles) {
    if (existing.has(title)) {
      result.saved.push(title);
      continue;
    }
    try {
      await taskApi.createChecklistItem(taskId, { title });
      existing.add(title);
      result.saved.push(title);
    } catch (error) {
      result.failed.push(title);
      result.error ??= error;
    }
  }
  return result;
}

/**
 * Runs an AI proposal once when its sheet opens. Every call spends the user's AI quota, so
 * nothing refetches on its own; closing the sheet cancels the request.
 */
export function useAiProposal<T>(
  kind: 'summary' | 'checklist',
  taskId: string,
  request: (taskId: string, signal: AbortSignal) => Promise<T>,
) {
  return useQuery({
    queryKey: ['ai-tools', kind, taskId],
    queryFn: ({ signal }) => request(taskId, signal),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    networkMode: 'always',
  });
}
