import { apiClient } from '@/lib/api-client';
import type {
  CiFailureClusterPage,
  DigestPreviewResponse,
  GitCiRepositoriesResponse,
  GitCiTaskSummariesResponse,
  MuteScope,
  MyTasksPage,
  NotificationCategory,
  NotificationDeviceResponse,
  NotificationMuteResponse,
  NotificationMuteStatusResponse,
  NotificationPage,
  NotificationPreferences,
  NotificationResponse,
  PullRequestChecksResponse,
  PullRequestPageResponse,
  ReadAllResponse,
  RegisterDeviceRequest,
  SetMuteRequest,
  TaskColumnStatus,
  TaskPriority,
  UnreadCountResponse,
  UpdateNotificationPreferencesRequest,
} from '@/types/notifications';

const MAX_NOTIFICATION_PAGE = 10_000;
const MAX_NOTIFICATION_PAGE_SIZE = 100;
const MAX_MY_TASKS_PAGE_SIZE = 50;
const MAX_CLUSTER_PAGE_SIZE = 50;
const MAX_TASK_SUMMARIES_BATCH = 50;
const MAX_DEVICE_NAME_LENGTH = 120;

const REQUIRED_NOTIFICATION_CATEGORIES: readonly NotificationCategory[] = [
  'ASSIGNMENT',
  'COMMENT',
  'MENTION',
  'CI_FAILURE',
  'DEADLINE_RISK',
];

export interface GetNotificationsParams {
  page?: number;
  size?: number;
}

export interface GetMuteStatusParams {
  workspaceId: string;
  scope: MuteScope;
  targetId: string;
}

export interface GetMyTasksParams {
  workspaceId?: string | null;
  priority?: TaskPriority;
  status?: TaskColumnStatus;
  dueFrom?: string;
  dueTo?: string;
  sort?: 'dueDate' | 'priority' | 'status';
  direction?: 'asc' | 'desc';
  page?: number;
  size?: number;
}

export interface GetCiFailureClustersParams {
  workspaceId: string;
  repositoryId: string;
  page?: number;
  size?: number;
}

function clampInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function buildQueryString(
  entries: readonly (readonly [string, string | number | null | undefined])[],
): string {
  const parts: string[] = [];
  for (const [key, value] of entries) {
    if (value === undefined || value === null) {
      continue;
    }
    const serialized = String(value);
    if (serialized.length === 0) {
      continue;
    }
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(serialized)}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

function assertWorkspaceMuteTarget(workspaceId: string, scope: MuteScope, targetId: string): void {
  if (scope === 'WORKSPACE' && targetId !== workspaceId) {
    throw new Error('WORKSPACE mute requires targetId to match workspaceId.');
  }
}

/**
 * Constructs a strictly allowlisted PUT /api/v1/notifications/preferences body.
 * Backend rejects unknown keys via `@JsonAnySetter` and requires exactly 5 categories.
 */
function buildUpdatePreferencesPayload(
  req: UpdateNotificationPreferencesRequest,
): UpdateNotificationPreferencesRequest {
  const channels = {} as UpdateNotificationPreferencesRequest['channels'];

  for (const category of REQUIRED_NOTIFICATION_CATEGORIES) {
    const channel = req.channels?.[category];
    if (!channel) {
      throw new Error(`Missing required notification preference category: ${category}`);
    }
    channels[category] = {
      inApp: Boolean(channel.inApp),
      email: channel.email,
    };
  }

  const payload: UpdateNotificationPreferencesRequest = {
    version: req.version,
    zoneId: req.zoneId,
    digestTime: req.digestTime,
    channels,
  };

  if (req.pushEnabled !== undefined) {
    payload.pushEnabled = Boolean(req.pushEnabled);
  }
  if (req.quietHoursEnabled !== undefined) {
    payload.quietHoursEnabled = Boolean(req.quietHoursEnabled);
  }
  if (req.quietHoursStart !== undefined) {
    payload.quietHoursStart = req.quietHoursStart;
  }
  if (req.quietHoursEnd !== undefined) {
    payload.quietHoursEnd = req.quietHoursEnd;
  }
  if (req.criticalBypassEnabled !== undefined) {
    payload.criticalBypassEnabled = Boolean(req.criticalBypassEnabled);
  }
  if (req.snoozeUntil !== undefined) {
    payload.snoozeUntil = req.snoozeUntil;
  }
  if (req.clearSnooze !== undefined) {
    payload.clearSnooze = Boolean(req.clearSnooze);
  }

  return payload;
}

function sanitizeDeviceName(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  return trimmed.length > MAX_DEVICE_NAME_LENGTH
    ? trimmed.slice(0, MAX_DEVICE_NAME_LENGTH)
    : trimmed;
}

export function getNotifications(
  params: GetNotificationsParams = {},
  signal?: AbortSignal,
): Promise<NotificationPage> {
  const page = clampInteger(params.page ?? 0, 0, MAX_NOTIFICATION_PAGE);
  const size = clampInteger(params.size ?? 20, 1, MAX_NOTIFICATION_PAGE_SIZE);
  const qs = buildQueryString([
    ['page', page],
    ['size', size],
  ]);
  return apiClient.get<NotificationPage>(`/api/v1/notifications${qs}`, signal);
}

export function getUnreadCount(signal?: AbortSignal): Promise<UnreadCountResponse> {
  return apiClient.get<UnreadCountResponse>('/api/v1/notifications/unread-count', signal);
}

export function markNotificationRead(id: string): Promise<NotificationResponse> {
  return apiClient.patch<NotificationResponse>(
    `/api/v1/notifications/${encodeURIComponent(id)}/read`,
  );
}

export function markAllNotificationsRead(): Promise<ReadAllResponse> {
  return apiClient.post<ReadAllResponse>('/api/v1/notifications/read-all');
}

export function deleteNotification(id: string): Promise<void> {
  return apiClient.delete<void>(`/api/v1/notifications/${encodeURIComponent(id)}`);
}

export function getNotificationPreferences(
  signal?: AbortSignal,
): Promise<NotificationPreferences> {
  return apiClient.get<NotificationPreferences>('/api/v1/notifications/preferences', signal);
}

export function updateNotificationPreferences(
  req: UpdateNotificationPreferencesRequest,
): Promise<NotificationPreferences> {
  const payload = buildUpdatePreferencesPayload(req);
  return apiClient.put<NotificationPreferences>('/api/v1/notifications/preferences', payload);
}

export function getMutes(
  workspaceId?: string | null,
  signal?: AbortSignal,
): Promise<NotificationMuteResponse[]> {
  const qs = buildQueryString([['workspaceId', workspaceId]]);
  return apiClient.get<NotificationMuteResponse[]>(`/api/v1/notifications/mutes${qs}`, signal);
}

export function getMuteStatus(
  params: GetMuteStatusParams,
  signal?: AbortSignal,
): Promise<NotificationMuteStatusResponse> {
  assertWorkspaceMuteTarget(params.workspaceId, params.scope, params.targetId);
  const qs = buildQueryString([
    ['workspaceId', params.workspaceId],
    ['scope', params.scope],
    ['targetId', params.targetId],
  ]);
  return apiClient.get<NotificationMuteStatusResponse>(`/api/v1/notifications/mute${qs}`, signal);
}

export function setMute(req: SetMuteRequest): Promise<void> {
  assertWorkspaceMuteTarget(req.workspaceId, req.scope, req.targetId);
  const payload: SetMuteRequest = {
    workspaceId: req.workspaceId,
    scope: req.scope,
    targetId: req.targetId,
    muted: Boolean(req.muted),
  };
  return apiClient.post<void>('/api/v1/notifications/mute', payload);
}

export function getDigestPreview(signal?: AbortSignal): Promise<DigestPreviewResponse> {
  return apiClient.get<DigestPreviewResponse>('/api/v1/notifications/digest/preview', signal);
}

export function registerDevice(req: RegisterDeviceRequest): Promise<NotificationDeviceResponse> {
  const deviceName = sanitizeDeviceName(req.deviceName);
  const payload: RegisterDeviceRequest = {
    token: req.token,
    platform: req.platform,
    ...(deviceName !== undefined ? { deviceName } : {}),
  };
  return apiClient.post<NotificationDeviceResponse>('/api/v1/notifications/devices', payload);
}

export function getDevices(signal?: AbortSignal): Promise<NotificationDeviceResponse[]> {
  return apiClient.get<NotificationDeviceResponse[]>('/api/v1/notifications/devices', signal);
}

export function deleteDevice(deviceId: string): Promise<void> {
  return apiClient.delete<void>(`/api/v1/notifications/devices/${encodeURIComponent(deviceId)}`);
}

// ---------------------------------------------------------------------------
// Triage & Git/CI fan-out helpers
// ---------------------------------------------------------------------------

export function getMyTasks(
  params: GetMyTasksParams = {},
  signal?: AbortSignal,
): Promise<MyTasksPage> {
  const page = clampInteger(params.page ?? 0, 0, MAX_NOTIFICATION_PAGE);
  const size = clampInteger(params.size ?? 20, 1, MAX_MY_TASKS_PAGE_SIZE);
  const qs = buildQueryString([
    ['workspaceId', params.workspaceId],
    ['priority', params.priority],
    ['status', params.status],
    ['dueFrom', params.dueFrom],
    ['dueTo', params.dueTo],
    ['sort', params.sort],
    ['direction', params.direction],
    ['page', page],
    ['size', size],
  ]);
  return apiClient.get<MyTasksPage>(`/api/v1/tasks/me${qs}`, signal);
}

export function getGitCiRepositories(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<GitCiRepositoriesResponse> {
  return apiClient.get<GitCiRepositoriesResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/repositories`,
    signal,
  );
}

export function getCiFailureClusters(
  params: GetCiFailureClustersParams,
  signal?: AbortSignal,
): Promise<CiFailureClusterPage> {
  const page = clampInteger(params.page ?? 0, 0, MAX_NOTIFICATION_PAGE);
  const size = clampInteger(params.size ?? 10, 1, MAX_CLUSTER_PAGE_SIZE);
  const qs = buildQueryString([
    ['workspaceId', params.workspaceId],
    ['repositoryId', params.repositoryId],
    ['page', page],
    ['size', size],
  ]);
  return apiClient.get<CiFailureClusterPage>(`/api/v1/gitci/failures/clusters${qs}`, signal);
}

export function getGitCiTaskSummaries(
  workspaceId: string,
  taskIds: readonly string[],
  signal?: AbortSignal,
): Promise<GitCiTaskSummariesResponse> {
  const seen = new Set<string>();
  const batch: string[] = [];
  for (const rawId of taskIds) {
    const trimmed = rawId.trim();
    if (trimmed.length === 0 || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    batch.push(trimmed);
    if (batch.length >= MAX_TASK_SUMMARIES_BATCH) {
      break;
    }
  }

  if (batch.length === 0) {
    return Promise.resolve({ workspaceId, items: [] });
  }

  const encodedIds = batch.map((id) => encodeURIComponent(id)).join(',');
  return apiClient.get<GitCiTaskSummariesResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/task-summaries?taskIds=${encodedIds}`,
    signal,
  );
}

export function getTaskPullRequests(
  workspaceId: string,
  taskId: string,
  page = 0,
  signal?: AbortSignal,
): Promise<PullRequestPageResponse> {
  const safePage = clampInteger(page, 0, MAX_NOTIFICATION_PAGE);
  const qs = buildQueryString([['page', safePage]]);
  return apiClient.get<PullRequestPageResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}/pull-request${qs}`,
    signal,
  );
}

export function getPullRequestChecks(
  workspaceId: string,
  taskId: string,
  prId: string,
  signal?: AbortSignal,
): Promise<PullRequestChecksResponse> {
  return apiClient.get<PullRequestChecksResponse>(
    `/api/v1/gitci/workspaces/${encodeURIComponent(workspaceId)}/tasks/${encodeURIComponent(taskId)}/pull-requests/${encodeURIComponent(prId)}/checks`,
    signal,
  );
}

export const notificationApi = {
  getNotifications,
  getUnreadCount,
  markNotificationRead,
  markAllNotificationsRead,
  deleteNotification,
  getNotificationPreferences,
  updateNotificationPreferences,
  getMutes,
  getMuteStatus,
  setMute,
  getDigestPreview,
  registerDevice,
  getDevices,
  deleteDevice,
  getMyTasks,
  getGitCiRepositories,
  getCiFailureClusters,
  getGitCiTaskSummaries,
  getTaskPullRequests,
  getPullRequestChecks,
};
