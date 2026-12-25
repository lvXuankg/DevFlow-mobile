import { apiClient } from '@/lib/api-client';
import type { SuggestedFix } from '@/types/gitci';

/** Model calls regularly outlast the default 10s request timeout. */
const SUGGESTED_FIX_TIMEOUT_MS = 60_000;

/**
 * Calls `POST /api/v1/ai/tasks/{taskId}/suggested-fix`.
 * `pipelineId` is a failed attempt UUID or a provider run id; when omitted the server uses the
 * newest failed attempt linked to the task. The result is plain text and is never executed.
 */
export function requestSuggestedFix(
  taskId: string,
  pipelineId?: string | null,
  signal?: AbortSignal,
): Promise<SuggestedFix> {
  return apiClient.post<SuggestedFix>(
    `/api/v1/ai/tasks/${encodeURIComponent(taskId)}/suggested-fix`,
    pipelineId ? { pipelineId } : {},
    { signal, timeoutMs: SUGGESTED_FIX_TIMEOUT_MS },
  );
}
