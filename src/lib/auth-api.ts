import { apiClient } from '@/lib/api-client';
import { getSessionPlatformHeaders } from '@/lib/device-info';
import { normalizeEmail } from '@/lib/password-validation';
import type {
  AuthProvidersResponse,
  AuthResponse,
  ForgotPasswordRequest,
  InvitationAcceptRequest,
  InvitationPreviewResponse,
  MessageResponse,
  MfaVerifyRequest,
  MobileOAuthAuthorizeRequest,
  MobileOAuthAuthorizeResponse,
  MobileOAuthExchangeRequest,
  RegisterRequest,
  RegisterResponse,
  ResendVerificationRequest,
  ResetPasswordRequest,
  SignInResponse,
  UserSummary,
  VerifyEmailRequest,
  WorkspaceSummary,
} from '@/types/auth';

export interface LoginRequest {
  email: string;
  password: string;
  /** Required by the backend whenever Turnstile is enabled. Single use. */
  turnstileToken?: string | null;
}

export interface LogoutRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export const authFlowApi = {
  getProviders: (signal?: AbortSignal) =>
    apiClient.get<AuthProvidersResponse>('/api/v1/auth/providers', {
      authenticated: false,
      signal,
    }),

  getMe: (signal?: AbortSignal) => apiClient.get<UserSummary>('/api/v1/auth/me', signal),

  login: (req: LoginRequest, signal?: AbortSignal) =>
    apiClient.post<SignInResponse>(
      '/api/v1/auth/login',
      {
        email: normalizeEmail(req.email),
        password: req.password,
        ...(req.turnstileToken ? { turnstileToken: req.turnstileToken } : {}),
      },
      {
        authenticated: false,
        headers: getSessionPlatformHeaders(),
        signal,
      },
    ),

  verifyMfaChallenge: (req: MfaVerifyRequest, signal?: AbortSignal) =>
    apiClient.post<AuthResponse>('/api/v1/auth/mfa/challenge/verify', req, {
      authenticated: false,
      headers: getSessionPlatformHeaders(),
      signal,
    }),

  register: (req: RegisterRequest, signal?: AbortSignal) =>
    apiClient.post<RegisterResponse>(
      '/api/v1/auth/register',
      {
        ...req,
        email: normalizeEmail(req.email),
      },
      {
        authenticated: false,
        signal,
      },
    ),

  verifyEmail: (req: VerifyEmailRequest, signal?: AbortSignal) =>
    apiClient.post<MessageResponse>(
      '/api/v1/auth/verify-email',
      {
        token: req.token,
        newPassword: req.newPassword,
      },
      {
        authenticated: false,
        signal,
      },
    ),

  resendVerification: (req: ResendVerificationRequest, signal?: AbortSignal) =>
    apiClient.post<MessageResponse>(
      '/api/v1/auth/resend-verification',
      {
        email: normalizeEmail(req.email),
      },
      {
        authenticated: false,
        signal,
      },
    ),

  forgotPassword: (req: ForgotPasswordRequest, signal?: AbortSignal) =>
    apiClient.post<MessageResponse>(
      '/api/v1/auth/forgot-password',
      {
        email: normalizeEmail(req.email),
        ...(req.turnstileToken !== undefined ? { turnstileToken: req.turnstileToken } : {}),
      },
      {
        authenticated: false,
        signal,
      },
    ),

  resetPassword: (req: ResetPasswordRequest, signal?: AbortSignal) =>
    apiClient.post<MessageResponse>(
      '/api/v1/auth/reset-password',
      {
        token: req.token,
        newPassword: req.newPassword,
      },
      {
        authenticated: false,
        signal,
      },
    ),

  logout: (refreshToken?: string, options?: LogoutRequestOptions) =>
    apiClient.post<void>(
      '/api/v1/auth/logout',
      refreshToken ? { refreshToken } : undefined,
      {
        authenticated: false,
        signal: options?.signal,
        timeoutMs: options?.timeoutMs,
      },
    ),

  mobileOAuthAuthorize: (req: MobileOAuthAuthorizeRequest, signal?: AbortSignal) =>
    apiClient.post<MobileOAuthAuthorizeResponse>('/api/v1/auth/oauth/mobile/authorize', req, {
      authenticated: false,
      signal,
    }),

  mobileOAuthExchange: (req: MobileOAuthExchangeRequest, signal?: AbortSignal) =>
    apiClient.post<SignInResponse>('/api/v1/auth/oauth/mobile/exchange', req, {
      authenticated: false,
      headers: getSessionPlatformHeaders(),
      signal,
    }),

  getInvitationPreview: (token: string, signal?: AbortSignal) =>
    apiClient.get<InvitationPreviewResponse>(
      `/api/v1/auth/invitations/preview?token=${encodeURIComponent(token)}`,
      {
        authenticated: false,
        signal,
      },
    ),

  acceptInvitation: (req: InvitationAcceptRequest, signal?: AbortSignal) =>
    apiClient.post<WorkspaceSummary>(
      '/api/v1/auth/invitations/accept',
      {
        token: req.token,
      },
      {
        authenticated: true,
        signal,
      },
    ),
};
