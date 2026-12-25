export interface GitCiRepository {
  id: string;
  workspaceId: string;
  boardId: string;
  repository: string;
  repositoryUrl: string;
  callbackUrl: string | null;
  status: string;
  verified: boolean;
  managedSecret: boolean;
  lastDeliveryAt: string | null;
  recentFailureCount: number;
  previousSecretValidUntil: string | null;
}

export interface GitCiRepositoriesResponse {
  repositories: GitCiRepository[];
}

export type CiFailureMatchMethod = 'SEED' | 'STACK_HASH' | 'VECTOR';

export interface CiFailureAttempt {
  failureId: string;
  runId: string;
  runAttempt: number;
  occurredAt: string;
  method: CiFailureMatchMethod;
  similarity: number | null;
}

export interface CiFailureClusterItem {
  clusterId: string;
  label: string;
  count: number;
  latestAt: string;
  method: CiFailureMatchMethod;
  similarity: number | null;
  attempts: CiFailureAttempt[];
}

export interface CiFailureClusterPage {
  items: CiFailureClusterItem[];
  hasNext: boolean;
}

export interface TaskGitCommitSummary {
  sha: string;
  shortSha: string;
  messagePreview: string;
  url: string;
  committedAt: string;
  repositoryName: string;
}

export interface TaskGitPrSummary {
  prNumber: number;
  title: string;
  status: string;
  url: string;
  sourceBranch: string;
  updatedAt: string;
  repositoryName: string;
}

export interface TaskGitCiSummary {
  status: string;
  providerConclusion: string | null;
  failedRunCount: number;
  runId: string | null;
  runAttempt: number;
  commitSha: string | null;
  repositoryName: string | null;
  url: string | null;
  finishedAt: string | null;
  staleForLatestCommit: boolean;
}

export interface GitCiTaskSummary {
  taskId: string;
  commitCount: number;
  latestCommit: TaskGitCommitSummary | null;
  prCount: number;
  openPrCount: number;
  primaryPr: TaskGitPrSummary | null;
  ci: TaskGitCiSummary | null;
}

export interface GitCiTaskSummariesResponse {
  workspaceId: string;
  items: GitCiTaskSummary[];
}

export interface PullRequestSummary {
  id: string;
  prNumber: number;
  title: string;
  status: string;
  repositoryName: string;
  url: string;
}

export interface PullRequestPageResponse {
  workspaceId: string;
  taskId: string;
  page: number;
  hasMore: boolean;
  pullRequests: PullRequestSummary[];
}

export type PullRequestAvailability = 'AVAILABLE' | 'NOT_CONFIGURED' | 'UNAVAILABLE';

export type PullRequestReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'PENDING';

export interface PullRequestReviewer {
  login: string;
  state: PullRequestReviewState;
}

export interface PullRequestCheck {
  id: string;
  name: string;
  status: string;
  conclusion: string | null;
  durationMillis: number | null;
  logUrl: string | null;
  checkUrl: string | null;
}

export interface PullRequestChecksResponse {
  workspaceId: string;
  taskId: string;
  prId: string;
  headSha: string;
  reviewAvailability: PullRequestAvailability;
  checksAvailability: PullRequestAvailability;
  reviewers: PullRequestReviewer[];
  checks: PullRequestCheck[];
}

export const PULL_REQUEST_STATUSES = ['OPEN', 'MERGED', 'CLOSED'] as const;
export type PullRequestStatus = (typeof PULL_REQUEST_STATUSES)[number];

export const CI_STATUSES = [
  'PENDING',
  'RUNNING',
  'SUCCESS',
  'FAILED',
  'CANCELLED',
  'SKIPPED',
  'TIMED_OUT',
  'ACTION_REQUIRED',
  'NEUTRAL',
  'STALE',
  'UNKNOWN',
] as const;
export type CiStatus = (typeof CI_STATUSES)[number];

export interface TaskGitCiRunItem {
  status: CiStatus;
  providerConclusion: string | null;
  runId: string;
  runAttempt: number;
  commitSha: string;
  repositoryId: string | null;
  repositoryName: string;
  failureId: string | null;
  url: string | null;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface TaskGitActivityResponse {
  workspaceId: string;
  taskId: string;
  summary: GitCiTaskSummary | null;
  totalCommits: number;
  commits: TaskGitCommitSummary[];
  totalPullRequests: number;
  pullRequests: TaskGitPrSummary[];
  totalCiRuns: number;
  ciRuns: TaskGitCiRunItem[];
}

export type SuggestedFixConfidence = 'LOW' | 'MEDIUM' | 'HIGH';

/** Response of `POST /api/v1/ai/tasks/{taskId}/suggested-fix`. All text is plain text. */
export interface SuggestedFix {
  workspaceId: string;
  taskId: string;
  pipelineId: string;
  providerRunId: string | null;
  runAttempt: number | null;
  summary: string;
  steps: string[];
  diff: string | null;
  confidence: SuggestedFixConfidence;
  caveats: string[];
}

export const GITCI_LIMITS = {
  MAX_BATCH_TASK_IDS: 50,
  MAX_PR_PAGE_INDEX: 49,
  PR_PAGE_SIZE: 20,
  MAX_CLUSTER_PAGE_INDEX: 10_000,
  MAX_CLUSTER_PAGE_SIZE: 50,
  MIN_COMMITS_LIMIT: 1,
  MAX_COMMITS_LIMIT: 50,
  MIN_PRS_LIMIT: 1,
  MAX_PRS_LIMIT: 50,
  MIN_CI_RUNS_LIMIT: 1,
  MAX_CI_RUNS_LIMIT: 20,
} as const;
