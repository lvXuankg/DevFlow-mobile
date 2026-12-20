export type NotificationType =
  | 'ci.task_failed'
  | 'ci.failure_summarized'
  | 'risk.deadline_flagged'
  | 'task.assigned'
  | 'task.created'
  | 'task.commented'
  | 'task.comment_mentioned'
  | 'task.status_changed'
  | 'task.watcher_subscribed'
  | 'git.pr_opened'
  | 'git.pr_merged'
  | 'system';

export interface NotificationResponse {
  id: string;
  eventId: string;
  workspaceId: string | null;
  type: NotificationType | string;
  title: string;
  content: string;
  referenceId: string | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationPage {
  content: NotificationResponse[];
  page: number;
  size: number;
  hasNext: boolean;
}

export interface UnreadCountResponse {
  count: number;
}

export interface ReadAllResponse {
  updated: number;
}

export type NotificationCategory =
  | 'ASSIGNMENT'
  | 'COMMENT'
  | 'MENTION'
  | 'CI_FAILURE'
  | 'DEADLINE_RISK';

export type EmailMode = 'OFF' | 'IMMEDIATE' | 'DAILY';

export interface NotificationChannelPreference {
  inApp: boolean;
  email: EmailMode;
}

export interface NotificationPreferences {
  version: number;
  zoneId: string;
  digestTime: string;
  channels: Record<NotificationCategory, NotificationChannelPreference>;
  pushEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  criticalBypassEnabled: boolean;
  snoozeUntil: string | null;
}

/**
 * Exact PUT /api/v1/notifications/preferences payload.
 * Backend rejects unknown keys (`@JsonAnySetter`), requires all 5 categories,
 * and preserves existing push/DND fields when omitted.
 */
export interface UpdateNotificationPreferencesRequest {
  version: number;
  zoneId: string;
  digestTime: string;
  channels: Record<NotificationCategory, NotificationChannelPreference>;
  pushEnabled?: boolean;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  criticalBypassEnabled?: boolean;
  snoozeUntil?: string | null;
  clearSnooze?: boolean;
}

export type MuteScope = 'WORKSPACE' | 'BOARD' | 'TASK';

export interface NotificationMuteResponse {
  workspaceId: string;
  scope: MuteScope;
  targetId: string;
  createdAt: string;
}

export interface NotificationMuteStatusResponse {
  muted: boolean;
  effectiveMuted: boolean;
}

export interface SetMuteRequest {
  workspaceId: string;
  scope: MuteScope;
  targetId: string;
  muted: boolean;
}

export interface DigestPreviewItem {
  category: NotificationCategory;
  occurredAt: string;
  workspaceId: string | null;
  taskId: string | null;
}

export interface DigestPreviewResponse {
  zoneId: string;
  localDate: string;
  scheduledAt: string;
  total: number;
  items: DigestPreviewItem[];
  truncated: boolean;
}

export type NotificationDevicePlatform = 'IOS' | 'ANDROID';

export interface RegisterDeviceRequest {
  token: string;
  platform: NotificationDevicePlatform;
  deviceName?: string;
}

export interface NotificationDeviceResponse {
  id: string;
  platform: NotificationDevicePlatform;
  deviceName: string | null;
  tokenPreview: string;
  createdAt: string;
  lastSeenAt: string | null;
}

// ---------------------------------------------------------------------------
// Triage & Git/CI fan-out DTOs
// ---------------------------------------------------------------------------

export type TaskColumnStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface MyTaskItem {
  taskId: string;
  taskKey: string;
  title: string;
  columnId: string;
  boardId: string;
  boardName: string;
  workspaceId: string;
  workspaceName: string;
  status: TaskColumnStatus;
  priority: TaskPriority;
  dueDate: string | null;
}

export interface MyTasksPage {
  items: MyTaskItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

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
