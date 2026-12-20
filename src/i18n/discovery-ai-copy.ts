import { useLocaleStore } from '@/stores/locale-store';
import type { AppLocale } from '@/i18n';

export interface DiscoveryAiCopy {
  myTasks: {
    title: string;
    searchA11y: string;
    aiA11y: string;
    filterA11y: string;
    quickFilters: {
      all: string;
      blocked: string;
      overdue: string;
      highPriority: string;
      byWorkspace: string;
      dueSoon: string;
    };
    countSummary: (shown: number, total: number) => string;
    sortLabels: {
      dueDateAsc: string;
      dueDateDesc: string;
      priorityDesc: string;
      priorityAsc: string;
      statusAsc: string;
      statusDesc: string;
    };
    sortShort: {
      dueDate: string;
      priority: string;
      status: string;
    };
    overdueLabel: string;
    blockedLabel: string;
    noDueDateDay: string;
    noDueDateMonth: string;
    blockedGapBannerTitle: string;
    blockedGapBannerBody: string;
    highPriorityNotice: string;
    workspacePickerLabel: string;
    allWorkspaces: string;
    emptyTitle: string;
    emptySubtitle: string;
    emptyFilteredTitle: string;
    emptyFilteredSubtitle: string;
    clearFilters: string;
    loadMore: string;
    loadingMore: string;
    loading: string;
    retry: string;
    errorGeneric: string;
    errorRateLimited: (seconds?: number) => string;
    errorUnavailable: string;
    errorNotFound: string;
    statuses: {
      TODO: string;
      IN_PROGRESS: string;
      IN_REVIEW: string;
      DONE: string;
    };
    priorities: {
      LOW: string;
      MEDIUM: string;
      HIGH: string;
      URGENT: string;
    };
  };
  filterSheet: {
    title: string;
    subtitle: string;
    workspaceSection: string;
    statusSection: string;
    prioritySection: string;
    dueRangeSection: string;
    dueFromLabel: string;
    dueToLabel: string;
    duePlaceholder: string;
    dueRangeError: string;
    dateFormatError: string;
    sortSection: string;
    sortDueDate: string;
    sortPriority: string;
    sortStatus: string;
    directionSection: string;
    directionAsc: string;
    directionDesc: string;
    blockedToggleLabel: string;
    blockedToggleHint: string;
    reset: string;
    apply: string;
  };
  search: {
    title: string;
    backA11y: string;
    clearA11y: string;
    placeholder: string;
    scopePrefix: string;
    noWorkspaceTitle: string;
    noWorkspaceSubtitle: string;
    recentTitle: string;
    clearRecent: string;
    hintMinChars: string;
    hintTooLong: (max: number) => string;
    exactMatchTitle: string;
    otherResultsTitle: string;
    allResultsTitle: string;
    privacyNotice: string;
    searching: string;
    emptyTitle: string;
    emptySubtitle: string;
    notFoundTitle: string;
    notFoundSubtitle: string;
    rateLimitTitle: string;
    rateLimitBody: (seconds?: number) => string;
    timeoutTitle: string;
    timeoutBody: string;
    retry: string;
    loadMore: string;
    loadingMore: string;
  };
  aiChat: {
    title: string;
    newChatA11y: string;
    closeA11y: string;
    ephemeralNotice: string;
    wsConnected: string;
    wsReconnecting: string;
    wsRestFallback: string;
    contextWorkspace: string;
    contextBoard: string;
    contextColumn: string;
    noBoardSelected: string;
    noColumnSelected: string;
    selectWorkspacePrompt: string;
    quickPromptsTitle: string;
    quickPrompts: readonly string[];
    welcomeTitle: string;
    welcomeBody: string;
    streamingLabel: string;
    cancelledLabel: string;
    disconnectedLabel: string;
    fallbackLabel: string;
    stopStreaming: string;
    retrySend: string;
    useRestFallback: string;
    composerPlaceholder: string;
    sendA11y: string;
    send: string;
    openBreakdown: string;
    rateLimitBanner: (seconds: number) => string;
    errorMessages: {
      AI_CHAT_BUSY: string;
      AI_CHAT_STREAMS_LIMIT: string;
      RATE_LIMITED: (seconds?: number) => string;
      WORKSPACE_REQUIRED: string;
      WORKSPACE_ACCESS_DENIED: string;
      AI_MESSAGE_REQUIRED: string;
      AI_MESSAGE_TOO_LONG: string;
      AI_PROVIDER_UNAVAILABLE: string;
      AI_PROMPT_EMPTY: string;
      AI_PROMPT_TOO_LARGE: string;
      AI_PROMPT_REJECTED: string;
      AI_CHAT_FAILED: string;
      STOMP_DISCONNECTED: string;
    };
    proposal: {
      heading: (count: number) => string;
      targetColumnLabel: string;
      pickColumnHint: string;
      createTask: string;
      creating: string;
      createdBadge: (taskKey: string) => string;
      openTask: string;
      openBreakdown: string;
      confirmNotice: string;
      createFailed: string;
      checklistCount: (count: number) => string;
    };
    breakdown: {
      title: string;
      subtitle: string;
      descriptionLabel: string;
      descriptionPlaceholder: string;
      boardLabel: string;
      columnLabel: string;
      analyzeCta: string;
      analyzing: string;
      proposalsHeading: (count: number) => string;
      taskTitleLabel: string;
      priorityLabel: string;
      pointsLabel: string;
      addSingle: string;
      adding: string;
      addedBadge: (taskKey: string) => string;
      createAll: (count: number) => string;
      creatingAll: (done: number, total: number) => string;
      batchSummary: (ok: number, failed: number) => string;
      emptyDescriptionError: string;
      missingWorkspaceError: string;
      missingColumnError: string;
      confirmNotice: string;
      retryFailed: string;
      noPoints: string;
    };
  };
}

const VI_COPY: DiscoveryAiCopy = {
  myTasks: {
    title: 'Việc của tôi',
    searchA11y: 'Tìm kiếm công việc',
    aiA11y: 'Mở Trợ lý DevFlow',
    filterA11y: 'Mở bộ lọc việc của tôi',
    quickFilters: {
      all: 'Tất cả',
      blocked: 'Bị chặn',
      overdue: 'Quá hạn',
      highPriority: 'Ưu tiên cao/khẩn',
      byWorkspace: 'Theo không gian',
      dueSoon: 'Sắp tới hạn',
    },
    countSummary: (shown, total) => `${shown} trong ${total} việc`,
    sortLabels: {
      dueDateAsc: 'Hạn gần nhất ▾',
      dueDateDesc: 'Hạn xa nhất ▾',
      priorityDesc: 'Ưu tiên cao nhất ▾',
      priorityAsc: 'Ưu tiên thấp nhất ▾',
      statusAsc: 'Trạng thái A–Z ▾',
      statusDesc: 'Trạng thái Z–A ▾',
    },
    sortShort: {
      dueDate: 'Hạn gần nhất',
      priority: 'Ưu tiên',
      status: 'Trạng thái',
    },
    overdueLabel: 'Quá hạn',
    blockedLabel: 'Đang bị chặn',
    noDueDateDay: '—',
    noDueDateMonth: 'Không hạn',
    blockedGapBannerTitle: 'Lọc cục bộ (backend chưa hỗ trợ blockedOnly)',
    blockedGapBannerBody:
      'API GET /api/v1/tasks/me hiện chưa trả về cờ bị chặn, nên bộ lọc đang đối chiếu với các thẻ đã tải trong bộ nhớ bảng.',
    highPriorityNotice: 'Hiển thị công việc mức Cao & Khẩn cấp.',
    workspacePickerLabel: 'Chọn không gian làm việc',
    allWorkspaces: 'Tất cả không gian',
    emptyTitle: 'Chưa có công việc được giao',
    emptySubtitle: 'Các thẻ được giao cho bạn trên mọi không gian làm việc sẽ hiển thị tại đây.',
    emptyFilteredTitle: 'Không có thẻ khớp bộ lọc',
    emptyFilteredSubtitle: 'Thử nới lỏng bộ lọc hoặc xóa điều kiện tìm kiếm.',
    clearFilters: 'Xóa bộ lọc',
    loadMore: 'Tải thêm',
    loadingMore: 'Đang tải thêm…',
    loading: 'Đang tải danh sách công việc…',
    retry: 'Thử lại',
    errorGeneric: 'Không thể tải danh sách công việc. Vui lòng thử lại.',
    errorRateLimited: (seconds) =>
      seconds
        ? `Bạn thao tác quá nhanh. Vui lòng thử lại sau ${seconds}s.`
        : 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
    errorUnavailable: 'Dịch vụ tra cứu quá thời gian chờ (4s). Vui lòng thử lại.',
    errorNotFound: 'Không tìm thấy không gian làm việc hoặc bạn không còn là thành viên.',
    statuses: {
      TODO: 'Cần làm',
      IN_PROGRESS: 'Đang làm',
      IN_REVIEW: 'Chờ duyệt',
      DONE: 'Hoàn thành',
    },
    priorities: {
      LOW: 'Thấp',
      MEDIUM: 'Trung bình',
      HIGH: 'Cao',
      URGENT: 'Khẩn cấp',
    },
  },
  filterSheet: {
    title: 'Lọc việc của tôi',
    subtitle: 'Tùy chỉnh điều kiện và thứ tự hiển thị xuyên workspace.',
    workspaceSection: 'Không gian làm việc',
    statusSection: 'Trạng thái',
    prioritySection: 'Mức ưu tiên',
    dueRangeSection: 'Khoảng ngày đến hạn (YYYY-MM-DD)',
    dueFromLabel: 'Từ ngày',
    dueToLabel: 'Đến ngày',
    duePlaceholder: '2026-12-31',
    dueRangeError: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.',
    dateFormatError: 'Định dạng ngày phải là YYYY-MM-DD.',
    sortSection: 'Sắp xếp theo',
    sortDueDate: 'Hạn xử lý',
    sortPriority: 'Ưu tiên',
    sortStatus: 'Trạng thái',
    directionSection: 'Chiều sắp xếp',
    directionAsc: 'Tăng dần (ASC)',
    directionDesc: 'Giảm dần (DESC)',
    blockedToggleLabel: 'Chỉ hiện thẻ bị chặn (blockedOnly)',
    blockedToggleHint: 'Chế độ cục bộ tạm thời cho đến khi backend hỗ trợ tham số blockedOnly.',
    reset: 'Đặt lại',
    apply: 'Áp dụng',
  },
  search: {
    title: 'Tìm kiếm',
    backA11y: 'Quay lại',
    clearA11y: 'Xóa từ khóa tìm kiếm',
    placeholder: 'Tìm theo tiêu đề hoặc mã thẻ (VD: T-104)',
    scopePrefix: 'Phạm vi:',
    noWorkspaceTitle: 'Chưa chọn không gian làm việc',
    noWorkspaceSubtitle: 'Vui lòng chọn một workspace trước khi tìm kiếm thẻ việc.',
    recentTitle: 'Gần đây',
    clearRecent: 'Xóa lịch sử',
    hintMinChars: 'Nhập ít nhất 3 ký tự hoặc mã thẻ như T-104',
    hintTooLong: (max) => `Từ khóa tối đa ${max} ký tự (Unicode).`,
    exactMatchTitle: 'Khớp mã thẻ chính xác',
    otherResultsTitle: 'Kết quả khác',
    allResultsTitle: 'Kết quả tìm kiếm',
    privacyNotice: 'Kết quả không lưu xuống đĩa (no-store) · lịch sử xóa khi đăng xuất.',
    searching: 'Đang tìm kiếm…',
    emptyTitle: 'Không tìm thấy thẻ phù hợp',
    emptySubtitle: 'Thử từ khóa ngắn hơn hoặc kiểm tra lại mã thẻ T-XXX.',
    notFoundTitle: 'Không truy cập được không gian',
    notFoundSubtitle: 'Không gian này không tồn tại hoặc bạn không còn quyền thành viên.',
    rateLimitTitle: 'Quá giới hạn tìm kiếm (429)',
    rateLimitBody: (seconds) =>
      seconds
        ? `Vui lòng đợi ${seconds}s trước khi tìm kiếm tiếp.`
        : 'Bạn tìm kiếm quá nhanh. Vui lòng chờ giây lát rồi thử lại.',
    timeoutTitle: 'Tìm kiếm quá thời gian chờ (503)',
    timeoutBody: 'Máy chủ mất hơn 4s để phản hồi. Hãy thu hẹp từ khóa và thử lại.',
    retry: 'Thử lại',
    loadMore: 'Tải thêm',
    loadingMore: 'Đang tải thêm…',
  },
  aiChat: {
    title: 'Trợ lý DevFlow',
    newChatA11y: 'Bắt đầu hội thoại mới',
    closeA11y: 'Đóng trợ lý AI',
    ephemeralNotice:
      'Phiên trò chuyện tạm thời trong bộ nhớ — chưa có lịch sử trên máy chủ. Bấm làm mới hoặc đăng xuất sẽ xóa nội dung.',
    wsConnected: 'Trực tuyến (STOMP)',
    wsReconnecting: 'Đang kết nối lại…',
    wsRestFallback: 'Chế độ REST dự phòng',
    contextWorkspace: 'Workspace',
    contextBoard: 'Board',
    contextColumn: 'Cột đích',
    noBoardSelected: 'Chưa chọn board',
    noColumnSelected: 'Chọn cột',
    selectWorkspacePrompt: 'Chọn một không gian làm việc để hỏi đáp hoặc tạo thẻ từ đề xuất AI.',
    quickPromptsTitle: 'Gợi ý nhanh',
    quickPrompts: [
      'Tóm tắt các việc ưu tiên cao đang mở',
      'Chia nhỏ yêu cầu xây dựng thông báo push',
      'Thẻ nào sắp trễ hạn trong tuần này?',
    ],
    welcomeTitle: 'Xin chào, tôi là Trợ lý DevFlow',
    welcomeBody:
      'Hỏi về tiến độ dự án trên workspace hiện tại hoặc nhờ chia nhỏ yêu cầu thành các thẻ việc cụ thể.',
    streamingLabel: 'Đang trả lời…',
    cancelledLabel: 'Đã dừng',
    disconnectedLabel: 'Mất kết nối giữa chừng',
    fallbackLabel: 'REST dự phòng',
    stopStreaming: 'Dừng trả lời',
    retrySend: 'Gửi lại',
    useRestFallback: 'Hỏi qua REST',
    composerPlaceholder: 'Hỏi về dự án hoặc mô tả yêu cầu cần chia nhỏ…',
    sendA11y: 'Gửi tin nhắn cho trợ lý AI',
    send: 'Gửi',
    openBreakdown: 'Chia nhỏ công việc',
    rateLimitBanner: (seconds) =>
      `Đã đạt giới hạn 10 yêu cầu / 10 phút. Nút gửi mở lại sau ${seconds}s.`,
    errorMessages: {
      AI_CHAT_BUSY: 'Hệ thống AI đang bận (tối đa 32 luồng đồng thời). Vui lòng thử lại sau giây lát.',
      AI_CHAT_STREAMS_LIMIT:
        'Bạn đang chạy tối đa 2 luồng trả lời cùng lúc. Chờ luồng cũ xong hoặc bấm Dừng trả lời.',
      RATE_LIMITED: (seconds) =>
        seconds
          ? `Đã vượt giới hạn 10 yêu cầu / 10 phút. Vui lòng đợi ${seconds}s.`
          : 'Đã vượt giới hạn 10 yêu cầu / 10 phút. Vui lòng đợi 90s rồi thử lại.',
      WORKSPACE_REQUIRED: 'Vui lòng chọn không gian làm việc trước khi gửi câu hỏi.',
      WORKSPACE_ACCESS_DENIED: 'Bạn không còn quyền truy cập không gian làm việc này.',
      AI_MESSAGE_REQUIRED: 'Vui lòng nhập nội dung câu hỏi.',
      AI_MESSAGE_TOO_LONG: 'Tin nhắn vượt quá 2.000 ký tự.',
      AI_PROVIDER_UNAVAILABLE: 'Nhà cung cấp AI tạm gián đoạn. Vui lòng thử lại sau.',
      AI_PROMPT_EMPTY: 'Yêu cầu gửi tới AI đang trống.',
      AI_PROMPT_TOO_LARGE: 'Nội dung quá dài đối với trợ lý AI.',
      AI_PROMPT_REJECTED: 'Không thể xử lý yêu cầu này. Vui lòng điều chỉnh câu hỏi.',
      AI_CHAT_FAILED: 'Đã xảy ra lỗi khi xử lý câu hỏi. Nội dung nháp của bạn vẫn được giữ nguyên.',
      STOMP_DISCONNECTED:
        'Kết nối trực tuyến bị gián đoạn giữa chừng. Bạn có thể gửi lại hoặc dùng chế độ REST dự phòng.',
    },
    proposal: {
      heading: (count) => `Đề xuất ${count} thẻ công việc`,
      targetColumnLabel: 'Cột đích tạo thẻ',
      pickColumnHint: 'Chọn cột đích trước khi tạo thẻ',
      createTask: 'Tạo thẻ',
      creating: 'Đang tạo…',
      createdBadge: (taskKey) => `Đã tạo · ${taskKey}`,
      openTask: 'Mở thẻ',
      openBreakdown: 'Chia nhỏ công việc',
      confirmNotice: 'Chỉ tạo thẻ khi bạn bấm xác nhận.',
      createFailed: 'Không thể tạo thẻ. Vui lòng thử lại.',
      checklistCount: (count) => `${count} mục kiểm tra`,
    },
    breakdown: {
      title: 'Chia nhỏ công việc',
      subtitle: 'Phân tích yêu cầu thành 3–5 thẻ có thể chỉnh sửa trước khi tạo.',
      descriptionLabel: 'Mô tả bài toán / yêu cầu',
      descriptionPlaceholder: 'Ví dụ: Thêm tính năng đăng nhập sinh trắc học và tự khóa sau 5 phút…',
      boardLabel: 'Bảng đích',
      columnLabel: 'Cột đích',
      analyzeCta: 'Phân tích & Đề xuất',
      analyzing: 'Đang phân tích…',
      proposalsHeading: (count) => `${count} thẻ đề xuất`,
      taskTitleLabel: 'Tiêu đề thẻ',
      priorityLabel: 'Ưu tiên',
      pointsLabel: 'Điểm (SP)',
      addSingle: 'Thêm',
      adding: 'Đang tạo…',
      addedBadge: (taskKey) => `Đã tạo · ${taskKey}`,
      createAll: (count) => `Tạo tất cả (${count})`,
      creatingAll: (done, total) => `Đang tạo ${done}/${total}…`,
      batchSummary: (ok, failed) =>
        failed > 0 ? `Đã tạo ${ok} thẻ · ${failed} thẻ lỗi.` : `Đã tạo thành công ${ok} thẻ.`,
      emptyDescriptionError: 'Vui lòng nhập mô tả yêu cầu.',
      missingWorkspaceError: 'Chưa có không gian làm việc đang chọn.',
      missingColumnError: 'Vui lòng chọn bảng và cột đích trước khi tạo thẻ.',
      confirmNotice: 'Mọi thẻ chỉ được ghi lên bảng sau khi bạn xác nhận.',
      retryFailed: 'Thử lại thẻ lỗi',
      noPoints: '—',
    },
  },
};

const EN_COPY: DiscoveryAiCopy = {
  myTasks: {
    title: 'My Tasks',
    searchA11y: 'Search tasks',
    aiA11y: 'Open DevFlow Assistant',
    filterA11y: 'Open my tasks filter',
    quickFilters: {
      all: 'All',
      blocked: 'Blocked',
      overdue: 'Overdue',
      highPriority: 'High / Urgent',
      byWorkspace: 'By workspace',
      dueSoon: 'Due soon',
    },
    countSummary: (shown, total) => `${shown} of ${total} tasks`,
    sortLabels: {
      dueDateAsc: 'Due soonest ▾',
      dueDateDesc: 'Due latest ▾',
      priorityDesc: 'Highest priority ▾',
      priorityAsc: 'Lowest priority ▾',
      statusAsc: 'Status A–Z ▾',
      statusDesc: 'Status Z–A ▾',
    },
    sortShort: {
      dueDate: 'Due date',
      priority: 'Priority',
      status: 'Status',
    },
    overdueLabel: 'Overdue',
    blockedLabel: 'Blocked',
    noDueDateDay: '—',
    noDueDateMonth: 'No due',
    blockedGapBannerTitle: 'Client-side filter (blockedOnly not on backend yet)',
    blockedGapBannerBody:
      'GET /api/v1/tasks/me does not expose a blocked flag yet, so this chip matches tasks flagged blocked in loaded board caches.',
    highPriorityNotice: 'Showing High and Urgent priority tasks.',
    workspacePickerLabel: 'Select workspace',
    allWorkspaces: 'All workspaces',
    emptyTitle: 'No assigned tasks',
    emptySubtitle: 'Tasks assigned to you across authorized workspaces appear here.',
    emptyFilteredTitle: 'No tasks match your filters',
    emptyFilteredSubtitle: 'Try relaxing your filters or clearing search conditions.',
    clearFilters: 'Clear filters',
    loadMore: 'Load more',
    loadingMore: 'Loading more…',
    loading: 'Loading tasks…',
    retry: 'Retry',
    errorGeneric: 'Could not load tasks. Please try again.',
    errorRateLimited: (seconds) =>
      seconds
        ? `Too many requests. Retry in ${seconds}s.`
        : 'Too many requests. Please wait a moment and try again.',
    errorUnavailable: 'Discovery query timed out (4s). Please try again.',
    errorNotFound: 'Workspace not found or you are no longer a member.',
    statuses: {
      TODO: 'To Do',
      IN_PROGRESS: 'In Progress',
      IN_REVIEW: 'In Review',
      DONE: 'Done',
    },
    priorities: {
      LOW: 'Low',
      MEDIUM: 'Medium',
      HIGH: 'High',
      URGENT: 'Urgent',
    },
  },
  filterSheet: {
    title: 'Filter My Tasks',
    subtitle: 'Refine filters and sort order across workspaces.',
    workspaceSection: 'Workspace',
    statusSection: 'Status',
    prioritySection: 'Priority',
    dueRangeSection: 'Due date range (YYYY-MM-DD)',
    dueFromLabel: 'From',
    dueToLabel: 'To',
    duePlaceholder: '2026-12-31',
    dueRangeError: 'Start date must not be after end date.',
    dateFormatError: 'Date must use YYYY-MM-DD format.',
    sortSection: 'Sort by',
    sortDueDate: 'Due date',
    sortPriority: 'Priority',
    sortStatus: 'Status',
    directionSection: 'Direction',
    directionAsc: 'Ascending (ASC)',
    directionDesc: 'Descending (DESC)',
    blockedToggleLabel: 'Blocked only (blockedOnly)',
    blockedToggleHint: 'Local fallback until backend adds the blockedOnly parameter.',
    reset: 'Reset',
    apply: 'Apply',
  },
  search: {
    title: 'Search',
    backA11y: 'Go back',
    clearA11y: 'Clear search query',
    placeholder: 'Search by title or key (e.g. T-104)',
    scopePrefix: 'Scope:',
    noWorkspaceTitle: 'No workspace selected',
    noWorkspaceSubtitle: 'Select a workspace before searching tasks.',
    recentTitle: 'Recent',
    clearRecent: 'Clear history',
    hintMinChars: 'Type at least 3 characters or a task key like T-104',
    hintTooLong: (max) => `Query must not exceed ${max} Unicode characters.`,
    exactMatchTitle: 'Exact Key Match',
    otherResultsTitle: 'Other results',
    allResultsTitle: 'Search results',
    privacyNotice: 'Results are not persisted to disk (no-store) · history wipes on logout.',
    searching: 'Searching…',
    emptyTitle: 'No matching tasks',
    emptySubtitle: 'Try a shorter keyword or check the task key format T-XXX.',
    notFoundTitle: 'Workspace unavailable',
    notFoundSubtitle: 'This workspace does not exist or you are no longer a member.',
    rateLimitTitle: 'Search rate limited (429)',
    rateLimitBody: (seconds) =>
      seconds
        ? `Please wait ${seconds}s before searching again.`
        : 'Too many search requests. Please wait a moment and try again.',
    timeoutTitle: 'Search timed out (503)',
    timeoutBody: 'The server took longer than 4s to respond. Narrow your query and retry.',
    retry: 'Retry',
    loadMore: 'Load more',
    loadingMore: 'Loading more…',
  },
  aiChat: {
    title: 'DevFlow Assistant',
    newChatA11y: 'Start new conversation',
    closeA11y: 'Close AI assistant',
    ephemeralNotice:
      'Ephemeral in-memory session — no server chat history API yet. Refreshing or signing out clears messages.',
    wsConnected: 'Live (STOMP)',
    wsReconnecting: 'Reconnecting…',
    wsRestFallback: 'REST fallback',
    contextWorkspace: 'Workspace',
    contextBoard: 'Board',
    contextColumn: 'Column',
    noBoardSelected: 'No board selected',
    noColumnSelected: 'Select column',
    selectWorkspacePrompt: 'Select a workspace to ask questions or create tasks from AI proposals.',
    quickPromptsTitle: 'Quick prompts',
    quickPrompts: [
      'Summarize open high-priority tasks',
      'Break down adding push notifications',
      'Which tasks are due soon this week?',
    ],
    welcomeTitle: 'Hi, I am DevFlow Assistant',
    welcomeBody:
      'Ask about project progress in your workspace or ask to break requirements into subtasks.',
    streamingLabel: 'Replying…',
    cancelledLabel: 'Stopped',
    disconnectedLabel: 'Disconnected mid-stream',
    fallbackLabel: 'REST fallback',
    stopStreaming: 'Stop response',
    retrySend: 'Retry',
    useRestFallback: 'Ask via REST',
    composerPlaceholder: 'Ask about the project or describe work to break down…',
    sendA11y: 'Send message to AI assistant',
    send: 'Send',
    openBreakdown: 'Task breakdown',
    rateLimitBanner: (seconds) =>
      `Rate limit reached (10 req / 10 min). Send re-enables in ${seconds}s.`,
    errorMessages: {
      AI_CHAT_BUSY: 'AI assistant is busy (32 concurrent stream cap). Please retry shortly.',
      AI_CHAT_STREAMS_LIMIT:
        'You already have 2 active streams. Wait for one to finish or stop it.',
      RATE_LIMITED: (seconds) =>
        seconds
          ? `Rate limit reached (10 req / 10 min). Please wait ${seconds}s.`
          : 'Rate limit reached (10 req / 10 min). Please wait 90s and try again.',
      WORKSPACE_REQUIRED: 'Please select a workspace before sending a message.',
      WORKSPACE_ACCESS_DENIED: 'You no longer have access to this workspace.',
      AI_MESSAGE_REQUIRED: 'Please enter a message.',
      AI_MESSAGE_TOO_LONG: 'Message must not exceed 2,000 characters.',
      AI_PROVIDER_UNAVAILABLE: 'The AI provider is temporarily unavailable. Please try again later.',
      AI_PROMPT_EMPTY: 'The prompt sent to AI is empty.',
      AI_PROMPT_TOO_LARGE: 'The prompt is too large for the AI assistant.',
      AI_PROMPT_REJECTED: 'The request could not be processed. Please rephrase and try again.',
      AI_CHAT_FAILED: 'An error occurred while processing your message. Your draft was preserved.',
      STOMP_DISCONNECTED:
        'Live connection dropped mid-stream. Retry safely or ask via REST fallback.',
    },
    proposal: {
      heading: (count) => `Suggested ${count} subtasks`,
      targetColumnLabel: 'Target column',
      pickColumnHint: 'Pick a target column before creating',
      createTask: 'Create task',
      creating: 'Creating…',
      createdBadge: (taskKey) => `Created · ${taskKey}`,
      openTask: 'Open task',
      openBreakdown: 'Task breakdown',
      confirmNotice: 'Tasks are only created when you confirm.',
      createFailed: 'Could not create task. Please try again.',
      checklistCount: (count) => `${count} checklist items`,
    },
    breakdown: {
      title: 'AI Task Breakdown',
      subtitle: 'Turn a requirement into 3–5 editable task cards before creation.',
      descriptionLabel: 'Requirement description',
      descriptionPlaceholder: 'Example: Add biometric app lock with 5-minute auto-lock timeout…',
      boardLabel: 'Target board',
      columnLabel: 'Target column',
      analyzeCta: 'Analyze & Suggest',
      analyzing: 'Analyzing…',
      proposalsHeading: (count) => `${count} proposed tasks`,
      taskTitleLabel: 'Task title',
      priorityLabel: 'Priority',
      pointsLabel: 'Points (SP)',
      addSingle: 'Add',
      adding: 'Creating…',
      addedBadge: (taskKey) => `Created · ${taskKey}`,
      createAll: (count) => `Create all (${count})`,
      creatingAll: (done, total) => `Creating ${done}/${total}…`,
      batchSummary: (ok, failed) =>
        failed > 0 ? `Created ${ok} · ${failed} failed.` : `Successfully created ${ok} tasks.`,
      emptyDescriptionError: 'Please enter a requirement description.',
      missingWorkspaceError: 'No workspace selected.',
      missingColumnError: 'Select a target board and column before creating tasks.',
      confirmNotice: 'Every task requires your confirmation before being written.',
      retryFailed: 'Retry failed',
      noPoints: '—',
    },
  },
};

export function getDiscoveryAiCopy(locale: AppLocale): DiscoveryAiCopy {
  return locale === 'en' ? EN_COPY : VI_COPY;
}

export function useDiscoveryAiCopy(): DiscoveryAiCopy {
  const locale = useLocaleStore((state) => state.locale);
  return getDiscoveryAiCopy(locale);
}
