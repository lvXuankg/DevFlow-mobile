export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: UserSummary;
}

/** HTTP 202 body: password/GitHub was accepted but a second factor is still required. */
export interface MfaRequiredResponse {
  code: 'MFA_REQUIRED';
  /** Single-use, short-lived. Keep in RAM only; never log it or put it in a URL. */
  challenge: string;
  expiresAt: string;
}

export type SignInResponse = AuthResponse | MfaRequiredResponse;

export type MfaFactor = 'TOTP' | 'RECOVERY_CODE';

export interface MfaVerifyRequest {
  challenge: string;
  factor: MfaFactor;
  code: string;
}

export function isMfaRequiredResponse(
  response: SignInResponse,
): response is MfaRequiredResponse {
  return 'code' in response && response.code === 'MFA_REQUIRED';
}

export interface AuthHealthResponse {
  module: string;
  status: string;
}

export interface AuthProvidersResponse {
  github: {
    enabled: boolean;
  };
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: string;
  createdAt: string;
  defaultBoardId: string | null;
}

export interface RegisterRequest {
  email: string;
  password: string;
  fullName?: string | null;
  turnstileToken?: string | null;
}

export interface RegisterResponse {
  email: string;
  status: 'PENDING_VERIFICATION';
  message: string;
}

export interface VerifyEmailRequest {
  token: string;
  newPassword: string;
}

export interface ResendVerificationRequest {
  email: string;
}

export interface ForgotPasswordRequest {
  email: string;
  turnstileToken?: string | null;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}

export interface MessageResponse {
  message: string;
}

export const GITHUB_OAUTH_REDIRECT_URI = 'devflow://oauth/github/callback' as const;

export interface MobileOAuthAuthorizeRequest {
  codeChallenge: string;
  codeChallengeMethod: 'S256';
  redirectUri: typeof GITHUB_OAUTH_REDIRECT_URI;
  state: string;
}

export interface MobileOAuthAuthorizeResponse {
  authorizationUrl: string;
}

export interface MobileOAuthExchangeRequest {
  code: string;
  codeVerifier: string;
}

export type OAuthFailureCode =
  | 'OAUTH_STATE_INVALID'
  | 'OAUTH_CANCELLED'
  | 'OAUTH_PROVIDER_UNAVAILABLE'
  | 'GITHUB_EMAIL_UNVERIFIED'
  | 'EMAIL_DOMAIN_REJECTED'
  | 'GITHUB_ACCOUNT_LINK_REQUIRED'
  | 'GITHUB_IDENTITY_IN_USE'
  | 'GITHUB_ALREADY_LINKED'
  | 'REAUTHENTICATION_FAILED';

export interface InvitationPreviewResponse {
  workspaceName: string;
  role: string;
  inviterName: string;
  expiresAt: string;
}

export interface InvitationAcceptRequest {
  token: string;
}

export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  correlationId?: string;
  retryAfterSeconds?: number;
  errors?: Record<string, string>;
}
