import { useLocaleStore } from '@/stores/locale-store';
import type { AuditAction, ChatWebhookEvent, ChatWebhookPlatform } from '@/types/workspace-admin';

export interface WorkspaceAdminCopy {
  hub: {
    navAudit: string;
    navAuditSub: string;
    navWebhooks: string;
    navWebhooksSub: string;
  };
  forbiddenTitle: string;
  forbiddenBody: string;
  audit: {
    title: string;
    exportCta: string;
    exportDialogTitle: string;
    exportCancelled: string;
    exportTimeout: string;
    exported: (filename: string) => string;
    exportNoShare: (filename: string) => string;
    filterCta: string;
    filterTitle: string;
    filterReset: string;
    filterApply: string;
    timeLabel: string;
    timeAll: string;
    timeDay: string;
    timeWeek: string;
    timeMonth: string;
    sourceLabel: string;
    sourceAll: string;
    sourceAuth: string;
    sourceBoard: string;
    actorLabel: string;
    actorAll: string;
    actionLabel: string;
    actionAll: string;
    actorDeleted: string;
    actorGit: string;
    actorFormer: string;
    changedFields: (fields: string) => string;
    emptyTitle: string;
    emptyBody: string;
    emptyFiltered: string;
    limitReached: string;
    actions: Record<AuditAction, string>;
  };
  webhooks: {
    title: string;
    intro: string;
    addCta: string;
    limitReached: (max: number) => string;
    emptyTitle: string;
    emptyBody: string;
    enabledLabel: (label: string) => string;
    paused: string;
    breakerOpen: string;
    testCta: string;
    testSent: (label: string) => string;
    testRejected: (label: string, status: number) => string;
    testPaused: (label: string) => string;
    testFailed: (label: string) => string;
    editCta: string;
    deleteTitle: string;
    deleteBody: (label: string) => string;
    deleted: string;
    saved: string;
    createTitle: string;
    editTitle: string;
    nameLabel: string;
    namePlaceholder: string;
    nameRequired: string;
    nameTaken: string;
    platformLabel: string;
    urlLabel: string;
    urlPlaceholder: string;
    urlCreateHint: string;
    urlEditHint: (masked: string) => string;
    urlRequired: string;
    urlPlatformChanged: string;
    urlInvalid: string;
    eventsLabel: string;
    eventsRequired: string;
    enabledToggle: string;
    platforms: Record<ChatWebhookPlatform, string>;
    events: Record<ChatWebhookEvent, string>;
  };
}

const PLATFORMS: Record<ChatWebhookPlatform, string> = {
  SLACK: 'Slack',
  DISCORD: 'Discord',
  TEAMS: 'Microsoft Teams',
};

const VI_COPY: WorkspaceAdminCopy = {
  hub: {
    navAudit: 'Nhật ký hoạt động',
    navAuditSub: 'Xem ai đã thay đổi gì và xuất tệp CSV',
    navWebhooks: 'Thông báo vào nhóm chat',
    navWebhooksSub: 'Gửi sự kiện tới Slack, Discord hoặc Teams',
  },
  forbiddenTitle: 'Bạn chưa có quyền xem mục này',
  forbiddenBody: 'Chỉ chủ sở hữu và quản trị viên không gian làm việc mới dùng được mục này.',
  audit: {
    title: 'Nhật ký hoạt động',
    exportCta: 'Xuất CSV',
    exportDialogTitle: 'Xuất nhật ký hoạt động',
    exportCancelled: 'Đã hủy xuất nhật ký.',
    exportTimeout: 'Xuất nhật ký mất quá nhiều thời gian. Hãy thu hẹp bộ lọc rồi thử lại.',
    exported: (filename) => `Đã xuất tệp ${filename}.`,
    exportNoShare: (filename) =>
      `Đã tạo tệp ${filename}, nhưng thiết bị không hỗ trợ chia sẻ tệp.`,
    filterCta: 'Lọc',
    filterTitle: 'Lọc nhật ký',
    filterReset: 'Đặt lại',
    filterApply: 'Áp dụng',
    timeLabel: 'Thời gian',
    timeAll: 'Tất cả',
    timeDay: '24 giờ qua',
    timeWeek: '7 ngày qua',
    timeMonth: '30 ngày qua',
    sourceLabel: 'Nhóm',
    sourceAll: 'Tất cả',
    sourceAuth: 'Không gian & thành viên',
    sourceBoard: 'Bảng & công việc',
    actorLabel: 'Người thực hiện',
    actorAll: 'Mọi người',
    actionLabel: 'Hành động',
    actionAll: 'Mọi hành động',
    actorDeleted: 'Tài khoản đã xóa',
    actorGit: 'Đồng bộ GitHub',
    actorFormer: 'Người không còn trong nhóm',
    changedFields: (fields) => `Trường thay đổi: ${fields}`,
    emptyTitle: 'Chưa có hoạt động nào',
    emptyBody: 'Các thay đổi trong không gian làm việc sẽ hiện ở đây.',
    emptyFiltered: 'Không có hoạt động khớp bộ lọc này.',
    limitReached: 'Đã tới giới hạn hiển thị. Hãy thu hẹp bộ lọc để xem hoạt động cũ hơn.',
    actions: {
      WORKSPACE_SETTINGS_UPDATED: 'Sửa cài đặt không gian làm việc',
      WORKSPACE_MEMBER_ROLE_CHANGED: 'Đổi vai trò thành viên',
      WORKSPACE_MEMBER_REMOVED: 'Xóa thành viên',
      WORKSPACE_OWNERSHIP_TRANSFERRED: 'Chuyển quyền sở hữu',
      WORKSPACE_INVITATION_CREATED: 'Gửi lời mời',
      WORKSPACE_INVITATION_REVOKED: 'Thu hồi lời mời',
      WORKSPACE_INVITATION_ACCEPTED: 'Chấp nhận lời mời',
      BOARD_CREATED: 'Tạo bảng',
      BOARD_UPDATED: 'Sửa bảng',
      BOARD_ARCHIVED: 'Lưu trữ bảng',
      BOARD_RESTORED: 'Khôi phục bảng',
      BOARD_DELETED: 'Xóa bảng',
      COLUMN_CREATED: 'Tạo cột',
      COLUMN_UPDATED: 'Sửa cột',
      COLUMN_DELETED: 'Xóa cột',
      COLUMN_REORDERED: 'Đổi thứ tự cột',
      TASK_CREATED: 'Tạo công việc',
      TASK_UPDATED: 'Sửa công việc',
      TASK_ARCHIVED: 'Lưu trữ công việc',
      TASK_RESTORED: 'Khôi phục công việc',
      TASK_DELETED: 'Xóa công việc',
      TASK_REORDERED: 'Đổi thứ tự công việc',
      TASK_MOVED: 'Chuyển cột công việc',
      TASK_LINK_CREATED: 'Thêm liên kết công việc',
      TASK_LINK_DELETED: 'Xóa liên kết công việc',
      TASK_COMMENT_EDITED: 'Sửa bình luận',
      TASK_COMMENT_DELETED: 'Xóa bình luận',
    },
  },
  webhooks: {
    title: 'Thông báo vào nhóm chat',
    intro: 'DevFlow gửi tin nhắn vào nhóm chat khi có sự kiện bạn chọn.',
    addCta: 'Thêm webhook',
    limitReached: (max) => `Đã đủ ${max} webhook. Hãy xóa bớt trước khi thêm mới.`,
    emptyTitle: 'Chưa có webhook nào',
    emptyBody: 'Thêm địa chỉ webhook từ Slack, Discord hoặc Teams để nhận thông báo.',
    enabledLabel: (label) => `Bật hoặc tắt ${label}`,
    paused: 'Đang tắt',
    breakerOpen: 'Tạm ngưng do gửi lỗi nhiều lần',
    testCta: 'Gửi thử',
    testSent: (label) => `Đã gửi tin nhắn thử tới ${label}.`,
    testRejected: (label, status) =>
      `${label} từ chối tin nhắn thử (HTTP ${status}). Hãy kiểm tra lại địa chỉ webhook.`,
    testPaused: (label) => `${label} đang tạm ngưng do gửi lỗi nhiều lần. Hãy thử lại sau ít phút.`,
    testFailed: (label) => `Chưa gửi được tin nhắn thử tới ${label}. Hãy kiểm tra lại địa chỉ.`,
    editCta: 'Sửa',
    deleteTitle: 'Xóa webhook?',
    deleteBody: (label) => `${label} sẽ không nhận thông báo từ DevFlow nữa.`,
    deleted: 'Đã xóa webhook.',
    saved: 'Đã lưu webhook.',
    createTitle: 'Thêm webhook',
    editTitle: 'Sửa webhook',
    nameLabel: 'Tên',
    namePlaceholder: 'Ví dụ: Kênh #dev',
    nameRequired: 'Nhập tên cho webhook.',
    nameTaken: 'Không dùng được tên này. Hãy chọn tên khác, tên không được trùng.',
    platformLabel: 'Nền tảng',
    urlLabel: 'Địa chỉ webhook',
    urlPlaceholder: 'https://',
    urlCreateHint: 'Ai có địa chỉ này đều gửi tin được vào nhóm. DevFlow không hiện lại sau khi lưu.',
    urlEditHint: (masked) => `Để trống để giữ địa chỉ hiện tại: ${masked}`,
    urlRequired: 'Nhập địa chỉ webhook.',
    urlPlatformChanged: 'Bạn đã đổi nền tảng, hãy nhập địa chỉ webhook mới.',
    urlInvalid: 'Địa chỉ phải bắt đầu bằng https://',
    eventsLabel: 'Sự kiện cần gửi',
    eventsRequired: 'Chọn ít nhất một sự kiện.',
    enabledToggle: 'Bật webhook',
    platforms: PLATFORMS,
    events: {
      CI_FAILURE: 'CI thất bại',
      PR_OPENED: 'Mở pull request',
      PR_MERGED: 'Merge pull request',
      DEADLINE_RISK: 'Công việc có nguy cơ trễ hạn',
    },
  },
};

const EN_COPY: WorkspaceAdminCopy = {
  hub: {
    navAudit: 'Activity log',
    navAuditSub: 'See who changed what and export a CSV file',
    navWebhooks: 'Chat notifications',
    navWebhooksSub: 'Send events to Slack, Discord or Teams',
  },
  forbiddenTitle: 'You do not have access to this page',
  forbiddenBody: 'Only workspace owners and admins can use this page.',
  audit: {
    title: 'Activity log',
    exportCta: 'Export CSV',
    exportDialogTitle: 'Export activity log',
    exportCancelled: 'Export cancelled.',
    exportTimeout: 'The export took too long. Narrow the filter and try again.',
    exported: (filename) => `Exported ${filename}.`,
    exportNoShare: (filename) => `Created ${filename}, but this device cannot share files.`,
    filterCta: 'Filter',
    filterTitle: 'Filter activity',
    filterReset: 'Reset',
    filterApply: 'Apply',
    timeLabel: 'Time',
    timeAll: 'All time',
    timeDay: 'Last 24 hours',
    timeWeek: 'Last 7 days',
    timeMonth: 'Last 30 days',
    sourceLabel: 'Area',
    sourceAll: 'All',
    sourceAuth: 'Workspace & members',
    sourceBoard: 'Boards & tasks',
    actorLabel: 'Person',
    actorAll: 'Everyone',
    actionLabel: 'Action',
    actionAll: 'All actions',
    actorDeleted: 'Deleted account',
    actorGit: 'GitHub sync',
    actorFormer: 'Someone no longer in this workspace',
    changedFields: (fields) => `Changed: ${fields}`,
    emptyTitle: 'No activity yet',
    emptyBody: 'Changes in this workspace will appear here.',
    emptyFiltered: 'No activity matches this filter.',
    limitReached: 'You have reached the display limit. Narrow the filter to see older activity.',
    actions: {
      WORKSPACE_SETTINGS_UPDATED: 'Updated workspace settings',
      WORKSPACE_MEMBER_ROLE_CHANGED: 'Changed a member role',
      WORKSPACE_MEMBER_REMOVED: 'Removed a member',
      WORKSPACE_OWNERSHIP_TRANSFERRED: 'Transferred ownership',
      WORKSPACE_INVITATION_CREATED: 'Sent an invitation',
      WORKSPACE_INVITATION_REVOKED: 'Revoked an invitation',
      WORKSPACE_INVITATION_ACCEPTED: 'Accepted an invitation',
      BOARD_CREATED: 'Created a board',
      BOARD_UPDATED: 'Updated a board',
      BOARD_ARCHIVED: 'Archived a board',
      BOARD_RESTORED: 'Restored a board',
      BOARD_DELETED: 'Deleted a board',
      COLUMN_CREATED: 'Created a column',
      COLUMN_UPDATED: 'Updated a column',
      COLUMN_DELETED: 'Deleted a column',
      COLUMN_REORDERED: 'Reordered columns',
      TASK_CREATED: 'Created a task',
      TASK_UPDATED: 'Updated a task',
      TASK_ARCHIVED: 'Archived a task',
      TASK_RESTORED: 'Restored a task',
      TASK_DELETED: 'Deleted a task',
      TASK_REORDERED: 'Reordered a task',
      TASK_MOVED: 'Moved a task',
      TASK_LINK_CREATED: 'Added a task link',
      TASK_LINK_DELETED: 'Removed a task link',
      TASK_COMMENT_EDITED: 'Edited a comment',
      TASK_COMMENT_DELETED: 'Deleted a comment',
    },
  },
  webhooks: {
    title: 'Chat notifications',
    intro: 'DevFlow posts a message to your chat when the events you pick happen.',
    addCta: 'Add webhook',
    limitReached: (max) => `You already have ${max} webhooks. Delete one before adding another.`,
    emptyTitle: 'No webhooks yet',
    emptyBody: 'Add a webhook address from Slack, Discord or Teams to get notified.',
    enabledLabel: (label) => `Turn ${label} on or off`,
    paused: 'Off',
    breakerOpen: 'Paused after repeated failures',
    testCta: 'Send test',
    testSent: (label) => `Test message sent to ${label}.`,
    testRejected: (label, status) =>
      `${label} rejected the test message (HTTP ${status}). Check the webhook address.`,
    testPaused: (label) => `${label} is paused after repeated failures. Try again in a few minutes.`,
    testFailed: (label) => `The test message did not reach ${label}. Check the webhook address.`,
    editCta: 'Edit',
    deleteTitle: 'Delete webhook?',
    deleteBody: (label) => `${label} will stop receiving DevFlow notifications.`,
    deleted: 'Webhook deleted.',
    saved: 'Webhook saved.',
    createTitle: 'Add webhook',
    editTitle: 'Edit webhook',
    nameLabel: 'Name',
    namePlaceholder: 'For example: #dev channel',
    nameRequired: 'Enter a name for the webhook.',
    nameTaken: 'This name cannot be used. Pick another one; names must be unique.',
    platformLabel: 'Platform',
    urlLabel: 'Webhook address',
    urlPlaceholder: 'https://',
    urlCreateHint: 'Anyone with this address can post to your chat. DevFlow hides it after saving.',
    urlEditHint: (masked) => `Leave empty to keep the current address: ${masked}`,
    urlRequired: 'Enter the webhook address.',
    urlPlatformChanged: 'You changed the platform, so enter its webhook address.',
    urlInvalid: 'The address must start with https://',
    eventsLabel: 'Events to send',
    eventsRequired: 'Pick at least one event.',
    enabledToggle: 'Turn on webhook',
    platforms: PLATFORMS,
    events: {
      CI_FAILURE: 'CI failure',
      PR_OPENED: 'Pull request opened',
      PR_MERGED: 'Pull request merged',
      DEADLINE_RISK: 'Task at risk of missing its deadline',
    },
  },
};

export function useWorkspaceAdminCopy(): WorkspaceAdminCopy {
  const locale = useLocaleStore((state) => state.locale);
  return locale === 'en' ? EN_COPY : VI_COPY;
}
