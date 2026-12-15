import { API_BASE_URL } from '@/lib/env';
import { ApiError, readJsonResponse } from '@/lib/problem-detail';
import { tokenStorage } from '@/lib/token-storage';
import type {
  AuthHealthResponse,
  AuthProvidersResponse,
  AuthResponse,
  UserSummary,
  WorkspaceSummary,
} from '@/types/auth';

const REQUEST_TIMEOUT_MS = 10_000;

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
  authenticated?: boolean;
}

let inFlightRefresh: Promise<string | null> | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler;
}

function buildUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

async function rawRequest<T>(
  path: string,
  { method = 'GET', body, signal, token }: RequestOptions & { token?: string | null },
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  const onCallerAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new ApiError('Yêu cầu đã bị hủy.', 0);
    }
    signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  try {
    const headers: Record<string, string> = {
      Accept: 'application/json, application/problem+json',
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(buildUrl(path), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    return await readJsonResponse<T>(response);
  } catch (error) {
    if (timedOut) {
      throw new ApiError('Máy chủ phản hồi quá lâu. Vui lòng thử lại.', 0);
    }
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      `Không kết nối được máy chủ (${API_BASE_URL}). Kiểm tra mạng hoặc EXPO_PUBLIC_API_URL.`,
      0,
    );
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      const { refreshToken } = await tokenStorage.getTokens();
      if (!refreshToken) {
        return null;
      }
      try {
        const refreshed = await rawRequest<AuthResponse>('/api/v1/auth/refresh', {
          method: 'POST',
          body: { refreshToken },
        });
        await tokenStorage.saveTokens(refreshed.accessToken, refreshed.refreshToken);
        return refreshed.accessToken;
      } catch {
        await tokenStorage.clearTokens();
        unauthorizedHandler?.();
        return null;
      } finally {
        inFlightRefresh = null;
      }
    })();
  }
  return inFlightRefresh;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { authenticated = true, ...rest } = options;
  if (!authenticated) {
    return rawRequest<T>(path, rest);
  }

  const { accessToken } = await tokenStorage.getTokens();
  try {
    return await rawRequest<T>(path, { ...rest, token: accessToken });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      const nextAccessToken = await refreshAccessTokenSingleFlight();
      if (nextAccessToken) {
        return rawRequest<T>(path, { ...rest, token: nextAccessToken });
      }
    }
    throw error;
  }
}

export const apiClient = {
  get: <T>(path: string, signal?: AbortSignal) =>
    apiRequest<T>(path, { method: 'GET', signal }),
  post: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    apiRequest<T>(path, { method: 'POST', body, signal }),
  put: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    apiRequest<T>(path, { method: 'PUT', body, signal }),
  patch: <T>(path: string, body?: unknown, signal?: AbortSignal) =>
    apiRequest<T>(path, { method: 'PATCH', body, signal }),
  delete: <T>(path: string, signal?: AbortSignal) =>
    apiRequest<T>(path, { method: 'DELETE', signal }),
};

export const authApi = {
  checkHealth: (signal?: AbortSignal) =>
    apiRequest<AuthHealthResponse>('/api/v1/auth/health', {
      method: 'GET',
      authenticated: false,
      signal,
    }),

  getProviders: (signal?: AbortSignal) =>
    apiRequest<AuthProvidersResponse>('/api/v1/auth/providers', {
      method: 'GET',
      authenticated: false,
      signal,
    }),

  login: (email: string, password: string, signal?: AbortSignal) =>
    apiRequest<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      authenticated: false,
      body: { email: email.trim().toLowerCase(), password },
      signal,
    }),

  getCurrentUser: (signal?: AbortSignal) => apiClient.get<UserSummary>('/api/v1/auth/me', signal),

  getWorkspaces: (signal?: AbortSignal) =>
    apiClient.get<WorkspaceSummary[]>('/api/v1/auth/workspaces', signal),
};
