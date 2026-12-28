import NetInfo from '@react-native-community/netinfo';
import {
  Client,
  type IFrame,
  type IMessage,
  type StompSubscription,
} from '@stomp/stompjs';
import type { QueryClient } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

import {
  refreshAccessTokenSingleFlight,
  subscribeTokenRefresh,
} from '@/lib/api-client';
import { STOMP_WS_URL } from '@/lib/env';
import { tokenStorage } from '@/lib/token-storage';
import { useSyncStore } from '@/stores/sync-store';
import {
  STOMP_DESTINATIONS,
  type BoardMutationMessage,
  type BoardPresenceMessage,
  type CancelChatPayload,
  type ChatStreamMessage,
  type RealtimeConnectionStatus,
  type RealtimeNotificationMessage,
  type SendChatMessagePayload,
  type StompAuthErrorCode,
} from '@/types/realtime';

export const STOMP_HEARTBEAT_MS = 10_000;
export const RECONNECT_BASE_MIN_MS = 800;
export const RECONNECT_BASE_MAX_MS = 1_200;
export const RECONNECT_MAX_DELAY_MS = 30_000;
export const RECONNECT_ERROR_THRESHOLD = 3;
export const PROACTIVE_REFRESH_LEAD_MS = 60_000;

const STOMP_AUTH_ERROR_CODES: readonly StompAuthErrorCode[] = [
  'AUTH_REQUIRED',
  'AUTH_INVALID',
  'AUTH_EXPIRED',
  'AUTH_REVOKED',
];

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

interface ChannelEntry {
  destination: string;
  listeners: Set<(message: IMessage) => void>;
  subscription: StompSubscription | null;
}

export interface StompLifecycleOptions {
  onResync?: () => void;
}

export interface DevFlowStompClientOptions {
  brokerURL?: string;
  reconnectErrorThreshold?: number;
  proactiveRefreshLeadMs?: number;
  random?: () => number;
}

export function computeReconnectDelayMs(
  attempt: number,
  random: () => number = Math.random,
): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  const clampedRandom = Math.min(1, Math.max(0, random()));
  const baseDelay =
    RECONNECT_BASE_MIN_MS +
    clampedRandom * (RECONNECT_BASE_MAX_MS - RECONNECT_BASE_MIN_MS);
  const exponentialDelay = baseDelay * Math.pow(2, safeAttempt - 1);
  return Math.min(RECONNECT_MAX_DELAY_MS, Math.round(exponentialDelay));
}

function decodeBase64UrlToUtf8(base64Url: string): string | null {
  const normalized = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(paddingLength);

  const bytes: number[] = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c1 = BASE64_ALPHABET.indexOf(padded[i]);
    const c2 = BASE64_ALPHABET.indexOf(padded[i + 1]);
    const c3 = padded[i + 2] === '=' ? -2 : BASE64_ALPHABET.indexOf(padded[i + 2]);
    const c4 = padded[i + 3] === '=' ? -2 : BASE64_ALPHABET.indexOf(padded[i + 3]);

    if (c1 < 0 || c2 < 0 || c3 === -1 || c4 === -1) {
      return null;
    }

    bytes.push((c1 << 2) | (c2 >> 4));
    if (c3 >= 0) {
      bytes.push(((c2 & 15) << 4) | (c3 >> 2));
    }
    if (c4 >= 0) {
      bytes.push(((c3 & 3) << 6) | c4);
    }
  }

  const uint8 = new Uint8Array(bytes);
  if (typeof TextDecoder !== 'undefined') {
    try {
      return new TextDecoder('utf-8').decode(uint8);
    } catch {
      return null;
    }
  }

  let result = '';
  for (let i = 0; i < uint8.length; i += 1) {
    result += String.fromCharCode(uint8[i]);
  }
  return result;
}

export function parseJwtExpiryMs(token: string): number | null {
  const segments = token.split('.');
  if (segments.length !== 3 || segments[1].length === 0) {
    return null;
  }

  const decoded = decodeBase64UrlToUtf8(segments[1]);
  if (!decoded) {
    return null;
  }

  try {
    const payload = JSON.parse(decoded) as Record<string, unknown>;
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
  } catch {
    return null;
  }
  return null;
}

function extractStompAuthErrorCode(frame: IFrame): StompAuthErrorCode | null {
  const candidates = [
    frame.headers?.code,
    frame.headers?.message,
    frame.body,
  ]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(' ');

  for (const code of STOMP_AUTH_ERROR_CODES) {
    if (candidates.includes(code)) {
      return code;
    }
  }
  return null;
}

export class DevFlowStompClient {
  private readonly brokerURL: string;
  private readonly reconnectErrorThreshold: number;
  private readonly proactiveRefreshLeadMs: number;
  private readonly randomFn: () => number;

  private client: Client | null = null;
  private channels = new Map<string, ChannelEntry>();
  private statusListeners = new Set<(status: RealtimeConnectionStatus) => void>();

  private status: RealtimeConnectionStatus = 'idle';
  private shouldBeConnected = false;
  private isIntentionalDisconnect = false;
  private isNetworkOnline = true;
  private currentToken: string | null = null;
  private consecutiveFailures = 0;
  private failureCountedForAttempt = false;
  private isHandlingAuthRefresh = false;

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private tokenExpiryTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribeTokenRefresh: (() => void) | null = null;
  private cleanupLifecycle: (() => void) | null = null;

  constructor(options: DevFlowStompClientOptions = {}) {
    this.brokerURL = options.brokerURL ?? STOMP_WS_URL;
    this.reconnectErrorThreshold =
      options.reconnectErrorThreshold ?? RECONNECT_ERROR_THRESHOLD;
    this.proactiveRefreshLeadMs =
      options.proactiveRefreshLeadMs ?? PROACTIVE_REFRESH_LEAD_MS;
    this.randomFn = options.random ?? Math.random;

    this.unsubscribeTokenRefresh = subscribeTokenRefresh((nextAccessToken) => {
      void this.handleTokenRefreshed(nextAccessToken);
    });
  }

  getStatus(): RealtimeConnectionStatus {
    return this.status;
  }

  isConnected(): boolean {
    return Boolean(this.client?.connected);
  }

  getActiveSubscriptionCount(): number {
    return this.channels.size;
  }

  subscribeStatus(listener: (status: RealtimeConnectionStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  async connect(accessToken?: string): Promise<void> {
    const token = accessToken ?? (await tokenStorage.getTokens()).accessToken;
    if (!token) {
      this.shouldBeConnected = false;
      this.setStatus('idle');
      return;
    }

    if (this.client?.connected && this.currentToken === token) {
      this.shouldBeConnected = true;
      this.scheduleProactiveTokenRefresh(token);
      return;
    }

    this.shouldBeConnected = true;
    this.isIntentionalDisconnect = false;
    this.failureCountedForAttempt = false;
    this.clearReconnectTimer();

    const tokenChanged = this.currentToken !== null && this.currentToken !== token;
    this.currentToken = token;

    if (tokenChanged && this.client) {
      await this.deactivateClientQuietly();
      if (!this.shouldBeConnected) {
        return;
      }
    }

    const client = this.ensureClient(token);
    client.connectHeaders = { Authorization: `Bearer ${token}` };
    this.scheduleProactiveTokenRefresh(token);
    this.setStatus('connecting');
    client.activate();
  }

  async reconnectNow(): Promise<void> {
    this.clearReconnectTimer();
    this.consecutiveFailures = 0;
    this.failureCountedForAttempt = false;

    const stored = await tokenStorage.getTokens();
    const token = stored.accessToken ?? this.currentToken;
    if (!token) {
      this.shouldBeConnected = false;
      this.setStatus('idle');
      return;
    }

    this.shouldBeConnected = true;
    this.currentToken = token;

    await this.deactivateClientQuietly();
    if (!this.shouldBeConnected) {
      return;
    }

    const client = this.ensureClient(token);
    client.connectHeaders = { Authorization: `Bearer ${token}` };
    this.scheduleProactiveTokenRefresh(token);
    this.setStatus('connecting');
    client.activate();
  }

  subscribeBoard(
    boardId: string,
    callback: (event: BoardMutationMessage) => void,
  ): () => void {
    return this.subscribeJson<BoardMutationMessage>(
      STOMP_DESTINATIONS.board(boardId),
      callback,
    );
  }

  subscribeBoardPresence(
    boardId: string,
    callback: (presence: BoardPresenceMessage) => void,
  ): () => void {
    return this.subscribeJson<BoardPresenceMessage>(
      STOMP_DESTINATIONS.boardPresence(boardId),
      callback,
    );
  }

  subscribeNotifications(
    callback: (notification: RealtimeNotificationMessage) => void,
  ): () => void {
    return this.subscribeJson<RealtimeNotificationMessage>(
      STOMP_DESTINATIONS.notifications,
      callback,
    );
  }

  subscribeChat(callback: (chunk: ChatStreamMessage) => void): () => void {
    return this.subscribeJson<ChatStreamMessage>(STOMP_DESTINATIONS.chat, callback);
  }

  sendChatMessage(payload: SendChatMessagePayload): boolean {
    if (!this.client?.connected) {
      return false;
    }

    const body: SendChatMessagePayload = {
      conversationId: payload.conversationId,
      workspaceId: payload.workspaceId,
      message: payload.message,
    };

    this.client.publish({
      destination: STOMP_DESTINATIONS.sendChat,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return true;
  }

  cancelChat(conversationId: string): boolean {
    if (!this.client?.connected) {
      return false;
    }

    const body: CancelChatPayload = { conversationId };
    this.client.publish({
      destination: STOMP_DESTINATIONS.cancelChat,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return true;
  }

  startLifecycleListeners(
    queryClient: QueryClient,
    options: StompLifecycleOptions = {},
  ): () => void {
    this.stopLifecycleListeners();

    let previousAppState: AppStateStatus =
      (AppState.currentState as AppStateStatus | null | undefined) ?? 'active';
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      const wasBackgrounded =
        previousAppState === 'background' || previousAppState === 'inactive';
      previousAppState = nextState;

      if (wasBackgrounded && nextState === 'active') {
        void this.handleResumeAndResync(queryClient, options.onResync);
      }
    });

    let wasOffline = false;
    const unsubscribeNetInfo =
      typeof NetInfo.addEventListener === 'function'
        ? NetInfo.addEventListener((state) => {
            const online =
              state.isConnected !== false && state.isInternetReachable !== false;

            if (!online) {
              this.isNetworkOnline = false;
              wasOffline = true;
              this.clearReconnectTimer();
              useSyncStore.getState().setSyncState('offline');
              return;
            }

            this.isNetworkOnline = true;
            if (wasOffline) {
              wasOffline = false;
              useSyncStore
                .getState()
                .setSyncState(this.status === 'error' ? 'error' : 'online');
              void this.handleResumeAndResync(queryClient, options.onResync);
            } else if (useSyncStore.getState().syncState === 'offline') {
              useSyncStore
                .getState()
                .setSyncState(this.status === 'error' ? 'error' : 'online');
            }
          })
        : null;

    const cleanup = () => {
      appStateSubscription.remove();
      unsubscribeNetInfo?.();
      if (this.cleanupLifecycle === cleanup) {
        this.cleanupLifecycle = null;
      }
    };

    this.cleanupLifecycle = cleanup;
    return cleanup;
  }

  stopLifecycleListeners(): void {
    this.cleanupLifecycle?.();
    this.cleanupLifecycle = null;
  }

  async disconnectAndClear(): Promise<void> {
    this.shouldBeConnected = false;
    this.isIntentionalDisconnect = true;
    this.clearReconnectTimer();
    this.clearTokenExpiryTimer();

    for (const entry of this.channels.values()) {
      if (entry.subscription) {
        try {
          entry.subscription.unsubscribe();
        } catch {
          // Ignore unsubscribe errors while tearing down connection.
        }
        entry.subscription = null;
      }
      entry.listeners.clear();
    }
    this.channels.clear();

    this.consecutiveFailures = 0;
    this.failureCountedForAttempt = false;
    this.currentToken = null;
    this.setStatus('idle');

    const activeClient = this.client;
    this.client = null;
    if (activeClient) {
      try {
        await activeClient.deactivate({ force: true });
      } catch {
        // Ignore deactivation errors during forced teardown.
      }
    }

    this.isIntentionalDisconnect = false;
  }

  async dispose(): Promise<void> {
    this.stopLifecycleListeners();
    this.unsubscribeTokenRefresh?.();
    this.unsubscribeTokenRefresh = null;
    await this.disconnectAndClear();
    this.statusListeners.clear();
  }

  private setStatus(nextStatus: RealtimeConnectionStatus): void {
    if (this.status === nextStatus) {
      return;
    }
    this.status = nextStatus;
    for (const listener of [...this.statusListeners]) {
      try {
        listener(nextStatus);
      } catch {
        // Isolate status listener failures.
      }
    }
  }

  private ensureClient(token: string): Client {
    if (this.client) {
      return this.client;
    }

    this.client = new Client({
      brokerURL: this.brokerURL,
      connectHeaders: {
        Authorization: `Bearer ${token}`,
      },
      forceBinaryWSFrames: true,
      appendMissingNULLonIncoming: true,
      heartbeatIncoming: STOMP_HEARTBEAT_MS,
      heartbeatOutgoing: STOMP_HEARTBEAT_MS,
      reconnectDelay: 0,
      debug: () => {},
      beforeConnect: async () => {
        await this.prepareConnectHeaders();
      },
      onConnect: () => {
        this.handleConnect();
      },
      onDisconnect: () => {
        this.handleDisconnect();
      },
      onStompError: (frame) => {
        this.handleStompError(frame);
      },
      onWebSocketError: () => {
        this.handleWebSocketError();
      },
      onWebSocketClose: () => {
        this.handleWebSocketClose();
      },
    });

    return this.client;
  }

  private async prepareConnectHeaders(): Promise<void> {
    const token = this.currentToken ?? (await tokenStorage.getTokens()).accessToken;
    if (!token || !this.client) {
      return;
    }
    this.currentToken = token;
    this.client.connectHeaders = {
      Authorization: `Bearer ${token}`,
    };
  }

  private handleConnect(): void {
    this.consecutiveFailures = 0;
    this.failureCountedForAttempt = false;
    this.isHandlingAuthRefresh = false;
    this.clearReconnectTimer();
    this.setStatus('connected');

    if (this.isNetworkOnline) {
      useSyncStore.getState().setSyncState('online');
    }
    useSyncStore.getState().setLastSyncedAt(new Date().toISOString());

    if (this.currentToken) {
      this.scheduleProactiveTokenRefresh(this.currentToken);
    }

    for (const entry of this.channels.values()) {
      entry.subscription = null;
      this.attachChannelSubscription(entry);
    }
  }

  private handleDisconnect(): void {
    for (const entry of this.channels.values()) {
      entry.subscription = null;
    }
    if (this.isIntentionalDisconnect || !this.shouldBeConnected) {
      this.setStatus('idle');
    }
  }

  private handleStompError(frame: IFrame): void {
    const authError = extractStompAuthErrorCode(frame);
    if (authError) {
      void this.handleBrokerAuthError();
      return;
    }
    this.recordFailureAndScheduleReconnect('stomp-error');
  }

  private handleWebSocketError(): void {
    // WebSocket close follows immediately in standard transports; avoid double counting.
  }

  private handleWebSocketClose(): void {
    for (const entry of this.channels.values()) {
      entry.subscription = null;
    }

    if (this.isIntentionalDisconnect || !this.shouldBeConnected) {
      return;
    }

    this.recordFailureAndScheduleReconnect('ws-close');
  }

  private async handleBrokerAuthError(): Promise<void> {
    if (this.isHandlingAuthRefresh || !this.shouldBeConnected) {
      return;
    }
    this.isHandlingAuthRefresh = true;
    try {
      // A transient refresh failure keeps the session, so just try the socket again later.
      const refreshedToken = await refreshAccessTokenSingleFlight().catch(() => null);
      if (!refreshedToken) {
        this.recordFailureAndScheduleReconnect('stomp-error');
      }
    } finally {
      this.isHandlingAuthRefresh = false;
    }
  }

  private recordFailureAndScheduleReconnect(source: 'stomp-error' | 'ws-close'): void {
    if (this.isIntentionalDisconnect || !this.shouldBeConnected) {
      return;
    }

    if (!this.isNetworkOnline) {
      this.clearReconnectTimer();
      this.failureCountedForAttempt = false;
      this.setStatus('reconnecting');
      useSyncStore.getState().setSyncState('offline');
      return;
    }

    if (source === 'ws-close' && this.failureCountedForAttempt) {
      this.failureCountedForAttempt = false;
    } else {
      this.consecutiveFailures += 1;
      if (source === 'stomp-error') {
        this.failureCountedForAttempt = true;
      }
    }

    if (this.consecutiveFailures >= this.reconnectErrorThreshold) {
      this.setStatus('error');
      useSyncStore.getState().setSyncState('error');
    } else {
      this.setStatus('reconnecting');
    }

    if (this.reconnectTimer !== null) {
      return;
    }

    const delayMs = computeReconnectDelayMs(this.consecutiveFailures, this.randomFn);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.attemptReconnect();
    }, delayMs);
  }

  private async attemptReconnect(): Promise<void> {
    if (!this.shouldBeConnected || !this.isNetworkOnline) {
      return;
    }

    const stored = await tokenStorage.getTokens();
    const token = stored.accessToken ?? this.currentToken;
    if (!token) {
      this.shouldBeConnected = false;
      this.setStatus('idle');
      return;
    }

    this.currentToken = token;
    this.failureCountedForAttempt = false;

    await this.deactivateClientQuietly();
    if (!this.shouldBeConnected || !this.isNetworkOnline) {
      return;
    }

    const client = this.ensureClient(token);
    client.connectHeaders = { Authorization: `Bearer ${token}` };
    this.scheduleProactiveTokenRefresh(token);
    client.activate();
  }

  private async handleTokenRefreshed(nextAccessToken: string): Promise<void> {
    this.currentToken = nextAccessToken;
    if (!this.shouldBeConnected) {
      return;
    }

    this.clearReconnectTimer();
    this.consecutiveFailures = 0;
    this.failureCountedForAttempt = false;

    await this.deactivateClientQuietly();
    if (!this.shouldBeConnected) {
      return;
    }

    const client = this.ensureClient(nextAccessToken);
    client.connectHeaders = { Authorization: `Bearer ${nextAccessToken}` };
    this.scheduleProactiveTokenRefresh(nextAccessToken);
    this.setStatus('reconnecting');
    client.activate();
  }

  private async handleResumeAndResync(
    queryClient: QueryClient,
    onResync?: () => void,
  ): Promise<void> {
    if (!this.isNetworkOnline) {
      return;
    }

    const stored = await tokenStorage.getTokens();
    const activeToken = stored.accessToken ?? this.currentToken;
    const hasSession = Boolean(this.shouldBeConnected || activeToken);
    if (!hasSession) {
      return;
    }

    const expMs = activeToken ? parseJwtExpiryMs(activeToken) : null;
    if (expMs !== null && expMs - Date.now() <= this.proactiveRefreshLeadMs) {
      const wasActive = this.shouldBeConnected;
      let refreshed: string | null = null;
      try {
        refreshed = await refreshAccessTokenSingleFlight();
        if (!refreshed) {
          return;
        }
      } catch {
        await this.reconnectNow();
      }
      if (refreshed && !wasActive) {
        await this.connect(refreshed);
      }
    } else {
      await this.reconnectNow();
    }

    onResync?.();
    await queryClient.invalidateQueries();
  }

  private scheduleProactiveTokenRefresh(token: string): void {
    this.clearTokenExpiryTimer();
    const expMs = parseJwtExpiryMs(token);
    if (expMs === null) {
      return;
    }

    const delayMs = Math.max(0, expMs - Date.now() - this.proactiveRefreshLeadMs);
    this.tokenExpiryTimer = setTimeout(() => {
      this.tokenExpiryTimer = null;
      if (!this.shouldBeConnected) {
        return;
      }
      refreshAccessTokenSingleFlight().catch(() => {});
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearTokenExpiryTimer(): void {
    if (this.tokenExpiryTimer !== null) {
      clearTimeout(this.tokenExpiryTimer);
      this.tokenExpiryTimer = null;
    }
  }

  private async deactivateClientQuietly(): Promise<void> {
    if (!this.client) {
      return;
    }
    const previousIntentional = this.isIntentionalDisconnect;
    this.isIntentionalDisconnect = true;
    try {
      await this.client.deactivate({ force: true });
    } catch {
      // Ignore deactivation failures during reconnect cycle.
    } finally {
      this.isIntentionalDisconnect = previousIntentional;
    }
  }

  private subscribeJson<T>(
    destination: string,
    callback: (payload: T) => void,
  ): () => void {
    return this.subscribeRaw(destination, (message) => {
      if (!message.body) {
        return;
      }
      try {
        const parsed = JSON.parse(message.body) as T;
        callback(parsed);
      } catch {
        // Ignore malformed JSON payloads without crashing subscribers.
      }
    });
  }

  private subscribeRaw(
    destination: string,
    listener: (message: IMessage) => void,
  ): () => void {
    let entry = this.channels.get(destination);
    if (!entry) {
      entry = {
        destination,
        listeners: new Set(),
        subscription: null,
      };
      this.channels.set(destination, entry);
    }

    entry.listeners.add(listener);

    if (entry.subscription === null && this.client?.connected) {
      this.attachChannelSubscription(entry);
    }

    let isSubscribed = true;
    return () => {
      if (!isSubscribed) {
        return;
      }
      isSubscribed = false;

      const currentEntry = this.channels.get(destination);
      if (!currentEntry) {
        return;
      }

      currentEntry.listeners.delete(listener);
      if (currentEntry.listeners.size === 0) {
        if (currentEntry.subscription) {
          try {
            currentEntry.subscription.unsubscribe();
          } catch {
            // Ignore unsubscribe errors when socket is closed.
          }
          currentEntry.subscription = null;
        }
        this.channels.delete(destination);
      }
    };
  }

  private attachChannelSubscription(entry: ChannelEntry): void {
    if (!this.client?.connected || entry.subscription !== null) {
      return;
    }

    entry.subscription = this.client.subscribe(entry.destination, (message) => {
      for (const listener of [...entry.listeners]) {
        try {
          listener(message);
        } catch {
          // Isolate listener exceptions so other subscribers still receive events.
        }
      }
    });
  }
}

export const stompClient = new DevFlowStompClient();
