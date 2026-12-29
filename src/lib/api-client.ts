import { getLibCopy } from '@/i18n/lib-copy';
import { API_BASE_URL } from '@/lib/env';
import {
  ApiError,
  createAbortError,
  isAbortError,
  parseProblemDetail,
  readJsonResponse,
} from '@/lib/problem-detail';
import { tokenStorage } from '@/lib/token-storage';
import type {
  AuthHealthResponse,
  AuthProvidersResponse,
  AuthResponse,
  UserSummary,
  WorkspaceSummary,
} from '@/types/auth';

export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
  authenticated?: boolean;
  headers?: Record<string, string>;
  ifMatch?: string;
  idempotencyKey?: string;
  timeoutMs?: number;
}

export type ApiClientCallOptions = Omit<RequestOptions, 'method' | 'body'>;

export interface ApiResponseWithMeta<T> {
  data: T;
  etag: string | null;
  status: number;
  headers: Headers;
}

export interface BinaryApiResponseWithMeta {
  data: ArrayBuffer;
  contentType: string | null;
  contentDisposition: string | null;
  cacheControl: string | null;
  etag: string | null;
  status: number;
  headers: Headers;
}

type TokenRefreshListener = (accessToken: string) => void;

let inFlightRefresh: Promise<string | null> | null = null;
let inFlightSessionRotation: Promise<string | null> | null = null;
let unauthorizedHandler: (() => void) | null = null;
const tokenRefreshListeners = new Set<TokenRefreshListener>();

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function subscribeTokenRefresh(listener: TokenRefreshListener): () => void {
  tokenRefreshListeners.add(listener);
  return () => {
    tokenRefreshListeners.delete(listener);
  };
}

function notifyTokenRefresh(accessToken: string): void {
  for (const listener of [...tokenRefreshListeners]) {
    try {
      listener(accessToken);
    } catch {
      // Keep single-flight refresh resilient if an individual listener throws.
    }
  }
}

function buildUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

function isAbortSignal(value: unknown): value is AbortSignal {
  return (
    typeof value === 'object' &&
    value !== null &&
    'aborted' in value &&
    typeof (value as { aborted?: unknown }).aborted === 'boolean'
  );
}

function normalizeCallOptions(
  signalOrOptions?: AbortSignal | ApiClientCallOptions,
): ApiClientCallOptions {
  if (!signalOrOptions) {
    return {};
  }
  if (isAbortSignal(signalOrOptions)) {
    return { signal: signalOrOptions };
  }
  return signalOrOptions;
}

function buildHeaders({
  body,
  customHeaders,
  ifMatch,
  idempotencyKey,
  token,
}: {
  body: unknown;
  customHeaders?: Record<string, string>;
  ifMatch?: string;
  idempotencyKey?: string;
  token?: string | null;
}): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json, application/problem+json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (customHeaders) {
    for (const [key, value] of Object.entries(customHeaders)) {
      if (key.trim().length > 0) {
        headers[key] = value;
      }
    }
  }

  if (ifMatch !== undefined && ifMatch.length > 0) {
    headers['If-Match'] = ifMatch;
  }

  if (idempotencyKey !== undefined && idempotencyKey.length > 0) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

async function executeWithTimeout<T>(
  path: string,
  options: RequestOptions & { token?: string | null },
  parseResponse: (response: Response) => Promise<T>,
): Promise<T> {
  const {
    method = 'GET',
    body,
    signal,
    headers: customHeaders,
    ifMatch,
    idempotencyKey,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    token,
  } = options;

  if (signal?.aborted) {
    throw createAbortError();
  }

  const controller = new AbortController();
  let timedOut = false;
  let callerAborted = false;

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  if (timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  const onCallerAbort = () => {
    callerAborted = true;
    controller.abort(signal?.reason);
  };
  signal?.addEventListener('abort', onCallerAbort, { once: true });

  try {
    const headers = buildHeaders({
      body,
      customHeaders,
      ifMatch,
      idempotencyKey,
      token,
    });

    const response = await fetch(buildUrl(path), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    return await parseResponse(response);
  } catch (error) {
    if (timedOut) {
      throw new ApiError(getLibCopy().requestTimeout, 408, {
        status: 408,
        code: 'REQUEST_TIMEOUT',
        title: 'Request Timeout',
        detail: getLibCopy().requestTimeout,
      });
    }
    if (callerAborted || signal?.aborted || isAbortError(error)) {
      throw createAbortError();
    }
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      getLibCopy().serverUnreachable(API_BASE_URL),
      0,
      {
        status: 0,
        code: 'NETWORK_ERROR',
        title: 'Network Error',
        detail: getLibCopy().serverUnreachable(API_BASE_URL),
      },
    );
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    signal?.removeEventListener('abort', onCallerAbort);
  }
}

async function rawRequestWithMeta<T>(
  path: string,
  options: RequestOptions & { token?: string | null },
): Promise<ApiResponseWithMeta<T>> {
  return executeWithTimeout(path, options, async (response) => {
    const data = await readJsonResponse<T>(response);
    const etag = response.headers?.get('etag') ?? null;

    return {
      data,
      etag,
      status: response.status,
      headers: response.headers,
    };
  });
}

async function rawBinaryRequestWithMeta(
  path: string,
  options: RequestOptions & { token?: string | null },
): Promise<BinaryApiResponseWithMeta> {
  return executeWithTimeout(path, options, async (response) => {
    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      let parsed: unknown;
      if (errorText.length > 0) {
        try {
          parsed = JSON.parse(errorText);
        } catch {
          parsed = undefined;
        }
      }
      const problem = parseProblemDetail(parsed, response.status, response.headers);
      const message = problem.detail || problem.title || getLibCopy().requestFailed;
      throw new ApiError(message, response.status, problem);
    }

    const data = await response.arrayBuffer();
    return {
      data,
      contentType: response.headers?.get('content-type') ?? null,
      contentDisposition: response.headers?.get('content-disposition') ?? null,
      cacheControl: response.headers?.get('cache-control') ?? null,
      etag: response.headers?.get('etag') ?? null,
      status: response.status,
      headers: response.headers,
    };
  });
}

/** The refresh never got a verdict (offline, timeout, throttled, server down): the session may still be valid. */
function isTransientRefreshFailure(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500)
  );
}

/**
 * Resolves to `null` when the session is really over. A transient failure rejects instead, so a
 * dropped connection never signs the user out or wipes their offline queue.
 */
async function refreshStoredTokens(): Promise<string | null> {
  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      const { refreshToken } = await tokenStorage.getTokens();
      if (!refreshToken) {
        return null;
      }
      try {
        const refreshed = await rawRequestWithMeta<AuthResponse>('/api/v1/auth/refresh', {
          method: 'POST',
          body: { refreshToken },
        });
        await tokenStorage.saveTokens(refreshed.data.accessToken, refreshed.data.refreshToken);
        notifyTokenRefresh(refreshed.data.accessToken);
        return refreshed.data.accessToken;
      } catch (error) {
        if (isTransientRefreshFailure(error)) {
          throw error;
        }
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

export async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (inFlightSessionRotation) {
    // The stored refresh token may already be revoked; wait for the replacement session instead.
    const rotatedAccessToken = await inFlightSessionRotation;
    if (rotatedAccessToken) {
      return rotatedAccessToken;
    }
  }
  return refreshStoredTokens();
}

/**
 * Sends an authenticated POST whose response replaces the whole session (e.g. change password,
 * which revokes every existing token). While it runs, other requests and the STOMP client that hit
 * a 401 wait for the new tokens, so a revoked refresh token never signs the user out.
 */
export async function postSessionRotation(
  path: string,
  body: unknown,
  options: ApiClientCallOptions = {},
): Promise<AuthResponse> {
  const rotate = async (): Promise<AuthResponse> => {
    if (inFlightRefresh) {
      // Otherwise its older tokens could be saved after the new ones.
      await inFlightRefresh;
    }
    const send = (token: string | null) =>
      rawRequestWithMeta<AuthResponse>(path, { ...options, method: 'POST', body, token });

    let response: ApiResponseWithMeta<AuthResponse>;
    try {
      response = await send((await tokenStorage.getTokens()).accessToken);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) {
        throw error;
      }
      const nextAccessToken = await refreshStoredTokens();
      if (!nextAccessToken) {
        throw error;
      }
      response = await send(nextAccessToken);
    }

    await tokenStorage.saveTokens(response.data.accessToken, response.data.refreshToken);
    notifyTokenRefresh(response.data.accessToken);
    return response.data;
  };

  const rotation = rotate();
  const gate = rotation.then(
    (response) => response.accessToken,
    () => null,
  );
  inFlightSessionRotation = gate;
  try {
    return await rotation;
  } finally {
    if (inFlightSessionRotation === gate) {
      inFlightSessionRotation = null;
    }
  }
}

/** These 401s reject a credential in the request body; the session itself is still valid. */
const CREDENTIAL_REJECTED_CODES: ReadonlySet<string> = new Set([
  'INVALID_CREDENTIALS',
  'INVALID_MFA_CODE',
]);

function isSessionRejected(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 401 &&
    !(error.code && CREDENTIAL_REJECTED_CODES.has(error.code))
  );
}

export async function apiRequestWithMeta<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponseWithMeta<T>> {
  const { authenticated = true, ...rest } = options;
  if (!authenticated) {
    return rawRequestWithMeta<T>(path, rest);
  }

  if (rest.signal?.aborted) {
    throw createAbortError();
  }

  const { accessToken } = await tokenStorage.getTokens();
  try {
    return await rawRequestWithMeta<T>(path, { ...rest, token: accessToken });
  } catch (error) {
    if (isSessionRejected(error)) {
      const nextAccessToken = await refreshAccessTokenSingleFlight();
      if (rest.signal?.aborted) {
        throw createAbortError();
      }
      if (nextAccessToken) {
        return rawRequestWithMeta<T>(path, { ...rest, token: nextAccessToken });
      }
    }
    throw error;
  }
}

export async function apiRequestBinaryWithMeta(
  path: string,
  options: RequestOptions = {},
): Promise<BinaryApiResponseWithMeta> {
  const { authenticated = true, ...rest } = options;
  if (!authenticated) {
    return rawBinaryRequestWithMeta(path, rest);
  }

  if (rest.signal?.aborted) {
    throw createAbortError();
  }

  const { accessToken } = await tokenStorage.getTokens();
  try {
    return await rawBinaryRequestWithMeta(path, { ...rest, token: accessToken });
  } catch (error) {
    if (isSessionRejected(error)) {
      const nextAccessToken = await refreshAccessTokenSingleFlight();
      if (rest.signal?.aborted) {
        throw createAbortError();
      }
      if (nextAccessToken) {
        return rawBinaryRequestWithMeta(path, { ...rest, token: nextAccessToken });
      }
    }
    throw error;
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await apiRequestWithMeta<T>(path, options);
  return response.data;
}

export const apiClient = {
  get: <T>(path: string, signalOrOptions?: AbortSignal | ApiClientCallOptions) =>
    apiRequest<T>(path, { method: 'GET', ...normalizeCallOptions(signalOrOptions) }),
  getBinaryWithMeta: (path: string, signalOrOptions?: AbortSignal | ApiClientCallOptions) =>
    apiRequestBinaryWithMeta(path, { method: 'GET', ...normalizeCallOptions(signalOrOptions) }),
  post: <T>(path: string, body?: unknown, signalOrOptions?: AbortSignal | ApiClientCallOptions) =>
    apiRequest<T>(path, { method: 'POST', body, ...normalizeCallOptions(signalOrOptions) }),
  put: <T>(path: string, body?: unknown, signalOrOptions?: AbortSignal | ApiClientCallOptions) =>
    apiRequest<T>(path, { method: 'PUT', body, ...normalizeCallOptions(signalOrOptions) }),
  patch: <T>(path: string, body?: unknown, signalOrOptions?: AbortSignal | ApiClientCallOptions) =>
    apiRequest<T>(path, { method: 'PATCH', body, ...normalizeCallOptions(signalOrOptions) }),
  delete: <T>(path: string, signalOrOptions?: AbortSignal | ApiClientCallOptions) =>
    apiRequest<T>(path, { method: 'DELETE', ...normalizeCallOptions(signalOrOptions) }),

  getWithMeta: <T>(path: string, signalOrOptions?: AbortSignal | ApiClientCallOptions) =>
    apiRequestWithMeta<T>(path, { method: 'GET', ...normalizeCallOptions(signalOrOptions) }),
  postWithMeta: <T>(
    path: string,
    body?: unknown,
    signalOrOptions?: AbortSignal | ApiClientCallOptions,
  ) =>
    apiRequestWithMeta<T>(path, {
      method: 'POST',
      body,
      ...normalizeCallOptions(signalOrOptions),
    }),
  putWithMeta: <T>(
    path: string,
    body?: unknown,
    signalOrOptions?: AbortSignal | ApiClientCallOptions,
  ) =>
    apiRequestWithMeta<T>(path, {
      method: 'PUT',
      body,
      ...normalizeCallOptions(signalOrOptions),
    }),
  patchWithMeta: <T>(
    path: string,
    body?: unknown,
    signalOrOptions?: AbortSignal | ApiClientCallOptions,
  ) =>
    apiRequestWithMeta<T>(path, {
      method: 'PATCH',
      body,
      ...normalizeCallOptions(signalOrOptions),
    }),
  deleteWithMeta: <T>(path: string, signalOrOptions?: AbortSignal | ApiClientCallOptions) =>
    apiRequestWithMeta<T>(path, {
      method: 'DELETE',
      ...normalizeCallOptions(signalOrOptions),
    }),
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
