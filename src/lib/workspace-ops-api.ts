import { apiClient, apiRequest } from '@/lib/api-client';
import { ApiError } from '@/lib/problem-detail';
import type {
  CreatedGitHubRepositoryResponse,
  CreateInvitationRequest,
  CreateWorkspaceRequest,
  DeleteWorkspaceRequest,
  GitHubRepositoryConnectionListResponse,
  GitOutboxEventType,
  GitOutboxFailedPageResponse,
  PatchWorkspaceSettingsRequest,
  RegisterGitHubRepositoryRequest,
  RequeueFailedOutboxRequest,
  RequeueFailedOutboxResponse,
  RotatedGitHubRepositorySecretResponse,
  TransferWorkspaceOwnershipRequest,
  UpdateWorkspaceMemberRoleRequest,
  WorkspaceInvitationSummary,
  WorkspaceMemberPageResponse,
  WorkspaceSettingsResponse,
} from '@/types/workspace-ops';
import type { WorkspaceSummary } from '@/types/auth';

/**
 * T-064 Workspace Settings (`GET/PATCH/DELETE /api/v1/workspaces/{id}`) is live in
 * sibling backend `WorkspaceSettingsController.java`. We still guard against
 * older deployments returning 404/405/501 with graceful status feedback.
 */
export const WORKSPACE_SETTINGS_T064_ENABLED = true;

/**
 * Backend gap: `GitHubRepositoryOnboardingController` currently exposes only
 * `GET`, `POST`, and `POST /{id}/rotate-secret` (no DELETE disconnect or POST /test).
 */
export const GITHUB_WEBHOOK_TEST_AND_DISCONNECT_ENABLED = false;

export const workspaceOpsKeys = {
  workspaces: ['workspaces', 'list'] as const,
  settings: (workspaceId: string) => ['workspaces', workspaceId, 'settings'] as const,
  members: (workspaceId: string, q = '', page = 0, size = 20) =>
    ['workspaces', workspaceId, 'members', { q, page, size }] as const,
  membersRoot: (workspaceId: string) => ['workspaces', workspaceId, 'members'] as const,
  invitations: (workspaceId: string) => ['workspaces', workspaceId, 'invitations'] as const,
  githubRepos: (workspaceId: string) => ['gitci', 'repositories', workspaceId] as const,
  outboxFailedRoot: (workspaceId: string) =>
    ['gitci', 'outbox-failed', workspaceId] as const,
  outboxFailed: (
    workspaceId: string,
    params: { repositoryId?: string; eventType?: string; page?: number; size?: number },
  ) => ['gitci', 'outbox-failed', workspaceId, params] as const,
} as const;

export function isUnsupportedEndpointError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 404 || error.status === 405 || error.status === 501)
  );
}

export function listWorkspaces(signal?: AbortSignal): Promise<WorkspaceSummary[]> {
  return apiClient.get<WorkspaceSummary[]>('/api/v1/auth/workspaces', signal);
}

export function createWorkspace(
  request: CreateWorkspaceRequest,
  signal?: AbortSignal,
): Promise<WorkspaceSummary> {
  return apiClient.post<WorkspaceSummary>(
    '/api/v1/auth/workspaces',
    { name: request.name.trim() },
    signal,
  );
}

export function getWorkspaceSettings(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<WorkspaceSettingsResponse> {
  return apiClient.get<WorkspaceSettingsResponse>(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/settings`,
    signal,
  );
}

export function patchWorkspaceSettings(
  workspaceId: string,
  request: PatchWorkspaceSettingsRequest,
  signal?: AbortSignal,
): Promise<WorkspaceSettingsResponse> {
  const payload: PatchWorkspaceSettingsRequest = {};
  if (Object.prototype.hasOwnProperty.call(request, 'name') && request.name !== undefined) {
    payload.name = request.name.trim();
  }
  if (Object.prototype.hasOwnProperty.call(request, 'defaultBoardId')) {
    payload.defaultBoardId = request.defaultBoardId;
  }
  return apiClient.patch<WorkspaceSettingsResponse>(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}`,
    payload,
    signal,
  );
}

export function deleteWorkspace(
  workspaceId: string,
  request: DeleteWorkspaceRequest,
  signal?: AbortSignal,
): Promise<void> {
  return apiRequest<void>(`/api/v1/workspaces/${encodeURIComponent(workspaceId)}`, {
    method: 'DELETE',
    body: { confirmationName: request.confirmationName },
    signal,
  });
}

export interface ListMembersParams {
  q?: string;
  page?: number;
  size?: number;
}

export function listWorkspaceMembers(
  workspaceId: string,
  params: ListMembersParams = {},
  signal?: AbortSignal,
): Promise<WorkspaceMemberPageResponse> {
  const query = new URLSearchParams();
  query.set('q', params.q ?? '');
  query.set('page', String(params.page ?? 0));
  query.set('size', String(params.size ?? 20));
  return apiClient.get<WorkspaceMemberPageResponse>(
    `/api/v1/auth/workspaces/${encodeURIComponent(workspaceId)}/members?${query.toString()}`,
    signal,
  );
}

export function updateMemberRole(
  workspaceId: string,
  memberId: string,
  request: UpdateWorkspaceMemberRoleRequest,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.patch<void>(
    `/api/v1/auth/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}/role`,
    { role: request.role },
    signal,
  );
}

export function removeWorkspaceMember(
  workspaceId: string,
  memberId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/auth/workspaces/${encodeURIComponent(workspaceId)}/members/${encodeURIComponent(memberId)}`,
    signal,
  );
}

export function transferWorkspaceOwnership(
  workspaceId: string,
  request: TransferWorkspaceOwnershipRequest,
  signal?: AbortSignal,
): Promise<WorkspaceSummary> {
  return apiClient.post<WorkspaceSummary>(
    `/api/v1/auth/workspaces/${encodeURIComponent(workspaceId)}/transfer-ownership`,
    { newOwnerId: request.newOwnerId },
    signal,
  );
}

export function listWorkspaceInvitations(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<WorkspaceInvitationSummary[]> {
  return apiClient.get<WorkspaceInvitationSummary[]>(
    `/api/v1/auth/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
    signal,
  );
}

export function createWorkspaceInvitation(
  workspaceId: string,
  request: CreateInvitationRequest,
  signal?: AbortSignal,
): Promise<WorkspaceInvitationSummary> {
  return apiClient.post<WorkspaceInvitationSummary>(
    `/api/v1/auth/workspaces/${encodeURIComponent(workspaceId)}/invitations`,
    {
      email: request.email.trim().toLowerCase(),
      role: request.role ?? 'MEMBER',
    },
    signal,
  );
}

export function revokeWorkspaceInvitation(
  workspaceId: string,
  invitationId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/auth/workspaces/${encodeURIComponent(workspaceId)}/invitations/${encodeURIComponent(invitationId)}`,
    signal,
  );
}

export function listGitHubRepositories(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<GitHubRepositoryConnectionListResponse> {
  return apiClient.get<GitHubRepositoryConnectionListResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/repositories`,
    signal,
  );
}

/**
 * Registers a GitHub repository. Returns a one-time plaintext `webhookSecret`.
 * Sends `Cache-Control: no-store` and MUST NOT be stored in TanStack Query cache or disk.
 */
export function registerGitHubRepository(
  workspaceId: string,
  request: RegisterGitHubRepositoryRequest,
  signal?: AbortSignal,
): Promise<CreatedGitHubRepositoryResponse> {
  return apiClient.post<CreatedGitHubRepositoryResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/repositories`,
    {
      repository: request.repository.trim(),
      boardId: request.boardId,
    },
    {
      signal,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

/**
 * Rotates a repository webhook secret. Returns a one-time plaintext `webhookSecret`
 * with a 24h overlap window (`previousSecretValidUntil`). NEVER persist or log it.
 */
export function rotateGitHubRepositorySecret(
  workspaceId: string,
  repositoryId: string,
  signal?: AbortSignal,
): Promise<RotatedGitHubRepositorySecretResponse> {
  return apiClient.post<RotatedGitHubRepositorySecretResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/repositories/${encodeURIComponent(repositoryId)}/rotate-secret`,
    undefined,
    {
      signal,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export interface ListFailedOutboxParams {
  page?: number;
  size?: number;
  repositoryId?: string;
  eventType?: GitOutboxEventType;
}

export function listFailedOutboxEvents(
  workspaceId: string,
  params: ListFailedOutboxParams = {},
  signal?: AbortSignal,
): Promise<GitOutboxFailedPageResponse> {
  const query = new URLSearchParams();
  query.set('page', String(params.page ?? 0));
  query.set('size', String(Math.min(50, Math.max(1, params.size ?? 20))));
  if (params.repositoryId) {
    query.set('repositoryId', params.repositoryId);
  }
  if (params.eventType) {
    query.set('eventType', params.eventType);
  }
  return apiClient.get<GitOutboxFailedPageResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/outbox/failed?${query.toString()}`,
    signal,
  );
}

export function requeueOutboxEvent(
  workspaceId: string,
  eventId: string,
  signal?: AbortSignal,
): Promise<RequeueFailedOutboxResponse> {
  return apiClient.post<RequeueFailedOutboxResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/outbox/failed/${encodeURIComponent(eventId)}/requeue`,
    undefined,
    signal,
  );
}

export function requeueAllFailedOutbox(
  workspaceId: string,
  request: RequeueFailedOutboxRequest = {},
  signal?: AbortSignal,
): Promise<RequeueFailedOutboxResponse> {
  const payload: RequeueFailedOutboxRequest = {};
  if (request.repositoryId) {
    payload.repositoryId = request.repositoryId;
  }
  if (request.eventType) {
    payload.eventType = request.eventType;
  }
  if (request.limit !== undefined) {
    payload.limit = Math.min(100, Math.max(1, Math.trunc(request.limit)));
  }
  return apiClient.post<RequeueFailedOutboxResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/outbox/failed/requeue`,
    payload,
    signal,
  );
}

export const workspaceOpsApi = {
  listWorkspaces,
  createWorkspace,
  getWorkspaceSettings,
  patchWorkspaceSettings,
  deleteWorkspace,
  listWorkspaceMembers,
  updateMemberRole,
  removeWorkspaceMember,
  transferWorkspaceOwnership,
  listWorkspaceInvitations,
  createWorkspaceInvitation,
  revokeWorkspaceInvitation,
  listGitHubRepositories,
  registerGitHubRepository,
  rotateGitHubRepositorySecret,
  listFailedOutboxEvents,
  requeueOutboxEvent,
  requeueAllFailedOutbox,
};
