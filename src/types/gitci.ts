export type {
  GitCiRepositoriesResponse,
  GitCiRepository,
  GitCiTaskSummariesResponse,
  GitCiTaskSummary,
  PullRequestAvailability,
  PullRequestCheck,
  PullRequestChecksResponse,
  PullRequestPageResponse,
  PullRequestReviewer,
  PullRequestReviewState,
  PullRequestSummary,
  TaskGitCiSummary,
  TaskGitCommitSummary,
  TaskGitPrSummary,
} from '@/types/notifications';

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
  summary: import('@/types/notifications').GitCiTaskSummary | null;
  totalCommits: number;
  commits: import('@/types/notifications').TaskGitCommitSummary[];
  totalPullRequests: number;
  pullRequests: import('@/types/notifications').TaskGitPrSummary[];
  totalCiRuns: number;
  ciRuns: TaskGitCiRunItem[];
}

export const GITCI_LIMITS = {
  MAX_BATCH_TASK_IDS: 50,
  MAX_PR_PAGE_INDEX: 49,
  PR_PAGE_SIZE: 20,
  MIN_COMMITS_LIMIT: 1,
  MAX_COMMITS_LIMIT: 50,
  MIN_PRS_LIMIT: 1,
  MAX_PRS_LIMIT: 50,
  MIN_CI_RUNS_LIMIT: 1,
  MAX_CI_RUNS_LIMIT: 20,
} as const;
