import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import type { IFrame, IMessage, StompConfig, StompHeaders } from '@stomp/stompjs';
import { QueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import { AppState, type AppStateStatus } from 'react-native';

import { refreshAccessTokenSingleFlight } from '@/lib/api-client';
import { STOMP_WS_URL } from '@/lib/env';
import {
  DevFlowStompClient,
  STOMP_HEARTBEAT_MS,
  computeReconnectDelayMs,
  parseJwtExpiryMs,
  stompClient,
} from '@/lib/stomp-client';
import { tokenStorage } from '@/lib/token-storage';
import { useAuthStore } from '@/stores/auth-store';
import { useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import {
  STOMP_DESTINATIONS,
  type BoardMutationMessage,
  type BoardPresenceMessage,
  type ChatStreamMessage,
  type RealtimeNotificationMessage,
} from '@/types/realtime';

interface MockSubscriptionRecord {
  id: string;
  destination: string;
  callback: (message: IMessage) => void;
  unsubscribe: jest.Mock;
}

class MockStompClient {
  static instances: MockStompClient[] = [];

  brokerURL?: string;
  connectHeaders: StompHeaders = {};
  forceBinaryWSFrames = false;
  appendMissingNULLonIncoming = false;
  heartbeatIncoming = 0;
  heartbeatOutgoing = 0;
  reconnectDelay = 0;
  connected = false;
  active = false;

  beforeConnect?: (client: unknown) => void | Promise<void>;
  onConnect?: (frame: IFrame) => void;
  onDisconnect?: (frame: IFrame) => void;
  onStompError?: (frame: IFrame) => void;
  onWebSocketClose?: (event: unknown) => void;
  onWebSocketError?: (event: unknown) => void;

  subscriptions: MockSubscriptionRecord[] = [];
  published: { destination: string; headers?: StompHeaders; body?: string }[] = [];
  activateCalls = 0;
  deactivateCalls = 0;
  private subCounter = 0;

  constructor(config: StompConfig = {}) {
    Object.assign(this, config);
    MockStompClient.instances.push(this);
  }

  activate(): void {
    this.activateCalls += 1;
    this.active = true;
    void Promise.resolve(this.beforeConnect?.(this));
  }

  async deactivate(): Promise<void> {
    this.deactivateCalls += 1;
    const wasConnected = this.connected;
    this.active = false;
    this.connected = false;
    if (wasConnected) {
      this.onWebSocketClose?.({ code: 1000 });
    }
  }

  subscribe(destination: string, callback: (message: IMessage) => void) {
    this.subCounter += 1;
    const id = `sub-${this.subCounter}`;
    const unsubscribe = jest.fn(() => {
      this.subscriptions = this.subscriptions.filter((entry) => entry.id !== id);
    });
    this.subscriptions.push({ id, destination, callback, unsubscribe });
    return { id, unsubscribe };
  }

  publish(params: { destination: string; headers?: StompHeaders; body?: string }): void {
    this.published.push(params);
  }

  triggerConnect(): void {
    this.connected = true;
    this.onConnect?.({
      command: 'CONNECTED',
      headers: {},
      body: '',
      binaryBody: new Uint8Array(),
      isBinaryBody: false,
    });
  }

  triggerClose(code = 1006): void {
    this.connected = false;
    this.onWebSocketClose?.({ code });
  }

  triggerStompError(code: string, message = code): void {
    this.connected = false;
    this.onStompError?.({
      command: 'ERROR',
      headers: { code, message },
      body: message,
      binaryBody: new Uint8Array(),
      isBinaryBody: false,
    });
  }

  emitMessage(destination: string, payload: unknown): void {
    const body = JSON.stringify(payload);
    const frame = {
      command: 'MESSAGE',
      headers: { destination },
      body,
      binaryBody: new Uint8Array(),
      isBinaryBody: false,
      ack: jest.fn(),
      nack: jest.fn(),
    } as IMessage;

    for (const sub of [...this.subscriptions]) {
      if (sub.destination === destination) {
        sub.callback(frame);
      }
    }
  }
}

jest.mock('@stomp/stompjs', () => ({
  Client: jest.fn((config: StompConfig) => new MockStompClient(config)),
}));

type SecureStoreMock = typeof SecureStore & { __clearStore?: () => void };

const BASE64_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBase64Url(input: string): string {
  const bytes = Array.from(input, (char) => char.charCodeAt(0) & 0xff);
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;

    output += BASE64_CHARS[b1 >> 2];
    output += BASE64_CHARS[((b1 & 3) << 4) | (b2 >> 4)];
    output += i + 1 < bytes.length ? BASE64_CHARS[((b2 & 15) << 2) | (b3 >> 6)] : '';
    output += i + 2 < bytes.length ? BASE64_CHARS[b3 & 63] : '';
  }
  return output.replace(/\+/g, '-').replace(/\//g, '_');
}

function createUnsignedJwt(expUnixSeconds: number): string {
  const header = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = encodeBase64Url(
    JSON.stringify({
      sub: 'user-1',
      exp: expUnixSeconds,
    }),
  );
  return `${header}.${payload}.signature`;
}

async function flushMicrotasks(rounds = 12): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

describe('stomp-client', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    MockStompClient.instances = [];
    (SecureStore as SecureStoreMock).__clearStore?.();
    await tokenStorage.clearTokens();
    useSyncStore.getState().reset();
    useWorkspaceStore.getState().reset();
    await stompClient.disconnectAndClear();
  });

  afterEach(async () => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    globalThis.fetch = originalFetch;
    await stompClient.disconnectAndClear();
  });

  it('parses JWT exp claims and computes exponential jittered backoff capped at 30s', () => {
    const expSec = Math.floor(Date.now() / 1000) + 900;
    const jwt = createUnsignedJwt(expSec);
    expect(parseJwtExpiryMs(jwt)).toBe(expSec * 1000);
    expect(parseJwtExpiryMs('not-a-jwt')).toBeNull();

    expect(computeReconnectDelayMs(1, () => 0)).toBe(800);
    expect(computeReconnectDelayMs(1, () => 1)).toBe(1200);
    expect(computeReconnectDelayMs(2, () => 0.5)).toBe(2000);
    expect(computeReconnectDelayMs(10, () => 1)).toBe(30_000);
  });

  it('connects to raw STOMP /ws with Bearer header and RN binary frame options', async () => {
    const client = new DevFlowStompClient({ random: () => 0.5 });
    const jwt = createUnsignedJwt(Math.floor(Date.now() / 1000) + 3600);

    await client.connect(jwt);

    expect(MockStompClient.instances).toHaveLength(1);
    const underlying = MockStompClient.instances[0];
    expect(underlying.brokerURL).toBe(STOMP_WS_URL);
    expect(underlying.forceBinaryWSFrames).toBe(true);
    expect(underlying.appendMissingNULLonIncoming).toBe(true);
    expect(underlying.heartbeatIncoming).toBe(STOMP_HEARTBEAT_MS);
    expect(underlying.heartbeatOutgoing).toBe(STOMP_HEARTBEAT_MS);
    expect(underlying.connectHeaders).toEqual({
      Authorization: `Bearer ${jwt}`,
    });
    expect(underlying.activateCalls).toBe(1);

    underlying.triggerConnect();
    expect(client.getStatus()).toBe('connected');
    expect(client.isConnected()).toBe(true);
    expect(useSyncStore.getState().syncState).toBe('online');
    expect(useSyncStore.getState().lastSyncedAt).not.toBeNull();

    await client.dispose();
  });

  it('reference-counts subscriptions across all 4 official channels and re-subscribes after reconnect', async () => {
    const client = new DevFlowStompClient({ random: () => 0.5 });
    await client.connect('jwt-token-1');

    const underlying = MockStompClient.instances[0];
    underlying.triggerConnect();

    const boardListenerA = jest.fn();
    const boardListenerB = jest.fn();
    const presenceListener = jest.fn();
    const notificationListener = jest.fn();
    const chatListener = jest.fn();

    const unsubBoardA = client.subscribeBoard('board-1', boardListenerA);
    const unsubBoardB = client.subscribeBoard('board-1', boardListenerB);
    const unsubPresence = client.subscribeBoardPresence('board-1', presenceListener);
    const unsubNotifications = client.subscribeNotifications(notificationListener);
    const unsubChat = client.subscribeChat(chatListener);

    // 2 listeners on /topic/boards/board-1 => only 1 underlying STOMP SUBSCRIBE
    const boardSubs = underlying.subscriptions.filter(
      (s) => s.destination === STOMP_DESTINATIONS.board('board-1'),
    );
    expect(boardSubs).toHaveLength(1);
    expect(underlying.subscriptions).toHaveLength(4);

    const mutationEvent: BoardMutationMessage = {
      schemaVersion: 1,
      eventId: 'evt-1',
      type: 'CARD_MOVED',
      boardId: 'board-1',
      occurredAt: '2026-12-16T05:00:00Z',
      correlationId: 'corr-1',
      actorId: 'user-1',
      data: {
        taskId: 'task-1',
        columnId: 'col-2',
        sourceColumnId: 'col-1',
        destinationColumnId: 'col-2',
        fromPosition: 0,
        toPosition: 1,
        affectedColumnIds: ['col-1', 'col-2'],
        changedFields: ['columnId'],
        refresh: ['COLUMNS', 'TASK_LISTS'],
      },
    };
    underlying.emitMessage(STOMP_DESTINATIONS.board('board-1'), mutationEvent);
    expect(boardListenerA).toHaveBeenCalledWith(mutationEvent);
    expect(boardListenerB).toHaveBeenCalledWith(mutationEvent);

    const presencePayload: BoardPresenceMessage = {
      boardId: 'board-1',
      activeUserIds: ['user-1', 'user-2'],
      memberCount: 2,
      updatedAt: '2026-12-16T05:00:01Z',
    };
    underlying.emitMessage(STOMP_DESTINATIONS.boardPresence('board-1'), presencePayload);
    expect(presenceListener).toHaveBeenCalledWith(presencePayload);

    const notifPayload: RealtimeNotificationMessage = {
      id: 'n-1',
      eventId: 'e-1',
      workspaceId: 'ws-1',
      type: 'MENTION',
      title: 'Mention',
      content: 'You were mentioned',
      referenceId: 'task-1',
      isRead: false,
      createdAt: '2026-12-16T05:00:02Z',
      readAt: null,
    };
    underlying.emitMessage(STOMP_DESTINATIONS.notifications, notifPayload);
    expect(notificationListener).toHaveBeenCalledWith(notifPayload);

    const chatPayload: ChatStreamMessage = {
      conversationId: 'conv-1',
      seq: 0,
      type: 'CHUNK',
      content: 'Hello',
      metadata: null,
    };
    underlying.emitMessage(STOMP_DESTINATIONS.chat, chatPayload);
    expect(chatListener).toHaveBeenCalledWith(chatPayload);

    // Send & cancel AI chat (omit projectId when undefined, preserve when explicitly provided)
    expect(
      client.sendChatMessage({
        conversationId: 'conv-1',
        workspaceId: 'ws-1',
        message: 'Summarize sprint',
      }),
    ).toBe(true);
    expect(
      client.sendChatMessage({
        conversationId: 'conv-1',
        workspaceId: 'ws-1',
        projectId: 'proj-9',
        message: 'Check backlog',
      }),
    ).toBe(true);
    expect(client.cancelChat('conv-1')).toBe(true);
    expect(underlying.published).toHaveLength(3);
    expect(underlying.published[0].destination).toBe('/app/chat');
    const omittedProjectBody = JSON.parse(underlying.published[0].body ?? '{}') as Record<
      string,
      unknown
    >;
    expect(omittedProjectBody).toEqual({
      conversationId: 'conv-1',
      workspaceId: 'ws-1',
      message: 'Summarize sprint',
    });
    expect(Object.prototype.hasOwnProperty.call(omittedProjectBody, 'projectId')).toBe(false);

    expect(underlying.published[1].destination).toBe('/app/chat');
    expect(JSON.parse(underlying.published[1].body ?? '{}')).toEqual({
      conversationId: 'conv-1',
      workspaceId: 'ws-1',
      projectId: 'proj-9',
      message: 'Check backlog',
    });
    expect(underlying.published[2].destination).toBe('/app/chat/cancel');

    // Unsubscribe 1 of 2 board listeners => keeps STOMP subscription alive
    const boardSubRecord = boardSubs[0];
    unsubBoardA();
    expect(boardSubRecord.unsubscribe).not.toHaveBeenCalled();

    underlying.emitMessage(STOMP_DESTINATIONS.board('board-1'), mutationEvent);
    expect(boardListenerA).toHaveBeenCalledTimes(1);
    expect(boardListenerB).toHaveBeenCalledTimes(2);

    // Unsubscribe 2nd board listener => tears down STOMP subscription
    unsubBoardB();
    expect(boardSubRecord.unsubscribe).toHaveBeenCalledTimes(1);

    // Simulate reconnect => remaining 3 channels automatically re-subscribe
    underlying.subscriptions = [];
    underlying.triggerConnect();
    expect(underlying.subscriptions.map((s) => s.destination).sort()).toEqual([
      STOMP_DESTINATIONS.boardPresence('board-1'),
      STOMP_DESTINATIONS.chat,
      STOMP_DESTINATIONS.notifications,
    ]);

    unsubPresence();
    unsubNotifications();
    unsubChat();
    await client.dispose();
  });

  it('automatically reconnects with fresh Bearer token when single-flight refresh succeeds', async () => {
    await tokenStorage.saveTokens('old-jwt', 'refresh-token-1');

    globalThis.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null } as unknown as Headers,
      text: async () =>
        JSON.stringify({
          accessToken: 'refreshed-jwt',
          refreshToken: 'refresh-token-2',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: { id: 'u-1', email: 'dev@devflow.io', fullName: 'Dev', avatarUrl: null },
        }),
    })) as unknown as typeof fetch;

    const client = new DevFlowStompClient({ random: () => 0.5 });
    await client.connect('old-jwt');
    const underlying = MockStompClient.instances[0];
    underlying.triggerConnect();

    const nextToken = await refreshAccessTokenSingleFlight();
    expect(nextToken).toBe('refreshed-jwt');

    await flushMicrotasks();

    expect(underlying.deactivateCalls).toBeGreaterThanOrEqual(1);
    expect(underlying.activateCalls).toBe(2);
    expect(underlying.connectHeaders).toEqual({
      Authorization: 'Bearer refreshed-jwt',
    });

    await client.dispose();
  });

  it('proactively refreshes JWT before expiry and recovers from AUTH_EXPIRED STOMP ERROR frames', async () => {
    jest.useFakeTimers();
    const nowMs = Date.UTC(2026, 11, 16, 5, 0, 0);
    jest.setSystemTime(nowMs);

    const soonExpiringJwt = createUnsignedJwt(Math.floor(nowMs / 1000) + 90);
    const renewedJwt = createUnsignedJwt(Math.floor(nowMs / 1000) + 900);
    await tokenStorage.saveTokens(soonExpiringJwt, 'refresh-token-1');

    const fetchMock = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => null } as unknown as Headers,
      text: async () =>
        JSON.stringify({
          accessToken: renewedJwt,
          refreshToken: 'refresh-token-2',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: { id: 'u-1', email: 'dev@devflow.io', fullName: 'Dev', avatarUrl: null },
        }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const client = new DevFlowStompClient({
      proactiveRefreshLeadMs: 60_000,
      random: () => 0.5,
    });

    await client.connect(soonExpiringJwt);
    const underlying = MockStompClient.instances[0];
    underlying.triggerConnect();

    // Advance 30s -> reaches (exp - 60s), should trigger single-flight refresh & reconnect
    await jest.advanceTimersByTimeAsync(30_000);
    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(underlying.connectHeaders).toEqual({
      Authorization: `Bearer ${renewedJwt}`,
    });

    underlying.triggerConnect();

    // Broker sends AUTH_EXPIRED STOMP ERROR frame -> triggers single-flight refresh again
    underlying.triggerStompError('AUTH_EXPIRED', 'AUTH_EXPIRED');
    await flushMicrotasks();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    await client.dispose();
  });

  it('transitions SyncStore to error after consecutive reconnect failures and recovers on reconnectNow', async () => {
    jest.useFakeTimers();
    const client = new DevFlowStompClient({
      reconnectErrorThreshold: 3,
      random: () => 0,
    });

    await client.connect('jwt-token');
    const underlying = MockStompClient.instances[0];

    // Failure 1
    underlying.triggerClose(1006);
    expect(client.getStatus()).toBe('reconnecting');
    expect(useSyncStore.getState().syncState).toBe('online');

    await jest.advanceTimersByTimeAsync(800);
    // Failure 2
    underlying.triggerClose(1006);
    expect(client.getStatus()).toBe('reconnecting');

    await jest.advanceTimersByTimeAsync(1600);
    // Failure 3 -> error threshold hit
    underlying.triggerClose(1006);
    expect(client.getStatus()).toBe('error');
    expect(useSyncStore.getState().syncState).toBe('error');

    // Manual retry via reconnectNow()
    await client.reconnectNow();
    underlying.triggerConnect();
    expect(client.getStatus()).toBe('connected');
    expect(useSyncStore.getState().syncState).toBe('online');

    await client.dispose();
  });

  it('reconnects and invalidates queries on AppState foregrounding and NetInfo recovery', async () => {
    await tokenStorage.saveTokens('valid-jwt', 'refresh-jwt');

    const captured: {
      appState?: (state: AppStateStatus) => void;
      netInfo?: (state: NetInfoState) => void;
    } = {};
    const removeAppState = jest.fn();
    Object.defineProperty(AppState, 'currentState', {
      configurable: true,
      value: 'active',
    });
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      captured.appState = listener as (state: AppStateStatus) => void;
      return { remove: removeAppState };
    });

    const unsubscribeNetInfo = jest.fn();
    (NetInfo.addEventListener as jest.Mock).mockImplementation(
      (listener: (state: NetInfoState) => void) => {
        captured.netInfo = listener;
        return unsubscribeNetInfo;
      },
    );

    const testQueryClient = new QueryClient();
    const invalidateSpy = jest
      .spyOn(testQueryClient, 'invalidateQueries')
      .mockResolvedValue(undefined);
    const onResync = jest.fn();

    const client = new DevFlowStompClient({ random: () => 0.5 });
    const stopLifecycle = client.startLifecycleListeners(testQueryClient, { onResync });

    await client.connect('valid-jwt');
    const underlying = MockStompClient.instances[0];
    underlying.triggerConnect();
    const initialActivateCalls = underlying.activateCalls;

    // Background -> active foregrounding
    captured.appState?.('background');
    captured.appState?.('active');
    await flushMicrotasks();

    expect(underlying.activateCalls).toBe(initialActivateCalls + 1);
    expect(onResync).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledTimes(1);

    // Offline -> online transition via NetInfo
    captured.netInfo?.({
      isConnected: false,
      isInternetReachable: false,
    } as NetInfoState);
    expect(useSyncStore.getState().syncState).toBe('offline');

    captured.netInfo?.({
      isConnected: true,
      isInternetReachable: true,
    } as NetInfoState);
    await flushMicrotasks();

    expect(useSyncStore.getState().syncState).toBe('online');
    expect(onResync).toHaveBeenCalledTimes(2);
    expect(invalidateSpy).toHaveBeenCalledTimes(2);

    stopLifecycle();
    expect(removeAppState).toHaveBeenCalledTimes(1);
    expect(unsubscribeNetInfo).toHaveBeenCalledTimes(1);
    await client.dispose();
  });

  it('clears all subscriptions and resets workspace/sync/query state on signOut', async () => {
    await tokenStorage.saveTokens('active-jwt', 'active-refresh');
    useWorkspaceStore.getState().setActiveWorkspace('ws-1');
    useWorkspaceStore.getState().setActiveBoard('board-1');
    useSyncStore.getState().setSyncState('error');
    useSyncStore.getState().setPendingCount(4);
    useSyncStore.getState().showUndoToast({
      message: 'Moved card',
      onUndo: jest.fn(),
    });

    await stompClient.connect('active-jwt');
    const underlying = MockStompClient.instances[0];
    underlying.triggerConnect();

    stompClient.subscribeBoard('board-1', jest.fn());
    stompClient.subscribeNotifications(jest.fn());
    expect(stompClient.getActiveSubscriptionCount()).toBe(2);
    const trackedSubs = [...underlying.subscriptions];

    await useAuthStore.getState().signOut();

    expect(stompClient.getActiveSubscriptionCount()).toBe(0);
    expect(stompClient.getStatus()).toBe('idle');
    expect(trackedSubs[0].unsubscribe).toHaveBeenCalledTimes(1);
    expect(trackedSubs[1].unsubscribe).toHaveBeenCalledTimes(1);
    expect(underlying.deactivateCalls).toBeGreaterThanOrEqual(1);

    expect(useWorkspaceStore.getState().activeWorkspaceId).toBeNull();
    expect(useWorkspaceStore.getState().activeBoardId).toBeNull();
    expect(useSyncStore.getState().syncState).toBe('online');
    expect(useSyncStore.getState().pendingCount).toBe(0);
    expect(useSyncStore.getState().undoToast).toBeNull();
    expect(await tokenStorage.getTokens()).toEqual({
      accessToken: null,
      refreshToken: null,
    });
  });
});
