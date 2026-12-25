export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER';

export const MAX_OWNED_WORKSPACES = 10;

export function normalizeWorkspaceRole(role: string | null | undefined): WorkspaceRole {
  const upper = (role ?? '').trim().toUpperCase();
  if (upper === 'OWNER' || upper === 'ADMIN' || upper === 'MEMBER') {
    return upper;
  }
  return 'MEMBER';
}

export function isWorkspaceOwner(role: string | null | undefined): boolean {
  return normalizeWorkspaceRole(role) === 'OWNER';
}

export function isWorkspaceManager(role: string | null | undefined): boolean {
  const normalized = normalizeWorkspaceRole(role);
  return normalized === 'OWNER' || normalized === 'ADMIN';
}

export interface CreateWorkspaceRequest {
  name: string;
}

/**
 * Mirrors backend `WorkspaceSettingsResponse` (T-064).
 */
export interface WorkspaceSettingsResponse {
  id: string;
  name: string;
  slug: string;
  defaultBoardId: string | null;
}

/**
 * Mirrors backend `PatchWorkspaceSettingsRequest` (T-064).
 * Unknown fields are rejected server-side; only include keys being changed.
 */
export interface PatchWorkspaceSettingsRequest {
  name?: string;
  defaultBoardId?: string | null;
}

/**
 * Mirrors backend `DeleteWorkspaceRequest` (T-064).
 * `confirmationName` must match the stored workspace name under exact NFC case-sensitive equality.
 */
export interface DeleteWorkspaceRequest {
  confirmationName: string;
}

/**
 * Mirrors backend `WorkspaceMemberSummary`.
 * Note: backend intentionally does not expose email or githubLogin in member list responses.
 */
export interface WorkspaceMemberSummary {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
  role: string;
}

export interface WorkspaceMemberPageResponse {
  items: WorkspaceMemberSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface WorkspaceInvitationSummary {
  id: string;
  workspaceId: string;
  email: string;
  role: string;
  status: string;
  invitedBy: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreateInvitationRequest {
  email: string;
  role?: 'ADMIN' | 'MEMBER';
}

export interface UpdateWorkspaceMemberRoleRequest {
  role: 'ADMIN' | 'MEMBER';
}

export interface TransferWorkspaceOwnershipRequest {
  newOwnerId: string;
}

export type GitHubRepoConnectionStatus =
  | 'PENDING'
  | 'DEGRADED'
  | 'VERIFIED'
  | 'VERIFIED_LEGACY';

/**
 * Mirrors backend `GitHubRepositoryConnectionResponse`.
 * `callbackUrl` is `null` when the deployment lacks a valid public base URL.
 */
export interface GitHubRepositoryConnectionResponse {
  id: string;
  workspaceId: string;
  boardId: string;
  repository: string;
  repositoryUrl: string;
  callbackUrl: string | null;
  status: GitHubRepoConnectionStatus | string;
  verified: boolean;
  managedSecret: boolean;
  lastDeliveryAt: string | null;
  recentFailureCount: number;
  previousSecretValidUntil: string | null;
}

export interface GitHubRepositoryConnectionListResponse {
  repositories: GitHubRepositoryConnectionResponse[];
}

/** First problem the server found, in the order an owner has to fix them. */
export type GitHubRepositoryCheckResult =
  | 'RECEIVER_DISABLED'
  | 'CALLBACK_URL_MISSING'
  | 'SECRET_UNREADABLE'
  | 'WAITING_FOR_PING'
  | 'LAST_DELIVERY_FAILED'
  | 'READY';

/** Mirrors backend `GitHubRepositoryConnectionCheckResponse`. The check never calls GitHub. */
export interface GitHubRepositoryConnectionCheckResponse {
  repositoryId: string;
  result: GitHubRepositoryCheckResult;
  healthy: boolean;
  lastDeliveryAt: string | null;
  lastDeliveryEvent: string | null;
  lastDeliveryFailed: boolean | null;
  recentFailureCount: number;
  checkedAt: string;
}

export interface RegisterGitHubRepositoryRequest {
  repository: string;
  boardId: string;
}

/**
 * Mirrors backend `CreatedGitHubRepositoryResponse`.
 * `webhookSecret` is returned exactly once and MUST NEVER be persisted or logged.
 */
export interface CreatedGitHubRepositoryResponse {
  repository: GitHubRepositoryConnectionResponse;
  webhookSecret: string;
}

/**
 * Mirrors backend `RotatedGitHubRepositorySecretResponse`.
 * `webhookSecret` is returned exactly once and MUST NEVER be persisted or logged.
 */
export interface RotatedGitHubRepositorySecretResponse {
  repository: GitHubRepositoryConnectionResponse;
  webhookSecret: string;
  previousSecretValidUntil: string;
}

/**
 * Exact backend `EventTypes` accepted by `GitOutboxOpsService.normalizeEventType`.
 */
export type GitOutboxEventType =
  | 'git.commit_linked'
  | 'git.pr_opened'
  | 'git.pr_merged';

export const GIT_OUTBOX_EVENT_TYPES: readonly GitOutboxEventType[] = [
  'git.commit_linked',
  'git.pr_opened',
  'git.pr_merged',
] as const;

/**
 * Mirrors backend `GitOutboxFailedItem`.
 * Never carries raw payloads, secrets, or actor GitHub IDs.
 */
export interface GitOutboxFailedItem {
  id: string;
  repositoryId: string | null;
  taskId: string | null;
  eventType: GitOutboxEventType | string;
  repo: string;
  attempts: number;
  occurredAt: string;
  createdAt: string;
}

export interface GitOutboxFailedPageResponse {
  items: GitOutboxFailedItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface RequeueFailedOutboxRequest {
  repositoryId?: string;
  eventType?: GitOutboxEventType;
  limit?: number;
}

export interface RequeueFailedOutboxResponse {
  requeuedCount: number;
  requeuedIds: string[];
}

export const GITHUB_REPO_NAME_REGEX =
  /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9._-]{1,100}$/;
