import type { TaskPriority } from '@/types/board';
import type { ChatMessageType, ChatStreamMessage } from '@/types/realtime';

export type { ChatMessageType, ChatStreamMessage };

export const AI_CHAT_LIMITS = {
  MAX_MESSAGE_LENGTH: 2_000,
  MAX_BREAKDOWN_DESCRIPTION_LENGTH: 4_000,
  MAX_PROJECT_QUERY_LENGTH: 1_000,
  MAX_PROPOSED_TITLE_LENGTH: 100,
  MAX_PROPOSED_DESCRIPTION_LENGTH: 500,
  MAX_CHECKLIST_ITEMS: 6,
  MAX_CHECKLIST_ITEM_LENGTH: 120,
  RATE_LIMIT_FALLBACK_SECONDS: 90,
  MAX_CONCURRENT_GLOBAL_STREAMS: 32,
  MAX_CONCURRENT_USER_STREAMS: 2,
  RATE_LIMIT_REQUESTS_PER_WINDOW: 10,
  RATE_LIMIT_WINDOW_MINUTES: 10,
} as const;

export type KnownAiChatErrorCode =
  | 'AI_CHAT_BUSY'
  | 'AI_CHAT_STREAMS_LIMIT'
  | 'RATE_LIMITED'
  | 'AI_RATE_LIMITED'
  | 'WORKSPACE_REQUIRED'
  | 'WORKSPACE_ACCESS_DENIED'
  | 'AI_MESSAGE_REQUIRED'
  | 'AI_MESSAGE_TOO_LONG'
  | 'AI_PROVIDER_UNAVAILABLE'
  | 'AI_PROMPT_EMPTY'
  | 'AI_PROMPT_TOO_LARGE'
  | 'AI_PROMPT_REJECTED'
  | 'AI_CHAT_FAILED'
  | 'STOMP_DISCONNECTED';

/** Mirror of `io.devflow.ai.api.TaskBreakdownProposal.ProposedTask`. */
export interface ProposedTaskDto {
  title: string;
  description: string;
  checklist: string[];
}

/** Mirror of `io.devflow.ai.api.TaskBreakdownRequest`. */
export interface TaskBreakdownRequestDto {
  workspaceId: string;
  description: string;
}

/** Mirror of `io.devflow.ai.api.TaskBreakdownProposal`. */
export interface TaskBreakdownProposalDto {
  subtasks: ProposedTaskDto[];
}

/** Mirror of `io.devflow.ai.api.ProjectQueryRequest`. */
export interface ProjectQueryRequestDto {
  projectId: string;
  question: string;
}

/** Mirror of `io.devflow.ai.api.ProjectQueryAnswer`. */
export interface ProjectQueryAnswerDto {
  answer: string;
  totalTasks: number;
  tasksListed: number;
}

export type ProposalCreationStatus = 'idle' | 'creating' | 'created' | 'error';

export interface ProposalTaskState {
  id: string;
  title: string;
  description: string;
  checklist: string[];
  priority: TaskPriority;
  storyPoints: number | null;
  status: ProposalCreationStatus;
  createdTaskId: string | null;
  createdTaskKey: string | null;
  errorMessage: string | null;
  /** Checklist titles still missing on the created task. */
  failedChecklist: string[];
  checklistRetrying: boolean;
}

export type ChatMessageRole = 'user' | 'assistant';

export type ChatMessageStatus =
  | 'streaming'
  | 'complete'
  | 'cancelled'
  | 'error'
  | 'disconnected';

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: ChatMessageRole;
  content: string;
  status: ChatMessageStatus;
  createdAt: string;
  chunksBySeq: Record<number, string>;
  proposals: ProposalTaskState[];
  errorCode: string | null;
  errorMessage: string | null;
  source: 'stomp' | 'rest_fallback';
  sourcePrompt: string | null;
}

export interface AiChatWorkspaceSession {
  conversationId: string;
  messages: ChatMessage[];
  targetBoardId: string | null;
  targetColumnId: string | null;
  draftMessage: string;
  activeStreamingMessageId: string | null;
  isStreaming: boolean;
  rateLimitUntilMs: number | null;
  activeErrorCode: string | null;
  activeErrorMessage: string | null;
  lastFailedPrompt: string | null;
}

export interface AiStreamUiError {
  code: string;
  message: string;
  retryAfterSeconds?: number;
}
