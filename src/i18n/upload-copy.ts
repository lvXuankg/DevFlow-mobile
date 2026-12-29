import { getCurrentLocale, type AppLocale } from '@/i18n';

export interface UploadCopy {
  invalidDownloadUrl: string;
  downloadUrlNotHttps: string;
  fileTooLarge: string;
  taskLimitReached: (max: number) => string;
  quotaExceeded: string;
  unsupportedType: string;
  emptyFile: string;
  invalidFilenameLength: string;
  cancelled: string;
  executableRejected: string;
  invalidFilename: string;
  uploadExpired: string;
  sizeMismatch: string;
  mimeMismatch: string;
  uploadNotFound: string;
  uploadConflict: string;
  storageUnavailable: string;
  uploadTimeout: string;
  storageUnreachable: string;
  insecureUrl: string;
  rateLimited: string;
  forbidden: string;
  downloadFailedStatus: (status: number) => string;
  downloadTimeout: string;
  downloadFailed: string;
  fileTooLargeMax: string;
  unsupportedTypeNamed: (contentType: string) => string;
  taskLimitDetail: (max: number) => string;
  quotaDetail: string;
  invalidUploadUrl: string;
  uploadUrlNotHttps: string;
  uploadFailedStatus: (status: number) => string;
  uploadUnreachable: string;
}

const vi: UploadCopy = {
  invalidDownloadUrl: 'URL tải tệp không hợp lệ.',
  downloadUrlNotHttps: 'URL tải tệp phải sử dụng giao thức HTTPS.',
  fileTooLarge: 'Tệp vượt quá 10 MB.',
  taskLimitReached: (max) => `Đạt giới hạn ${max} tệp/thẻ.`,
  quotaExceeded: 'Vượt hạn mức 250 MiB của workspace.',
  unsupportedType: 'Định dạng tệp không được hỗ trợ.',
  emptyFile: 'Tệp đính kèm không được rỗng.',
  invalidFilenameLength: 'Tên tệp không hợp lệ (tối đa 255 ký tự).',
  cancelled: 'Đã hủy tải tệp.',
  executableRejected: 'Không cho phép tải lên tệp thực thi.',
  invalidFilename: 'Tên tệp không hợp lệ.',
  uploadExpired: 'Phiên tải lên đã hết hạn. Vui lòng thử lại.',
  sizeMismatch: 'Dung lượng tệp không khớp với thông tin đã đăng ký.',
  mimeMismatch: 'Định dạng nội dung tệp không khớp.',
  uploadNotFound: 'Không tìm thấy tệp trên máy chủ lưu trữ. Vui lòng thử lại.',
  uploadConflict: 'Tệp này đã được xác nhận hoặc đang xử lý.',
  storageUnavailable: 'Dịch vụ lưu trữ tạm thời gián đoạn. Vui lòng thử lại sau.',
  uploadTimeout: 'Tải tệp lên vượt quá thời gian chờ. Vui lòng thử lại.',
  storageUnreachable: 'Không thể kết nối máy chủ lưu trữ. Vui lòng kiểm tra kết nối mạng.',
  insecureUrl: 'URL tải tệp không an toàn.',
  rateLimited: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
  forbidden: 'Bạn không có quyền thao tác với tệp đính kèm này.',
  downloadFailedStatus: (status) => `Không thể tải tệp xuống (HTTP ${status}).`,
  downloadTimeout: 'Tải tệp xuống vượt quá thời gian chờ. Vui lòng thử lại.',
  downloadFailed: 'Không thể tải tệp xuống. Vui lòng kiểm tra kết nối mạng.',
  fileTooLargeMax: 'Tệp vượt quá dung lượng tối đa 10 MiB.',
  unsupportedTypeNamed: (contentType) => `Định dạng tệp không được hỗ trợ (${contentType}).`,
  taskLimitDetail: (max) => `Mỗi thẻ việc chỉ hỗ trợ tối đa ${max} tệp đính kèm.`,
  quotaDetail: 'Không gian làm việc đã vượt giới hạn lưu trữ 250 MiB.',
  invalidUploadUrl: 'URL tải lên không hợp lệ.',
  uploadUrlNotHttps: 'URL tải tệp lên phải sử dụng giao thức HTTPS.',
  uploadFailedStatus: (status) => `Tải tệp lên máy chủ lưu trữ thất bại (HTTP ${status}).`,
  uploadUnreachable: 'Không thể tải tệp lên máy chủ lưu trữ. Vui lòng kiểm tra kết nối mạng.',
};

const en: UploadCopy = {
  invalidDownloadUrl: 'The file URL is not valid.',
  downloadUrlNotHttps: 'The file URL must use HTTPS.',
  fileTooLarge: 'File exceeds 10 MB.',
  taskLimitReached: (max) => `Reached the limit of ${max} files per card.`,
  quotaExceeded: 'Exceeds the workspace quota of 250 MiB.',
  unsupportedType: 'Unsupported file type.',
  emptyFile: 'The attachment cannot be empty.',
  invalidFilenameLength: 'The file name is not valid (up to 255 characters).',
  cancelled: 'File transfer cancelled.',
  executableRejected: 'Executable files cannot be uploaded.',
  invalidFilename: 'The file name is not valid.',
  uploadExpired: 'The upload session expired. Try again.',
  sizeMismatch: 'The file size does not match the registered size.',
  mimeMismatch: 'The file content does not match its type.',
  uploadNotFound: 'The file was not found in storage. Try again.',
  uploadConflict: 'This file is already confirmed or being processed.',
  storageUnavailable: 'File storage is temporarily unavailable. Try again later.',
  uploadTimeout: 'The upload timed out. Try again.',
  storageUnreachable: 'Unable to reach file storage. Check your connection.',
  insecureUrl: 'The file URL is not secure.',
  rateLimited: 'Too many requests. Try again later.',
  forbidden: 'You do not have permission to use this attachment.',
  downloadFailedStatus: (status) => `Unable to download the file (HTTP ${status}).`,
  downloadTimeout: 'The download timed out. Try again.',
  downloadFailed: 'Unable to download the file. Check your connection.',
  fileTooLargeMax: 'File exceeds the 10 MiB limit.',
  unsupportedTypeNamed: (contentType) => `Unsupported file type (${contentType}).`,
  taskLimitDetail: (max) => `Each card supports up to ${max} attachments.`,
  quotaDetail: 'The workspace exceeds its 250 MiB storage limit.',
  invalidUploadUrl: 'The upload URL is not valid.',
  uploadUrlNotHttps: 'The upload URL must use HTTPS.',
  uploadFailedStatus: (status) => `The upload to storage failed (HTTP ${status}).`,
  uploadUnreachable: 'Unable to upload the file to storage. Check your connection.',
};

/** Non-hook access for helpers that run outside render (event handlers, lib code). */
export function getUploadCopy(locale: AppLocale = getCurrentLocale()): UploadCopy {
  return locale === 'en' ? en : vi;
}
