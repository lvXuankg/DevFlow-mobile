import * as SecureStore from 'expo-secure-store';

import {
  apiClient,
  apiRequest,
  apiRequestWithMeta,
  authApi,
  postSessionRotation,
  refreshAccessTokenSingleFlight,
  setUnauthorizedHandler,
  subscribeTokenRefresh,
} from '@/lib/api-client';
import { API_BASE_URL, STOMP_WS_URL, WS_BASE_URL, deriveWsBaseUrl } from '@/lib/env';
import {
  ApiError,
  isAbortError,
  parseProblemDetail,
  parseRetryAfterHeader,
} from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { tokenStorage } from '@/lib/token-storage';

type SecureStoreMock = typeof SecureStore & { __clearStore?: () => void };

function makeJsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  const status = init.status ?? 200;
  const headersMap = new Map<string, string>();
  for (const [key, value] of Object.entries(init.headers ?? {})) {
    headersMap.set(key.toLowerCase(), value);
  }
  const textPayload = body === undefined ? '' : JSON.stringify(body);

  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headersMap.get(name.toLowerCase()) ?? null,
    } as Headers,
    text: async () => textPayload,
  } as Response;
}

describe('env & queryKeys', () => {
  it('derives WebSocket URLs cleanly from HTTP and HTTPS API URLs', () => {
    expect(deriveWsBaseUrl('http://10.0.2.2:8080/')).toBe('ws://10.0.2.2:8080');
    expect(deriveWsBaseUrl('https://api.devflow.app///')).toBe('wss://api.devflow.app');
    expect(STOMP_WS_URL).toBe(`${WS_BASE_URL}/ws`);
    expect(API_BASE_URL.endsWith('/')).toBe(false);
  });

  it('produces stable hierarchical query keys across all domains', () => {
    expect(queryKeys.auth.me()).toEqual(['auth', 'me']);
    expect(queryKeys.workspaces.members('ws-1')).toEqual(['workspaces', 'ws-1', 'members']);
    expect(queryKeys.triage.summary('ws-1')).toEqual(['triage', 'summary', 'ws-1']);
    expect(queryKeys.notifications.unreadCount()).toEqual(['notifications', 'unread-count']);
    expect(queryKeys.boards.presence('b-1')).toEqual(['boards', 'b-1', 'presence']);
    expect(queryKeys.tasks.detail('t-1')).toEqual(['tasks', 'detail', 't-1']);
    expect(queryKeys.sprints.backlog('b-1')).toEqual(['sprints', 'backlog', 'b-1']);
    expect(queryKeys.reports.burndown('b-1', 's-1')).toEqual(['reports', 'burndown', 'b-1', 's-1']);
    expect(queryKeys.gitci.taskLinks('t-1')).toEqual(['gitci', 'task', 't-1']);
    expect(queryKeys.search.query('bug', { workspaceId: 'ws-1' })).toEqual([
      'search',
      'query',
      'bug',
      { workspaceId: 'ws-1' },
    ]);
    expect(queryKeys.ai.conversation('c-1')).toEqual(['ai', 'conversation', 'c-1']);
  });
});

describe('api-client & problem-detail', () => {
  const originalFetch = globalThis.fetch;
  let fetchMock: jest.Mock;

  beforeEach(async () => {
    (SecureStore as SecureStoreMock).__clearStore?.();
    await tokenStorage.clearTokens();
    setUnauthorizedHandler(null);
    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it('extracts ETag via apiRequestWithMeta and sends If-Match & Idempotency-Key on mutations', async () => {
    await tokenStorage.saveTokens('access-1', 'refresh-1');
    const taskEtag = '"task-11111111-1111-1111-1111-111111111111-v3"';

    fetchMock.mockResolvedValueOnce(
      makeJsonResponse(
        { id: '11111111-1111-1111-1111-111111111111', title: 'Implement ETag', version: 3 },
        { status: 200, headers: { ETag: taskEtag } },
      ),
    );

    const fetched = await apiClient.getWithMeta<{ id: string; version: number }>(
      '/api/v1/tasks/11111111-1111-1111-1111-111111111111',
    );
    expect(fetched.etag).toBe(taskEtag);
    expect(fetched.status).toBe(200);
    expect(fetched.data.version).toBe(3);

    const nextEtag = '"task-11111111-1111-1111-1111-111111111111-v4"';
    fetchMock.mockResolvedValueOnce(
      makeJsonResponse(
        { id: '11111111-1111-1111-1111-111111111111', title: 'Updated', version: 4 },
        { status: 200, headers: { etag: nextEtag } },
      ),
    );

    const updated = await apiClient.patchWithMeta<{ id: string; version: number }>(
      '/api/v1/tasks/11111111-1111-1111-1111-111111111111',
      { title: 'Updated' },
      {
        ifMatch: taskEtag,
        idempotencyKey: 'idem-001',
        headers: { 'X-Client-Trace': 'trace-1' },
      },
    );

    expect(updated.etag).toBe(nextEtag);
    const [, init] = fetchMock.mock.calls[1] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers['If-Match']).toBe(taskEtag);
    expect(headers['Idempotency-Key']).toBe('idem-001');
    expect(headers['X-Client-Trace']).toBe('trace-1');
    expect(headers.Authorization).toBe('Bearer access-1');
  });

  it('supports If-Match on put and delete helpers', async () => {
    await tokenStorage.saveTokens('access-1', 'refresh-1');
    const commentEtag = '"comment-22222222-2222-2222-2222-222222222222-v2"';

    fetchMock
      .mockResolvedValueOnce(makeJsonResponse({ archived: true }, { status: 200 }))
      .mockResolvedValueOnce(makeJsonResponse(undefined, { status: 204 }));

    await apiClient.put('/api/v1/tasks/t-1/archive', {}, { ifMatch: '"task-t-1-v1"' });
    await apiClient.delete('/api/v1/tasks/t-1/comments/c-1', { ifMatch: commentEtag });

    const putHeaders = (fetchMock.mock.calls[0][1] as RequestInit).headers as Record<
      string,
      string
    >;
    const deleteHeaders = (fetchMock.mock.calls[1][1] as RequestInit).headers as Record<
      string,
      string
    >;
    expect(putHeaders['If-Match']).toBe('"task-t-1-v1"');
    expect(deleteHeaders['If-Match']).toBe(commentEtag);
  });

  it('deduplicates concurrent 401 refreshes into a single /refresh call and notifies listeners', async () => {
    await tokenStorage.saveTokens('expired-access', 'valid-refresh');

    const refreshedTokens: string[] = [];
    const unsubscribe = subscribeTokenRefresh((nextToken) => {
      refreshedTokens.push(nextToken);
    });

    let refreshCallCount = 0;

    fetchMock.mockImplementation(async (input: string, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;

      if (input.endsWith('/api/v1/auth/refresh')) {
        refreshCallCount += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return makeJsonResponse({
          accessToken: 'fresh-access',
          refreshToken: 'fresh-refresh',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: { id: 'u-1', email: 'dev@devflow.io', fullName: 'Dev', avatarUrl: null },
        });
      }

      if (headers.Authorization === 'Bearer expired-access') {
        return makeJsonResponse(
          { status: 401, code: 'AUTHENTICATION_REQUIRED', detail: 'Token expired' },
          { status: 401 },
        );
      }

      if (headers.Authorization === 'Bearer fresh-access') {
        return makeJsonResponse({ ok: true, path: input }, { status: 200 });
      }

      return makeJsonResponse({ status: 401 }, { status: 401 });
    });

    const [r1, r2, r3] = await Promise.all([
      apiClient.get<{ ok: boolean }>('/api/v1/boards/1'),
      apiClient.get<{ ok: boolean }>('/api/v1/boards/2'),
      apiClient.get<{ ok: boolean }>('/api/v1/boards/3'),
    ]);

    unsubscribe();

    expect(refreshCallCount).toBe(1);
    expect(r1.ok).toBe(true);
    expect(r2.ok).toBe(true);
    expect(r3.ok).toBe(true);
    expect(refreshedTokens).toEqual(['fresh-access']);

    const stored = await tokenStorage.getTokens();
    expect(stored).toEqual({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh',
    });
  });

  it('keeps the user signed in when other requests hit 401 while the session is being replaced', async () => {
    await tokenStorage.saveTokens('old-access', 'old-refresh');
    const unauthorized = jest.fn();
    setUnauthorizedHandler(unauthorized);
    const notified: string[] = [];
    const unsubscribe = subscribeTokenRefresh((token) => notified.push(token));
    const refreshCalls: string[] = [];
    let releaseRotation: () => void = () => undefined;
    const rotationGate = new Promise<void>((resolve) => {
      releaseRotation = resolve;
    });

    fetchMock.mockImplementation(async (input: string, init: RequestInit) => {
      const auth = (init.headers as Record<string, string>).Authorization;
      if (input.endsWith('/api/v1/auth/refresh')) {
        // The backend already revoked the old refresh token.
        refreshCalls.push(String(init.body));
        return makeJsonResponse({ status: 401, code: 'INVALID_TOKEN' }, { status: 401 });
      }
      if (input.endsWith('/api/v1/auth/change-password')) {
        await rotationGate;
        return makeJsonResponse({
          accessToken: 'new-access',
          refreshToken: 'new-refresh',
          user: { id: 'u-1', email: 'a@b.co', fullName: 'A', avatarUrl: null },
        });
      }
      return auth === 'Bearer new-access'
        ? makeJsonResponse({ ok: true })
        : makeJsonResponse({ status: 401, code: 'AUTHENTICATION_REQUIRED' }, { status: 401 });
    });

    const rotation = postSessionRotation('/api/v1/auth/change-password', {
      currentPassword: 'Old12345',
      newPassword: 'New12345',
    });
    const concurrent = apiRequest<{ ok: boolean }>('/api/v1/boards/b-1');
    await new Promise((resolve) => setTimeout(resolve, 0));
    releaseRotation();

    await expect(concurrent).resolves.toEqual({ ok: true });
    await expect(rotation).resolves.toMatchObject({ accessToken: 'new-access' });
    await expect(tokenStorage.getTokens()).resolves.toEqual({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
    });
    await expect(apiRequest('/api/v1/boards/b-2')).resolves.toEqual({ ok: true });
    expect(refreshCalls).toEqual([]);
    expect(unauthorized).not.toHaveBeenCalled();
    expect(notified).toEqual(['new-access']);

    unsubscribe();
    setUnauthorizedHandler(null);
  });

  it('keeps the current tokens when the session replacement is rejected', async () => {
    await tokenStorage.saveTokens('access-1', 'refresh-1');
    fetchMock.mockResolvedValueOnce(
      makeJsonResponse({ status: 403, code: 'INVALID_CURRENT_PASSWORD' }, { status: 403 }),
    );

    await expect(
      postSessionRotation('/api/v1/auth/change-password', {
        currentPassword: 'wrong',
        newPassword: 'New12345',
      }),
    ).rejects.toMatchObject({ status: 403, code: 'INVALID_CURRENT_PASSWORD' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(tokenStorage.getTokens()).resolves.toEqual({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });
  });

  it('does not refresh the session when a 401 only rejects the submitted credential', async () => {
    await tokenStorage.saveTokens('access-1', 'refresh-1');
    fetchMock.mockResolvedValue(
      makeJsonResponse({ status: 401, code: 'INVALID_MFA_CODE' }, { status: 401 }),
    );

    await expect(
      apiClient.post('/api/v1/auth/me/mfa/recovery-codes/replace', { code: '000000' }),
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_MFA_CODE' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('clears tokens and triggers unauthorizedHandler when refresh fails', async () => {
    await tokenStorage.saveTokens('expired-access', 'revoked-refresh');
    const onUnauthorized = jest.fn();
    setUnauthorizedHandler(onUnauthorized);

    fetchMock.mockResolvedValueOnce(
      makeJsonResponse(
        { status: 401, code: 'AUTHENTICATION_REQUIRED', detail: 'Refresh token revoked' },
        { status: 401 },
      ),
    );

    const token = await refreshAccessTokenSingleFlight();
    expect(token).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(await tokenStorage.getTokens()).toEqual({
      accessToken: null,
      refreshToken: null,
    });
  });

  it.each([
    ['network failure', () => Promise.reject(new TypeError('Network request failed'))],
    ['HTTP 503', () => Promise.resolve(makeJsonResponse({ status: 503 }, { status: 503 }))],
    ['HTTP 429', () => Promise.resolve(makeJsonResponse({ status: 429 }, { status: 429 }))],
  ])('keeps the session when the refresh itself hits a %s', async (_label, respond) => {
    await tokenStorage.saveTokens('expired-access', 'refresh-1');
    const onUnauthorized = jest.fn();
    setUnauthorizedHandler(onUnauthorized);
    fetchMock.mockImplementation(respond);

    await expect(refreshAccessTokenSingleFlight()).rejects.toBeInstanceOf(ApiError);

    expect(onUnauthorized).not.toHaveBeenCalled();
    await expect(tokenStorage.getTokens()).resolves.toEqual({
      accessToken: 'expired-access',
      refreshToken: 'refresh-1',
    });
  });

  it('identifies HTTP 412 Precondition Failed and 428 Precondition Required accurately', async () => {
    await tokenStorage.saveTokens('access-1', 'refresh-1');

    fetchMock.mockResolvedValueOnce(
      makeJsonResponse(
        {
          status: 412,
          code: 'TASK_CHANGED',
          title: 'Precondition Failed',
          detail: 'Task version mismatch',
        },
        { status: 412 },
      ),
    );

    await expect(
      apiClient.patch('/api/v1/tasks/t-1', { title: 'Stale' }, { ifMatch: '"task-t-1-v1"' }),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof ApiError &&
        error.status === 412 &&
        error.isPreconditionFailed &&
        !error.isPreconditionRequired &&
        error.code === 'TASK_CHANGED'
      );
    });

    fetchMock.mockResolvedValueOnce(
      makeJsonResponse(
        {
          status: 428,
          code: 'PRECONDITION_REQUIRED',
          title: 'Precondition Required',
          detail: 'If-Match header is required',
        },
        { status: 428 },
      ),
    );

    await expect(
      apiClient.patch('/api/v1/tasks/t-1', { title: 'Missing ETag' }),
    ).rejects.toSatisfy((error: unknown) => {
      return (
        error instanceof ApiError &&
        error.status === 428 &&
        error.isPreconditionRequired &&
        !error.isPreconditionFailed &&
        error.code === 'PRECONDITION_REQUIRED'
      );
    });
  });

  it('parses Retry-After header fallback and JSON retryAfterSeconds on 429 and 503', async () => {
    await tokenStorage.saveTokens('access-1', 'refresh-1');

    // Case 1: JSON retryAfterSeconds present (RATE_LIMIT_EXCEEDED)
    fetchMock.mockResolvedValueOnce(
      makeJsonResponse(
        {
          status: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          detail: 'Too many requests',
          retryAfterSeconds: 45,
        },
        { status: 429, headers: { 'Retry-After': '60' } },
      ),
    );

    try {
      await apiClient.get('/api/v1/boards');
      throw new Error('Expected 429 error');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      const apiErr = error as ApiError;
      expect(apiErr.isRateLimited).toBe(true);
      expect(apiErr.code).toBe('RATE_LIMIT_EXCEEDED');
      expect(apiErr.retryAfterSeconds).toBe(45);
    }

    // Case 2: Retry-After header ONLY (NOTIFICATION_RATE_LIMITED)
    fetchMock.mockResolvedValueOnce(
      makeJsonResponse(
        {
          status: 429,
          code: 'NOTIFICATION_RATE_LIMITED',
          detail: 'Notification rate limit exceeded',
        },
        { status: 429, headers: { 'Retry-After': '30' } },
      ),
    );

    try {
      await apiClient.get('/api/v1/notifications');
      throw new Error('Expected 429 header-only error');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      const apiErr = error as ApiError;
      expect(apiErr.isRateLimited).toBe(true);
      expect(apiErr.code).toBe('NOTIFICATION_RATE_LIMITED');
      expect(apiErr.retryAfterSeconds).toBe(30);
    }

    // Case 3: HTTP-date Retry-After parsing on 503 AI_PROVIDER_UNAVAILABLE
    const now = Date.UTC(2026, 0, 1, 12, 0, 0);
    const futureHttpDate = new Date(now + 25_000).toUTCString();
    expect(parseRetryAfterHeader(futureHttpDate, now)).toBe(25);
    const problem = parseProblemDetail(
      { status: 503, code: 'AI_PROVIDER_UNAVAILABLE', detail: 'Try later' },
      503,
      { 'Retry-After': '15' },
    );
    expect(problem.retryAfterSeconds).toBe(15);
  });

  it('throws ApiError(408, REQUEST_TIMEOUT) on internal timeout and AbortError on caller abort', async () => {
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const abortErr = new Error('Aborted');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });
    });

    // Timeout case
    try {
      await apiRequest('/api/v1/auth/health', {
        authenticated: false,
        timeoutMs: 25,
      });
      throw new Error('Expected timeout error');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(isAbortError(error)).toBe(false);
      expect((error as ApiError).status).toBe(408);
      expect((error as ApiError).code).toBe('REQUEST_TIMEOUT');
    }

    // Caller in-flight abort case
    const controller = new AbortController();
    const inFlight = apiRequest('/api/v1/auth/health', {
      authenticated: false,
      timeoutMs: 5_000,
      signal: controller.signal,
    });
    controller.abort();

    try {
      await inFlight;
      throw new Error('Expected AbortError');
    } catch (error) {
      expect(isAbortError(error)).toBe(true);
      expect(error).not.toBeInstanceOf(ApiError);
    }

    // Pre-aborted signal case
    const preAborted = new AbortController();
    preAborted.abort();
    await expect(
      apiRequestWithMeta('/api/v1/auth/health', {
        authenticated: false,
        signal: preAborted.signal,
      }),
    ).rejects.toSatisfy((error: unknown) => isAbortError(error));
  });

  it('keeps all 5 authApi methods intact', async () => {
    await tokenStorage.saveTokens('access-1', 'refresh-1');

    fetchMock
      .mockResolvedValueOnce(makeJsonResponse({ module: 'auth', status: 'UP' }))
      .mockResolvedValueOnce(makeJsonResponse({ github: { enabled: true } }))
      .mockResolvedValueOnce(
        makeJsonResponse({
          accessToken: 'a',
          refreshToken: 'r',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: { id: '1', email: 'test@devflow.io', fullName: 'Test', avatarUrl: null },
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse({
          id: '1',
          email: 'test@devflow.io',
          fullName: 'Test',
          avatarUrl: null,
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse([
          {
            id: 'ws-1',
            name: 'Core',
            slug: 'core',
            role: 'OWNER',
            createdAt: '2026-01-01T00:00:00Z',
            defaultBoardId: null,
          },
        ]),
      );

    expect(await authApi.checkHealth()).toEqual({ module: 'auth', status: 'UP' });
    expect(await authApi.getProviders()).toEqual({ github: { enabled: true } });
    const loginRes = await authApi.login('  TEST@DevFlow.io ', 'secret');
    expect(loginRes.accessToken).toBe('a');
    expect(await authApi.getCurrentUser()).toMatchObject({ id: '1' });
    expect(await authApi.getWorkspaces()).toHaveLength(1);
  });
});

expect.extend({
  toSatisfy(received: unknown, predicate: (value: unknown) => boolean) {
    const pass = predicate(received);
    return {
      pass,
      message: () =>
        `expected ${String(received)} ${pass ? 'not ' : ''}to satisfy predicate`,
    };
  },
});

declare global {
  namespace jest {
    interface Matchers<R> {
      toSatisfy(predicate: (value: unknown) => boolean): R;
    }
  }
}
