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
  role: string;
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
