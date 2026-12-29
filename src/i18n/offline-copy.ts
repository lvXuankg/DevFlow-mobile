import type { AppLocale } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';
import type { OutboxMutationKind, OutboxStatus } from '@/stores/offline-outbox-store';

export type ProblemCardKind =
  | 'unauthorized'
  | 'rateLimited'
  | 'serviceUnavailable'
  | 'payloadTooLarge'
  | 'uncertainMutation'
  | 'notFoundSafe';

export interface ProblemCardCopy {
  title: string;
  body: string;
  cta: string;
}

export interface OfflineCopy {
  banner: {
    offline: string;
    offlineWithTime: (time: string) => string;
    pending: (count: number) => string;
    attention: (count: number) => string;
    reconnecting: string;
    retry: string;
    review: string;
    openOffline: string;
  };
  screen: {
    title: string;
    heroTitle: string;
    heroBody: string;
    cacheTitle: string;
    cacheEmpty: string;
    cacheSaved: string;
    cachedAt: (time: string) => string;
    boardMeta: (tasks: number, columns: number) => string;
    tasksMeta: (tasks: number) => string;
    myTasks: string;
    clearCache: string;
    clearCacheDone: string;
    outboxTitle: string;
    outboxCount: (count: number) => string;
    outboxEmpty: string;
    syncNow: string;
    manage: string;
    etagReassurance: string;
  };
  sheet: {
    title: string;
    empty: string;
    conflictBadge: string;
    conflictLocal: string;
    conflictServer: (time: string | null) => string;
    etagPair: (local: string, server: string) => string;
    keepLocal: string;
    acceptServer: string;
    copyDraft: string;
    copied: string;
    uncertainHint: string;
    verify: string;
    verifyApplied: string;
    verifyNotApplied: string;
    verifyUnknown: string;
    remove: string;
    retryAll: string;
    clearQueue: string;
    clearQueueConfirmTitle: string;
    clearQueueConfirmBody: string;
    clearQueueConfirm: string;
    cancel: string;
    pausedRateLimit: (seconds: number) => string;
    pausedAuth: string;
    correlation: string;
  };
  status: Record<OutboxStatus, string>;
  kinds: Record<OutboxMutationKind, (label: string | null) => string>;
  problems: Record<ProblemCardKind, ProblemCardCopy> & {
    retryIn: (seconds: number) => string;
    galleryTitle: string;
    copyCorrelation: string;
    correlationCopied: string;
    /** Used instead of the mutation wording when a screen only failed to load. */
    loadOffline: ProblemCardCopy;
    loadNotFound: ProblemCardCopy;
    loadUnknown: ProblemCardCopy;
    /** Shown on the sign-in screen when the expired session had no unsaved draft. */
    sessionExpiredNoDraft: string;
    crash: ProblemCardCopy & { home: string };
  };
  queuedToast: string;
  outboxFull: string;
}

const VI_COPY: OfflineCopy = {
  banner: {
    offline: 'Mất mạng · Đang hiển thị dữ liệu đã lưu',
    offlineWithTime: (time) => `Mất mạng · Dữ liệu lúc ${time}`,
    pending: (count) => `${count} thay đổi chờ đồng bộ`,
    attention: (count) => `${count} thay đổi cần xem lại`,
    reconnecting: 'Đang kết nối lại…',
    retry: 'Thử lại',
    review: 'Xem',
    openOffline: 'Mở dữ liệu ngoại tuyến',
  },
  screen: {
    title: 'Dữ liệu ngoại tuyến',
    heroTitle: 'Bạn vẫn có thể xem và ghi chú',
    heroBody: 'Thay đổi sẽ tự gửi khi có mạng trở lại.',
    cacheTitle: 'Dữ liệu đã lưu trên máy',
    cacheEmpty: 'Chưa có dữ liệu nào được lưu để xem ngoại tuyến.',
    cacheSaved: 'Đã lưu',
    cachedAt: (time) => `Cập nhật lúc ${time}`,
    boardMeta: (tasks, columns) => `${tasks} thẻ · ${columns} cột`,
    tasksMeta: (tasks) => `${tasks} thẻ`,
    myTasks: 'Việc của tôi',
    clearCache: 'Dọn dữ liệu đã lưu',
    clearCacheDone: 'Đã dọn dữ liệu đọc ngoại tuyến.',
    outboxTitle: 'Hàng đợi chưa đồng bộ',
    outboxCount: (count) => `${count} thay đổi chờ đồng bộ`,
    outboxEmpty: 'Không có thay đổi nào đang chờ.',
    syncNow: 'Đồng bộ ngay',
    manage: 'Xem chi tiết',
    etagReassurance: 'Nếu có người cùng sửa, bạn có thể chọn bản cần giữ. DevFlow không ghi đè im lặng công việc của đồng đội.',
  },
  sheet: {
    title: 'Thay đổi chưa đồng bộ',
    empty: 'Hàng đợi trống. Mọi thay đổi đã được đồng bộ.',
    conflictBadge: 'Chọn bản cần giữ',
    conflictLocal: 'Bản trên máy của bạn',
    conflictServer: (time) => (time ? `Bản trên máy chủ · ${time}` : 'Bản trên máy chủ'),
    etagPair: (local, server) => `ETag ${local} ≠ ${server}`,
    keepLocal: 'Giữ bản của tôi',
    acceptServer: 'Tải bản mới',
    copyDraft: 'Sao chép bản nháp',
    copied: 'Đã sao chép bản nháp',
    uncertainHint: 'Kiểm tra trước khi gửi lại để tránh gửi trùng.',
    verify: 'Kiểm tra lại',
    verifyApplied: 'Thay đổi đã có trên máy chủ. Đã gỡ khỏi hàng đợi.',
    verifyNotApplied: 'Chưa thấy trên máy chủ. Đang gửi lại…',
    verifyUnknown: 'Chưa kiểm tra được. Hãy thử lại khi mạng ổn định.',
    remove: 'Hủy thay đổi',
    retryAll: 'Đồng bộ lại',
    clearQueue: 'Xóa hàng đợi',
    clearQueueConfirmTitle: 'Xóa toàn bộ hàng đợi?',
    clearQueueConfirmBody: 'Các thay đổi chưa gửi sẽ mất và không thể khôi phục.',
    clearQueueConfirm: 'Xóa',
    cancel: 'Hủy',
    pausedRateLimit: (seconds) => `Tạm dừng ${seconds} giây do gửi quá nhiều yêu cầu`,
    pausedAuth: 'Tạm dừng cho tới khi bạn đăng nhập lại',
    correlation: 'Mã hỗ trợ',
  },
  status: {
    PENDING: 'Chờ mạng',
    SYNCING: 'Đang gửi…',
    CONFLICT_412: 'Cần xem lại',
    UNCERTAIN: 'Chưa rõ kết quả',
    FAILED: 'Lỗi',
  },
  kinds: {
    'task.update': (label) => `Sửa thẻ ${label ?? ''}`.trim(),
    'task.estimation': (label) => `Ước lượng ${label ?? ''}`.trim(),
    'task.schedule': (label) => `Đổi lịch ${label ?? ''}`.trim(),
    'comment.create': (label) => (label ? `Bình luận trên ${label}` : 'Bình luận mới'),
    'comment.update': (label) => (label ? `Sửa bình luận trên ${label}` : 'Sửa bình luận'),
    'checklist.create': (label) => (label ? `${label} · Thêm mục checklist` : 'Thêm mục checklist'),
    'checklist.update': (label) => (label ? `${label} · Cập nhật checklist` : 'Cập nhật checklist'),
    'notification.read': () => 'Đã đọc thông báo',
    'notification.readAll': () => 'Đã đọc tất cả thông báo',
  },
  problems: {
    unauthorized: {
      title: 'Phiên đăng nhập đã hết hạn',
      body: 'Bản nháp vẫn còn trên máy.',
      cta: 'Đăng nhập lại',
    },
    rateLimited: {
      title: 'Bạn đã thử quá nhiều lần',
      body: 'Vui lòng chờ một chút rồi thử lại.',
      cta: 'Thử lại',
    },
    serviceUnavailable: {
      title: 'Hệ thống đang bận',
      body: 'Phiên đăng nhập và dữ liệu đã lưu vẫn an toàn.',
      cta: 'Thử lại',
    },
    payloadTooLarge: {
      title: 'Tệp quá lớn',
      body: 'Chọn tệp không quá 10 MB.',
      cta: 'Chọn tệp khác',
    },
    uncertainMutation: {
      title: 'Chưa rõ thay đổi đã lưu chưa',
      body: 'Kiểm tra trước khi gửi lại để tránh gửi trùng.',
      cta: 'Kiểm tra lại',
    },
    notFoundSafe: {
      title: 'Chưa thấy thẻ nào',
      body: 'Nội dung này không có hoặc bạn chưa được cấp quyền.',
      cta: 'Tạo thẻ',
    },
    retryIn: (seconds) => `Thử lại sau ${seconds} giây`,
    galleryTitle: 'Khi gặp sự cố',
    copyCorrelation: 'Sao chép mã hỗ trợ',
    correlationCopied: 'Đã sao chép mã hỗ trợ',
    loadOffline: {
      title: 'Không kết nối được máy chủ',
      body: 'Kiểm tra mạng rồi thử lại.',
      cta: 'Thử lại',
    },
    loadNotFound: {
      title: 'Không mở được nội dung này',
      body: 'Nội dung này không có hoặc bạn chưa được cấp quyền.',
      cta: 'Thử lại',
    },
    loadUnknown: {
      title: 'Chưa tải được nội dung',
      body: 'Vui lòng thử lại sau ít phút.',
      cta: 'Thử lại',
    },
    sessionExpiredNoDraft: 'Đăng nhập lại để tiếp tục.',
    crash: {
      title: 'Màn hình này gặp lỗi',
      body: 'Dữ liệu đã lưu không bị ảnh hưởng. Hãy thử mở lại.',
      cta: 'Thử lại',
      home: 'Về trang chính',
    },
  },
  queuedToast: 'Đã lưu trên máy · Sẽ gửi khi có mạng',
  outboxFull: 'Hàng đợi ngoại tuyến đã đầy (100 mục). Hãy kết nối mạng để đồng bộ.',
};

const EN_COPY: OfflineCopy = {
  banner: {
    offline: 'Offline · Showing saved data',
    offlineWithTime: (time) => `Offline · Data from ${time}`,
    pending: (count) => `${count} change${count === 1 ? '' : 's'} waiting to sync`,
    attention: (count) => `${count} change${count === 1 ? '' : 's'} need review`,
    reconnecting: 'Reconnecting…',
    retry: 'Retry',
    review: 'Review',
    openOffline: 'Open offline data',
  },
  screen: {
    title: 'Offline data',
    heroTitle: 'You can still read and take notes',
    heroBody: 'Changes are sent automatically once you are back online.',
    cacheTitle: 'Saved on this device',
    cacheEmpty: 'Nothing has been saved for offline reading yet.',
    cacheSaved: 'Saved',
    cachedAt: (time) => `Updated at ${time}`,
    boardMeta: (tasks, columns) => `${tasks} card${tasks === 1 ? '' : 's'} · ${columns} column${columns === 1 ? '' : 's'}`,
    tasksMeta: (tasks) => `${tasks} card${tasks === 1 ? '' : 's'}`,
    myTasks: 'My tasks',
    clearCache: 'Clear saved data',
    clearCacheDone: 'Offline read cache cleared.',
    outboxTitle: 'Pending outbox',
    outboxCount: (count) => `${count} change${count === 1 ? '' : 's'} waiting to sync`,
    outboxEmpty: 'No changes are waiting.',
    syncNow: 'Sync now',
    manage: 'View details',
    etagReassurance: 'If someone else edits at the same time, you choose which version to keep. DevFlow never silently overwrites teammates.',
  },
  sheet: {
    title: 'Unsynced changes',
    empty: 'The queue is empty. Everything is synced.',
    conflictBadge: 'Choose a version',
    conflictLocal: 'Your local version',
    conflictServer: (time) => (time ? `Server version · ${time}` : 'Server version'),
    etagPair: (local, server) => `ETag ${local} ≠ ${server}`,
    keepLocal: 'Keep my version',
    acceptServer: 'Load latest',
    copyDraft: 'Copy draft',
    copied: 'Draft copied',
    uncertainHint: 'Check before resending to avoid duplicates.',
    verify: 'Check again',
    verifyApplied: 'Already saved on the server. Removed from the queue.',
    verifyNotApplied: 'Not found on the server. Resending…',
    verifyUnknown: 'Could not check yet. Try again on a stable connection.',
    remove: 'Discard change',
    retryAll: 'Sync again',
    clearQueue: 'Clear queue',
    clearQueueConfirmTitle: 'Clear the whole queue?',
    clearQueueConfirmBody: 'Unsent changes will be lost and cannot be restored.',
    clearQueueConfirm: 'Clear',
    cancel: 'Cancel',
    pausedRateLimit: (seconds) => `Paused for ${seconds}s after too many requests`,
    pausedAuth: 'Paused until you sign in again',
    correlation: 'Support ID',
  },
  status: {
    PENDING: 'Waiting for network',
    SYNCING: 'Sending…',
    CONFLICT_412: 'Needs review',
    UNCERTAIN: 'Unknown result',
    FAILED: 'Failed',
  },
  kinds: {
    'task.update': (label) => `Edit card ${label ?? ''}`.trim(),
    'task.estimation': (label) => `Estimate ${label ?? ''}`.trim(),
    'task.schedule': (label) => `Reschedule ${label ?? ''}`.trim(),
    'comment.create': (label) => (label ? `Comment on ${label}` : 'New comment'),
    'comment.update': (label) => (label ? `Edit comment on ${label}` : 'Edit comment'),
    'checklist.create': (label) => (label ? `${label} · Add checklist item` : 'Add checklist item'),
    'checklist.update': (label) => (label ? `${label} · Update checklist` : 'Update checklist'),
    'notification.read': () => 'Marked notification read',
    'notification.readAll': () => 'Marked all notifications read',
  },
  problems: {
    unauthorized: {
      title: 'Your session has expired',
      body: 'Your draft is still on this device.',
      cta: 'Sign in again',
    },
    rateLimited: {
      title: 'Too many attempts',
      body: 'Please wait a moment and try again.',
      cta: 'Retry',
    },
    serviceUnavailable: {
      title: 'The service is busy',
      body: 'Your session and saved data are safe.',
      cta: 'Retry',
    },
    payloadTooLarge: {
      title: 'File too large',
      body: 'Choose a file up to 10 MB.',
      cta: 'Choose another file',
    },
    uncertainMutation: {
      title: 'Not sure the change was saved',
      body: 'Check before resending to avoid duplicates.',
      cta: 'Check again',
    },
    notFoundSafe: {
      title: 'No cards yet',
      body: 'This content does not exist or you do not have access.',
      cta: 'Create card',
    },
    retryIn: (seconds) => `Retry in ${seconds}s`,
    galleryTitle: 'When things go wrong',
    copyCorrelation: 'Copy support ID',
    correlationCopied: 'Support ID copied',
    loadOffline: {
      title: 'Cannot reach the server',
      body: 'Check your connection and try again.',
      cta: 'Retry',
    },
    loadNotFound: {
      title: 'Cannot open this content',
      body: 'This content does not exist or you do not have access.',
      cta: 'Retry',
    },
    loadUnknown: {
      title: 'Content could not be loaded',
      body: 'Please try again in a few minutes.',
      cta: 'Retry',
    },
    sessionExpiredNoDraft: 'Sign in again to continue.',
    crash: {
      title: 'This screen ran into a problem',
      body: 'Your saved data is not affected. Try opening it again.',
      cta: 'Retry',
      home: 'Go to home',
    },
  },
  queuedToast: 'Saved on device · Will send when online',
  outboxFull: 'The offline queue is full (100 items). Connect to sync.',
};

export function getOfflineCopy(locale: AppLocale): OfflineCopy {
  return locale === 'en' ? EN_COPY : VI_COPY;
}

export function useOfflineCopy(): OfflineCopy {
  const locale = useLocaleStore((state) => state.locale);
  return getOfflineCopy(locale);
}
