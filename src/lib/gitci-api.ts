import { apiClient } from '@/lib/api-client';
import {
  GITCI_LIMITS,
  type CiFailureClusterPage,
  type GitCiRepositoriesResponse,
  type GitCiTaskSummariesResponse,
  type GitCiTaskSummary,
  type PullRequestChecksResponse,
  type PullRequestPageResponse,
  type TaskGitActivityResponse,
} from '@/types/gitci';

const STRICT_UUID_RE =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function normalizeDistinctUuids(taskIds: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const rawId of taskIds) {
    const trimmed = rawId.trim();
    if (!STRICT_UUID_RE.test(trimmed)) {
      continue;
    }
    const canonical = trimmed.toLowerCase();
    if (seen.has(canonical)) {
      continue;
    }
    seen.add(canonical);
    result.push(trimmed);
  }
  return result;
}

export function chunkTaskIds(
  taskIds: readonly string[],
  chunkSize: number = GITCI_LIMITS.MAX_BATCH_TASK_IDS,
): string[][] {
  const unique = normalizeDistinctUuids(taskIds);
  const safeSize = Math.max(1, Math.min(GITCI_LIMITS.MAX_BATCH_TASK_IDS, Math.trunc(chunkSize)));
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += safeSize) {
    chunks.push(unique.slice(i, i + safeSize));
  }
  return chunks;
}

/**
 * Fetches Git/CI badge summaries for up to 50 distinct strict UUID task IDs using
 * repeated `taskIds=` query parameters per `GitCiReadController`.
 */
export function getTaskGitSummariesChunk(
  workspaceId: string,
  taskIds: readonly string[],
  signal?: AbortSignal,
): Promise<GitCiTaskSummariesResponse> {
  const batch = normalizeDistinctUuids(taskIds).slice(0, GITCI_LIMITS.MAX_BATCH_TASK_IDS);
  if (batch.length === 0) {
    return Promise.resolve({ workspaceId, items: [] });
  }
  const qs = batch.map((id) => `taskIds=${encodeURIComponent(id)}`).join('&');
  return apiClient.get<GitCiTaskSummariesResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/task-summaries?${qs}`,
    signal,
  );
}

/**
 * Fans out arbitrarily many task IDs into sequential/parallel batches of at most 50
 * and merges results into a map keyed by `taskId`.
 */
export async function getTaskGitSummariesBatched(
  workspaceId: string,
  taskIds: readonly string[],
  signal?: AbortSignal,
): Promise<Record<string, GitCiTaskSummary>> {
  const chunks = chunkTaskIds(taskIds, GITCI_LIMITS.MAX_BATCH_TASK_IDS);
  if (chunks.length === 0) {
    return {};
  }
  const responses = await Promise.all(
    chunks.map((chunk) => getTaskGitSummariesChunk(workspaceId, chunk, signal)),
  );
  const map: Record<string, GitCiTaskSummary> = {};
  for (const response of responses) {
    for (const item of response.items) {
      map[item.taskId] = item;
    }
  }
  return map;
}

export function getGitCiRepositories(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<GitCiRepositoriesResponse> {
  return apiClient.get<GitCiRepositoriesResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/repositories`,
    signal,
  );
}

export interface GetCiFailureClustersParams {
  workspaceId: string;
  repositoryId: string;
  page?: number;
  size?: number;
}

export function getCiFailureClusters(
  params: GetCiFailureClustersParams,
  signal?: AbortSignal,
): Promise<CiFailureClusterPage> {
  const page = clampInt(params.page ?? 0, 0, GITCI_LIMITS.MAX_CLUSTER_PAGE_INDEX);
  const size = clampInt(params.size ?? 10, 1, GITCI_LIMITS.MAX_CLUSTER_PAGE_SIZE);
  const query = [
    `workspaceId=${encodeURIComponent(params.workspaceId)}`,
    `repositoryId=${encodeURIComponent(params.repositoryId)}`,
    `page=${page}`,
    `size=${size}`,
  ].join('&');
  return apiClient.get<CiFailureClusterPage>(`/api/v1/gitci/failures/clusters?${query}`, signal);
}

/** Note: singular `/pull-request` path matches `TaskPullRequestController`. */
export function getTaskPullRequests(
  workspaceId: string,
  taskId: string,
  page = 0,
  signal?: AbortSignal,
): Promise<PullRequestPageResponse> {
  const safePage = clampInt(page, 0, GITCI_LIMITS.MAX_PR_PAGE_INDEX);
  return apiClient.get<PullRequestPageResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}/pull-request?page=${safePage}`,
    signal,
  );
}

/** Note: plural `/pull-requests/{prId}/checks` path matches `TaskPullRequestController`. */
export function getPullRequestChecks(
  workspaceId: string,
  taskId: string,
  prId: string,
  signal?: AbortSignal,
): Promise<PullRequestChecksResponse> {
  return apiClient.get<PullRequestChecksResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}/pull-requests/${encodeURIComponent(prId)}/checks`,
    signal,
  );
}

export interface GetTaskGitActivityParams {
  commitsLimit?: number;
  prsLimit?: number;
  ciRunsLimit?: number;
}

export function getTaskGitActivity(
  workspaceId: string,
  taskId: string,
  params: GetTaskGitActivityParams = {},
  signal?: AbortSignal,
): Promise<TaskGitActivityResponse> {
  const commitsLimit = clampInt(
    params.commitsLimit ?? 20,
    GITCI_LIMITS.MIN_COMMITS_LIMIT,
    GITCI_LIMITS.MAX_COMMITS_LIMIT,
  );
  const prsLimit = clampInt(
    params.prsLimit ?? 20,
    GITCI_LIMITS.MIN_PRS_LIMIT,
    GITCI_LIMITS.MAX_PRS_LIMIT,
  );
  const ciRunsLimit = clampInt(
    params.ciRunsLimit ?? 10,
    GITCI_LIMITS.MIN_CI_RUNS_LIMIT,
    GITCI_LIMITS.MAX_CI_RUNS_LIMIT,
  );
  return apiClient.get<TaskGitActivityResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}/activity?commitsLimit=${commitsLimit}&prsLimit=${prsLimit}&ciRunsLimit=${ciRunsLimit}`,
    signal,
  );
}

export const gitciApi = {
  chunkTaskIds,
  getTaskGitSummariesChunk,
  getTaskGitSummariesBatched,
  getGitCiRepositories,
  getCiFailureClusters,
  getTaskPullRequests,
  getPullRequestChecks,
  getTaskGitActivity,
};
