import { apiClient, apiRequest, postSessionRotation } from '@/lib/api-client';
import { getSessionPlatformHeaders } from '@/lib/device-info';
import { API_BASE_URL } from '@/lib/env';
import type {
  BlockingWorkspace,
  ChangePasswordRequest,
  CreatedPersonalAccessTokenResponse,
  CreatePersonalAccessTokenRequest,
  DeleteAccountRequest,
  GitHubAccountAuthorizeRequest,
  MfaEnrollmentResponse,
  MfaRecoveryCodesResponse,
  MfaStatusResponse,
  MobileOAuthCompletionResponse,
  OAuthStartResponse,
  PersonalAccessTokenSummary,
  SessionPage,
  SignInMethodsResponse,
  UpdateProfileRequest,
} from '@/types/account';
import type {
  AuthResponse,
  MobileOAuthExchangeRequest,
  UserSummary,
  WorkspaceSummary,
} from '@/types/auth';

export const accountQueryKeys = {
  me: ['auth', 'me'] as const,
  signInMethods: ['auth', 'me', 'sign-in-methods'] as const,
  tokens: ['auth', 'tokens'] as const,
  sessions: ['auth', 'sessions'] as const,
  mfa: ['auth', 'me', 'mfa'] as const,
  blockingWorkspaces: ['auth', 'me', 'blocking-workspaces'] as const,
} as const;

export function getMcpSseUrl(baseUrl: string = API_BASE_URL): string {
  const normalized = baseUrl.trim().replace(/\/+$/, '');
  return `${normalized}/sse`;
}

export function buildMcpJsonConfig(
  tokenPlaceholderOrPlaintext: string,
  baseUrl: string = API_BASE_URL,
): string {
  const config = {
    mcpServers: {
      devflow: {
        url: getMcpSseUrl(baseUrl),
        headers: {
          Authorization: `Bearer ${tokenPlaceholderOrPlaintext}`,
        },
      },
    },
  };
  return JSON.stringify(config, null, 2);
}

export function getCurrentUser(signal?: AbortSignal): Promise<UserSummary> {
  return apiClient.get<UserSummary>('/api/v1/auth/me', signal);
}

export function getSignInMethods(signal?: AbortSignal): Promise<SignInMethodsResponse> {
  return apiClient.get<SignInMethodsResponse>('/api/v1/auth/me/sign-in-methods', signal);
}

/** Starts linking or re-authentication; the server ties the flow to the signed-in user. */
export function authorizeGitHubAccountFlow(
  request: GitHubAccountAuthorizeRequest,
  signal?: AbortSignal,
): Promise<OAuthStartResponse> {
  return apiClient.post<OAuthStartResponse>('/api/v1/auth/oauth/mobile/authorize', request, {
    signal,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/** Redeems the callback code. `reauthToken` is present only for `REAUTH` and is single use. */
export function completeGitHubAccountFlow(
  request: MobileOAuthExchangeRequest,
  signal?: AbortSignal,
): Promise<MobileOAuthCompletionResponse> {
  return apiClient.post<MobileOAuthCompletionResponse>(
    '/api/v1/auth/oauth/mobile/complete',
    request,
    { signal, headers: { 'Cache-Control': 'no-store' } },
  );
}

export function unlinkGitHubIdentity(signal?: AbortSignal): Promise<void> {
  return apiClient.delete<void>('/api/v1/auth/identities/github', signal);
}

export function listPersonalAccessTokens(
  signal?: AbortSignal,
): Promise<PersonalAccessTokenSummary[]> {
  return apiClient.get<PersonalAccessTokenSummary[]>('/api/v1/auth/tokens', signal);
}

/**
 * Creates a PAT. The plaintext `dfp_...` token is returned ONLY in this response.
 * Sends `Cache-Control: no-store` and MUST NEVER be persisted or logged.
 */
export function createPersonalAccessToken(
  request: CreatePersonalAccessTokenRequest,
  signal?: AbortSignal,
): Promise<CreatedPersonalAccessTokenResponse> {
  return apiClient.post<CreatedPersonalAccessTokenResponse>(
    '/api/v1/auth/tokens',
    {
      name: request.name.trim(),
      expiresInDays: request.expiresInDays,
    },
    {
      signal,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export function revokePersonalAccessToken(
  tokenId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/auth/tokens/${encodeURIComponent(tokenId)}`,
    signal,
  );
}

/**
 * GDPR permanent account erasure (`DELETE /api/v1/auth/me`).
 * Returns `204` on success, `403 REAUTHENTICATION_FAILED`, or
 * `409 WORKSPACE_OWNERSHIP_TRANSFER_REQUIRED`.
 */
export function deleteAccount(
  request: DeleteAccountRequest,
  signal?: AbortSignal,
): Promise<void> {
  const body: DeleteAccountRequest = request.password
    ? { password: request.password }
    : { reauthToken: request.reauthToken };

  return apiRequest<void>('/api/v1/auth/me', {
    method: 'DELETE',
    body,
    signal,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/**
 * Proactively detects owned workspaces that contain other members (`totalElements > 1`)
 * so MOD-43 can display the Owner-Transfer Blocker before deletion is attempted.
 */
export async function fetchOwnedBlockingWorkspaces(
  workspaces: readonly WorkspaceSummary[],
  signal?: AbortSignal,
): Promise<BlockingWorkspace[]> {
  const owned = workspaces.filter(
    (ws) => ws.role.trim().toUpperCase() === 'OWNER',
  );
  if (owned.length === 0) {
    return [];
  }

  const results = await Promise.allSettled(
    owned.map(async (ws): Promise<BlockingWorkspace | null> => {
      const page = await apiClient.get<{ totalElements: number }>(
        `/api/v1/auth/workspaces/${encodeURIComponent(ws.id)}/members?page=0&size=1`,
        signal,
      );
      const otherMembers = Math.max(0, (page.totalElements ?? 1) - 1);
      if (otherMembers > 0) {
        return {
          id: ws.id,
          name: ws.name,
          otherMembers,
        };
      }
      return null;
    }),
  );

  const blockers: BlockingWorkspace[] = [];
  for (const res of results) {
    if (res.status === 'fulfilled' && res.value !== null) {
      blockers.push(res.value);
    }
  }
  return blockers;
}

export function listSessions(
  params: { limit?: number; cursor?: string | null } = {},
  signal?: AbortSignal,
): Promise<SessionPage> {
  const query = new URLSearchParams();
  query.set('limit', String(Math.min(50, Math.max(1, params.limit ?? 20))));
  if (params.cursor) {
    query.set('cursor', params.cursor);
  }
  return apiClient.get<SessionPage>(
    `/api/v1/auth/me/sessions?${query.toString()}`,
    {
      signal,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export function revokeSession(sessionId: string, signal?: AbortSignal): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/auth/me/sessions/${encodeURIComponent(sessionId)}`,
    signal,
  );
}

export async function revokeAllOtherSessions(
  sessions: readonly { sessionId: string; current: boolean | null }[],
  signal?: AbortSignal,
): Promise<{ revokedCount: number; failedCount: number }> {
  const targets = sessions.filter((session) => session.current !== true);
  if (targets.length === 0) {
    return { revokedCount: 0, failedCount: 0 };
  }
  const outcomes = await Promise.allSettled(
    targets.map((session) => revokeSession(session.sessionId, signal)),
  );
  let revokedCount = 0;
  let failedCount = 0;
  for (const outcome of outcomes) {
    if (outcome.status === 'fulfilled') {
      revokedCount += 1;
    } else {
      failedCount += 1;
    }
  }
  return { revokedCount, failedCount };
}

/**
 * Updates display name and/or avatar (`PATCH /api/v1/auth/me`). Omitted fields stay unchanged;
 * an empty `avatarUrl` clears the avatar.
 */
export function patchProfile(
  request: UpdateProfileRequest,
  signal?: AbortSignal,
): Promise<UserSummary> {
  return apiClient.patch<UserSummary>('/api/v1/auth/me', request, signal);
}

/**
 * Changes the password (`POST /api/v1/auth/change-password`). The backend revokes every session and
 * PAT and returns a fresh session for this device, which is stored before this resolves.
 */
export function changePassword(
  request: ChangePasswordRequest,
  signal?: AbortSignal,
): Promise<AuthResponse> {
  return postSessionRotation('/api/v1/auth/change-password', request, {
    signal,
    headers: { ...getSessionPlatformHeaders(), 'Cache-Control': 'no-store' },
  });
}

const NO_STORE = { 'Cache-Control': 'no-store' } as const;

export function getMfaStatus(signal?: AbortSignal): Promise<MfaStatusResponse> {
  return apiClient.get<MfaStatusResponse>('/api/v1/auth/me/mfa', { signal, headers: NO_STORE });
}

/** Proves the password and returns a short-lived authenticator secret. */
export function startMfaEnrollment(
  password: string,
  signal?: AbortSignal,
): Promise<MfaEnrollmentResponse> {
  return apiClient.post<MfaEnrollmentResponse>(
    '/api/v1/auth/me/mfa/enrollment',
    { password },
    { signal, headers: NO_STORE },
  );
}

/** Turns MFA on. The server revokes every session, including this one, before it answers. */
export function confirmMfaEnrollment(
  enrollmentId: string,
  code: string,
  signal?: AbortSignal,
): Promise<MfaRecoveryCodesResponse> {
  return apiClient.post<MfaRecoveryCodesResponse>(
    '/api/v1/auth/me/mfa/enrollment/confirm',
    { enrollmentId, code },
    { signal, headers: NO_STORE },
  );
}

/** Invalidates the old recovery codes and returns a new set. Keeps the current sessions. */
export function replaceMfaRecoveryCodes(
  code: string,
  signal?: AbortSignal,
): Promise<MfaRecoveryCodesResponse> {
  return apiClient.post<MfaRecoveryCodesResponse>(
    '/api/v1/auth/me/mfa/recovery-codes/replace',
    { code },
    { signal, headers: NO_STORE },
  );
}

export const accountApi = {
  getCurrentUser,
  getSignInMethods,
  authorizeGitHubAccountFlow,
  completeGitHubAccountFlow,
  unlinkGitHubIdentity,
  listPersonalAccessTokens,
  createPersonalAccessToken,
  revokePersonalAccessToken,
  deleteAccount,
  fetchOwnedBlockingWorkspaces,
  listSessions,
  revokeSession,
  revokeAllOtherSessions,
  patchProfile,
  changePassword,
  getMfaStatus,
  startMfaEnrollment,
  confirmMfaEnrollment,
  replaceMfaRecoveryCodes,
};
