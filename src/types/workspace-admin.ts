/** Contracts for the workspace audit log and outbound chat webhooks (ADMIN/OWNER only). */

export type AuditEventSource = 'AUTH' | 'BOARD';
export type AuditActorKind = 'USER' | 'DELETED_USER' | 'SYSTEM_GIT';

export const AUDIT_AUTH_ACTIONS = [
  'WORKSPACE_SETTINGS_UPDATED',
  'WORKSPACE_MEMBER_ROLE_CHANGED',
  'WORKSPACE_MEMBER_REMOVED',
  'WORKSPACE_OWNERSHIP_TRANSFERRED',
  'WORKSPACE_INVITATION_CREATED',
  'WORKSPACE_INVITATION_REVOKED',
  'WORKSPACE_INVITATION_ACCEPTED',
] as const;

export const AUDIT_BOARD_ACTIONS = [
  'BOARD_CREATED',
  'BOARD_UPDATED',
  'BOARD_ARCHIVED',
  'BOARD_RESTORED',
  'BOARD_DELETED',
  'COLUMN_CREATED',
  'COLUMN_UPDATED',
  'COLUMN_DELETED',
  'COLUMN_REORDERED',
  'TASK_CREATED',
  'TASK_UPDATED',
  'TASK_ARCHIVED',
  'TASK_RESTORED',
  'TASK_DELETED',
  'TASK_REORDERED',
  'TASK_MOVED',
  'TASK_LINK_CREATED',
  'TASK_LINK_DELETED',
  'TASK_COMMENT_EDITED',
  'TASK_COMMENT_DELETED',
] as const;

export type AuditAction =
  | (typeof AUDIT_AUTH_ACTIONS)[number]
  | (typeof AUDIT_BOARD_ACTIONS)[number];

export function auditActionsForSource(source?: AuditEventSource): readonly AuditAction[] {
  if (source === 'AUTH') {
    return AUDIT_AUTH_ACTIONS;
  }
  if (source === 'BOARD') {
    return AUDIT_BOARD_ACTIONS;
  }
  return [...AUDIT_AUTH_ACTIONS, ...AUDIT_BOARD_ACTIONS];
}

export interface AuditLogItem {
  id: string;
  source: AuditEventSource;
  /** Kept open: a newer server may emit actions this build does not know. */
  action: string;
  resourceType: string;
  resourceId: string | null;
  actorKind: AuditActorKind;
  actorId: string | null;
  changedFields: string[];
  occurredAt: string;
}

export interface AuditLogPageResponse {
  items: AuditLogItem[];
  page: number;
  size: number;
  hasNext: boolean;
  /** The server stops at page 199; older entries need a narrower filter. */
  pageLimitReached: boolean;
  /** Upper time bound of this listing; send it back so later pages do not shift. */
  cutoff: string;
}

export interface AuditLogFilter {
  source?: AuditEventSource;
  actor?: string;
  action?: AuditAction;
  /** ISO-8601 UTC instants. */
  from?: string;
  to?: string;
}

export const CHAT_WEBHOOK_PLATFORMS = ['SLACK', 'DISCORD', 'TEAMS'] as const;
export type ChatWebhookPlatform = (typeof CHAT_WEBHOOK_PLATFORMS)[number];

export const CHAT_WEBHOOK_EVENTS = [
  'CI_FAILURE',
  'PR_OPENED',
  'PR_MERGED',
  'DEADLINE_RISK',
] as const;
export type ChatWebhookEvent = (typeof CHAT_WEBHOOK_EVENTS)[number];

export const CHAT_WEBHOOK_LIMITS = {
  MAX_DESTINATIONS: 10,
  MAX_LABEL_LENGTH: 80,
} as const;

export interface ChatWebhookDestination {
  id: string;
  label: string;
  platform: ChatWebhookPlatform;
  /** The server never returns the full URL. */
  maskedUrl: string;
  enabled: boolean;
  events: ChatWebhookEvent[];
  circuitBreakerState: string;
}

export interface UpsertChatWebhookRequest {
  label: string;
  platform: ChatWebhookPlatform;
  /** Secret. Required on create; omit on update to keep the stored one. */
  url?: string;
  events: ChatWebhookEvent[];
  enabled: boolean;
}

export interface ChatWebhookTestResult {
  success: boolean;
  outcome: string;
  /** 0 when no HTTP response was received. */
  httpStatus: number;
  circuitBreakerState: string;
}
