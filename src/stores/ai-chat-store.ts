import * as Crypto from 'expo-crypto';
import { create } from 'zustand';

import { useAuthStore } from '@/stores/auth-store';
import type {
  AiChatWorkspaceSession,
  ChatMessage,
  ProposalTaskState,
  ProposedTaskDto,
} from '@/types/ai-chat';

function generateId(prefix: string): string {
  try {
    if (typeof Crypto.randomUUID === 'function') {
      return Crypto.randomUUID();
    }
  } catch {
    // Fallback below if randomUUID throws in an unsupported test environment.
  }
  const time = Date.now().toString(16);
  const rand = Math.random().toString(16).slice(2, 10);
  return `${prefix}-${time}-${rand}`;
}

export function createConversationUuid(): string {
  try {
    if (typeof Crypto.randomUUID === 'function') {
      return Crypto.randomUUID();
    }
  } catch {
    // Deterministic UUID v4 fallback format for environments without crypto.randomUUID.
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function assembleChunksBySeq(chunksBySeq: Record<number, string>): string {
  const keys = Object.keys(chunksBySeq)
    .map((raw) => Number.parseInt(raw, 10))
    .filter((num) => Number.isFinite(num) && num >= 0)
    .sort((a, b) => a - b);
  let output = '';
  for (const seq of keys) {
    output += chunksBySeq[seq] ?? '';
  }
  return output;
}

function createEmptySession(): AiChatWorkspaceSession {
  return {
    conversationId: createConversationUuid(),
    messages: [],
    targetBoardId: null,
    targetColumnId: null,
    draftMessage: '',
    activeStreamingMessageId: null,
    isStreaming: false,
    rateLimitUntilMs: null,
    activeErrorCode: null,
    activeErrorMessage: null,
    lastFailedPrompt: null,
  };
}

function toProposalStates(messageId: string, proposals: readonly ProposedTaskDto[]): ProposalTaskState[] {
  return proposals.map((item, idx) => ({
    id: `${messageId}-proposal-${idx}`,
    title: item.title,
    description: item.description,
    checklist: Array.isArray(item.checklist) ? [...item.checklist] : [],
    priority: 'MEDIUM',
    storyPoints: null,
    status: 'idle',
    createdTaskId: null,
    createdTaskKey: null,
    errorMessage: null,
    failedChecklist: [],
    checklistRetrying: false,
  }));
}

export interface AiChatStoreState {
  /** Ephemeral in-memory sessions keyed by `workspaceId` (no server history API). */
  sessionsByWorkspace: Record<string, AiChatWorkspaceSession>;

  getOrCreateSession: (workspaceId: string) => AiChatWorkspaceSession;
  setTargetContext: (
    workspaceId: string,
    targetBoardId: string | null,
    targetColumnId: string | null,
  ) => void;
  setDraftMessage: (workspaceId: string, draft: string) => void;
  startNewConversation: (workspaceId: string) => string;

  beginTurn: (
    workspaceId: string,
    userText: string,
    source?: 'stomp' | 'rest_fallback',
  ) => { conversationId: string; userMessageId: string; assistantMessageId: string };

  applyStreamChunk: (
    workspaceId: string,
    conversationId: string,
    seq: number,
    content: string,
  ) => void;

  applyStreamProposal: (
    workspaceId: string,
    conversationId: string,
    seq: number,
    intro: string,
    proposals: readonly ProposedTaskDto[],
  ) => void;

  completeStream: (
    workspaceId: string,
    conversationId: string,
    seq: number,
  ) => void;

  applyRestFallbackAnswer: (
    workspaceId: string,
    conversationId: string,
    answer: string,
  ) => void;

  failStream: (
    workspaceId: string,
    conversationId: string,
    code: string,
    message: string,
    restoreDraft?: string | null,
  ) => void;

  markStreamDisconnected: (workspaceId: string, message: string) => void;
  markStreamCancelledLocal: (workspaceId: string) => void;
  clearError: (workspaceId: string) => void;

  setRateLimitCountdown: (workspaceId: string, seconds: number) => void;
  clearRateLimitIfExpired: (workspaceId: string, nowMs?: number) => void;

  setProposalStatus: (
    workspaceId: string,
    messageId: string,
    proposalId: string,
    patch: Partial<
      Pick<
        ProposalTaskState,
        | 'status'
        | 'createdTaskId'
        | 'createdTaskKey'
        | 'errorMessage'
        | 'failedChecklist'
        | 'checklistRetrying'
      >
    >,
  ) => void;

  resetAll: () => void;
}

function updateSession(
  sessions: Record<string, AiChatWorkspaceSession>,
  workspaceId: string,
  updater: (session: AiChatWorkspaceSession) => AiChatWorkspaceSession,
): Record<string, AiChatWorkspaceSession> {
  const existing = sessions[workspaceId] ?? createEmptySession();
  return {
    ...sessions,
    [workspaceId]: updater(existing),
  };
}

function findAssistantMessageIndex(
  session: AiChatWorkspaceSession,
  conversationId: string,
): number {
  if (session.conversationId !== conversationId) {
    return -1;
  }
  if (session.activeStreamingMessageId) {
    const activeIdx = session.messages.findIndex(
      (msg) => msg.id === session.activeStreamingMessageId,
    );
    if (activeIdx >= 0) {
      return activeIdx;
    }
  }
  for (let i = session.messages.length - 1; i >= 0; i -= 1) {
    if (
      session.messages[i].role === 'assistant' &&
      session.messages[i].conversationId === conversationId
    ) {
      return i;
    }
  }
  return -1;
}

export const useAiChatStore = create<AiChatStoreState>((set, get) => ({
  sessionsByWorkspace: {},

  getOrCreateSession: (workspaceId) => {
    const existing = get().sessionsByWorkspace[workspaceId];
    if (existing) {
      return existing;
    }
    const created = createEmptySession();
    set((state) => ({
      sessionsByWorkspace: {
        ...state.sessionsByWorkspace,
        [workspaceId]: created,
      },
    }));
    return created;
  },

  setTargetContext: (workspaceId, targetBoardId, targetColumnId) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => ({
          ...session,
          targetBoardId,
          targetColumnId,
        }),
      ),
    })),

  setDraftMessage: (workspaceId, draft) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => ({
          ...session,
          draftMessage: draft,
        }),
      ),
    })),

  startNewConversation: (workspaceId) => {
    const nextConversationId = createConversationUuid();
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => ({
          ...createEmptySession(),
          conversationId: nextConversationId,
          targetBoardId: session.targetBoardId,
          targetColumnId: session.targetColumnId,
          rateLimitUntilMs: session.rateLimitUntilMs,
        }),
      ),
    }));
    return nextConversationId;
  },

  beginTurn: (workspaceId, userText, source = 'stomp') => {
    const existing = get().sessionsByWorkspace[workspaceId] ?? createEmptySession();
    const conversationId = existing.conversationId;
    const nowIso = new Date().toISOString();
    const userMessageId = generateId('msg-u');
    const assistantMessageId = generateId('msg-a');

    const userMessage: ChatMessage = {
      id: userMessageId,
      conversationId,
      role: 'user',
      content: userText,
      status: 'complete',
      createdAt: nowIso,
      chunksBySeq: {},
      proposals: [],
      errorCode: null,
      errorMessage: null,
      source,
      sourcePrompt: null,
    };

    const assistantMessage: ChatMessage = {
      id: assistantMessageId,
      conversationId,
      role: 'assistant',
      content: '',
      status: 'streaming',
      createdAt: nowIso,
      chunksBySeq: {},
      proposals: [],
      errorCode: null,
      errorMessage: null,
      source,
      sourcePrompt: userText,
    };

    set((state) => ({
      sessionsByWorkspace: {
        ...state.sessionsByWorkspace,
        [workspaceId]: {
          ...existing,
          conversationId,
          messages: [...existing.messages, userMessage, assistantMessage],
          draftMessage: '',
          activeStreamingMessageId: assistantMessageId,
          isStreaming: true,
          activeErrorCode: null,
          activeErrorMessage: null,
          lastFailedPrompt: null,
        },
      },
    }));

    return { conversationId, userMessageId, assistantMessageId };
  },

  applyStreamChunk: (workspaceId, conversationId, seq, content) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => {
          const idx = findAssistantMessageIndex(session, conversationId);
          if (idx < 0 || seq < 0) {
            return session;
          }
          const target = session.messages[idx];
          if (Object.prototype.hasOwnProperty.call(target.chunksBySeq, seq)) {
            return session;
          }
          const nextChunks = {
            ...target.chunksBySeq,
            [seq]: content,
          };
          const nextMessages = [...session.messages];
          nextMessages[idx] = {
            ...target,
            chunksBySeq: nextChunks,
            content: assembleChunksBySeq(nextChunks),
            status: target.status === 'complete' ? 'complete' : 'streaming',
          };
          return {
            ...session,
            messages: nextMessages,
            isStreaming: true,
          };
        },
      ),
    })),

  applyStreamProposal: (workspaceId, conversationId, seq, intro, proposals) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => {
          const idx = findAssistantMessageIndex(session, conversationId);
          if (idx < 0) {
            return session;
          }
          const target = session.messages[idx];
          const nextChunks =
            seq >= 0 && intro.length > 0 && !Object.prototype.hasOwnProperty.call(target.chunksBySeq, seq)
              ? { ...target.chunksBySeq, [seq]: intro }
              : target.chunksBySeq;
          const assembled = assembleChunksBySeq(nextChunks);
          const nextMessages = [...session.messages];
          nextMessages[idx] = {
            ...target,
            chunksBySeq: nextChunks,
            content: assembled.length > 0 ? assembled : intro,
            proposals:
              proposals.length > 0
                ? toProposalStates(target.id, proposals)
                : target.proposals,
          };
          return {
            ...session,
            messages: nextMessages,
          };
        },
      ),
    })),

  completeStream: (workspaceId, conversationId, seq) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => {
          if (session.conversationId !== conversationId) {
            return session;
          }
          const idx = findAssistantMessageIndex(session, conversationId);
          if (idx < 0) {
            return {
              ...session,
              activeStreamingMessageId: null,
              isStreaming: false,
            };
          }
          const target = session.messages[idx];
          const nextStatus = seq === -1 ? 'cancelled' : 'complete';
          const nextMessages = [...session.messages];
          nextMessages[idx] = {
            ...target,
            status: target.status === 'error' ? 'error' : nextStatus,
          };
          return {
            ...session,
            messages: nextMessages,
            activeStreamingMessageId: null,
            isStreaming: false,
          };
        },
      ),
    })),

  applyRestFallbackAnswer: (workspaceId, conversationId, answer) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => {
          const idx = findAssistantMessageIndex(session, conversationId);
          if (idx < 0) {
            return session;
          }
          const target = session.messages[idx];
          const nextMessages = [...session.messages];
          nextMessages[idx] = {
            ...target,
            content: answer,
            status: 'complete',
            source: 'rest_fallback',
            errorCode: null,
            errorMessage: null,
          };
          return {
            ...session,
            messages: nextMessages,
            activeStreamingMessageId: null,
            isStreaming: false,
            activeErrorCode: null,
            activeErrorMessage: null,
          };
        },
      ),
    })),

  failStream: (workspaceId, conversationId, code, message, restoreDraft) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => {
          if (session.conversationId !== conversationId) {
            return session;
          }
          const idx = findAssistantMessageIndex(session, conversationId);
          const nextMessages = [...session.messages];
          let failedPrompt = restoreDraft ?? null;
          if (idx >= 0) {
            const target = session.messages[idx];
            failedPrompt = failedPrompt ?? target.sourcePrompt;
            nextMessages[idx] = {
              ...target,
              status: 'error',
              errorCode: code,
              errorMessage: message,
            };
          }
          return {
            ...session,
            messages: nextMessages,
            draftMessage:
              session.draftMessage.trim().length === 0 && failedPrompt
                ? failedPrompt
                : session.draftMessage,
            activeStreamingMessageId: null,
            isStreaming: false,
            activeErrorCode: code,
            activeErrorMessage: message,
            lastFailedPrompt: failedPrompt,
          };
        },
      ),
    })),

  markStreamDisconnected: (workspaceId, message) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => {
          if (!session.isStreaming && !session.activeStreamingMessageId) {
            return session;
          }
          const idx = findAssistantMessageIndex(session, session.conversationId);
          const nextMessages = [...session.messages];
          let failedPrompt: string | null = session.lastFailedPrompt;
          if (idx >= 0) {
            const target = session.messages[idx];
            failedPrompt = target.sourcePrompt ?? failedPrompt;
            nextMessages[idx] = {
              ...target,
              status: 'disconnected',
              errorCode: 'STOMP_DISCONNECTED',
              errorMessage: message,
            };
          }
          return {
            ...session,
            messages: nextMessages,
            draftMessage:
              session.draftMessage.trim().length === 0 && failedPrompt
                ? failedPrompt
                : session.draftMessage,
            activeStreamingMessageId: null,
            isStreaming: false,
            activeErrorCode: 'STOMP_DISCONNECTED',
            activeErrorMessage: message,
            lastFailedPrompt: failedPrompt,
          };
        },
      ),
    })),

  markStreamCancelledLocal: (workspaceId) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => {
          const idx = findAssistantMessageIndex(session, session.conversationId);
          const nextMessages = [...session.messages];
          if (idx >= 0) {
            nextMessages[idx] = {
              ...nextMessages[idx],
              status: 'cancelled',
            };
          }
          return {
            ...session,
            messages: nextMessages,
            activeStreamingMessageId: null,
            isStreaming: false,
          };
        },
      ),
    })),

  clearError: (workspaceId) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => ({
          ...session,
          activeErrorCode: null,
          activeErrorMessage: null,
        }),
      ),
    })),

  setRateLimitCountdown: (workspaceId, seconds) => {
    const safeSeconds = Math.max(1, Math.ceil(seconds));
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => ({
          ...session,
          rateLimitUntilMs: Date.now() + safeSeconds * 1_000,
        }),
      ),
    }));
  },

  clearRateLimitIfExpired: (workspaceId, nowMs = Date.now()) =>
    set((state) => {
      const existing = state.sessionsByWorkspace[workspaceId];
      if (!existing || existing.rateLimitUntilMs === null || existing.rateLimitUntilMs > nowMs) {
        return state;
      }
      return {
        sessionsByWorkspace: {
          ...state.sessionsByWorkspace,
          [workspaceId]: {
            ...existing,
            rateLimitUntilMs: null,
          },
        },
      };
    }),

  setProposalStatus: (workspaceId, messageId, proposalId, patch) =>
    set((state) => ({
      sessionsByWorkspace: updateSession(
        state.sessionsByWorkspace,
        workspaceId,
        (session) => {
          const nextMessages = session.messages.map((msg) => {
            if (msg.id !== messageId) {
              return msg;
            }
            return {
              ...msg,
              proposals: msg.proposals.map((prop) =>
                prop.id === proposalId ? { ...prop, ...patch } : prop,
              ),
            };
          });
          return {
            ...session,
            messages: nextMessages,
          };
        },
      ),
    })),

  resetAll: () => set({ sessionsByWorkspace: {} }),
}));

/** Explicit reset helper for `auth-store.ts` `resetPerUserState()`. */
export function resetAiChatStore(): void {
  useAiChatStore.getState().resetAll();
}

// Defensive wipe whenever authenticated user changes or signs out.
useAuthStore.subscribe((state, prevState) => {
  const prevUserId = prevState.user?.id ?? null;
  const nextUserId = state.user?.id ?? null;
  if (prevUserId !== nextUserId) {
    useAiChatStore.getState().resetAll();
  }
});
