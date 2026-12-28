import { getCurrentLocale, type AppLocale } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';

export interface ShellCopy {
  sync: {
    synced: string;
    offlinePendingAt: (count: number, time: string) => string;
    offlinePending: (count: number) => string;
    offlineDataAt: (time: string) => string;
    offlineCached: string;
    reconnecting: string;
  };
  topBar: {
    assistant: string;
    more: string;
    notificationsUnread: (count: number) => string;
    notifications: string;
  };
  task: {
    select: (taskKey: string) => string;
    points: (points: number) => string;
    memberIsMe: (name: string) => string;
    blocked: string;
    priorityNormal: string;
    priorityHigh: string;
    priorityUrgent: string;
  };
  common: {
    unread: string;
    unreadCount: (count: number) => string;
    retry: string;
    close: string;
    back: string;
    undo: string;
    cancel: string;
    confirm: string;
  };
  input: {
    hidePassword: string;
    showPassword: string;
  };
  ci: {
    failedCount: (count: number) => string;
    failed: string;
    passed: string;
    running: string;
  };
  illustrations: {
    emailSent: string;
    firstBoard: string;
    hero: string;
    offline: string;
  };
}

const vi: ShellCopy = {
  sync: {
    synced: 'Đã đồng bộ',
    offlinePendingAt: (count, time) => `Mất mạng · ${count} mục chờ đồng bộ · ${time}`,
    offlinePending: (count) => `Mất mạng · ${count} mục chờ đồng bộ`,
    offlineDataAt: (time) => `Mất mạng · Dữ liệu lúc ${time}`,
    offlineCached: 'Mất mạng · Đang hiển thị dữ liệu đã lưu',
    reconnecting: 'Đang kết nối lại…',
  },
  topBar: {
    assistant: 'Trợ lý DevFlow',
    more: 'Tùy chọn thêm',
    notificationsUnread: (count) => `Thông báo (${count} chưa đọc)`,
    notifications: 'Thông báo',
  },
  task: {
    select: (taskKey) => `Chọn ${taskKey}`,
    points: (points) => `${points} điểm`,
    memberIsMe: (name) => `${name} (Tôi)`,
    blocked: 'Bị chặn',
    priorityNormal: 'Trung bình',
    priorityHigh: 'Cao',
    priorityUrgent: 'Khẩn cấp',
  },
  common: {
    unread: 'Chưa đọc',
    unreadCount: (count) => `${count} chưa đọc`,
    retry: 'Thử lại',
    close: 'Đóng',
    back: 'Quay lại',
    undo: 'Hoàn tác',
    cancel: 'Huỷ',
    confirm: 'Xác nhận',
  },
  input: {
    hidePassword: 'Ẩn mật khẩu',
    showPassword: 'Hiện mật khẩu',
  },
  ci: {
    failedCount: (count) => `${count} lỗi kiểm thử`,
    failed: 'Lỗi CI',
    passed: 'CI đạt',
    running: 'Đang kiểm thử',
  },
  illustrations: {
    emailSent: 'Minh họa thư đã gửi với máy bay giấy màu vàng bay qua thung lũng núi',
    firstBoard: 'Minh họa bảng việc đầu tiên với lá cờ vàng trên đỉnh núi và đường leo rực sáng',
    hero: 'Minh họa bình minh DevFlow với mặt trời vàng và dòng sông chia nhánh qua dãy núi',
    offline: 'Minh họa mất kết nối với hai trạm phát sóng trên đỉnh núi bị gián đoạn tín hiệu',
  },
};

const en: ShellCopy = {
  sync: {
    synced: 'Synced',
    offlinePendingAt: (count, time) => `Offline · ${count} waiting to sync · ${time}`,
    offlinePending: (count) => `Offline · ${count} waiting to sync`,
    offlineDataAt: (time) => `Offline · Data from ${time}`,
    offlineCached: 'Offline · Showing saved data',
    reconnecting: 'Reconnecting…',
  },
  topBar: {
    assistant: 'DevFlow assistant',
    more: 'More options',
    notificationsUnread: (count) => `Notifications (${count} unread)`,
    notifications: 'Notifications',
  },
  task: {
    select: (taskKey) => `Select ${taskKey}`,
    points: (points) => `${points} pts`,
    memberIsMe: (name) => `${name} (You)`,
    blocked: 'Blocked',
    priorityNormal: 'Medium',
    priorityHigh: 'High',
    priorityUrgent: 'Urgent',
  },
  common: {
    unread: 'Unread',
    unreadCount: (count) => `${count} unread`,
    retry: 'Try again',
    close: 'Close',
    back: 'Back',
    undo: 'Undo',
    cancel: 'Cancel',
    confirm: 'Confirm',
  },
  input: {
    hidePassword: 'Hide password',
    showPassword: 'Show password',
  },
  ci: {
    failedCount: (count) => `${count} failed check${count === 1 ? '' : 's'}`,
    failed: 'CI failed',
    passed: 'CI passed',
    running: 'CI running',
  },
  illustrations: {
    emailSent: 'Illustration of a sent email: a golden paper plane over a mountain valley',
    firstBoard: 'Illustration of a first board: a golden flag on a summit with a glowing trail',
    hero: 'DevFlow dawn illustration: a golden sun and a branching river through mountains',
    offline: 'Offline illustration: two mountaintop signal towers with a broken link',
  },
};

/** Non-hook access for helpers that run outside render (event handlers, lib code). */
export function getShellCopy(locale: AppLocale = getCurrentLocale()): ShellCopy {
  return locale === 'en' ? en : vi;
}

export function useShellCopy(): ShellCopy {
  return getShellCopy(useLocaleStore((state) => state.locale));
}
