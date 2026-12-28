import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  dehydrate,
  QueryClient,
  QueryClientProvider,
  onlineManager,
  type Query,
} from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { ProblemDetailCard, resolveProblemCardKind } from '@/components/error/problem-detail-card';
import { ERROR_GALLERY_SAMPLES } from '@/components/error/error-state-gallery-screen';
import { OutboxQueueSheet } from '@/components/offline/outbox-queue-sheet';
import { OfflineSyncBanner, resolveOfflineBannerMode } from '@/components/offline/sync-banner';
import { getOfflineCopy, type ProblemCardKind } from '@/i18n/offline-copy';
import * as apiClientModule from '@/lib/api-client';
import {
  OFFLINE_QUERY_CACHE_STORAGE_KEY,
  isPersistableQueryKey,
  shouldPersistQuery,
  withoutRefetchErrors,
} from '@/lib/offline-cache';
import { countCachedItems, summarizeOfflineCache } from '@/lib/offline-cache-summary';
import { isOfflineQueueable, resolveOutboxRoute } from '@/lib/offline-outbox-policy';
import {
  __bindQueryClientForTests,
  __resetOfflineSyncEngineForTests,
  executeOrQueue,
  resolveConflictAcceptServer,
  resolveConflictKeepLocal,
  runOutboxSync,
  syncOutboxIndicators,
  verifyUncertainItem,
} from '@/lib/offline-sync-engine';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import * as taskApiModule from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import {
  OFFLINE_OUTBOX_MAX_ITEMS,
  OutboxFullError,
  recoverInterruptedOutboxItems,
  useOfflineOutboxStore,
  type EnqueueOutboxInput,
  type OutboxItem,
} from '@/stores/offline-outbox-store';
import { useSyncStore } from '@/stores/sync-store';
import { DevFlowThemeProvider } from '@/theme/theme-provider';

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ''),
}));

const mockRouterPush = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof import('expo-router')>('expo-router'),
  useRouter: () => ({ push: mockRouterPush, replace: jest.fn(), back: jest.fn() }),
}));

const TASK_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_TASK_ID = '22222222-2222-2222-2222-222222222222';
const VI = getOfflineCopy('vi');

function taskUpdateInput(taskId: string, title: string, etag = `"task-${taskId}-v1"`): EnqueueOutboxInput {
  return {
    kind: 'task.update',
    entityKey: `task:${taskId}`,
    entityLabel: 'DF-1',
    preview: title,
    method: 'PUT',
    path: `/api/v1/tasks/${taskId}`,
    body: { title, priority: 'MEDIUM', description: null, assigneeIds: [], dueDate: null },
    baseEtag: etag,
  };
}

function commentCreateInput(taskId: string, content: string): EnqueueOutboxInput {
  return {
    kind: 'comment.create',
    entityKey: `task:${taskId}:comments`,
    entityLabel: 'DF-1',
    preview: content,
    method: 'POST',
    path: `/api/v1/tasks/${taskId}/comments`,
    body: { content, mentions: [] },
  };
}

function enqueueOrFail(input: EnqueueOutboxInput): OutboxItem {
  const item = useOfflineOutboxStore.getState().enqueue(input);
  if (!item) {
    throw new Error('enqueue failed');
  }
  return item;
}

function okResponse<T>(data: T): apiClientModule.ApiResponseWithMeta<T> {
  return { data, etag: null, status: 200 } as unknown as apiClientModule.ApiResponseWithMeta<T>;
}

function makeTaskWithEtag(taskId: string, version: number, title: string) {
  return {
    data: {
      id: taskId,
      title,
      description: 'server description',
      updatedAt: '2026-12-20T08:00:00Z',
      version,
    },
    etag: `"task-${taskId}-v${version}"`,
  } as unknown as Awaited<ReturnType<typeof taskApiModule.getTaskWithEtag>>;
}

let requestSpy: jest.SpyInstance;
let testClient: QueryClient;

beforeEach(() => {
  jest.clearAllMocks();
  __resetOfflineSyncEngineForTests();
  useOfflineOutboxStore.getState().reset();
  useOfflineOutboxStore.setState({ hasHydrated: true });
  useSyncStore.getState().reset();
  useLocaleStore.setState({ locale: 'vi', isHydrated: true });
  onlineManager.setOnline(true);
  testClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  __bindQueryClientForTests(testClient);
  requestSpy = jest.spyOn(apiClientModule, 'apiRequestWithMeta');
});

afterEach(() => {
  requestSpy.mockRestore();
  testClient.clear();
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

describe('M-019 offline outbox policy (whitelist)', () => {
  it('queues only whitelisted content mutations', () => {
    expect(resolveOutboxRoute('PUT', `/api/v1/tasks/${TASK_ID}`)?.kind).toBe('task.update');
    expect(resolveOutboxRoute('POST', `/api/v1/tasks/${TASK_ID}/comments`)).toMatchObject({
      kind: 'comment.create',
      entityKey: `task:${TASK_ID}:comments`,
      idempotent: false,
    });
    expect(resolveOutboxRoute('PATCH', `/api/v1/tasks/${TASK_ID}/checklist-items/abc`)?.kind).toBe(
      'checklist.update',
    );
    expect(isOfflineQueueable('PATCH', '/api/v1/notifications/n-1/read')).toBe(true);
  });

  it('keeps auth, secrets, GDPR and uploads online-only', () => {
    expect(isOfflineQueueable('POST', '/api/v1/auth/login')).toBe(false);
    expect(isOfflineQueueable('POST', '/api/v1/users/me/tokens')).toBe(false);
    expect(isOfflineQueueable('POST', '/api/v1/workspaces/ws-1/webhooks')).toBe(false);
    expect(isOfflineQueueable('POST', '/api/v1/users/me/deletion')).toBe(false);
    expect(isOfflineQueueable('POST', `/api/v1/tasks/${TASK_ID}/attachments/presign`)).toBe(false);
    expect(isOfflineQueueable('PUT', `/api/v1/tasks/${TASK_ID}/comments`)).toBe(false);
  });
});

describe('M-019 persisted query cache allowlist', () => {
  it('persists boards, board snapshot, task detail and my-tasks only', () => {
    expect(isPersistableQueryKey(queryKeys.boards.byWorkspace('ws-1'))).toBe(true);
    expect(isPersistableQueryKey(queryKeys.boards.detail('b-1'))).toBe(true);
    expect(isPersistableQueryKey(queryKeys.boards.columns('b-1'))).toBe(true);
    expect(isPersistableQueryKey(queryKeys.boards.columnTasks('b-1', 'c-1'))).toBe(true);
    expect(isPersistableQueryKey(queryKeys.tasks.detail(TASK_ID))).toBe(true);
    expect(isPersistableQueryKey(queryKeys.tasks.myTasks('ws-1'))).toBe(true);
  });

  it('never persists auth, search, AI chat, secrets or account data', () => {
    expect(isPersistableQueryKey(queryKeys.auth.me())).toBe(false);
    expect(isPersistableQueryKey(['tasks', 'search', 'ws-1', { q: 'secret' }])).toBe(false);
    expect(isPersistableQueryKey(['ai', 'chat'])).toBe(false);
    expect(isPersistableQueryKey(['account', 'tokens'])).toBe(false);
    expect(isPersistableQueryKey(queryKeys.notifications.list())).toBe(false);
    expect(isPersistableQueryKey(queryKeys.tasks.comments(TASK_ID))).toBe(false);
    expect(isPersistableQueryKey(queryKeys.boards.presence('b-1'))).toBe(false);
  });

  it('dehydrates only successful allowlisted queries', () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.tasks.detail(TASK_ID), { data: { id: TASK_ID }, etag: '"x"' });
    client.setQueryData(['tasks', 'search', 'ws-1', {}], { items: [] });
    const queries = client.getQueryCache().getAll() as Query[];
    const persisted = queries.filter((query) => shouldPersistQuery(query)).map((q) => q.queryKey[0]);
    expect(persisted).toEqual(['tasks']);
    client.clear();
  });

  it.each([
    ['no network', 0, true],
    ['a server fault', 503, true],
    ['a rate limit', 429, true],
    ['access refused', 403, false],
    ['a deleted board', 404, false],
  ])('after a refetch fails with %s (%i), keeps saved data: %s', async (_label, status, kept) => {
    const client = new QueryClient({
      defaultOptions: { queries: { gcTime: Infinity, retry: false } },
    });
    const queryKey = queryKeys.boards.columns('b-1');
    client.setQueryData(queryKey, [{ id: 'c-1' }, { id: 'c-2' }]);
    await client
      .fetchQuery({ queryKey, queryFn: () => Promise.reject(new ApiError('failed', status)) })
      .catch(() => undefined);

    const shown = summarizeOfflineCache(client);
    const saved = withoutRefetchErrors({
      buster: '',
      timestamp: 0,
      clientState: dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery }),
    }).clientState.queries;
    client.clear();

    expect(shown.map((entry) => entry.columnCount)).toEqual(kept ? [2] : []);
    expect(saved.map(({ state }) => [state.status, state.error, state.data])).toEqual(
      kept ? [['success', null, [{ id: 'c-1' }, { id: 'c-2' }]]] : [],
    );
  });

  it('summarises cached boards and my-tasks for SCR-34', () => {
    const client = new QueryClient();
    client.setQueryData(queryKeys.boards.detail('b-1'), { id: 'b-1', name: 'Mobile Sprint' });
    client.setQueryData(queryKeys.boards.columns('b-1'), [{ id: 'c-1' }, { id: 'c-2' }]);
    client.setQueryData(queryKeys.boards.columnTasks('b-1', 'c-1'), { content: [{}, {}, {}] });
    client.setQueryData(queryKeys.tasks.myTasks('ws-1'), { items: [{}, {}] });
    const entries = summarizeOfflineCache(client);
    expect(entries).toEqual([
      expect.objectContaining({ id: 'b-1', kind: 'board', title: 'Mobile Sprint', taskCount: 3, columnCount: 2 }),
      expect.objectContaining({ kind: 'myTasks', taskCount: 2 }),
    ]);
    expect(countCachedItems(null)).toBe(0);
    // The My Tasks screen caches an infinite query.
    expect(countCachedItems({ pages: [{ items: [{}, {}] }, { items: [{}] }], pageParams: [0, 1] })).toBe(3);
    client.clear();
  });
});

describe('M-019 outbox store', () => {
  it('coalesces pending edits to the same entity and keeps the original If-Match', () => {
    enqueueOrFail(taskUpdateInput(TASK_ID, 'first', '"task-1-v3"'));
    enqueueOrFail(taskUpdateInput(TASK_ID, 'second', '"task-1-v4"'));
    const { items } = useOfflineOutboxStore.getState();
    expect(items).toHaveLength(1);
    expect(items[0].baseEtag).toBe('"task-1-v3"');
    expect((items[0].body as { title: string }).title).toBe('second');
  });

  it('never coalesces POST creates', () => {
    enqueueOrFail(commentCreateInput(TASK_ID, 'a'));
    enqueueOrFail(commentCreateInput(TASK_ID, 'b'));
    expect(useOfflineOutboxStore.getState().items).toHaveLength(2);
  });

  it('recovers interrupted SYNCING items after a crash', () => {
    const base = enqueueOrFail(commentCreateInput(TASK_ID, 'in flight'));
    const update = enqueueOrFail(taskUpdateInput(OTHER_TASK_ID, 'edit'));
    const recovered = recoverInterruptedOutboxItems([
      { ...base, status: 'SYNCING' },
      { ...update, status: 'SYNCING' },
    ]);
    expect(recovered[0].status).toBe('UNCERTAIN');
    expect(recovered[1].status).toBe('PENDING');
  });

  it('rejects new entries once the queue is full', async () => {
    onlineManager.setOnline(false);
    for (let i = 0; i < OFFLINE_OUTBOX_MAX_ITEMS; i += 1) {
      enqueueOrFail(commentCreateInput(TASK_ID, `c-${i}`));
    }
    await expect(
      executeOrQueue(commentCreateInput(TASK_ID, 'overflow'), async () => 'sent'),
    ).rejects.toBeInstanceOf(OutboxFullError);
  });
});

describe('M-019 executeOrQueue', () => {
  it('queues whitelisted writes while offline and updates the SyncBanner counters', async () => {
    onlineManager.setOnline(false);
    const send = jest.fn(async () => 'sent');
    const outcome = await executeOrQueue(taskUpdateInput(TASK_ID, 'offline edit'), send);
    expect(outcome.status).toBe('queued');
    expect(send).not.toHaveBeenCalled();
    expect(useSyncStore.getState().pendingCount).toBe(1);
  });

  it('sends immediately when online', async () => {
    const outcome = await executeOrQueue(taskUpdateInput(TASK_ID, 'online'), async () => 'ok');
    expect(outcome).toEqual({ status: 'sent', data: 'ok' });
    expect(useOfflineOutboxStore.getState().items).toHaveLength(0);
  });

  it('marks a timed-out comment POST as UNCERTAIN instead of resending', async () => {
    const outcome = await executeOrQueue(commentCreateInput(TASK_ID, 'maybe saved'), async () => {
      throw new ApiError('timeout', 408, { code: 'REQUEST_TIMEOUT' });
    });
    expect(outcome.status).toBe('queued');
    const [item] = useOfflineOutboxStore.getState().items;
    expect(item.status).toBe('UNCERTAIN');
    expect(item.errorCode).toBe('REQUEST_TIMEOUT');
    expect(useSyncStore.getState().attentionCount).toBe(1);
  });

  it('rethrows non-network errors for non-whitelisted or validation failures', async () => {
    await expect(
      executeOrQueue(taskUpdateInput(TASK_ID, 'bad'), async () => {
        throw new ApiError('invalid', 400, { code: 'VALIDATION_FAILED' });
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(useOfflineOutboxStore.getState().items).toHaveLength(0);
  });
});

describe('M-019 outbox replay', () => {
  it('replays FIFO per entity, blocks a lane on 412 and loads the server copy', async () => {
    const first = enqueueOrFail(taskUpdateInput(TASK_ID, 'mine'));
    enqueueOrFail(commentCreateInput(TASK_ID, 'lane is task:x:comments'));
    const other = enqueueOrFail(taskUpdateInput(OTHER_TASK_ID, 'other'));

    const order: string[] = [];
    requestSpy.mockImplementation(async (path: string) => {
      order.push(path);
      if (path === first.path) {
        throw new ApiError('conflict', 412, { code: 'PRECONDITION_FAILED' });
      }
      return okResponse({});
    });
    jest
      .spyOn(taskApiModule, 'getTaskWithEtag')
      .mockResolvedValue(makeTaskWithEtag(TASK_ID, 7, 'server title'));

    const summary = await runOutboxSync({ trigger: 'manual' });

    expect(order).toEqual([first.path, `/api/v1/tasks/${TASK_ID}/comments`, other.path]);
    expect(summary).toMatchObject({ synced: 2, conflicts: 1, remaining: 1 });
    const [conflict] = useOfflineOutboxStore.getState().items;
    expect(conflict.status).toBe('CONFLICT_412');
    expect(conflict.serverEtag).toBe(`"task-${TASK_ID}-v7"`);
    expect(conflict.serverSnapshot?.title).toBe('server title');
    expect(useSyncStore.getState().attentionCount).toBe(1);
  });

  it('upgrades entries queued before multi-assignee support without dropping anyone', async () => {
    const legacy = taskUpdateInput(TASK_ID, 'mine');
    enqueueOrFail({ ...legacy, body: { title: 'mine', priority: 'MEDIUM', assigneeId: 'user-a' } });
    const latest = makeTaskWithEtag(TASK_ID, 7, 'server title');
    jest.spyOn(taskApiModule, 'getTaskWithEtag').mockResolvedValue({
      ...latest,
      data: { ...latest.data, assigneeId: 'user-a', assigneeIds: ['user-a', 'user-b'] },
    });
    requestSpy.mockResolvedValue(okResponse({}));

    await runOutboxSync({ trigger: 'manual' });

    expect(requestSpy).toHaveBeenCalledWith(
      legacy.path,
      expect.objectContaining({
        ifMatch: legacy.baseEtag,
        body: { title: 'mine', priority: 'MEDIUM', assigneeIds: ['user-a', 'user-b'] },
      }),
    );
  });

  it('holds later edits of the same task behind an unresolved conflict', async () => {
    const first = enqueueOrFail(taskUpdateInput(TASK_ID, 'one'));
    useOfflineOutboxStore.getState().updateItem(first.id, { status: 'CONFLICT_412' });
    enqueueOrFail({ ...taskUpdateInput(TASK_ID, 'estimate'), kind: 'task.estimation', method: 'PATCH' });
    requestSpy.mockResolvedValue(okResponse({}));

    const summary = await runOutboxSync({ trigger: 'manual' });
    expect(requestSpy).not.toHaveBeenCalled();
    expect(summary.remaining).toBe(2);
  });

  it('Keep Local resends with the latest server ETag', async () => {
    const item = enqueueOrFail(taskUpdateInput(TASK_ID, 'mine'));
    useOfflineOutboxStore.getState().updateItem(item.id, {
      status: 'CONFLICT_412',
      serverEtag: `"task-${TASK_ID}-v9"`,
    });
    requestSpy.mockResolvedValue(okResponse({}));

    await resolveConflictKeepLocal(item.id);

    expect(requestSpy).toHaveBeenCalledWith(
      item.path,
      expect.objectContaining({ method: 'PUT', ifMatch: `"task-${TASK_ID}-v9"` }),
    );
    expect(useOfflineOutboxStore.getState().items).toHaveLength(0);
  });

  it('Accept Server drops the local change and refreshes the task', () => {
    const item = enqueueOrFail(taskUpdateInput(TASK_ID, 'mine'));
    useOfflineOutboxStore.getState().updateItem(item.id, { status: 'CONFLICT_412' });
    const invalidateSpy = jest.spyOn(testClient, 'invalidateQueries');

    resolveConflictAcceptServer(item.id);

    expect(useOfflineOutboxStore.getState().items).toHaveLength(0);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.tasks.detail(TASK_ID) });
    expect(requestSpy).not.toHaveBeenCalled();
  });

  it('pauses the whole queue on 429 for Retry-After seconds', async () => {
    jest.useFakeTimers();
    enqueueOrFail(taskUpdateInput(TASK_ID, 'a'));
    enqueueOrFail(taskUpdateInput(OTHER_TASK_ID, 'b'));
    requestSpy.mockRejectedValueOnce(
      new ApiError('slow down', 429, { code: 'RATE_LIMITED', retryAfterSeconds: 14 }),
    );

    const summary = await runOutboxSync({ trigger: 'manual' });
    expect(summary.stoppedReason).toBe('rate_limited');
    expect(requestSpy).toHaveBeenCalledTimes(1);
    const state = useOfflineOutboxStore.getState();
    expect(state.pauseReason).toBe('RATE_LIMITED');
    expect(state.items.every((entry) => entry.status === 'PENDING')).toBe(true);

    const second = await runOutboxSync({ trigger: 'reconnect' });
    expect(second.stoppedReason).toBe('rate_limited');
    expect(requestSpy).toHaveBeenCalledTimes(1);

    requestSpy.mockResolvedValue(okResponse({}));
    await act(async () => {
      jest.advanceTimersByTime(14_000);
    });
    await waitFor(() => expect(useOfflineOutboxStore.getState().items).toHaveLength(0));
  });

  it('marks a dropped comment POST UNCERTAIN during replay and verifies before resending', async () => {
    const item = enqueueOrFail(commentCreateInput(TASK_ID, 'did it land?'));
    requestSpy.mockRejectedValueOnce(new ApiError('network', 0, { code: 'NETWORK_ERROR' }));

    const summary = await runOutboxSync({ trigger: 'manual' });
    expect(summary.uncertain).toBe(1);
    expect(useOfflineOutboxStore.getState().items[0].status).toBe('UNCERTAIN');

    jest.spyOn(taskApiModule, 'listTaskComments').mockResolvedValue({
      items: [
        {
          id: 'c-1',
          content: 'did it land?',
          createdAt: new Date(Date.parse(item.createdAt) + 1000).toISOString(),
        },
      ],
    } as unknown as Awaited<ReturnType<typeof taskApiModule.listTaskComments>>);

    await expect(verifyUncertainItem(item.id)).resolves.toBe('applied');
    expect(useOfflineOutboxStore.getState().items).toHaveLength(0);
    expect(requestSpy).toHaveBeenCalledTimes(1);
  });

  it('stops without sending while offline', async () => {
    enqueueOrFail(taskUpdateInput(TASK_ID, 'a'));
    onlineManager.setOnline(false);
    const summary = await runOutboxSync({ trigger: 'manual' });
    expect(summary.stoppedReason).toBe('offline');
    expect(requestSpy).not.toHaveBeenCalled();
  });
});

describe('M-019 sign-out wipes offline data', () => {
  it('clears the outbox and the persisted query cache', async () => {
    enqueueOrFail(taskUpdateInput(TASK_ID, 'private draft'));
    await AsyncStorage.setItem(OFFLINE_QUERY_CACHE_STORAGE_KEY, '{"clientState":{}}');
    const removeSpy = jest.spyOn(AsyncStorage, 'removeItem');

    await useAuthStore.getState().signOut({ callBackendLogout: false });
    await waitFor(() => expect(useOfflineOutboxStore.getState().items).toHaveLength(0));
    await waitFor(() =>
      expect(removeSpy).toHaveBeenCalledWith(OFFLINE_QUERY_CACHE_STORAGE_KEY),
    );
    expect(useSyncStore.getState().pendingCount).toBe(0);
  });
});

function renderThemed(ui: ReactNode, scheme: 'dark' | 'light' = 'dark') {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider forcedScheme={scheme}>{ui}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
}

describe('M-019 SyncBanner', () => {
  it('resolves the banner priority', async () => {
    expect(resolveOfflineBannerMode('online', 0)).toBe('hidden');
    expect(resolveOfflineBannerMode('online', 2)).toBe('attention');
    expect(resolveOfflineBannerMode('offline', 2)).toBe('offline');
    expect(resolveOfflineBannerMode('error', 0)).toBe('reconnecting');
  });

  it('shows the cached time and pending count while offline', async () => {
    useSyncStore.setState({ syncState: 'offline', pendingCount: 2, lastSyncedAt: null });
    const { getByText, getByTestId } = await renderThemed(<OfflineSyncBanner testID="banner" />);
    expect(getByText(`${VI.banner.offline} · ${VI.banner.pending(2)}`)).toBeTruthy();
    await fireEvent.press(getByTestId('banner-body'));
    expect(mockRouterPush).toHaveBeenCalledWith('/offline');
  });

  it('asks for review when conflicts are waiting', async () => {
    useSyncStore.setState({ syncState: 'online', attentionCount: 1 });
    const { getByText } = await renderThemed(<OfflineSyncBanner testID="banner" />);
    expect(getByText(VI.banner.attention(1))).toBeTruthy();
  });

  it('mirrors queue counts through syncOutboxIndicators', async () => {
    const item = enqueueOrFail(taskUpdateInput(TASK_ID, 'x'));
    useOfflineOutboxStore.getState().updateItem(item.id, { status: 'FAILED' });
    syncOutboxIndicators();
    expect(useSyncStore.getState()).toMatchObject({ pendingCount: 1, attentionCount: 1 });
  });
});

describe('M-019 SCR-35 RFC 7807 cards', () => {
  it('maps API errors to the six safe states', async () => {
    const cases: [ApiError, ProblemCardKind][] = [
      [new ApiError('x', 401), 'unauthorized'],
      [new ApiError('x', 429), 'rateLimited'],
      [new ApiError('x', 503), 'serviceUnavailable'],
      [new ApiError('x', 413), 'payloadTooLarge'],
      [new ApiError('x', 0, { code: 'NETWORK_ERROR' }), 'uncertainMutation'],
      [new ApiError('x', 403), 'notFoundSafe'],
      [new ApiError('x', 404), 'notFoundSafe'],
    ];
    for (const [error, kind] of cases) {
      expect(resolveProblemCardKind(error)).toBe(kind);
    }
  });

  it.each(['dark', 'light'] as const)('renders all six cards in %s mode', async (scheme) => {
    const { getByTestId, getByText } = await renderThemed(
      <>
        {ERROR_GALLERY_SAMPLES.map((sample) => (
          <ProblemDetailCard
            key={sample.kind}
            kind={sample.kind}
            retryAfterSeconds={sample.retryAfterSeconds}
            correlationId={sample.correlationId}
            onPressCta={() => {}}
          />
        ))}
      </>,
      scheme,
    );
    for (const sample of ERROR_GALLERY_SAMPLES) {
      expect(getByTestId(`problem-card-${sample.kind}`)).toBeTruthy();
      expect(getByText(VI.problems[sample.kind].title)).toBeTruthy();
    }
    expect(getByText(VI.problems.retryIn(14))).toBeTruthy();
  });

  it('keeps the 403/404 copy IDOR-safe (no existence leak)', async () => {
    const { queryByText } = await renderThemed(<ProblemDetailCard kind="notFoundSafe" />);
    expect(queryByText(/403|404|forbidden|bị cấm/i)).toBeNull();
  });

  it('disables retry until the Retry-After countdown ends', async () => {
    jest.useFakeTimers();
    const onPress = jest.fn();
    const { getByTestId, getByText } = await renderThemed(
      <ProblemDetailCard kind="rateLimited" retryAfterSeconds={2} onPressCta={onPress} />,
    );
    await fireEvent.press(getByTestId('problem-card-rateLimited-cta'));
    expect(onPress).not.toHaveBeenCalled();
    for (let tick = 0; tick < 3; tick += 1) {
      await act(async () => {
        jest.advanceTimersByTime(1_000);
      });
    }
    expect(getByText(VI.problems.rateLimited.cta)).toBeTruthy();
    await fireEvent.press(getByTestId('problem-card-rateLimited-cta'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('M-019 MOD-44 outbox queue sheet', () => {
  it.each(['dark', 'light'] as const)(
    'shows the ETag conflict with Keep Local and Accept Server (%s)',
    async (scheme) => {
      const item = enqueueOrFail(taskUpdateInput(TASK_ID, 'my local title'));
      useOfflineOutboxStore.getState().updateItem(item.id, {
        status: 'CONFLICT_412',
        serverEtag: `"task-${TASK_ID}-v9"`,
        serverSnapshot: {
          title: 'server title',
          content: null,
          updatedAt: '2026-12-20T08:00:00Z',
          version: 9,
        },
      });
      requestSpy.mockResolvedValue(okResponse({}));

      const { getByTestId, getByText } = await renderThemed(
        <OutboxQueueSheet visible onClose={() => {}} />,
        scheme,
      );
      expect(getByTestId(`outbox-conflict-${item.id}`)).toBeTruthy();
      expect(getByText(VI.sheet.keepLocal)).toBeTruthy();
      expect(getByText(VI.sheet.acceptServer)).toBeTruthy();

      await fireEvent.press(getByTestId(`outbox-keep-local-${item.id}`));
      await waitFor(() => expect(useOfflineOutboxStore.getState().items).toHaveLength(0));
      expect(requestSpy).toHaveBeenCalledWith(
        item.path,
        expect.objectContaining({ ifMatch: `"task-${TASK_ID}-v9"` }),
      );
    },
  );

  it('confirms before clearing the queue', async () => {
    enqueueOrFail(taskUpdateInput(TASK_ID, 'a'));
    const { getByTestId } = await renderThemed(<OutboxQueueSheet visible onClose={() => {}} />);
    await fireEvent.press(getByTestId('outbox-clear-queue'));
    expect(useOfflineOutboxStore.getState().items).toHaveLength(1);
    await fireEvent.press(getByTestId('outbox-clear-confirm-confirm'));
    await waitFor(() => expect(useOfflineOutboxStore.getState().items).toHaveLength(0));
  });
});
