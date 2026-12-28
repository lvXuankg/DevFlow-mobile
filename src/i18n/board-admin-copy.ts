import { getCurrentLocale, type AppLocale } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';

export interface BoardAdminCopy {
  settings: {
    archivedNotice: string;
    restoredNotice: string;
    savedNotice: string;
    updateFailed: string;
    deleteFailed: string;
    descriptionTooLong: (max: number) => string;
    title: string;
    loading: string;
    readOnly: string;
    archivedHint: string;
    infoHeading: string;
    archivedBadge: string;
    descriptionPlaceholder: string;
    archiveTitle: string;
    archiveHint: string;
    dangerTitle: string;
    dangerConfirmHint: string;
    dangerPlaceholder: string;
    dangerInputLabel: string;
    deleteCta: string;
  };
  common: {
    boardNameRequired: string;
    boardNameTooLong: (max: number) => string;
    invalidBoardId: string;
    retry: string;
    boardNameLabel: string;
    descriptionLabel: string;
    saveChanges: string;
    daysUnit: string;
    add: string;
    cancel: string;
    cardsUnit: string;
    save: string;
  };
  export: {
    cancelledNotice: string;
    dialogTitleCsv: string;
    dialogTitlePdf: string;
    shareUnavailable: (filename: string) => string;
    exportedNotice: (filename: string) => string;
    timeoutError: string;
    rateLimitedSeconds: (seconds: number) => string;
    rateLimited: string;
    failed: string;
    title: string;
    rangeLabel: string;
    includeArchived: string;
    includeArchivedHint: string;
    limitsTitle: string;
    limitsPrefix: string;
    limitsCards: string;
    limitsSeconds: string;
    generating: string;
    cancel: string;
    exportCsv: string;
    exportPdf: string;
  };
  customFields: {
    optionCount: (count: number) => string;
    numberDescription: string;
    dateDescription: string;
    textDescription: (max: number) => string;
    selectHint: (max: number) => string;
    numberHint: string;
    dateHint: string;
    textHint: (max: number) => string;
    forbidden: string;
    limitReached: string;
    createFailed: string;
    updateFailed: string;
    deleteFailed: string;
    optionRequired: string;
    optionTooLong: (max: number) => string;
    optionLimit: (max: number) => string;
    optionDuplicate: string;
    nameRequired: string;
    selectNeedsOption: string;
    titleCount: (count: number, max: number) => string;
    titleEmpty: string;
    readOnly: string;
    loading: string;
    empty: string;
    required: string;
    optional: string;
    editField: (name: string) => string;
    deleteField: (name: string) => string;
    addCta: string;
    editTitle: string;
    addTitle: string;
    createCta: string;
    nameLabel: string;
    namePlaceholder: string;
    typeLabel: string;
    optionsHeading: string;
    optionPlaceholder: string;
    removeOption: (option: string) => string;
    requiredHint: string;
    requiredToggleLabel: string;
    deleteTitle: string;
    deleteBody: (name: string) => string;
    deleteCta: string;
  };
  insights: {
    activity: {
      taskCreated: (target: string) => string;
      taskMovedBetween: (target: string, from: string, to: string) => string;
      taskMoved: (target: string) => string;
      taskUpdated: (target: string) => string;
      taskArchived: (target: string) => string;
      taskRestored: (target: string) => string;
      taskDeleted: (target: string) => string;
      commentCreated: (target: string) => string;
      commentUpdated: (target: string) => string;
      commentDeleted: (target: string) => string;
      columnCreated: (target: string) => string;
      columnUpdated: (target: string) => string;
      columnDeleted: (target: string) => string;
      boardUpdated: string;
    };
    priority: {
      urgent: string;
      high: string;
      medium: string;
      low: string;
    };
    segmentTodo: string;
    segmentInProgress: string;
    segmentInReview: string;
    segmentDone: string;
    title: string;
    reload: string;
    tabProgress: string;
    tabActivity: string;
    loadingProgress: string;
    kpiDone: string;
    kpiInProgress: string;
    doingUnit: string;
    reviewUnit: string;
    kpiTodo: string;
    openUnit: string;
    kpiAttention: string;
    overdueUnit: string;
    unassignedUnit: string;
    statusHeading: string;
    seriesHeading: string;
    maxLabel: string;
    legendCreated: string;
    gitAutoMoves: (count: number) => string;
    seriesEmpty: string;
    dayAccessibilityLabel: (day: string, created: number, completed: number) => string;
    priorityHeading: string;
    doneUnit: string;
    openShortUnit: string;
    loadingActivity: string;
    activityEmpty: string;
    changedFields: string;
    loadMore: string;
  };
  labels: {
    nameTaken: string;
    limitReached: string;
    forbidden: string;
    createFailed: string;
    updateFailed: string;
    deleteFailed: string;
    nameRequired: string;
    nameTooLong: (max: number) => string;
    invalidColor: string;
    titleCount: (count: number, max: number) => string;
    titleEmpty: string;
    readOnly: string;
    namePlaceholder: string;
    newNameLabel: string;
    colorHeading: string;
    pickColor: (hex: string) => string;
    loading: string;
    empty: string;
    editLabel: (name: string) => string;
    deleteLabel: (name: string) => string;
    editTitle: string;
    nameLabel: string;
    pickEditColor: (hex: string) => string;
    deleteTitle: string;
    deleteBody: (name: string) => string;
    deleteCta: string;
  };
  createBoard: {
    descriptionTooLong: (max: number) => string;
    failed: string;
    title: string;
    namePlaceholder: string;
    nameCounter: (count: number, max: number) => string;
    descriptionPlaceholder: string;
    layoutLabel: string;
    layoutFourColumns: string;
    layoutFourColumnsHint: string;
    layoutEmpty: string;
    layoutEmptyHint: string;
  };
  archived: {
    restoredNotice: (taskKey: string) => string;
    versionConflict: string;
    restoreFailed: string;
    titleCount: (count: number) => string;
    titleEmpty: string;
    searchPlaceholder: string;
    searchLabel: string;
    readOnly: string;
    loading: string;
    noMatch: string;
    empty: string;
    restoreCta: string;
    archivedAt: string;
    loadMore: string;
  };
  menu: {
    title: string;
    archivedBadge: string;
    listLabel: (board: string) => string;
    plan: string;
    reports: string;
    automation: string;
    insights: string;
    archived: string;
    labels: string;
    customFields: string;
    export: string;
    settings: string;
  };
}

const vi: BoardAdminCopy = {
  settings: {
    archivedNotice: 'Đã lưu trữ bảng.',
    restoredNotice: 'Đã khôi phục bảng.',
    savedNotice: 'Đã lưu thay đổi.',
    updateFailed: 'Không thể cập nhật cài đặt bảng.',
    deleteFailed: 'Không thể xóa vĩnh viễn bảng.',
    descriptionTooLong: (max) => `Mô tả tối đa ${max} ký tự.`,
    title: 'Cài đặt bảng',
    loading: 'Đang tải cài đặt bảng…',
    readOnly: 'Bạn chỉ có quyền xem cài đặt bảng. Liên hệ quản trị viên để chỉnh sửa hoặc xóa.',
    archivedHint: 'Bảng đang lưu trữ. Hãy khôi phục bảng trước khi chỉnh sửa tên hoặc mô tả.',
    infoHeading: 'Thông tin bảng',
    archivedBadge: 'Đã lưu trữ',
    descriptionPlaceholder: 'Thêm mô tả cho bảng…',
    archiveTitle: 'Lưu trữ bảng',
    archiveHint: 'Bạn có thể khôi phục bảng sau.',
    dangerTitle: 'Xóa vĩnh viễn',
    dangerConfirmHint: 'Nhập chính xác tên bảng để xác nhận xóa.',
    dangerPlaceholder: 'Nhập tên bảng…',
    dangerInputLabel: 'Xác nhận tên bảng để xóa',
    deleteCta: 'Xóa vĩnh viễn bảng',
  },
  common: {
    boardNameRequired: 'Vui lòng nhập tên bảng.',
    boardNameTooLong: (max) => `Tên bảng tối đa ${max} ký tự.`,
    invalidBoardId: 'Không tìm thấy mã bảng hợp lệ.',
    retry: 'Thử lại',
    boardNameLabel: 'Tên bảng *',
    descriptionLabel: 'Mô tả',
    saveChanges: 'Lưu thay đổi',
    daysUnit: 'ngày',
    add: 'Thêm',
    cancel: 'Hủy',
    cardsUnit: 'thẻ',
    save: 'Lưu',
  },
  export: {
    cancelledNotice: 'Đã hủy xuất báo cáo.',
    dialogTitleCsv: 'Xuất báo cáo CSV',
    dialogTitlePdf: 'Xuất báo cáo PDF',
    shareUnavailable: (filename) => `Đã tạo tệp ${filename}, nhưng thiết bị không hỗ trợ hộp thoại chia sẻ.`,
    exportedNotice: (filename) => `Đã xuất tệp ${filename}.`,
    timeoutError: 'Xuất báo cáo vượt quá 60 giây. Hãy thu hẹp khoảng thời gian.',
    rateLimitedSeconds: (seconds) => `Bạn thao tác quá nhanh (429). Vui lòng thử lại sau ${seconds} giây.`,
    rateLimited: 'Bạn thao tác quá nhanh (429). Vui lòng thử lại sau ít phút.',
    failed: 'Không thể xuất báo cáo. Vui lòng thử lại.',
    title: 'Xuất báo cáo',
    rangeLabel: 'Thời gian',
    includeArchived: 'Gồm cả thẻ đã lưu trữ',
    includeArchivedHint: 'Bao gồm dữ liệu các thẻ đã đưa vào kho lưu trữ.',
    limitsTitle: 'Giới hạn & bảo mật xuất tệp',
    limitsPrefix: 'Tối đa',
    limitsCards: 'thẻ (thêm dòng Notice nếu vượt ngưỡng) · Thời gian chờ tối đa',
    limitsSeconds: 'giây · CSV tự động gắn UTF-8 BOM và chống chèn công thức (=, +, -, @).',
    generating: 'Đang tạo tệp báo cáo',
    cancel: 'Hủy xuất',
    exportCsv: 'Xuất CSV',
    exportPdf: 'Xuất PDF',
  },
  customFields: {
    optionCount: (count) => `${count} lựa chọn`,
    numberDescription: 'Số (tối đa 4 số thập phân)',
    dateDescription: 'Ngày ISO-8601',
    textDescription: (max) => `Văn bản / URL · Tối đa ${max} ký tự`,
    selectHint: (max) => `Nhập các lựa chọn không trùng lặp (tối đa ${max} mục).`,
    numberHint: 'Hỗ trợ số thực tối đa 4 chữ số thập phân (±999.999.999.999,9999).',
    dateHint: 'Lưu giá trị ngày theo định dạng YYYY-MM-DD.',
    textHint: (max) => `Hỗ trợ văn bản tự do hoặc URL (tối đa ${max} ký tự).`,
    forbidden: 'Chỉ quản trị viên hoặc chủ sở hữu mới có thể quản lý trường tùy chỉnh.',
    limitReached: 'Đã đạt giới hạn 20 trường tùy chỉnh.',
    createFailed: 'Không thể tạo trường tùy chỉnh.',
    updateFailed: 'Không thể cập nhật trường tùy chỉnh.',
    deleteFailed: 'Không thể xóa trường tùy chỉnh.',
    optionRequired: 'Lựa chọn không được để trống.',
    optionTooLong: (max) => `Mỗi lựa chọn tối đa ${max} ký tự.`,
    optionLimit: (max) => `Tối đa ${max} lựa chọn.`,
    optionDuplicate: 'Lựa chọn này đã tồn tại.',
    nameRequired: 'Vui lòng nhập tên trường.',
    selectNeedsOption: 'Trường SELECT cần ít nhất 1 lựa chọn hợp lệ.',
    titleCount: (count, max) => `Trường tùy chỉnh (${count}/${max})`,
    titleEmpty: 'Trường tùy chỉnh (0/20)',
    readOnly: 'Bạn chỉ có quyền xem trường tùy chỉnh. Liên hệ quản trị viên để thay đổi.',
    loading: 'Đang tải trường tùy chỉnh…',
    empty: 'Chưa có trường tùy chỉnh nào.',
    required: 'Bắt buộc',
    optional: 'Không bắt buộc',
    editField: (name) => `Sửa trường ${name}`,
    deleteField: (name) => `Xóa trường ${name}`,
    addCta: 'Thêm trường',
    editTitle: 'Sửa trường tùy chỉnh',
    addTitle: 'Thêm trường tùy chỉnh',
    createCta: 'Tạo trường',
    nameLabel: 'Tên trường *',
    namePlaceholder: 'Ví dụ: Môi trường, Liên kết lỗi Sentry',
    typeLabel: 'Loại dữ liệu',
    optionsHeading: 'Danh sách lựa chọn (',
    optionPlaceholder: 'Nhập lựa chọn mới…',
    removeOption: (option) => `Xóa lựa chọn ${option}`,
    requiredHint: 'Yêu cầu nhập giá trị khi cập nhật công việc.',
    requiredToggleLabel: 'Bắt buộc nhập trường này',
    deleteTitle: 'Xóa trường tùy chỉnh?',
    deleteBody: (name) => `Trường "${name}" và toàn bộ dữ liệu liên quan sẽ bị xóa vĩnh viễn.`,
    deleteCta: 'Xóa trường',
  },
  insights: {
    activity: {
      taskCreated: (target) => `Tạo thẻ${target}`,
      taskMovedBetween: (target, from, to) => `Chuyển${target}: ${from} → ${to}`,
      taskMoved: (target) => `Di chuyển${target}`,
      taskUpdated: (target) => `Cập nhật${target}`,
      taskArchived: (target) => `Lưu trữ${target}`,
      taskRestored: (target) => `Khôi phục${target}`,
      taskDeleted: (target) => `Xóa${target}`,
      commentCreated: (target) => `Bình luận mới${target}`,
      commentUpdated: (target) => `Sửa bình luận${target}`,
      commentDeleted: (target) => `Xóa bình luận${target}`,
      columnCreated: (target) => `Thêm cột${target}`,
      columnUpdated: (target) => `Cập nhật cột${target}`,
      columnDeleted: (target) => `Xóa cột${target}`,
      boardUpdated: 'Cập nhật bảng',
    },
    priority: {
      urgent: 'Khẩn cấp',
      high: 'Cao',
      medium: 'Trung bình',
      low: 'Thấp',
    },
    segmentTodo: 'Chờ',
    segmentInProgress: 'Đang làm',
    segmentInReview: 'Duyệt',
    segmentDone: 'Xong',
    title: 'Tiến độ và hoạt động',
    reload: 'Tải lại dữ liệu',
    tabProgress: 'Tiến độ',
    tabActivity: 'Hoạt động',
    loadingProgress: 'Đang tải số liệu tiến độ…',
    kpiDone: 'Hoàn thành',
    kpiInProgress: 'Đang thực hiện',
    doingUnit: 'làm ·',
    reviewUnit: 'duyệt',
    kpiTodo: 'Cần làm',
    openUnit: 'đang mở',
    kpiAttention: 'Cần chú ý',
    overdueUnit: 'trễ ·',
    unassignedUnit: 'chưa giao',
    statusHeading: 'Trạng thái',
    seriesHeading: 'Thẻ mới và đã xong trong',
    maxLabel: 'Tối đa',
    legendCreated: 'Tạo mới',
    gitAutoMoves: (count) => `Git tự chuyển: ${count}`,
    seriesEmpty: 'Chưa có dữ liệu biến động trong khoảng thời gian này.',
    dayAccessibilityLabel: (day, created, completed) => `${day}: ${created} tạo mới, ${completed} hoàn thành`,
    priorityHeading: 'Theo mức độ ưu tiên',
    doneUnit: 'xong ·',
    openShortUnit: 'mở',
    loadingActivity: 'Đang tải lịch sử hoạt động…',
    activityEmpty: 'Chưa có hoạt động nào trên bảng này.',
    changedFields: 'Trường thay đổi:',
    loadMore: 'Xem thêm hoạt động',
  },
  labels: {
    nameTaken: 'Tên nhãn này đã tồn tại trên bảng.',
    limitReached: 'Đã đạt giới hạn 50 nhãn trên mỗi bảng.',
    forbidden: 'Bạn không có quyền quản lý nhãn trên bảng này.',
    createFailed: 'Không thể tạo nhãn mới.',
    updateFailed: 'Không thể cập nhật nhãn.',
    deleteFailed: 'Không thể xóa nhãn.',
    nameRequired: 'Vui lòng nhập tên nhãn.',
    nameTooLong: (max) => `Tên nhãn tối đa ${max} ký tự.`,
    invalidColor: 'Mã màu nhãn phải theo định dạng #RRGGBB.',
    titleCount: (count, max) => `Nhãn (${count}/${max})`,
    titleEmpty: 'Nhãn (0/50)',
    readOnly: 'Bạn chỉ có quyền xem danh sách nhãn.',
    namePlaceholder: 'Tên nhãn mới…',
    newNameLabel: 'Tên nhãn mới',
    colorHeading: 'Màu nhãn (',
    pickColor: (hex) => `Chọn màu ${hex}`,
    loading: 'Đang tải danh sách nhãn…',
    empty: 'Chưa có nhãn nào trên bảng này.',
    editLabel: (name) => `Sửa nhãn ${name}`,
    deleteLabel: (name) => `Xóa nhãn ${name}`,
    editTitle: 'Sửa nhãn',
    nameLabel: 'Tên nhãn *',
    pickEditColor: (hex) => `Chọn màu sửa ${hex}`,
    deleteTitle: 'Xóa nhãn này khỏi bảng?',
    deleteBody: (name) => `Nhãn "${name}" sẽ bị gỡ khỏi toàn bộ thẻ trên bảng.`,
    deleteCta: 'Xóa nhãn',
  },
  createBoard: {
    descriptionTooLong: (max) => `Mô tả bảng tối đa ${max} ký tự.`,
    failed: 'Không thể tạo bảng mới. Vui lòng thử lại.',
    title: 'Tạo bảng',
    namePlaceholder: 'Ví dụ: Sprint 15 · Thanh toán',
    nameCounter: (count, max) => `${count}/${max} ký tự`,
    descriptionPlaceholder: 'Mục tiêu hoặc phạm vi công việc của bảng…',
    layoutLabel: 'Bố cục',
    layoutFourColumns: 'Tạo sẵn 4 cột',
    layoutFourColumnsHint: 'Cần làm · Đang làm · Chờ duyệt · Hoàn thành',
    layoutEmpty: 'Bảng trống',
    layoutEmptyHint: 'Tự thêm cột theo quy trình của đội ngũ.',
  },
  archived: {
    restoredNotice: (taskKey) => `Đã khôi phục ${taskKey}.`,
    versionConflict: 'Thẻ đã thay đổi phiên bản (HTTP 412). Danh sách đang được tải lại.',
    restoreFailed: 'Không thể khôi phục thẻ.',
    titleCount: (count) => `Thẻ đã lưu trữ (${count})`,
    titleEmpty: 'Thẻ đã lưu trữ (0)',
    searchPlaceholder: 'Tìm thẻ đã lưu trữ…',
    searchLabel: 'Tìm thẻ đã lưu trữ',
    readOnly: 'Bảng đang lưu trữ hoặc bạn chưa có quyền khôi phục thẻ.',
    loading: 'Đang tải thẻ đã lưu trữ…',
    noMatch: 'Không tìm thấy thẻ lưu trữ phù hợp.',
    empty: 'Không có thẻ nào đang lưu trữ.',
    restoreCta: 'Khôi phục',
    archivedAt: 'Lưu trữ lúc',
    loadMore: 'Xem thêm',
  },
  menu: {
    title: 'Tùy chọn bảng',
    archivedBadge: 'Bảng đã lưu trữ',
    listLabel: (board) => `Tùy chọn bảng ${board}`,
    plan: 'Lên kế hoạch',
    reports: 'Báo cáo',
    automation: 'Tự động hóa',
    insights: 'Tiến độ và hoạt động',
    archived: 'Thẻ đã lưu trữ',
    labels: 'Nhãn',
    customFields: 'Trường tùy chỉnh',
    export: 'Xuất dữ liệu',
    settings: 'Cài đặt bảng',
  },
};

const en: BoardAdminCopy = {
  settings: {
    archivedNotice: 'Board archived.',
    restoredNotice: 'Board restored.',
    savedNotice: 'Changes saved.',
    updateFailed: 'Unable to update board settings.',
    deleteFailed: 'Unable to delete the board permanently.',
    descriptionTooLong: (max) => `Description can have up to ${max} characters.`,
    title: 'Board settings',
    loading: 'Loading board settings…',
    readOnly: 'You can only view board settings. Contact an admin to edit or delete this board.',
    archivedHint: 'This board is archived. Restore it before editing its name or description.',
    infoHeading: 'Board details',
    archivedBadge: 'Archived',
    descriptionPlaceholder: 'Add a board description…',
    archiveTitle: 'Archive board',
    archiveHint: 'You can restore this board later.',
    dangerTitle: 'Delete permanently',
    dangerConfirmHint: 'Type the exact board name to confirm deletion.',
    dangerPlaceholder: 'Enter board name…',
    dangerInputLabel: 'Confirm board name to delete',
    deleteCta: 'Delete board permanently',
  },
  common: {
    boardNameRequired: 'Enter a board name.',
    boardNameTooLong: (max) => `Board name can have up to ${max} characters.`,
    invalidBoardId: 'No valid board ID was found.',
    retry: 'Try again',
    boardNameLabel: 'Board name *',
    descriptionLabel: 'Description',
    saveChanges: 'Save changes',
    daysUnit: 'days',
    add: 'Add',
    cancel: 'Cancel',
    cardsUnit: 'cards',
    save: 'Save',
  },
  export: {
    cancelledNotice: 'Export cancelled.',
    dialogTitleCsv: 'Export CSV report',
    dialogTitlePdf: 'Export PDF report',
    shareUnavailable: (filename) => `Created ${filename}, but this device has no share dialog.`,
    exportedNotice: (filename) => `Exported ${filename}.`,
    timeoutError: 'Export exceeded 60 seconds. Try a shorter range.',
    rateLimitedSeconds: (seconds) => `Too many requests (429). Try again in ${seconds} seconds.`,
    rateLimited: 'Too many requests (429). Try again in a few minutes.',
    failed: 'Unable to export the report. Try again.',
    title: 'Export report',
    rangeLabel: 'Time range',
    includeArchived: 'Include archived cards',
    includeArchivedHint: 'Adds data from cards that have been archived.',
    limitsTitle: 'Export limits & security',
    limitsPrefix: 'Up to',
    limitsCards: 'cards (a Notice row is added past the limit) · Times out after',
    limitsSeconds: 'seconds · CSV files include a UTF-8 BOM and formula injection protection (=, +, -, @).',
    generating: 'Generating report file',
    cancel: 'Cancel export',
    exportCsv: 'Export CSV',
    exportPdf: 'Export PDF',
  },
  customFields: {
    optionCount: (count) => `${count} ${count === 1 ? 'option' : 'options'}`,
    numberDescription: 'Number (up to 4 decimal places)',
    dateDescription: 'ISO-8601 date',
    textDescription: (max) => `Text / URL · Up to ${max} characters`,
    selectHint: (max) => `Enter unique options (up to ${max}).`,
    numberHint: 'Accepts decimals with up to 4 fraction digits (±999,999,999,999.9999).',
    dateHint: 'Stores dates in YYYY-MM-DD format.',
    textHint: (max) => `Accepts free text or a URL (up to ${max} characters).`,
    forbidden: 'Only admins or owners can manage custom fields.',
    limitReached: 'Reached the limit of 20 custom fields.',
    createFailed: 'Unable to create the custom field.',
    updateFailed: 'Unable to update the custom field.',
    deleteFailed: 'Unable to delete the custom field.',
    optionRequired: 'Option cannot be empty.',
    optionTooLong: (max) => `Each option can have up to ${max} characters.`,
    optionLimit: (max) => `Up to ${max} options.`,
    optionDuplicate: 'This option already exists.',
    nameRequired: 'Enter a field name.',
    selectNeedsOption: 'A SELECT field needs at least 1 valid option.',
    titleCount: (count, max) => `Custom fields (${count}/${max})`,
    titleEmpty: 'Custom fields (0/20)',
    readOnly: 'You can only view custom fields. Contact an admin to make changes.',
    loading: 'Loading custom fields…',
    empty: 'No custom fields yet.',
    required: 'Required',
    optional: 'Optional',
    editField: (name) => `Edit field ${name}`,
    deleteField: (name) => `Delete field ${name}`,
    addCta: 'Add field',
    editTitle: 'Edit custom field',
    addTitle: 'Add custom field',
    createCta: 'Create field',
    nameLabel: 'Field name *',
    namePlaceholder: 'Example: Environment, Sentry issue link',
    typeLabel: 'Data type',
    optionsHeading: 'Options (',
    optionPlaceholder: 'Enter a new option…',
    removeOption: (option) => `Remove option ${option}`,
    requiredHint: 'A value is needed when the task is updated.',
    requiredToggleLabel: 'Make this field required',
    deleteTitle: 'Delete custom field?',
    deleteBody: (name) => `Field "${name}" and all of its data will be permanently deleted.`,
    deleteCta: 'Delete field',
  },
  insights: {
    activity: {
      taskCreated: (target) => `Created card${target}`,
      taskMovedBetween: (target, from, to) => `Moved${target}: ${from} → ${to}`,
      taskMoved: (target) => `Moved${target}`,
      taskUpdated: (target) => `Updated${target}`,
      taskArchived: (target) => `Archived${target}`,
      taskRestored: (target) => `Restored${target}`,
      taskDeleted: (target) => `Deleted${target}`,
      commentCreated: (target) => `New comment on${target}`,
      commentUpdated: (target) => `Edited comment on${target}`,
      commentDeleted: (target) => `Deleted comment on${target}`,
      columnCreated: (target) => `Added column${target}`,
      columnUpdated: (target) => `Updated column${target}`,
      columnDeleted: (target) => `Deleted column${target}`,
      boardUpdated: 'Updated board',
    },
    priority: {
      urgent: 'Urgent',
      high: 'High',
      medium: 'Medium',
      low: 'Low',
    },
    segmentTodo: 'To do',
    segmentInProgress: 'In progress',
    segmentInReview: 'Review',
    segmentDone: 'Done',
    title: 'Progress & activity',
    reload: 'Reload data',
    tabProgress: 'Progress',
    tabActivity: 'Activity',
    loadingProgress: 'Loading progress data…',
    kpiDone: 'Done',
    kpiInProgress: 'In progress',
    doingUnit: 'active ·',
    reviewUnit: 'in review',
    kpiTodo: 'To do',
    openUnit: 'open',
    kpiAttention: 'Needs attention',
    overdueUnit: 'overdue ·',
    unassignedUnit: 'unassigned',
    statusHeading: 'Status',
    seriesHeading: 'Created and completed in',
    maxLabel: 'Max',
    legendCreated: 'Created',
    gitAutoMoves: (count) => `Moved by Git: ${count}`,
    seriesEmpty: 'No activity in this time range.',
    dayAccessibilityLabel: (day, created, completed) => `${day}: ${created} created, ${completed} completed`,
    priorityHeading: 'By priority',
    doneUnit: 'done ·',
    openShortUnit: 'open',
    loadingActivity: 'Loading activity history…',
    activityEmpty: 'No activity on this board yet.',
    changedFields: 'Changed fields:',
    loadMore: 'Show more activity',
  },
  labels: {
    nameTaken: 'This label name already exists on the board.',
    limitReached: 'Reached the limit of 50 labels per board.',
    forbidden: 'You do not have permission to manage labels on this board.',
    createFailed: 'Unable to create the label.',
    updateFailed: 'Unable to update the label.',
    deleteFailed: 'Unable to delete the label.',
    nameRequired: 'Enter a label name.',
    nameTooLong: (max) => `Label name can have up to ${max} characters.`,
    invalidColor: 'Label color must use the #RRGGBB format.',
    titleCount: (count, max) => `Labels (${count}/${max})`,
    titleEmpty: 'Labels (0/50)',
    readOnly: 'You can only view labels.',
    namePlaceholder: 'New label name…',
    newNameLabel: 'New label name',
    colorHeading: 'Label color (',
    pickColor: (hex) => `Choose color ${hex}`,
    loading: 'Loading labels…',
    empty: 'No labels on this board yet.',
    editLabel: (name) => `Edit label ${name}`,
    deleteLabel: (name) => `Delete label ${name}`,
    editTitle: 'Edit label',
    nameLabel: 'Label name *',
    pickEditColor: (hex) => `Choose new color ${hex}`,
    deleteTitle: 'Delete this label from the board?',
    deleteBody: (name) => `Label "${name}" will be removed from every card on the board.`,
    deleteCta: 'Delete label',
  },
  createBoard: {
    descriptionTooLong: (max) => `Board description can have up to ${max} characters.`,
    failed: 'Unable to create the board. Try again.',
    title: 'Create board',
    namePlaceholder: 'Example: Sprint 15 · Payments',
    nameCounter: (count, max) => `${count}/${max} characters`,
    descriptionPlaceholder: 'The goal or scope of this board…',
    layoutLabel: 'Layout',
    layoutFourColumns: 'Start with 4 columns',
    layoutFourColumnsHint: 'To do · In progress · In review · Done',
    layoutEmpty: 'Empty board',
    layoutEmptyHint: 'Add columns that match your team workflow.',
  },
  archived: {
    restoredNotice: (taskKey) => `Restored ${taskKey}.`,
    versionConflict: 'This card has a newer version (HTTP 412). Reloading the list.',
    restoreFailed: 'Unable to restore the card.',
    titleCount: (count) => `Archived cards (${count})`,
    titleEmpty: 'Archived cards (0)',
    searchPlaceholder: 'Search archived cards…',
    searchLabel: 'Search archived cards',
    readOnly: 'This board is archived, or you do not have permission to restore cards.',
    loading: 'Loading archived cards…',
    noMatch: 'No matching archived cards.',
    empty: 'No archived cards yet.',
    restoreCta: 'Restore',
    archivedAt: 'Archived',
    loadMore: 'Show more',
  },
  menu: {
    title: 'Board options',
    archivedBadge: 'Board archived',
    listLabel: (board) => `Board options for ${board}`,
    plan: 'Plan',
    reports: 'Reports',
    automation: 'Automation',
    insights: 'Progress & activity',
    archived: 'Archived cards',
    labels: 'Labels',
    customFields: 'Custom fields',
    export: 'Export data',
    settings: 'Board settings',
  },
};

/** Non-hook access for helpers that run outside render (event handlers, lib code). */
export function getBoardAdminCopy(locale: AppLocale = getCurrentLocale()): BoardAdminCopy {
  return locale === 'en' ? en : vi;
}

export function useBoardAdminCopy(): BoardAdminCopy {
  return getBoardAdminCopy(useLocaleStore((state) => state.locale));
}
