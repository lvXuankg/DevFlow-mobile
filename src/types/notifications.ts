export type NotificationType =
  | 'ci.task_failed'
  | 'ci.failure_summarized'
  | 'risk.deadline_flagged'
  | 'task.assigned'
  | 'task.created'
  | 'task.commented'
  | 'task.comment_mentioned'
  | 'task.status_changed'
  | 'task.watcher_subscribed'
  | 'git.pr_opened'
  | 'git.pr_merged'
  | 'system';

export interface NotificationResponse {
  id: string;
  eventId: string;
  workspaceId: string | null;
  type: NotificationType | string;
  title: string;
  content: string;
  referenceId: string | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationPage {
  content: NotificationResponse[];
  page: number;
  size: number;
  hasNext: boolean;
}

export interface UnreadCountResponse {
  count: number;
}

export interface ReadAllResponse {
  updated: number;
}

export type NotificationCategory =
  | 'ASSIGNMENT'
  | 'COMMENT'
  | 'MENTION'
  | 'CI_FAILURE'
  | 'DEADLINE_RISK';

export type EmailMode = 'OFF' | 'IMMEDIATE' | 'DAILY';

export interface NotificationChannelPreference {
  inApp: boolean;
  email: EmailMode;
}

export interface NotificationPreferences {
  version: number;
  zoneId: string;
  digestTime: string;
  channels: Record<NotificationCategory, NotificationChannelPreference>;
  pushEnabled: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  criticalBypassEnabled: boolean;
  snoozeUntil: string | null;
}

/**
 * Exact PUT /api/v1/notifications/preferences payload.
 * Backend rejects unknown keys (`@JsonAnySetter`), requires all 5 categories,
 * and preserves existing push/DND fields when omitted.
 */
export interface UpdateNotificationPreferencesRequest {
  version: number;
  zoneId: string;
  digestTime: string;
  channels: Record<NotificationCategory, NotificationChannelPreference>;
  pushEnabled?: boolean;
  quietHoursEnabled?: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  criticalBypassEnabled?: boolean;
  snoozeUntil?: string | null;
  clearSnooze?: boolean;
}

export type MuteScope = 'WORKSPACE' | 'BOARD' | 'TASK';

export interface NotificationMuteResponse {
  workspaceId: string;
  scope: MuteScope;
  targetId: string;
  createdAt: string;
}

export interface SetMuteRequest {
  workspaceId: string;
  scope: MuteScope;
  targetId: string;
  muted: boolean;
}

export interface DigestPreviewItem {
  category: NotificationCategory;
  occurredAt: string;
  workspaceId: string | null;
  taskId: string | null;
}

export interface DigestPreviewResponse {
  zoneId: string;
  localDate: string;
  scheduledAt: string;
  total: number;
  items: DigestPreviewItem[];
  truncated: boolean;
}

export type NotificationDevicePlatform = 'IOS' | 'ANDROID';

export interface RegisterDeviceRequest {
  token: string;
  platform: NotificationDevicePlatform;
  deviceName?: string;
}

export interface NotificationDeviceResponse {
  id: string;
  platform: NotificationDevicePlatform;
  deviceName: string | null;
  tokenPreview: string;
  createdAt: string;
  lastSeenAt: string | null;
}

export type TaskColumnStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
