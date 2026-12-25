import { apiClient } from '@/lib/api-client';
import type {
  AuditLogFilter,
  AuditLogPageResponse,
  ChatWebhookDestination,
  ChatWebhookTestResult,
  UpsertChatWebhookRequest,
} from '@/types/workspace-admin';

export const workspaceAdminKeys = {
  auditLog: (workspaceId: string, filter: AuditLogFilter) =>
    ['audit-logs', workspaceId, filter] as const,
  chatWebhooks: (workspaceId: string) => ['chat-webhooks', workspaceId] as const,
} as const;

function auditQuery(workspaceId: string, filter: AuditLogFilter, cutoff?: string): URLSearchParams {
  const query = new URLSearchParams();
  query.set('workspaceId', workspaceId);
  for (const key of ['source', 'actor', 'action', 'from', 'to'] as const) {
    const value = filter[key];
    if (value) {
      query.set(key, value);
    }
  }
  if (cutoff) {
    query.set('cutoff', cutoff);
  }
  return query;
}

export function listAuditLogs(
  workspaceId: string,
  filter: AuditLogFilter,
  pageParam: { page: number; cutoff?: string },
  signal?: AbortSignal,
): Promise<AuditLogPageResponse> {
  const query = auditQuery(workspaceId, filter, pageParam.cutoff);
  query.set('page', String(pageParam.page));
  return apiClient.get<AuditLogPageResponse>(`/api/v1/audit-logs?${query.toString()}`, signal);
}

/** The export endpoint rejects `page`, so it is never added here. */
export function auditExportPath(
  workspaceId: string,
  filter: AuditLogFilter,
  cutoff?: string,
): string {
  const query = auditQuery(workspaceId, filter, cutoff);
  query.set('format', 'csv');
  return `/api/v1/audit-logs/export?${query.toString()}`;
}

function webhooksPath(workspaceId: string, webhookId?: string): string {
  const base = `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/webhooks`;
  return webhookId ? `${base}/${encodeURIComponent(webhookId)}` : base;
}

/** The backend rejects unknown fields, and an absent `url` means "keep the stored one". */
function webhookBody(request: UpsertChatWebhookRequest): UpsertChatWebhookRequest {
  const url = request.url?.trim();
  return {
    label: request.label.trim(),
    platform: request.platform,
    ...(url ? { url } : {}),
    events: request.events,
    enabled: request.enabled,
  };
}

export function listChatWebhooks(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<ChatWebhookDestination[]> {
  return apiClient.get<ChatWebhookDestination[]>(webhooksPath(workspaceId), signal);
}

export function createChatWebhook(
  workspaceId: string,
  request: UpsertChatWebhookRequest,
): Promise<ChatWebhookDestination> {
  return apiClient.post<ChatWebhookDestination>(webhooksPath(workspaceId), webhookBody(request));
}

export function updateChatWebhook(
  workspaceId: string,
  webhookId: string,
  request: UpsertChatWebhookRequest,
): Promise<ChatWebhookDestination> {
  return apiClient.put<ChatWebhookDestination>(
    webhooksPath(workspaceId, webhookId),
    webhookBody(request),
  );
}

export function deleteChatWebhook(workspaceId: string, webhookId: string): Promise<void> {
  return apiClient.delete<void>(webhooksPath(workspaceId, webhookId));
}

export function testChatWebhook(
  workspaceId: string,
  webhookId: string,
): Promise<ChatWebhookTestResult> {
  return apiClient.post<ChatWebhookTestResult>(`${webhooksPath(workspaceId, webhookId)}/test`);
}

export const workspaceAdminApi = {
  listAuditLogs,
  listChatWebhooks,
  createChatWebhook,
  updateChatWebhook,
  deleteChatWebhook,
  testChatWebhook,
};
