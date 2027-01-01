import type { AppLocale } from '@/i18n';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';

export interface AgileCopy {
  common: {
    save: string;
    cancel: string;
    apply: string;
    reset: string;
    close: string;
    delete: string;
    edit: string;
    retry: string;
    loading: string;
    back: string;
    noBoardTitle: string;
    noBoardBody: string;
    goToBoard: string;
    pointsShort: string;
    tasksShort: string;
    unassigned: string;
    none: string;
    allSprints: string;
    readOnlyArchived: string;
  };
  planning: {
    title: string;
    activeSprint: string;
    plannedSprints: string;
    completedSprints: string;
    backlogTitle: string;
    createSprint: string;
    editSprint: string;
    manageSprint: string;
    startSprint: string;
    completeSprint: string;
    assignTasks: string;
    removeFromSprint: string;
    moveToSprint: string;
    moveUp: string;
    moveDown: string;
    dragHint: string;
    daysLeft: (days: number) => string;
    overdueDays: (days: number) => string;
    dueToday: string;
    noDates: string;
    progressLabel: (doneTasks: number, totalTasks: number, donePts: number, totalPts: number) => string;
    emptyBacklog: string;
    emptySprints: string;
    emptySprintTasks: string;
    reorderFailed: string;
    activeSprintExistsBanner: string;
    createSprintModalTitle: string;
    editSprintModalTitle: string;
    sprintNameLabel: string;
    sprintNamePlaceholder: string;
    sprintGoalLabel: string;
    sprintGoalPlaceholder: string;
    startDateLabel: string;
    endDateLabel: string;
    datePlaceholder: string;
    selectBacklogTasks: string;
    selectedSummary: (count: number, points: number) => string;
    saveSprint: string;
    startModalTitle: string;
    startModalSubtitle: string;
    startGuardWarning: string;
    startConfirm: string;
    completeModalTitle: string;
    completeModalSubtitle: string;
    completedStat: (tasks: number, points: number) => string;
    unfinishedStat: (tasks: number, points: number) => string;
    unfinishedDestinationLabel: string;
    moveToBacklog: string;
    moveToNextSprint: string;
    selectTargetSprint: string;
    noPlannedSprintTarget: string;
    completeConfirm: string;
    validationNameRequired: string;
    validationNameTooLong: string;
    validationGoalTooLong: string;
    validationDateFormat: string;
    validationDateOrder: string;
    validationTargetSprintRequired: string;
    movedToSprintToast: string;
    removedFromSprintToast: string;
    sprintStartedToast: string;
    sprintCompletedToast: string;
    sprintSavedToast: string;
  };
  reports: {
    title: string;
    filterChipThresholds: (maxTasks: number, maxPoints: number) => string;
    burndownTitle: string;
    burndownSubtitle: string;
    metricPoints: string;
    metricTasks: string;
    legendIdeal: string;
    legendActual: string;
    burndownEmpty: string;
    burndownZeroPointsHint: string;
    cfdTitle: string;
    cfdSubtitle: (days: number) => string;
    cfdEmpty: string;
    statusTodo: string;
    statusInProgress: string;
    statusInReview: string;
    statusDone: string;
    durationTitle: string;
    durationSubtitle: (days: number) => string;
    avgCycle: string;
    medianCycle: string;
    p85Cycle: string;
    p85Lead: string;
    cycleTab: string;
    leadTab: string;
    durationEmpty: string;
    workloadTitle: string;
    workloadSubtitle: (maxTasks: number, maxPoints: number) => string;
    workloadEmpty: string;
    overloadBadge: string;
    overdueCount: (count: number) => string;
    filterModalTitle: string;
    filterWindowLabel: string;
    filterSprintLabel: string;
    filterThresholdsLabel: string;
    maxTasksLabel: string;
    maxPointsLabel: string;
    thresholdValidationError: string;
    windowDays: (days: number) => string;
    axisMax: (value: number) => string;
    durationInHours: (value: string) => string;
    durationInDays: (value: string) => string;
  };
  automation: {
    title: string;
    readOnlyBanner: string;
    tabRules: string;
    tabTemplates: string;
    tabRecurring: string;
    newRule: string;
    executionLog: string;
    newTemplate: string;
    newRecurring: string;
    emptyRules: string;
    emptyTemplates: string;
    emptyRecurring: string;
    emptyExecutions: string;
    ruleLimitReached: string;
    templateLimitReached: string;
    recurringLimitReached: string;
    loopGuardNote: string;
    builtInBadge: string;
    useTemplate: string;
    pickColumnTitle: string;
    createdFromTemplate: (taskKey: string) => string;
    deleteRuleTitle: string;
    deleteRuleBody: (name: string) => string;
    deleteTemplateTitle: string;
    deleteTemplateBody: (name: string) => string;
    deleteRecurringTitle: string;
    deleteRecurringBody: (title: string) => string;
    nextRunPrefix: string;
    lastRunPrefix: string;
    enabledLabel: string;
    disabledLabel: string;
    whenLabel: string;
    thenLabel: string;
    saveRule: string;
    saveTemplate: string;
    saveRecurring: string;
    ruleBuilderCreateTitle: string;
    ruleBuilderEditTitle: string;
    ruleNameLabel: string;
    ruleNamePlaceholder: string;
    ruleEnabledToggle: string;
    selectColumnLabel: string;
    selectCategoryLabel: string;
    selectPriorityLabel: string;
    selectAssigneeLabel: string;
    optionalAnyAssignee: string;
    selectLabelLabel: string;
    commentContentLabel: string;
    commentContentPlaceholder: string;
    executionLogTitle: string;
    executionLogSubtitle: string;
    execStatusSuccess: string;
    execStatusLoopGuard: string;
    execStatusFailed: string;
    execDepthLabel: (depth: number) => string;
    execTaskPrefix: string;
    templateCreateTitle: string;
    templateEditTitle: string;
    templateViewTitle: string;
    templateNameLabel: string;
    templateNamePlaceholder: string;
    templateDescLabel: string;
    templateDescPlaceholder: string;
    issueTypeLabel: string;
    priorityLabel: string;
    storyPointsLabel: string;
    checklistLabel: (count: number, max: number) => string;
    checklistPlaceholder: string;
    checklistCount: (count: number) => string;
    checklistAdd: string;
    checklistMaxReached: string;
    recurringCreateTitle: string;
    recurringEditTitle: string;
    recurringTitleLabel: string;
    recurringTitlePlaceholder: string;
    recurringDescLabel: string;
    recurringDescPlaceholder: string;
    cadenceLabel: string;
    cadenceDaily: string;
    cadenceWeekly: string;
    cadenceBiweekly: string;
    cadenceMonthly: string;
    intervalDaysLabel: string;
    dayOfWeekLabel: string;
    dayOfMonthLabel: string;
    nextRunAtLabel: string;
    nextRunAtHelper: string;
    autoCreateToggle: string;
    triggers: Record<string, string>;
    actions: Record<string, string>;
    weekdays: readonly string[];
    validationRuleNameRequired: string;
    validationRuleNameTooLong: string;
    validationColumnRequired: string;
    validationCategoryRequired: string;
    validationPriorityRequired: string;
    validationAssigneeRequired: string;
    validationLabelRequired: string;
    validationCommentRequired: string;
    validationCommentTooLong: string;
    validationTemplateNameRequired: string;
    validationChecklistLimit: string;
    validationChecklistItemTooLong: string;
    validationRecurringTitleRequired: string;
    validationIntervalRange: (min: number, max: number) => string;
    validationDayOfWeek: string;
    validationDayOfMonth: string;
    validationNextRunAt: string;
    forbiddenToast: string;
    savedToast: string;
    deletedToast: string;
    optionalTemplateLabel: string;
  };
}

const VI_COPY: AgileCopy = {
  common: {
    save: 'Lưu',
    cancel: 'Hủy',
    apply: 'Áp dụng',
    reset: 'Đặt lại',
    close: 'Đóng',
    delete: 'Xóa',
    edit: 'Sửa',
    retry: 'Thử lại',
    loading: 'Đang tải…',
    back: 'Quay lại',
    noBoardTitle: 'Chưa chọn bảng công việc',
    noBoardBody: 'Hãy chọn hoặc tạo một bảng trong tab Bảng việc trước khi lập kế hoạch.',
    goToBoard: 'Mở tab Bảng việc',
    pointsShort: 'điểm',
    tasksShort: 'việc',
    unassigned: 'Chưa phân công',
    none: 'Không',
    allSprints: 'Tất cả Sprint',
    readOnlyArchived: 'Bảng đang ở chế độ lưu trữ — chỉ xem.',
  },
  planning: {
    title: 'Kế hoạch',
    activeSprint: 'Sprint đang chạy',
    plannedSprints: 'Sắp tới',
    completedSprints: 'Đã hoàn thành',
    backlogTitle: 'Chưa xếp lịch (Product Backlog)',
    createSprint: 'Tạo Sprint',
    editSprint: 'Chỉnh sửa',
    manageSprint: 'Quản lý',
    startSprint: 'Bắt đầu',
    completeSprint: 'Hoàn thành',
    assignTasks: 'Gắn task',
    removeFromSprint: 'Đưa về Backlog',
    moveToSprint: 'Chuyển vào Sprint',
    moveUp: 'Đẩy lên',
    moveDown: 'Đẩy xuống',
    dragHint: 'Nhấn giữ một thẻ rồi kéo để sắp xếp, hoặc dùng nút Lên / Xuống.',
    daysLeft: (days) => `Còn ${days} ngày`,
    overdueDays: (days) => `Quá hạn ${days} ngày`,
    dueToday: 'Kết thúc hôm nay',
    noDates: 'Chưa đặt lịch',
    progressLabel: (doneTasks, totalTasks, donePts, totalPts) =>
      `${doneTasks}/${totalTasks} việc · ${donePts}/${totalPts} điểm`,
    emptyBacklog: 'Không còn việc nào trong Product Backlog.',
    emptySprints: 'Bảng chưa có Sprint nào. Tạo Sprint đầu tiên để bắt đầu lập kế hoạch.',
    emptySprintTasks: 'Sprint chưa có việc nào.',
    reorderFailed: 'Không thể cập nhật thứ tự Backlog. Đã hoàn tác.',
    activeSprintExistsBanner: 'Hãy kết thúc Sprint hiện tại trước.',
    createSprintModalTitle: 'Tạo Sprint mới',
    editSprintModalTitle: 'Chỉnh sửa Sprint',
    sprintNameLabel: 'Tên Sprint',
    sprintNamePlaceholder: 'VD: Sprint 15 · Agile Mobile',
    sprintGoalLabel: 'Mục tiêu Sprint',
    sprintGoalPlaceholder: 'Tập trung hoàn thiện luồng chính…',
    startDateLabel: 'Ngày bắt đầu',
    endDateLabel: 'Ngày kết thúc',
    datePlaceholder: 'YYYY-MM-DD',
    selectBacklogTasks: 'Chọn việc từ Backlog',
    selectedSummary: (count, points) => `Đã chọn ${count} việc · ${points} điểm`,
    saveSprint: 'Lưu',
    startModalTitle: 'Bắt đầu Sprint',
    startModalSubtitle: 'Xác nhận thời gian và mục tiêu trước khi chạy.',
    startGuardWarning: 'Hãy kết thúc Sprint hiện tại trước.',
    startConfirm: 'Bắt đầu Sprint',
    completeModalTitle: 'Hoàn thành Sprint',
    completeModalSubtitle: 'Chọn nơi chuyển tiếp các công việc chưa xong.',
    completedStat: (tasks, points) => `Hoàn thành: ${tasks} việc · ${points} điểm`,
    unfinishedStat: (tasks, points) => `Chưa xong: ${tasks} việc · ${points} điểm`,
    unfinishedDestinationLabel: 'Đích chuyển tiếp việc chưa xong',
    moveToBacklog: 'Danh sách chờ (Backlog)',
    moveToNextSprint: 'Sprint kế tiếp',
    selectTargetSprint: 'Chọn Sprint sắp tới',
    noPlannedSprintTarget: 'Chưa có Sprint kế tiếp ở trạng thái Sắp tới.',
    completeConfirm: 'Hoàn thành Sprint',
    validationNameRequired: 'Vui lòng nhập tên Sprint.',
    validationNameTooLong: 'Tên Sprint tối đa 120 ký tự.',
    validationGoalTooLong: 'Mục tiêu tối đa 1.000 ký tự.',
    validationDateFormat: 'Ngày phải có định dạng YYYY-MM-DD.',
    validationDateOrder: 'Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.',
    validationTargetSprintRequired: 'Vui lòng chọn Sprint kế tiếp.',
    movedToSprintToast: 'Đã chuyển việc vào Sprint.',
    removedFromSprintToast: 'Đã đưa việc về Backlog.',
    sprintStartedToast: 'Đã bắt đầu Sprint.',
    sprintCompletedToast: 'Đã hoàn thành Sprint.',
    sprintSavedToast: 'Đã lưu thông tin Sprint.',
  },
  reports: {
    title: 'Báo cáo',
    windowDays: (days) => `${days} ngày`,
    axisMax: (value) => `Tối đa ${value}`,
    durationInHours: (value) => `${value} giờ`,
    durationInDays: (value) => `${value} ngày`,
    filterChipThresholds: (maxTasks, maxPoints) => `Ngưỡng: ${maxTasks}v / ${maxPoints}đ`,
    burndownTitle: 'Việc còn lại (Burndown)',
    burndownSubtitle: 'So sánh đường lý tưởng và tiến độ thực tế',
    metricPoints: 'Điểm',
    metricTasks: 'Số việc',
    legendIdeal: 'Lý tưởng (Ideal)',
    legendActual: 'Thực tế (Actual)',
    burndownEmpty: 'Chưa có dữ liệu Burndown cho lựa chọn này.',
    burndownZeroPointsHint: 'Sprint chưa có điểm ước lượng nên biểu đồ chưa có số liệu.',
    cfdTitle: 'Tiến độ theo ngày (CFD)',
    cfdSubtitle: (days) => `Phân bố 4 trạng thái trong ${days} ngày gần nhất`,
    cfdEmpty: 'Chưa đủ dữ liệu luồng công việc.',
    statusTodo: 'Cần làm',
    statusInProgress: 'Đang làm',
    statusInReview: 'Chờ duyệt',
    statusDone: 'Hoàn thành',
    durationTitle: 'Cycle & Lead Time',
    durationSubtitle: (days) => `Phân tích thời gian hoàn tất (${days} ngày)`,
    avgCycle: 'Trung bình',
    medianCycle: 'Trung vị',
    p85Cycle: 'P85 xử lý',
    p85Lead: 'P85 tổng',
    cycleTab: 'Cycle Time',
    leadTab: 'Lead Time',
    durationEmpty: 'Chưa có việc hoàn thành trong khoảng thời gian này.',
    workloadTitle: 'Tải công việc thành viên',
    workloadSubtitle: (maxTasks, maxPoints) =>
      `Cảnh báo quá tải khi > ${maxTasks} việc hoặc > ${maxPoints} điểm`,
    workloadEmpty: 'Chưa có công việc đang mở được phân công.',
    overloadBadge: 'Quá tải',
    overdueCount: (count) => `${count} quá hạn`,
    filterModalTitle: 'Lọc báo cáo & ngưỡng quá tải',
    filterWindowLabel: 'Khoảng thời gian',
    filterSprintLabel: 'Sprint',
    filterThresholdsLabel: 'Ngưỡng cảnh báo quá tải',
    maxTasksLabel: 'Số việc tối đa / người',
    maxPointsLabel: 'Điểm tối đa / người',
    thresholdValidationError: 'Nhập số nguyên hợp lệ (việc: 1–500, điểm: 1–1000).',
  },
  automation: {
    title: 'Tự động hóa',
    readOnlyBanner: 'Chỉ quản trị viên và chủ sở hữu được chỉnh sửa.',
    tabRules: 'Quy tắc',
    tabTemplates: 'Mẫu thẻ',
    tabRecurring: 'Lịch lặp',
    newRule: 'Quy tắc mới',
    executionLog: 'Nhật ký chạy',
    newTemplate: 'Mẫu mới',
    newRecurring: 'Lịch mới',
    emptyRules: 'Chưa có quy tắc tự động hóa nào.',
    emptyTemplates: 'Chưa có mẫu thẻ nào.',
    emptyRecurring: 'Chưa có lịch tạo thẻ định kỳ nào.',
    emptyExecutions: 'Chưa có bản ghi chạy quy tắc nào.',
    ruleLimitReached: 'Bảng đã đạt giới hạn tối đa 50 quy tắc tự động hóa.',
    templateLimitReached: 'Bảng đã đạt giới hạn tối đa 30 mẫu thẻ tùy chỉnh.',
    recurringLimitReached: 'Bảng đã đạt giới hạn tối đa 30 lịch lặp.',
    loopGuardNote: 'Quy tắc này có thể kích hoạt quy tắc khác, tối đa 3 cấp.',
    builtInBadge: 'Mặc định',
    useTemplate: 'Tạo thẻ',
    pickColumnTitle: 'Chọn cột tạo thẻ từ mẫu',
    createdFromTemplate: (taskKey) => `Đã tạo thẻ ${taskKey} từ mẫu.`,
    deleteRuleTitle: 'Xóa quy tắc tự động?',
    deleteRuleBody: (name) => `Quy tắc "${name}" sẽ bị xóa vĩnh viễn khỏi bảng.`,
    deleteTemplateTitle: 'Xóa mẫu thẻ?',
    deleteTemplateBody: (name) => `Mẫu "${name}" sẽ bị xóa khỏi bảng.`,
    deleteRecurringTitle: 'Xóa lịch lặp?',
    deleteRecurringBody: (title) => `Lịch "${title}" sẽ ngừng tạo thẻ tự động.`,
    nextRunPrefix: 'Chạy kế tiếp',
    lastRunPrefix: 'Lần gần nhất',
    enabledLabel: 'Đang bật',
    disabledLabel: 'Đang tắt',
    whenLabel: 'Khi',
    thenLabel: 'Thì',
    saveRule: 'Lưu quy tắc',
    saveTemplate: 'Lưu mẫu',
    saveRecurring: 'Lưu lịch',
    ruleBuilderCreateTitle: 'Tạo quy tắc tự động',
    ruleBuilderEditTitle: 'Sửa quy tắc tự động',
    ruleNameLabel: 'Tên quy tắc',
    ruleNamePlaceholder: 'VD: Đẩy ưu tiên khi vào cột Chờ duyệt',
    ruleEnabledToggle: 'Bật ngay',
    selectColumnLabel: 'Chọn cột',
    selectCategoryLabel: 'Chọn trạng thái (Category)',
    selectPriorityLabel: 'Chọn mức ưu tiên',
    selectAssigneeLabel: 'Chọn người phụ trách',
    optionalAnyAssignee: 'Bất kỳ ai',
    selectLabelLabel: 'Chọn nhãn (Label)',
    commentContentLabel: 'Nội dung bình luận',
    commentContentPlaceholder: 'Nhập bình luận tự động (tối đa 1.000 ký tự)…',
    executionLogTitle: 'Hoạt động gần đây',
    executionLogSubtitle: 'Tối đa 50 lần thực thi gần nhất của toàn bảng',
    execStatusSuccess: 'SUCCESS',
    execStatusLoopGuard: 'SKIPPED · LOOP_GUARD',
    execStatusFailed: 'FAILED',
    execDepthLabel: (depth) => `Độ sâu ${depth}/3`,
    execTaskPrefix: 'Task',
    templateCreateTitle: 'Tạo mẫu thẻ',
    templateEditTitle: 'Sửa mẫu thẻ',
    templateViewTitle: 'Chi tiết mẫu mặc định',
    templateNameLabel: 'Tên mẫu',
    templateNamePlaceholder: 'VD: Mẫu báo lỗi mobile',
    templateDescLabel: 'Mô tả mẫu',
    templateDescPlaceholder: 'Nội dung mô tả điền sẵn…',
    issueTypeLabel: 'Loại việc',
    priorityLabel: 'Mức ưu tiên',
    storyPointsLabel: 'Story Points',
    checklistLabel: (count, max) => `Việc cần làm (${count}/${max})`,
    checklistPlaceholder: 'Thêm mục kiểm tra…',
    checklistCount: (count) => `${count} việc cần làm`,
    checklistAdd: 'Thêm',
    checklistMaxReached: 'Đã đạt giới hạn 20 mục kiểm tra.',
    recurringCreateTitle: 'Tạo lịch lặp mới',
    recurringEditTitle: 'Sửa lịch lặp',
    recurringTitleLabel: 'Tiêu đề thẻ mẫu',
    recurringTitlePlaceholder: 'VD: Kiểm tra Sentry hàng tuần',
    recurringDescLabel: 'Mô tả',
    recurringDescPlaceholder: 'Nội dung thẻ tự động tạo…',
    cadenceLabel: 'Tần suất',
    cadenceDaily: 'Hàng ngày',
    cadenceWeekly: 'Hàng tuần',
    cadenceBiweekly: '2 tuần một lần',
    cadenceMonthly: 'Hàng tháng',
    intervalDaysLabel: 'Mỗi bao nhiêu ngày (1–30)',
    dayOfWeekLabel: 'Thứ trong tuần',
    dayOfMonthLabel: 'Ngày trong tháng (1–28)',
    nextRunAtLabel: 'Thời điểm chạy kế tiếp (UTC ISO)',
    nextRunAtHelper: 'VD: 2026-12-28T09:00:00Z (để trống để máy chủ tự tính)',
    autoCreateToggle: 'Tự động tạo thẻ',
    triggers: {
      TASK_CREATED: 'Khi tạo thẻ',
      TASK_MOVED_TO_COLUMN: 'Khi chuyển tới cột',
      TASK_MOVED_TO_CATEGORY: 'Khi chuyển trạng thái',
      TASK_PRIORITY_CHANGED: 'Khi đổi ưu tiên',
      TASK_ASSIGNED: 'Khi giao việc',
      CHECKLIST_COMPLETED: 'Khi xong checklist',
    },
    actions: {
      MOVE_TO_COLUMN: 'Chuyển tới cột',
      SET_PRIORITY: 'Đặt ưu tiên',
      ASSIGN_USER: 'Giao cho',
      ADD_LABEL: 'Gắn nhãn',
      ADD_COMMENT: 'Thêm bình luận',
    },
    weekdays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
    validationRuleNameRequired: 'Vui lòng nhập tên quy tắc.',
    validationRuleNameTooLong: 'Tên quy tắc tối đa 120 ký tự.',
    validationColumnRequired: 'Vui lòng chọn cột trên bảng.',
    validationCategoryRequired: 'Vui lòng chọn nhóm trạng thái.',
    validationPriorityRequired: 'Vui lòng chọn mức ưu tiên.',
    validationAssigneeRequired: 'Vui lòng chọn người phụ trách.',
    validationLabelRequired: 'Vui lòng chọn nhãn tồn tại trên bảng.',
    validationCommentRequired: 'Vui lòng nhập nội dung bình luận.',
    validationCommentTooLong: 'Nội dung bình luận tối đa 1.000 ký tự.',
    validationTemplateNameRequired: 'Vui lòng nhập tên mẫu thẻ.',
    validationChecklistLimit: 'Tối đa 20 mục kiểm tra cho mỗi mẫu.',
    validationChecklistItemTooLong: 'Mỗi mục kiểm tra tối đa 200 ký tự.',
    validationRecurringTitleRequired: 'Vui lòng nhập tiêu đề thẻ mẫu.',
    validationIntervalRange: (min, max) => `Khoảng lặp phải từ ${min} đến ${max}.`,
    validationDayOfWeek: 'Chọn một thứ trong tuần (1–7).',
    validationDayOfMonth: 'Ngày trong tháng phải từ 1 đến 28.',
    validationNextRunAt: 'Thời điểm chạy kế tiếp không đúng định dạng ISO.',
    forbiddenToast: 'Chỉ quản trị viên và chủ sở hữu được chỉnh sửa.',
    savedToast: 'Đã lưu thay đổi.',
    deletedToast: 'Đã xóa mục đã chọn.',
    optionalTemplateLabel: 'Gắn mẫu thẻ (tùy chọn)',
  },
};

const EN_COPY: AgileCopy = {
  common: {
    save: 'Save',
    cancel: 'Cancel',
    apply: 'Apply',
    reset: 'Reset',
    close: 'Close',
    delete: 'Delete',
    edit: 'Edit',
    retry: 'Retry',
    loading: 'Loading…',
    back: 'Back',
    noBoardTitle: 'No board selected',
    noBoardBody: 'Select or create a board in the Board tab before planning.',
    goToBoard: 'Open Board tab',
    pointsShort: 'pts',
    tasksShort: 'tasks',
    unassigned: 'Unassigned',
    none: 'None',
    allSprints: 'All Sprints',
    readOnlyArchived: 'This board is archived — read-only.',
  },
  planning: {
    title: 'Planning',
    activeSprint: 'Active Sprint',
    plannedSprints: 'Planned',
    completedSprints: 'Completed',
    backlogTitle: 'Product Backlog',
    createSprint: 'Create Sprint',
    editSprint: 'Edit',
    manageSprint: 'Manage',
    startSprint: 'Start',
    completeSprint: 'Complete',
    assignTasks: 'Assign tasks',
    removeFromSprint: 'Move to Backlog',
    moveToSprint: 'Move to Sprint',
    moveUp: 'Move Up',
    moveDown: 'Move Down',
    dragHint: 'Press and hold a card, then drag to reorder, or use the Move Up / Down buttons.',
    daysLeft: (days) => `${days}d left`,
    overdueDays: (days) => `${days}d overdue`,
    dueToday: 'Ends today',
    noDates: 'No dates set',
    progressLabel: (doneTasks, totalTasks, donePts, totalPts) =>
      `${doneTasks}/${totalTasks} tasks · ${donePts}/${totalPts} pts`,
    emptyBacklog: 'No unscheduled tasks in the Product Backlog.',
    emptySprints: 'No sprints yet. Create your first sprint to start planning.',
    emptySprintTasks: 'No tasks assigned to this sprint.',
    reorderFailed: 'Could not update backlog rank. Reverted.',
    activeSprintExistsBanner: 'Complete the current active sprint first.',
    createSprintModalTitle: 'Create Sprint',
    editSprintModalTitle: 'Edit Sprint',
    sprintNameLabel: 'Sprint Name',
    sprintNamePlaceholder: 'e.g. Sprint 15 · Mobile Agile',
    sprintGoalLabel: 'Sprint Goal',
    sprintGoalPlaceholder: 'Focus on shipping the core flow…',
    startDateLabel: 'Start Date',
    endDateLabel: 'End Date',
    datePlaceholder: 'YYYY-MM-DD',
    selectBacklogTasks: 'Select Backlog Tasks',
    selectedSummary: (count, points) => `Selected ${count} tasks · ${points} pts`,
    saveSprint: 'Save',
    startModalTitle: 'Start Sprint',
    startModalSubtitle: 'Confirm schedule and goal before starting.',
    startGuardWarning: 'Complete the current active sprint first.',
    startConfirm: 'Start Sprint',
    completeModalTitle: 'Complete Sprint',
    completeModalSubtitle: 'Choose where to move unfinished tasks.',
    completedStat: (tasks, points) => `Done: ${tasks} tasks · ${points} pts`,
    unfinishedStat: (tasks, points) => `Unfinished: ${tasks} tasks · ${points} pts`,
    unfinishedDestinationLabel: 'Carryover destination',
    moveToBacklog: 'Product Backlog',
    moveToNextSprint: 'Next Planned Sprint',
    selectTargetSprint: 'Select next sprint',
    noPlannedSprintTarget: 'No planned sprint is available as a target.',
    completeConfirm: 'Complete Sprint',
    validationNameRequired: 'Sprint name is required.',
    validationNameTooLong: 'Sprint name must be at most 120 characters.',
    validationGoalTooLong: 'Sprint goal must be at most 1,000 characters.',
    validationDateFormat: 'Date must use YYYY-MM-DD format.',
    validationDateOrder: 'End date must be on or after start date.',
    validationTargetSprintRequired: 'Select a target planned sprint.',
    movedToSprintToast: 'Task moved to sprint.',
    removedFromSprintToast: 'Task moved back to backlog.',
    sprintStartedToast: 'Sprint started.',
    sprintCompletedToast: 'Sprint completed.',
    sprintSavedToast: 'Sprint saved.',
  },
  reports: {
    title: 'Reports',
    windowDays: (days) => `${days}d`,
    axisMax: (value) => `Max: ${value}`,
    durationInHours: (value) => `${value}h`,
    durationInDays: (value) => `${value}d`,
    filterChipThresholds: (maxTasks, maxPoints) => `Limits: ${maxTasks}t / ${maxPoints}p`,
    burndownTitle: 'Burndown',
    burndownSubtitle: 'Ideal vs actual remaining work',
    metricPoints: 'Points',
    metricTasks: 'Tasks',
    legendIdeal: 'Ideal',
    legendActual: 'Actual',
    burndownEmpty: 'No burndown data for this selection.',
    burndownZeroPointsHint: 'This sprint has no estimated points, so the chart has no data yet.',
    cfdTitle: 'Cumulative Flow (CFD)',
    cfdSubtitle: (days) => `4-status distribution over the last ${days} days`,
    cfdEmpty: 'Not enough workflow history yet.',
    statusTodo: 'To Do',
    statusInProgress: 'In Progress',
    statusInReview: 'In Review',
    statusDone: 'Done',
    durationTitle: 'Cycle & Lead Time',
    durationSubtitle: (days) => `Completion timing (${days} days)`,
    avgCycle: 'Average',
    medianCycle: 'Median',
    p85Cycle: 'P85 Cycle',
    p85Lead: 'P85 Lead',
    cycleTab: 'Cycle Time',
    leadTab: 'Lead Time',
    durationEmpty: 'No completed tasks in this window.',
    workloadTitle: 'Member Workload',
    workloadSubtitle: (maxTasks, maxPoints) =>
      `Overload warning when > ${maxTasks} tasks or > ${maxPoints} pts`,
    workloadEmpty: 'No active assigned tasks.',
    overloadBadge: 'Overloaded',
    overdueCount: (count) => `${count} overdue`,
    filterModalTitle: 'Report Filters & Thresholds',
    filterWindowLabel: 'Date Window',
    filterSprintLabel: 'Sprint',
    filterThresholdsLabel: 'Overload Thresholds',
    maxTasksLabel: 'Max tasks / member',
    maxPointsLabel: 'Max points / member',
    thresholdValidationError: 'Enter valid integers (tasks: 1–500, points: 1–1000).',
  },
  automation: {
    title: 'Automation',
    readOnlyBanner: 'Only workspace admins and owners can edit.',
    tabRules: 'Rules',
    tabTemplates: 'Templates',
    tabRecurring: 'Recurring',
    newRule: 'New Rule',
    executionLog: 'Execution Log',
    newTemplate: 'New Template',
    newRecurring: 'New Schedule',
    emptyRules: 'No automation rules yet.',
    emptyTemplates: 'No task templates yet.',
    emptyRecurring: 'No recurring schedules yet.',
    emptyExecutions: 'No execution records yet.',
    ruleLimitReached: 'This board reached the maximum of 50 automation rules.',
    templateLimitReached: 'This board reached the maximum of 30 custom templates.',
    recurringLimitReached: 'This board reached the maximum of 30 recurring schedules.',
    loopGuardNote: 'A rule can trigger other rules, up to 3 levels deep.',
    builtInBadge: 'Built-in',
    useTemplate: 'Create Task',
    pickColumnTitle: 'Choose target column',
    createdFromTemplate: (taskKey) => `Created task ${taskKey} from template.`,
    deleteRuleTitle: 'Delete automation rule?',
    deleteRuleBody: (name) => `Rule "${name}" will be permanently removed.`,
    deleteTemplateTitle: 'Delete task template?',
    deleteTemplateBody: (name) => `Template "${name}" will be removed from this board.`,
    deleteRecurringTitle: 'Delete recurring schedule?',
    deleteRecurringBody: (title) => `Schedule "${title}" will stop creating tasks.`,
    nextRunPrefix: 'Next run',
    lastRunPrefix: 'Last run',
    enabledLabel: 'Enabled',
    disabledLabel: 'Disabled',
    whenLabel: 'When',
    thenLabel: 'Then',
    saveRule: 'Save Rule',
    saveTemplate: 'Save Template',
    saveRecurring: 'Save Schedule',
    ruleBuilderCreateTitle: 'New Automation Rule',
    ruleBuilderEditTitle: 'Edit Automation Rule',
    ruleNameLabel: 'Rule Name',
    ruleNamePlaceholder: 'e.g. Escalate priority in In Review',
    ruleEnabledToggle: 'Enable immediately',
    selectColumnLabel: 'Column',
    selectCategoryLabel: 'Status Category',
    selectPriorityLabel: 'Priority',
    selectAssigneeLabel: 'Assignee',
    optionalAnyAssignee: 'Any member',
    selectLabelLabel: 'Label',
    commentContentLabel: 'Comment Text',
    commentContentPlaceholder: 'Automated comment (max 1,000 chars)…',
    executionLogTitle: 'Recent Activity',
    executionLogSubtitle: 'Latest 50 executions across this board',
    execStatusSuccess: 'SUCCESS',
    execStatusLoopGuard: 'SKIPPED · LOOP_GUARD',
    execStatusFailed: 'FAILED',
    execDepthLabel: (depth) => `Depth ${depth}/3`,
    execTaskPrefix: 'Task',
    templateCreateTitle: 'New Task Template',
    templateEditTitle: 'Edit Task Template',
    templateViewTitle: 'Built-in Template Details',
    templateNameLabel: 'Template Name',
    templateNamePlaceholder: 'e.g. Mobile Bug Report',
    templateDescLabel: 'Description Template',
    templateDescPlaceholder: 'Prefilled markdown description…',
    issueTypeLabel: 'Issue Type',
    priorityLabel: 'Priority',
    storyPointsLabel: 'Story Points',
    checklistLabel: (count, max) => `Checklist (${count}/${max})`,
    checklistCount: (count) => `${count} checklist ${count === 1 ? 'item' : 'items'}`,
    checklistPlaceholder: 'Add checklist item…',
    checklistAdd: 'Add',
    checklistMaxReached: 'Maximum of 20 checklist items reached.',
    recurringCreateTitle: 'New Recurring Schedule',
    recurringEditTitle: 'Edit Recurring Schedule',
    recurringTitleLabel: 'Task Title',
    recurringTitlePlaceholder: 'e.g. Weekly Sentry triage',
    recurringDescLabel: 'Description',
    recurringDescPlaceholder: 'Description for generated tasks…',
    cadenceLabel: 'Cadence',
    cadenceDaily: 'Daily',
    cadenceWeekly: 'Weekly',
    cadenceBiweekly: 'Biweekly',
    cadenceMonthly: 'Monthly',
    intervalDaysLabel: 'Repeat every N days (1–30)',
    dayOfWeekLabel: 'Day of Week',
    dayOfMonthLabel: 'Day of Month (1–28)',
    nextRunAtLabel: 'Next Run At (UTC ISO)',
    nextRunAtHelper: 'e.g. 2026-12-28T09:00:00Z (leave blank to auto-compute)',
    autoCreateToggle: 'Auto-create tasks',
    triggers: {
      TASK_CREATED: 'Task created',
      TASK_MOVED_TO_COLUMN: 'Moved to column',
      TASK_MOVED_TO_CATEGORY: 'Moved to category',
      TASK_PRIORITY_CHANGED: 'Priority changed',
      TASK_ASSIGNED: 'Task assigned',
      CHECKLIST_COMPLETED: 'Checklist completed',
    },
    actions: {
      MOVE_TO_COLUMN: 'Move to column',
      SET_PRIORITY: 'Set priority',
      ASSIGN_USER: 'Assign user',
      ADD_LABEL: 'Add label',
      ADD_COMMENT: 'Add comment',
    },
    weekdays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    validationRuleNameRequired: 'Rule name is required.',
    validationRuleNameTooLong: 'Rule name must be at most 120 characters.',
    validationColumnRequired: 'Select a board column.',
    validationCategoryRequired: 'Select a status category.',
    validationPriorityRequired: 'Select a priority level.',
    validationAssigneeRequired: 'Select a workspace member.',
    validationLabelRequired: 'Select an existing board label.',
    validationCommentRequired: 'Comment text is required.',
    validationCommentTooLong: 'Comment text must be at most 1,000 characters.',
    validationTemplateNameRequired: 'Template name is required.',
    validationChecklistLimit: 'Maximum 20 checklist items per template.',
    validationChecklistItemTooLong: 'Each checklist item must be at most 200 characters.',
    validationRecurringTitleRequired: 'Task title is required.',
    validationIntervalRange: (min, max) => `Interval must be between ${min} and ${max}.`,
    validationDayOfWeek: 'Select a day of the week (1–7).',
    validationDayOfMonth: 'Day of month must be between 1 and 28.',
    validationNextRunAt: 'Next run timestamp must be a valid ISO date-time.',
    forbiddenToast: 'Only workspace admins and owners can edit.',
    savedToast: 'Changes saved.',
    deletedToast: 'Item deleted.',
    optionalTemplateLabel: 'Task Template (optional)',
  },
};

export function getAgileCopy(locale: AppLocale): AgileCopy {
  return locale === 'en' ? EN_COPY : VI_COPY;
}

export function useAgileCopy(): AgileCopy {
  const locale = useLocaleStore((state) => state.locale);
  return getAgileCopy(locale);
}

const AGILE_ERROR_MESSAGES: Record<string, Record<AppLocale, string>> = {
  ACTIVE_SPRINT_EXISTS: {
    vi: 'Bảng đã có một Sprint đang chạy. Hãy kết thúc Sprint hiện tại trước.',
    en: 'This board already has an active sprint. Complete it before starting another.',
  },
  INVALID_SPRINT_STATE: {
    vi: 'Trạng thái Sprint không hợp lệ cho thao tác này.',
    en: 'The sprint state does not allow this action.',
  },
  INVALID_TARGET_SPRINT: {
    vi: 'Sprint đích phải ở trạng thái Sắp tới và thuộc cùng bảng.',
    en: 'Target sprint must be a PLANNED sprint on the same board.',
  },
  TARGET_SPRINT_REQUIRED: {
    vi: 'Vui lòng chọn Sprint kế tiếp để chuyển việc chưa xong.',
    en: 'Select a target sprint for unfinished tasks.',
  },
  AUTOMATION_FORBIDDEN: {
    vi: 'Chỉ quản trị viên và chủ sở hữu được chỉnh sửa quy tắc tự động hóa.',
    en: 'Only workspace admins and owners can manage automation rules.',
  },
  TASK_TEMPLATE_FORBIDDEN: {
    vi: 'Chỉ quản trị viên và chủ sở hữu được chỉnh sửa mẫu thẻ.',
    en: 'Only workspace admins and owners can manage task templates.',
  },
  RECURRING_TASK_FORBIDDEN: {
    vi: 'Chỉ quản trị viên và chủ sở hữu được chỉnh sửa lịch lặp.',
    en: 'Only workspace admins and owners can manage recurring schedules.',
  },
  AUTOMATION_RULE_LIMIT_REACHED: {
    vi: 'Bảng đã đạt giới hạn tối đa 50 quy tắc tự động hóa.',
    en: 'This board reached the maximum of 50 automation rules.',
  },
  TASK_TEMPLATE_LIMIT_REACHED: {
    vi: 'Bảng đã đạt giới hạn tối đa 30 mẫu thẻ tùy chỉnh.',
    en: 'This board reached the maximum of 30 custom templates.',
  },
  RECURRING_TASK_LIMIT_REACHED: {
    vi: 'Bảng đã đạt giới hạn tối đa 30 lịch lặp.',
    en: 'This board reached the maximum of 30 recurring schedules.',
  },
  BOARD_ARCHIVED: {
    vi: 'Bảng đã được lưu trữ. Vui lòng khôi phục bảng trước khi chỉnh sửa.',
    en: 'This board is archived. Restore it before making changes.',
  },
  INVALID_TRIGGER_CONFIG: {
    vi: 'Cấu hình điều kiện kích hoạt (Trigger) chưa hợp lệ.',
    en: 'Trigger configuration is invalid.',
  },
  INVALID_ACTION_CONFIG: {
    vi: 'Cấu hình hành động (Action) chưa hợp lệ.',
    en: 'Action configuration is invalid.',
  },
  INVALID_RECURRENCE_CONFIG: {
    vi: 'Cấu hình tần suất lặp chưa hợp lệ.',
    en: 'Recurrence configuration is invalid.',
  },
};

export function resolveAgileErrorMessage(
  error: unknown,
  locale: AppLocale,
): string | null {
  if (error instanceof ApiError && error.code) {
    const mapped = AGILE_ERROR_MESSAGES[error.code];
    if (mapped) {
      return mapped[locale];
    }
  }
  return getErrorMessage(error, locale);
}
