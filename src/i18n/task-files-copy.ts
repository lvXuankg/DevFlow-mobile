import { getCurrentLocale, type AppLocale } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';

export interface TaskFilesCopy {
  progress: {
    phase: {
      presigning: string;
      uploading: string;
      confirming: string;
      done: string;
    };
    itemRequired: string;
    itemTooLong: (max: number) => string;
    itemEmpty: string;
    cameraPermission: string;
    editItemHint: string;
    deleteItem: (title: string) => string;
    waitingOn: string;
    blocking: string;
    removeLink: (taskKey: string) => string;
    checklistProgress: (completed: number, total: number) => string;
    addItem: string;
    itemPlaceholder: string;
    checklistLoading: string;
    checklistLoadFailed: string;
    checklistEmpty: string;
    hideCompleted: (count: number) => string;
    showCompleted: (count: number) => string;
    linksHeading: string;
    addLink: string;
    linksLoading: string;
    linksLoadFailed: string;
    linksEmpty: string;
    blockedByCount: (count: number) => string;
    blocksCount: (count: number) => string;
    attachmentsTitle: (count: number, max: number) => string;
    dismissError: string;
    errorShort: string;
    uploadFailed: string;
    cancelUpload: string;
    attachmentsLoading: string;
    attachmentsLoadFailed: string;
    attachmentsEmpty: string;
    downloadFile: (filename: string) => string;
    uploadCta: string;
    limitReached: (max: number) => string;
    sourceTitle: string;
    sourceSubtitle: string;
    sourceLibrary: string;
    sourceCamera: string;
    sourceCameraHint: string;
    sourceDocument: string;
  };
  common: {
    cancel: string;
    save: string;
    add: string;
    retry: string;
    close: string;
  };
  dependency: {
    directionBlockedBy: string;
    directionBlocks: string;
    title: string;
    blockedByHint: string;
    blocksHint: string;
    searchPlaceholder: string;
    searching: string;
    loadFailed: string;
    noMatch: string;
    minChars: string;
  };
  lightbox: {
    zoomHint: string;
    hideError: string;
    loading: string;
    zoomOut: string;
    zoomIn: string;
    previewFailed: string;
    downloadShare: string;
    deleteCta: string;
    deleteTitle: string;
    deleteBody: (filename: string) => string;
    keep: string;
  };
  status: {
    TODO: string;
    IN_PROGRESS: string;
    IN_REVIEW: string;
    DONE: string;
  };
}

const vi: TaskFilesCopy = {
  progress: {
    phase: {
      presigning: 'Đang chuẩn bị liên kết tải lên…',
      uploading: 'Đang tải tệp lên…',
      confirming: 'Đang xác nhận tệp…',
      done: 'Đã tải tệp lên',
    },
    itemRequired: 'Vui lòng nhập nội dung mục cần làm.',
    itemTooLong: (max) => `Nội dung tối đa ${max} ký tự.`,
    itemEmpty: 'Nội dung mục kiểm tra không được để trống.',
    cameraPermission: 'Vui lòng cấp quyền máy ảnh để chụp ảnh đính kèm.',
    editItemHint: 'Chạm để sửa tên mục',
    deleteItem: (title) => `Xóa mục ${title}`,
    waitingOn: 'Chờ',
    blocking: 'Chặn',
    removeLink: (taskKey) => `Gỡ liên kết ${taskKey}`,
    checklistProgress: (completed, total) => `Đã xong ${completed}/${total} mục`,
    addItem: '+ Thêm mục',
    itemPlaceholder: 'Nhập mục cần làm…',
    checklistLoading: 'Đang tải danh sách kiểm tra…',
    checklistLoadFailed: 'Không thể tải danh sách kiểm tra.',
    checklistEmpty: 'Chưa có mục kiểm tra nào. Chia nhỏ công việc để dễ theo dõi tiến độ.',
    hideCompleted: (count) => `Ẩn ${count} mục đã xong`,
    showCompleted: (count) => `Hiện ${count} mục đã xong`,
    linksHeading: 'Liên kết phụ thuộc',
    addLink: '+ Thêm liên kết',
    linksLoading: 'Đang tải liên kết phụ thuộc…',
    linksLoadFailed: 'Không thể tải liên kết phụ thuộc.',
    linksEmpty: 'Chưa có thẻ phụ thuộc nào.',
    blockedByCount: (count) => `Chờ hoàn thành (${count})`,
    blocksCount: (count) => `Đang chặn (${count})`,
    attachmentsTitle: (count, max) => `Tệp đính kèm (${count}/${max})`,
    dismissError: 'Đóng thông báo lỗi',
    errorShort: 'Lỗi',
    uploadFailed: 'Tải tệp lên thất bại.',
    cancelUpload: 'Hủy tải',
    attachmentsLoading: 'Đang tải tệp đính kèm…',
    attachmentsLoadFailed: 'Không thể tải danh sách tệp đính kèm.',
    attachmentsEmpty: 'Chưa có tệp đính kèm. Hỗ trợ ảnh, PDF, ZIP, văn bản (tối đa 10 MB/tệp).',
    downloadFile: (filename) => `Tải xuống ${filename}`,
    uploadCta: 'Tải tệp lên',
    limitReached: (max) => `Đạt giới hạn ${max} tệp/thẻ`,
    sourceTitle: 'Chọn nguồn tệp',
    sourceSubtitle: 'Tối đa 10 MB/tệp · 20 tệp/thẻ · Hạn mức 250 MiB/workspace',
    sourceLibrary: 'Ảnh từ thư viện',
    sourceCamera: 'Chụp ảnh bằng máy ảnh',
    sourceCameraHint: 'Chụp trực tiếp ảnh màn hình hoặc tài liệu',
    sourceDocument: 'Chọn tài liệu',
  },
  common: {
    cancel: 'Hủy',
    save: 'Lưu',
    add: 'Thêm',
    retry: 'Thử lại',
    close: 'Đóng',
  },
  dependency: {
    directionBlockedBy: 'Bị chặn bởi',
    directionBlocks: 'Đang chặn',
    title: 'Liên kết thẻ',
    blockedByHint: 'Chọn thẻ cần hoàn thành trước khi làm thẻ này.',
    blocksHint: 'Chọn thẻ đang chờ thẻ này hoàn thành.',
    searchPlaceholder: 'Tìm thẻ trong không gian làm việc…',
    searching: 'Đang tìm thẻ công việc…',
    loadFailed: 'Không thể tải danh sách thẻ. Vui lòng thử lại.',
    noMatch: 'Không tìm thấy thẻ phù hợp để liên kết.',
    minChars: 'Nhập ít nhất 3 ký tự hoặc mã thẻ như T-104.',
  },
  lightbox: {
    zoomHint: 'Chạm đúp để phóng to hoặc thu nhỏ',
    hideError: 'Ẩn thông báo lỗi',
    loading: 'Đang tải bản xem trước…',
    zoomOut: 'Thu nhỏ',
    zoomIn: 'Phóng to',
    previewFailed: 'Không thể hiển thị trực tiếp ảnh. Bạn có thể tải xuống để mở.',
    downloadShare: 'Tải xuống / Chia sẻ',
    deleteCta: 'Xóa tệp',
    deleteTitle: 'Xóa tệp đính kèm?',
    deleteBody: (filename) => `Tệp "${filename}" sẽ bị xóa khỏi thẻ này.`,
    keep: 'Giữ lại',
  },
  status: {
    TODO: 'Cần làm',
    IN_PROGRESS: 'Đang làm',
    IN_REVIEW: 'Chờ duyệt',
    DONE: 'Hoàn thành',
  },
};

const en: TaskFilesCopy = {
  progress: {
    phase: {
      presigning: 'Preparing upload link…',
      uploading: 'Uploading file…',
      confirming: 'Confirming file…',
      done: 'File uploaded',
    },
    itemRequired: 'Enter the checklist item.',
    itemTooLong: (max) => `An item can have up to ${max} characters.`,
    itemEmpty: 'A checklist item cannot be empty.',
    cameraPermission: 'Allow camera access to attach a photo.',
    editItemHint: 'Tap to edit this item',
    deleteItem: (title) => `Delete item ${title}`,
    waitingOn: 'Blocked by',
    blocking: 'Blocks',
    removeLink: (taskKey) => `Remove link to ${taskKey}`,
    checklistProgress: (completed, total) => `${completed}/${total} items done`,
    addItem: '+ Add item',
    itemPlaceholder: 'Add checklist item…',
    checklistLoading: 'Loading checklist…',
    checklistLoadFailed: 'Unable to load the checklist.',
    checklistEmpty: 'No checklist items yet. Break the work down to track progress.',
    hideCompleted: (count) => `Hide ${count} completed`,
    showCompleted: (count) => `Show ${count} completed`,
    linksHeading: 'Dependencies',
    addLink: '+ Add link',
    linksLoading: 'Loading dependencies…',
    linksLoadFailed: 'Unable to load dependencies.',
    linksEmpty: 'No dependencies yet.',
    blockedByCount: (count) => `Blocked by (${count})`,
    blocksCount: (count) => `Blocks (${count})`,
    attachmentsTitle: (count, max) => `Attachments (${count}/${max})`,
    dismissError: 'Dismiss error',
    errorShort: 'Error',
    uploadFailed: 'File upload failed.',
    cancelUpload: 'Cancel upload',
    attachmentsLoading: 'Loading attachments…',
    attachmentsLoadFailed: 'Unable to load attachments.',
    attachmentsEmpty: 'No attachments yet. Images, PDF, ZIP and text files are supported (up to 10 MB each).',
    downloadFile: (filename) => `Download ${filename}`,
    uploadCta: 'Upload file',
    limitReached: (max) => `Limit of ${max} files per card reached`,
    sourceTitle: 'Choose a file source',
    sourceSubtitle: 'Up to 10 MB per file · 20 files per card · 250 MiB per workspace',
    sourceLibrary: 'Photo from library',
    sourceCamera: 'Take a photo',
    sourceCameraHint: 'Capture a screen or document directly',
    sourceDocument: 'Choose a document',
  },
  common: {
    cancel: 'Cancel',
    save: 'Save',
    add: 'Add',
    retry: 'Try again',
    close: 'Close',
  },
  dependency: {
    directionBlockedBy: 'Blocked by',
    directionBlocks: 'Blocks',
    title: 'Link card',
    blockedByHint: 'Choose a card that must be done before this one.',
    blocksHint: 'Choose a card that is waiting on this one.',
    searchPlaceholder: 'Search workspace cards…',
    searching: 'Searching cards…',
    loadFailed: 'Unable to load cards. Try again.',
    noMatch: 'No matching cards to link.',
    minChars: 'Type at least 3 characters or a card key like T-104.',
  },
  lightbox: {
    zoomHint: 'Double-tap to zoom in or out',
    hideError: 'Hide error',
    loading: 'Loading preview…',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    previewFailed: 'This image cannot be previewed. Download it to open.',
    downloadShare: 'Download / Share',
    deleteCta: 'Delete file',
    deleteTitle: 'Delete attachment?',
    deleteBody: (filename) => `File "${filename}" will be removed from this card.`,
    keep: 'Keep',
  },
  status: {
    TODO: 'To do',
    IN_PROGRESS: 'In progress',
    IN_REVIEW: 'In review',
    DONE: 'Done',
  },
};

/** Non-hook access for helpers that run outside render (event handlers, lib code). */
export function getTaskFilesCopy(locale: AppLocale = getCurrentLocale()): TaskFilesCopy {
  return locale === 'en' ? en : vi;
}

export function useTaskFilesCopy(): TaskFilesCopy {
  return getTaskFilesCopy(useLocaleStore((state) => state.locale));
}
