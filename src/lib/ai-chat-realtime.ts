import {
  extractChatErrorCode,
  extractChatRetryAfterSeconds,
  isAiRateLimitCode,
  parseProposalList,
} from '@/lib/ai-chat-api';
import { stompClient } from '@/lib/stomp-client';
import { AI_CHAT_LIMITS } from '@/types/ai-chat';
import type {
  ChatStreamMessage,
  RealtimeConnectionStatus,
} from '@/types/realtime';

export interface AiChatStreamHandlers {
  onChunk: (frame: { conversationId: string; seq: number; content: string }) => void;
  onProposal: (frame: {
    conversationId: string;
    seq: number;
    intro: string;
    proposals: ReturnType<typeof parseProposalList>;
  }) => void;
  onEnd: (frame: { conversationId: string; seq: number }) => void;
  onError: (frame: {
    conversationId: string;
    code: string;
    message: string;
    retryAfterSeconds?: number;
  }) => void;
}

/**
 * Pure frame router for `/user/queue/chat` frames matching `ChatMessageResponse`.
 * Handles `CHUNK`, `TASK_PROPOSAL`, `END` (including cancel ack `seq === -1`), and `ERROR`.
 */
export function routeChatStreamFrame(
  frame: ChatStreamMessage,
  expectedConversationId: string | null,
  handlers: AiChatStreamHandlers,
): boolean {
  if (!frame || typeof frame !== 'object') {
    return false;
  }
  if (typeof frame.conversationId !== 'string' || frame.conversationId.length === 0) {
    return false;
  }
  if (expectedConversationId && frame.conversationId !== expectedConversationId) {
    return false;
  }

  const content = typeof frame.content === 'string' ? frame.content : '';
  const seq = typeof frame.seq === 'number' && Number.isFinite(frame.seq) ? frame.seq : 0;

  switch (frame.type) {
    case 'CHUNK':
      handlers.onChunk({
        conversationId: frame.conversationId,
        seq,
        content,
      });
      return true;
    case 'TASK_PROPOSAL':
      handlers.onProposal({
        conversationId: frame.conversationId,
        seq,
        intro: content,
        proposals: parseProposalList(frame.metadata),
      });
      return true;
    case 'END':
      handlers.onEnd({
        conversationId: frame.conversationId,
        seq,
      });
      return true;
    case 'ERROR': {
      const code = extractChatErrorCode(frame);
      const retryAfterSeconds =
        extractChatRetryAfterSeconds(frame) ??
        (isAiRateLimitCode(code) ? AI_CHAT_LIMITS.RATE_LIMIT_FALLBACK_SECONDS : undefined);
      handlers.onError({
        conversationId: frame.conversationId,
        code,
        message: content,
        retryAfterSeconds,
      });
      return true;
    }
    default:
      return false;
  }
}

/**
 * Subscribes strictly to the caller's private `/user/queue/chat` queue via `stompClient`.
 */
export function subscribeAiChatStream(
  getExpectedConversationId: () => string | null,
  handlers: AiChatStreamHandlers,
): () => void {
  return stompClient.subscribeChat((frame) => {
    routeChatStreamFrame(frame, getExpectedConversationId(), handlers);
  });
}

export function subscribeAiChatConnectionStatus(
  listener: (status: RealtimeConnectionStatus) => void,
): () => void {
  return stompClient.subscribeStatus(listener);
}

export function isAiChatStompConnected(): boolean {
  return stompClient.isConnected();
}

export function getAiChatStompStatus(): RealtimeConnectionStatus {
  return stompClient.getStatus();
}

/**
 * Publishes `ChatMessageRequest` to `/app/chat` over the authenticated STOMP session.
 * Returns `false` if the socket is disconnected so the caller can fall back to REST.
 */
export function sendAiChatMessage(params: {
  conversationId: string;
  workspaceId: string;
  message: string;
}): boolean {
  return stompClient.sendChatMessage({
    conversationId: params.conversationId,
    workspaceId: params.workspaceId,
    projectId: params.workspaceId,
    message: params.message,
  });
}

/**
 * Publishes `CancelChatRequest` to `/app/chat/cancel`.
 */
export function cancelAiChatStream(conversationId: string): boolean {
  return stompClient.cancelChat(conversationId);
}
