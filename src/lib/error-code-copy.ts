import type { AppLocale } from '@/i18n';

export interface ErrorCodeCopy {
  vi: string;
  en: string;
  /** The same request may succeed later without the user changing anything. */
  retryable?: boolean;
}

/**
 * User-facing copy for business-rule `ProblemDetail.code` values raised by the
 * backend modules. Codes that also drive app behaviour (sign-out, ETag conflict,
 * rate-limit countdown) live in `error-messages.ts`.
 */
export const BUSINESS_ERROR_COPY: Record<string, ErrorCodeCopy> = {
  // Account, sign-in methods & sessions
  INVALID_CURRENT_PASSWORD: {
    vi: 'Mật khẩu hiện tại không đúng.',
    en: 'Your current password is incorrect.',
  },
  PASSWORD_NOT_SET: {
    vi: 'Tài khoản chưa có mật khẩu. Hãy dùng “Quên mật khẩu” để tạo mật khẩu mới.',
    en: 'This account has no password yet. Use “Forgot password” to set one.',
  },
  MFA_ALREADY_ENABLED: {
    vi: 'Tài khoản đã bật xác thực hai lớp.',
    en: 'Two-factor authentication is already on for this account.',
  },
  MFA_ENROLLMENT_INVALID: {
    vi: 'Phiên thiết lập xác thực hai lớp không còn hiệu lực. Vui lòng thiết lập lại từ đầu.',
    en: 'This authenticator setup is no longer available. Please start again.',
  },
  GITHUB_NOT_LINKED: {
    vi: 'Tài khoản của bạn chưa liên kết GitHub.',
    en: 'Your account is not linked to GitHub.',
  },
  PASSWORD_REAUTH_REQUIRED: {
    vi: 'Tài khoản này có mật khẩu. Hãy xác nhận bằng mật khẩu.',
    en: 'This account has a password. Confirm with your password instead.',
  },
  OAUTH_URL_REJECTED: {
    vi: 'Liên kết xác thực GitHub không hợp lệ nên đã bị chặn. Vui lòng thử lại.',
    en: 'The GitHub link was invalid and has been blocked. Please try again.',
  },
  LAST_SIGN_IN_METHOD: {
    vi: 'Đây là cách đăng nhập duy nhất của bạn. Hãy đặt mật khẩu trước khi hủy liên kết.',
    en: 'This is your only sign-in method. Set a password before disconnecting it.',
  },
  SESSION_NOT_FOUND: {
    vi: 'Phiên đăng nhập này đã kết thúc hoặc không tồn tại.',
    en: 'This session has already ended or does not exist.',
  },
  ACCESS_TOKEN_NOT_FOUND: {
    vi: 'Mã truy cập này không tồn tại hoặc đã bị thu hồi.',
    en: 'This access token does not exist or was already revoked.',
  },
  TOKEN_LIMIT_REACHED: {
    vi: 'Bạn đã đạt số mã truy cập tối đa. Hãy thu hồi mã không dùng trước khi tạo mã mới.',
    en: 'You have reached the access token limit. Revoke an unused token first.',
  },
  WORKSPACE_OWNERSHIP_TRANSFER_REQUIRED: {
    vi: 'Bạn đang sở hữu không gian làm việc còn thành viên khác. Hãy chuyển quyền sở hữu hoặc xóa không gian đó trước.',
    en: 'You still own a workspace with other members. Transfer or delete it first.',
  },

  // Tasks
  TASK_NOT_FOUND: {
    vi: 'Công việc không tồn tại hoặc đã bị xóa.',
    en: 'This task does not exist or was deleted.',
  },
  TASK_ARCHIVED: {
    vi: 'Công việc đã được lưu trữ. Hãy khôi phục trước khi chỉnh sửa.',
    en: 'This task is archived. Restore it before making changes.',
  },
  TASK_LIMIT_REACHED: {
    vi: 'Bảng đã đạt số công việc tối đa.',
    en: 'This board has reached its task limit.',
  },
  TARGET_FULL: {
    vi: 'Cột đích đã đủ số công việc cho phép. Hãy chọn cột khác.',
    en: 'The destination column is full. Choose another column.',
  },
  INVALID_MOVE: {
    vi: 'Không thể chuyển công việc tới vị trí này. Hãy tải lại bảng rồi thử lại.',
    en: 'The task cannot be moved there. Reload the board and try again.',
  },
  ASSIGNEE_LIMIT_EXCEEDED: {
    vi: 'Mỗi công việc có tối đa 10 người phụ trách.',
    en: 'A task can have at most 10 assignees.',
  },
  INVALID_ASSIGNEE: {
    vi: 'Người được chọn không thể nhận công việc này.',
    en: 'The selected person cannot be assigned to this task.',
  },
  ASSIGNEE_NOT_MEMBER: {
    vi: 'Người phụ trách phải là thành viên của không gian làm việc.',
    en: 'Assignees must be members of this workspace.',
  },
  WATCHER_LIMIT_REACHED: {
    vi: 'Công việc đã đạt số người theo dõi tối đa.',
    en: 'This task has reached its watcher limit.',
  },
  TASK_DEPENDENCY_CYCLE: {
    vi: 'Hai thẻ không thể chờ nhau. Hãy chọn thẻ khác.',
    en: 'Two tasks cannot wait on each other. Choose another task.',
  },
  TASK_LINK_ALREADY_EXISTS: {
    vi: 'Hai thẻ này đã được liên kết với nhau.',
    en: 'These tasks are already linked.',
  },
  TASK_LINK_LIMIT_REACHED: {
    vi: 'Công việc đã đạt số liên kết tối đa.',
    en: 'This task has reached its link limit.',
  },
  TASK_SELF_LINK: {
    vi: 'Không thể liên kết thẻ với chính nó.',
    en: 'A task cannot be linked to itself.',
  },
  CHECKLIST_LIMIT_REACHED: {
    vi: 'Danh sách kiểm tra đã đạt số mục tối đa.',
    en: 'This checklist has reached its item limit.',
  },
  INVALID_DATE_RANGE: {
    vi: 'Ngày bắt đầu phải trước hoặc trùng ngày đến hạn.',
    en: 'The start date must be on or before the due date.',
  },
  INVALID_STORY_POINTS: {
    vi: 'Điểm ước lượng không hợp lệ.',
    en: 'The story point value is not valid.',
  },
  BULK_LIMIT_EXCEEDED: {
    vi: 'Bạn đã chọn quá nhiều công việc cho một lần thao tác.',
    en: 'Too many tasks were selected for one action.',
  },
  DATA_CONFLICT: {
    vi: 'Dữ liệu vừa thay đổi ở nơi khác. Hãy tải lại rồi thử lại.',
    en: 'This data was just changed elsewhere. Reload and try again.',
    retryable: true,
  },

  // Boards, columns, labels, fields & automation
  BOARD_ARCHIVED: {
    vi: 'Bảng đã được lưu trữ nên chỉ có thể xem.',
    en: 'This board is archived and can only be viewed.',
  },
  BOARD_BUSY: {
    vi: 'Bảng đang được cập nhật. Hãy tải lại bảng rồi thử lại.',
    en: 'The board is being updated. Refresh it and try again.',
    retryable: true,
  },
  COLUMN_NOT_EMPTY: {
    vi: 'Cột vẫn còn công việc. Hãy chuyển hoặc xóa chúng trước.',
    en: 'This column still has tasks. Move or delete them first.',
  },
  COLUMN_LIMIT_REACHED: {
    vi: 'Mỗi bảng có tối đa 100 cột.',
    en: 'A board can have at most 100 columns.',
  },
  LABEL_NAME_TAKEN: {
    vi: 'Tên nhãn đã được dùng trong bảng này.',
    en: 'This label name is already used on the board.',
  },
  LABEL_LIMIT_REACHED: {
    vi: 'Mỗi bảng có tối đa 50 nhãn.',
    en: 'A board can have at most 50 labels.',
  },
  TASK_LABEL_LIMIT_REACHED: {
    vi: 'Mỗi công việc có tối đa 10 nhãn.',
    en: 'A task can have at most 10 labels.',
  },
  FILTER_PRESET_NAME_TAKEN: {
    vi: 'Tên bộ lọc đã tồn tại.',
    en: 'A saved filter with this name already exists.',
  },
  FILTER_PRESET_LIMIT_REACHED: {
    vi: 'Bạn đã đạt số bộ lọc được lưu tối đa.',
    en: 'You have reached the saved filter limit.',
  },
  CUSTOM_FIELD_LIMIT_REACHED: {
    vi: 'Mỗi bảng có tối đa 20 trường tùy chỉnh.',
    en: 'A board can have at most 20 custom fields.',
  },
  CUSTOM_FIELD_NAME_TAKEN: {
    vi: 'Tên trường tùy chỉnh đã tồn tại trong bảng.',
    en: 'A custom field with this name already exists on the board.',
  },
  CUSTOM_FIELD_NAME_REQUIRED: {
    vi: 'Vui lòng nhập tên trường tùy chỉnh.',
    en: 'Enter a custom field name.',
  },
  CUSTOM_FIELD_NAME_TOO_LONG: {
    vi: 'Tên trường tùy chỉnh quá dài.',
    en: 'The custom field name is too long.',
  },
  CUSTOM_FIELD_REQUIRED: {
    vi: 'Còn trường tùy chỉnh bắt buộc chưa được nhập.',
    en: 'A required custom field is missing a value.',
  },
  CUSTOM_FIELD_TYPE_MISMATCH: {
    vi: 'Giá trị không đúng kiểu của trường tùy chỉnh.',
    en: 'The value does not match the custom field type.',
  },
  CUSTOM_FIELD_VALUE_TOO_LONG: {
    vi: 'Giá trị của trường tùy chỉnh quá dài.',
    en: 'The custom field value is too long.',
  },
  CUSTOM_FIELD_NUMBER_OUT_OF_RANGE: {
    vi: 'Giá trị số nằm ngoài khoảng cho phép.',
    en: 'The number is outside the allowed range.',
  },
  CUSTOM_FIELD_FORBIDDEN: {
    vi: 'Chỉ quản trị viên hoặc chủ sở hữu được quản lý trường tùy chỉnh.',
    en: 'Only admins or owners can manage custom fields.',
  },
  AUTOMATION_FORBIDDEN: {
    vi: 'Bạn không có quyền quản lý quy tắc tự động của bảng.',
    en: 'You do not have permission to manage board automations.',
  },
  AUTOMATION_RULE_LIMIT_REACHED: {
    vi: 'Mỗi bảng có tối đa 50 quy tắc tự động.',
    en: 'A board can have at most 50 automation rules.',
  },
  RECURRING_TASK_LIMIT_REACHED: {
    vi: 'Bảng đã đạt số công việc định kỳ tối đa.',
    en: 'This board has reached its recurring task limit.',
  },
  TASK_TEMPLATE_NAME_TAKEN: {
    vi: 'Tên mẫu công việc đã tồn tại.',
    en: 'A task template with this name already exists.',
  },
  TASK_TEMPLATE_LIMIT_REACHED: {
    vi: 'Bảng đã đạt số mẫu công việc tối đa.',
    en: 'This board has reached its task template limit.',
  },

  // Sprints
  ACTIVE_SPRINT_EXISTS: {
    vi: 'Bảng đang có một sprint hoạt động. Hãy hoàn thành sprint đó trước.',
    en: 'This board already has an active sprint. Complete it first.',
  },
  INVALID_SPRINT_STATE: {
    vi: 'Trạng thái sprint hiện tại không cho phép thao tác này.',
    en: 'This action is not available in the current sprint state.',
  },
  TARGET_SPRINT_REQUIRED: {
    vi: 'Hãy chọn sprint nhận các công việc chưa hoàn thành.',
    en: 'Choose a sprint for the unfinished tasks.',
  },
  INVALID_TARGET_SPRINT: {
    vi: 'Không thể chuyển công việc sang sprint đã chọn.',
    en: 'Tasks cannot be moved to the selected sprint.',
  },
  SPRINT_LIMIT_REACHED: {
    vi: 'Bảng đã đạt số sprint tối đa.',
    en: 'This board has reached its sprint limit.',
  },

  // Workspaces, members & GitHub repositories
  WORKSPACE_ADMIN_REQUIRED: {
    vi: 'Chỉ quản trị viên hoặc chủ sở hữu mới thực hiện được thao tác này.',
    en: 'Only workspace admins or owners can do this.',
  },
  WORKSPACE_LIMIT_REACHED: {
    vi: 'Bạn đã đạt số không gian làm việc tối đa.',
    en: 'You have reached the workspace limit.',
  },
  WORKSPACE_NAME_MISMATCH: {
    vi: 'Tên xác nhận không khớp với tên không gian làm việc.',
    en: 'The confirmation does not match the workspace name.',
  },
  WORKSPACE_OWNER_REMOVAL_FORBIDDEN: {
    vi: 'Không thể xóa chủ sở hữu khỏi không gian làm việc.',
    en: 'The workspace owner cannot be removed.',
  },
  WORKSPACE_OWNER_ROLE_IMMUTABLE: {
    vi: 'Không thể đổi vai trò của chủ sở hữu.',
    en: 'The workspace owner role cannot be changed.',
  },
  INVITATION_ALREADY_PENDING: {
    vi: 'Email này đã có lời mời đang chờ phản hồi.',
    en: 'This email already has a pending invitation.',
  },
  INVITATION_LIMIT_REACHED: {
    vi: 'Có quá nhiều lời mời đang chờ. Hãy thu hồi bớt trước khi mời thêm.',
    en: 'There are too many pending invitations. Revoke some first.',
  },
  INVITATION_NOT_FOUND: {
    vi: 'Lời mời không tồn tại hoặc đã bị thu hồi.',
    en: 'This invitation does not exist or was revoked.',
  },
  REPOSITORY_ALREADY_CONNECTED: {
    vi: 'Kho mã nguồn này đã được kết nối.',
    en: 'This repository is already connected.',
  },
  REPOSITORY_SECRET_NOT_MANAGED: {
    vi: 'Kết nối cũ này dùng khóa do hệ thống quản lý nên không thể đổi khóa tại đây.',
    en: 'This legacy connection uses a deployment-managed secret and cannot be rotated here.',
  },
  SECRET_STORAGE_UNAVAILABLE: {
    vi: 'Chưa thể lưu khóa webhook lúc này. Vui lòng thử lại sau.',
    en: 'Webhook secrets cannot be stored right now. Please try again later.',
    retryable: true,
  },
  GITCI_DATA_UNAVAILABLE: {
    vi: 'Chưa tải được dữ liệu Git và CI. Vui lòng thử lại sau.',
    en: 'Git and CI data is unavailable right now. Please try again later.',
    retryable: true,
  },

  // Attachments
  WORKSPACE_STORAGE_QUOTA_EXCEEDED: {
    vi: 'Không gian làm việc đã hết dung lượng lưu trữ.',
    en: 'This workspace has run out of storage.',
  },
  TASK_ATTACHMENT_LIMIT_REACHED: {
    vi: 'Công việc đã đạt số tệp đính kèm tối đa.',
    en: 'This task has reached its attachment limit.',
  },
  UPLOAD_EXPIRED: {
    vi: 'Lượt tải lên đã hết hạn. Vui lòng chọn tệp và tải lại.',
    en: 'This upload has expired. Choose the file and upload it again.',
    retryable: true,
  },
  UPLOAD_NOT_FOUND: {
    vi: 'Máy chủ chưa nhận được tệp. Vui lòng tải lên lại.',
    en: 'The server did not receive the file. Please upload it again.',
    retryable: true,
  },
  EMPTY_FILE: {
    vi: 'Tệp đã chọn không có nội dung.',
    en: 'The selected file is empty.',
  },
  MIME_TYPE_MISMATCH: {
    vi: 'Nội dung tệp không khớp với định dạng của tệp.',
    en: 'The file content does not match its file type.',
  },
  UNSUPPORTED_FILE_TYPE: {
    vi: 'Định dạng tệp này không được hỗ trợ.',
    en: 'This file type is not supported.',
  },
  FILE_SIZE_MISMATCH: {
    vi: 'Tệp tải lên không đủ dung lượng ban đầu. Vui lòng tải lại.',
    en: 'The uploaded file size does not match. Please upload it again.',
    retryable: true,
  },
  EXECUTABLE_FILE_REJECTED: {
    vi: 'Không thể đính kèm tệp thực thi hoặc tệp chứa mã lệnh.',
    en: 'Executable and script files cannot be attached.',
  },

  // AI
  AI_CHAT_BUSY: {
    vi: 'Trợ lý AI đang bận. Vui lòng thử lại sau giây lát.',
    en: 'The AI assistant is busy. Please try again in a moment.',
    retryable: true,
  },
  AI_CHAT_FAILED: {
    vi: 'Trợ lý AI chưa xử lý được tin nhắn. Vui lòng thử lại.',
    en: 'The AI assistant could not process your message. Please try again.',
    retryable: true,
  },
  AI_CHAT_STREAMS_LIMIT: {
    vi: 'Bạn đang có nhiều câu trả lời chưa xong. Hãy chờ hoặc dừng bớt một câu trả lời.',
    en: 'You have too many answers in progress. Wait for one to finish or stop it.',
    retryable: true,
  },
  AI_PROMPT_EMPTY: {
    vi: 'Vui lòng nhập nội dung cho trợ lý AI.',
    en: 'Enter a request for the AI assistant.',
  },
  AI_PROMPT_REJECTED: {
    vi: 'Trợ lý AI không thể xử lý nội dung này. Hãy diễn đạt lại.',
    en: 'The AI assistant could not process this request. Try rephrasing it.',
  },
  AI_PROMPT_TOO_LARGE: {
    vi: 'Nội dung quá dài cho trợ lý AI. Hãy rút gọn lại.',
    en: 'The request is too long for the AI assistant. Please shorten it.',
  },
  AI_RATE_LIMITED: {
    vi: 'Bạn đã dùng hết lượt gọi AI trong lúc này. Vui lòng thử lại sau.',
    en: 'You have reached the AI request limit. Please try again later.',
    retryable: true,
  },
  AI_OUTPUT_INVALID: {
    vi: 'Trợ lý AI chưa tạo được kết quả phù hợp. Vui lòng thử lại.',
    en: 'The AI assistant did not return a usable result. Please try again.',
    retryable: true,
  },
  CI_SUMMARY_NOT_FOUND: {
    vi: 'Chưa có bản phân tích lỗi CI cho công việc này. Vui lòng thử lại sau ít phút.',
    en: 'There is no CI failure analysis for this task yet. Please try again in a few minutes.',
    retryable: true,
  },
  CI_DATA_UNAVAILABLE: {
    vi: 'Chưa đọc được dữ liệu CI. Vui lòng thử lại sau.',
    en: 'CI data is unavailable right now. Please try again later.',
    retryable: true,
  },
  MEMBERSHIP_CHECK_UNAVAILABLE: {
    vi: 'Chưa thể kiểm tra quyền truy cập không gian làm việc. Vui lòng thử lại sau.',
    en: 'Workspace access could not be verified. Please try again later.',
    retryable: true,
  },
  PROJECT_DATA_UNAVAILABLE: {
    vi: 'Chưa tải được dữ liệu dự án. Vui lòng thử lại sau.',
    en: 'Project data could not be loaded. Please try again later.',
    retryable: true,
  },

  // Workspace audit log & chat webhooks
  WORKSPACE_NOT_FOUND: {
    vi: 'Không gian làm việc không tồn tại hoặc bạn không còn quyền truy cập.',
    en: 'This workspace does not exist or you no longer have access.',
  },
  INVALID_AUDIT_FILTER: {
    vi: 'Bộ lọc nhật ký chưa hợp lệ. Hãy đặt lại bộ lọc.',
    en: 'The activity filter is not valid. Reset the filter and try again.',
  },
  INVALID_EXPORT_FORMAT: {
    vi: 'Định dạng tệp xuất chưa được hỗ trợ.',
    en: 'This export format is not supported.',
  },
  INVALID_EXPORT_PARAMETER: {
    vi: 'Không thể xuất nhật ký với bộ lọc này. Hãy đặt lại bộ lọc.',
    en: 'The log cannot be exported with this filter. Reset the filter and try again.',
  },
  AUDIT_EXPORT_BUSY: {
    vi: 'Đang có một lượt xuất nhật ký khác. Vui lòng thử lại sau ít giây.',
    en: 'Another export is running. Please try again in a few seconds.',
    retryable: true,
  },
  AUDIT_EXPORT_LIMIT_EXCEEDED: {
    vi: 'Nhật ký quá lớn để xuất một lần (tối đa 10.000 dòng). Hãy thu hẹp bộ lọc.',
    en: 'The log is too large to export at once (10,000 rows at most). Narrow the filter.',
  },
  INVALID_WEBHOOK_REQUEST: {
    vi: 'Thông tin webhook chưa hợp lệ. Vui lòng kiểm tra lại.',
    en: 'The webhook details are not valid. Please check them.',
  },
  WEBHOOK_NOT_FOUND: {
    vi: 'Webhook này không tồn tại hoặc đã bị xóa.',
    en: 'This webhook does not exist or was deleted.',
  },
  WEBHOOK_TARGET_BLOCKED: {
    vi: 'Địa chỉ webhook này không được phép sử dụng.',
    en: 'This webhook address is not allowed.',
  },
  WEBHOOK_SECRET_STORAGE_UNAVAILABLE: {
    vi: 'Máy chủ chưa bật nơi lưu bảo mật cho webhook. Hãy liên hệ quản trị viên hệ thống.',
    en: 'Secure webhook storage is not set up on the server. Contact your system administrator.',
  },
  WEBHOOK_SECRET_UNREADABLE: {
    vi: 'Máy chủ không đọc được địa chỉ đã lưu. Hãy sửa webhook và nhập lại địa chỉ.',
    en: 'The saved address can no longer be read. Edit the webhook and enter the address again.',
  },

  // AI tools
  AI_SUMMARY_NO_INPUT: {
    vi: 'Công việc chưa có mô tả hoặc bình luận để tóm tắt.',
    en: 'This task has no description or comments to summarize yet.',
  },
  AI_DESCRIPTION_REQUIRED: {
    vi: 'Hãy mô tả dự án trước khi tạo bản nháp.',
    en: 'Describe your project before creating a draft.',
  },
  AI_DESCRIPTION_TOO_LONG: {
    vi: 'Mô tả dài quá 4.000 ký tự.',
    en: 'The description is longer than 4,000 characters.',
  },
  AI_DESCRIPTION_UNPLANNABLE: {
    vi: 'AI chưa hiểu dự án từ mô tả này. Hãy nêu rõ mục tiêu và các phần việc chính.',
    en: 'AI could not plan a board from this description. Add the goal and the main pieces of work.',
  },
  AI_INVALID_RESPONSE: {
    vi: 'AI trả về kết quả không dùng được. Vui lòng thử lại.',
    en: 'AI returned an unusable result. Please try again.',
    retryable: true,
  },
  IDEMPOTENCY_KEY_CONFLICT: {
    vi: 'Yêu cầu này đã được gửi với nội dung khác. Vui lòng gửi lại.',
    en: 'This request was already sent with different content. Please send it again.',
  },

  // Generic
  RATE_LIMITED: {
    vi: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.',
    en: 'Too many requests. Please try again shortly.',
    retryable: true,
  },
  VALIDATION_ERROR: {
    vi: 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.',
    en: 'Some of the information is not valid. Please check it and try again.',
  },
  SERVICE_UNAVAILABLE: {
    vi: 'Dịch vụ tạm thời gián đoạn. Vui lòng thử lại sau.',
    en: 'The service is temporarily unavailable. Please try again later.',
    retryable: true,
  },
};

export function getBusinessErrorCopy(
  code: string | undefined,
  locale: AppLocale,
): { message: string; retryable: boolean } | null {
  if (!code || !Object.prototype.hasOwnProperty.call(BUSINESS_ERROR_COPY, code)) {
    return null;
  }
  const entry = BUSINESS_ERROR_COPY[code];
  return { message: entry[locale], retryable: entry.retryable ?? false };
}
