import type { MobileOAuthAuthorizeRequest } from '@/types/auth';

/**
 * Mirrors backend `SignInMethodsResponse`.
 * `github` is `null` when no GitHub account is linked. GitHub emails are never returned.
 */
export interface SignInMethodsResponse {
  hasPassword: boolean;
  github: {
    login: string;
    linkedAt: string;
  } | null;
}

/**
 * Mirrors backend `PersonalAccessTokenSummary`. Never contains the plaintext token.
 */
export interface PersonalAccessTokenSummary {
  id: string;
  name: string;
  tokenPrefix: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  expired: boolean;
}

export interface CreatePersonalAccessTokenRequest {
  name: string;
  /** Lifetime in days (1..365), or `null` for a non-expiring token. */
  expiresInDays: number | null;
}

/**
 * Mirrors backend `CreatedPersonalAccessTokenResponse`.
 * `token` is returned exactly once and MUST NEVER be persisted or logged.
 */
export interface CreatedPersonalAccessTokenResponse {
  id: string;
  name: string;
  token: string;
  tokenPrefix: string;
  expiresAt: string | null;
  createdAt: string;
}

export type PatExpiryOption = '30d' | '90d' | '1y' | 'never';

export const PAT_EXPIRY_DAYS: Record<PatExpiryOption, number | null> = {
  '30d': 30,
  '90d': 90,
  '1y': 365,
  never: null,
};

export interface OAuthStartResponse {
  authorizationUrl: string;
}

/** Mirrors backend `MobileOAuthIntent` without `LOGIN`, which the sign-in screen owns. */
export type GitHubAccountIntent = 'LINK' | 'REAUTH';

export interface GitHubAccountAuthorizeRequest extends MobileOAuthAuthorizeRequest {
  intent: GitHubAccountIntent;
}

export interface MobileOAuthCompletionResponse {
  intent: GitHubAccountIntent;
  reauthToken: string | null;
  expiresInSeconds: number | null;
}

/**
 * Mirrors backend `DeleteAccountRequest`.
 * Caller provides EXACTLY ONE of `password` or `reauthToken`.
 */
export interface DeleteAccountRequest {
  password?: string;
  reauthToken?: string;
}

/**
 * Mirrors backend `OwnershipTransferRequiredException.BlockingWorkspace`.
 */
export interface BlockingWorkspace {
  id: string;
  name: string;
  otherMembers: number;
}

/**
 * Mirrors backend `BrowserSessionService.SessionSummary`.
 */
export interface SessionSummary {
  sessionId: string;
  startedAt: string;
  lastIssuedAt: string;
  deviceLabel: string | null;
  current: boolean | null;
}

/**
 * Mirrors backend `BrowserSessionService.SessionPage`.
 */
export interface SessionPage {
  sessions: SessionSummary[];
  nextCursor: string | null;
}

/**
 * Planned M-003 / T-072 DTOs (graceful fallback when backend endpoint returns 404/405/501).
 */
export interface UpdateProfileRequest {
  fullName?: string;
  /** HTTPS URL up to 512 characters; `''` clears the avatar. */
  avatarUrl?: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
}

export type AutoLockTimeoutKey = 'immediately' | '1m' | '5m' | '15m';

export const AUTO_LOCK_TIMEOUT_KEYS: readonly AutoLockTimeoutKey[] = [
  'immediately',
  '1m',
  '5m',
  '15m',
] as const;

export const AUTO_LOCK_TIMEOUT_MS: Record<AutoLockTimeoutKey, number> = {
  immediately: 0,
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
};

/** Mirrors backend `MfaManagementController.StatusResponse`. */
export interface MfaStatusResponse {
  enabled: boolean;
  unusedRecoveryCodes: number;
}

/** Contains the authenticator secret: keep in memory only. */
export interface MfaEnrollmentResponse {
  enrollmentId: string;
  expiresAt: string;
  manualKey: string;
  provisioningUri: string;
}

/** Plaintext recovery codes, returned once: keep in memory only. */
export interface MfaRecoveryCodesResponse {
  recoveryCodes: string[];
}
