export type SyncState = 'online' | 'offline' | 'error';

export type RealtimeConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export type StompAuthErrorCode =
  | 'AUTH_REQUIRED'
  | 'AUTH_INVALID'
  | 'AUTH_EXPIRED'
  | 'AUTH_REVOKED';

export const STOMP_DESTINATIONS = {
  board: (boardId: string) => `/topic/boards/${boardId}` as const,
  boardPresence: (boardId: string) => `/topic/boards/${boardId}/presence` as const,
  notifications: '/user/queue/notifications',
  chat: '/user/queue/chat',
  sendChat: '/app/chat',
  cancelChat: '/app/chat/cancel',
} as const;

export type BoardMutationType =
  | 'CARD_CREATED'
  | 'CARD_UPDATED'
  | 'CARD_DELETED'
  | 'CARD_ARCHIVED'
  | 'CARD_RESTORED'
  | 'CARD_MOVED'
  | 'CARD_REORDERED'
  | 'COLUMN_CREATED'
  | 'COLUMN_UPDATED'
  | 'COLUMN_DELETED'
  | 'COLUMN_REORDERED'
  | 'BOARD_UPDATED'
  | 'BOARD_DELETED'
  | 'LABEL_CATALOG_CHANGED'
  | 'CARD_LABELS_CHANGED'
  | 'CARD_LINKS_CHANGED'
  | 'CARD_CHECKLIST_CHANGED'
  | 'CARD_ATTACHMENTS_CHANGED'
  | 'BOARD_BULK_MUTATED'
  | 'SPRINT_UPDATED'
  | 'BACKLOG_UPDATED';

export type BoardRefreshTarget =
  | 'BOARD'
  | 'COLUMNS'
  | 'TASK_LISTS'
  | 'TASK_DETAIL'
  | 'LABEL_CATALOG'
  | 'ARCHIVE_DRAWER'
  | 'SPRINTS'
  | 'BACKLOG';

export interface BoardMutationData {
  taskId: string | null;
  columnId: string | null;
  sourceColumnId: string | null;
  destinationColumnId: string | null;
  fromPosition: number | null;
  toPosition: number | null;
  affectedColumnIds: string[];
  changedFields: string[];
  refresh: BoardRefreshTarget[];
}

export interface BoardMutationMessage {
  schemaVersion: number;
  eventId: string;
  type: BoardMutationType;
  boardId: string;
  occurredAt: string;
  correlationId: string;
  actorId: string | null;
  data: BoardMutationData;
}

export interface BoardPresenceMessage {
  boardId: string;
  activeUserIds: string[];
  memberCount: number;
  updatedAt: string;
}

export interface RealtimeNotificationMessage {
  id: string;
  eventId: string;
  workspaceId: string | null;
  type: string;
  title: string;
  content: string;
  referenceId: string | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}

export type ChatMessageType = 'CHUNK' | 'TASK_PROPOSAL' | 'END' | 'ERROR';

export interface ChatStreamMessage {
  conversationId: string;
  seq: number;
  type: ChatMessageType;
  content: string;
  metadata: Record<string, unknown> | null;
}

export interface SendChatMessagePayload {
  conversationId: string;
  workspaceId: string;
  projectId?: string;
  message: string;
}

export interface CancelChatPayload {
  conversationId: string;
}
