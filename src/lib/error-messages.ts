import { getCurrentLocale, translate, type AppLocale, type TranslationKey } from '@/i18n';
import { getBusinessErrorCopy } from '@/lib/error-code-copy';
import { ApiError } from '@/lib/problem-detail';

export interface ErrorDescriptor {
  title: string;
  message: string;
  retryAfterSeconds?: number;
  isRetryable: boolean;
  isConflict: boolean;
  isAuthError: boolean;
  code?: string;
  status?: number;
}

interface CodeMapping {
  titleKey: TranslationKey;
  messageKey: TranslationKey;
  retryFallbackMessageKey?: TranslationKey;
  isRetryable: boolean;
  isConflict: boolean;
  isAuthError: boolean;
}

const ERROR_CODE_MAPPINGS: Record<string, CodeMapping> = {
  AUTHENTICATION_REQUIRED: {
    titleKey: 'errors.titles.unauthorized',
    messageKey: 'errors.codes.AUTHENTICATION_REQUIRED',
    isRetryable: false,
    isConflict: false,
    isAuthError: true,
  },
  EMAIL_NOT_VERIFIED: {
    titleKey: 'errors.titles.forbidden',
    messageKey: 'errors.codes.EMAIL_NOT_VERIFIED',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  WORKSPACE_PERMISSION_DENIED: {
    titleKey: 'errors.titles.forbidden',
    messageKey: 'errors.codes.WORKSPACE_PERMISSION_DENIED',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  WORKSPACE_ACCESS_DENIED: {
    titleKey: 'errors.titles.forbidden',
    messageKey: 'errors.codes.WORKSPACE_ACCESS_DENIED',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  COMMENT_ACCESS_DENIED: {
    titleKey: 'errors.titles.forbidden',
    messageKey: 'errors.codes.COMMENT_ACCESS_DENIED',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  INVITATION_EMAIL_MISMATCH: {
    titleKey: 'errors.titles.forbidden',
    messageKey: 'errors.codes.INVITATION_EMAIL_MISMATCH',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  REAUTHENTICATION_FAILED: {
    titleKey: 'errors.titles.forbidden',
    messageKey: 'errors.codes.REAUTHENTICATION_FAILED',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  RESOURCE_NOT_FOUND: {
    titleKey: 'errors.titles.notFound',
    messageKey: 'errors.codes.RESOURCE_NOT_FOUND',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  NOTIFICATION_NOT_FOUND: {
    titleKey: 'errors.titles.notFound',
    messageKey: 'errors.codes.NOTIFICATION_NOT_FOUND',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  TASK_CHANGED: {
    titleKey: 'errors.titles.conflict',
    messageKey: 'errors.codes.TASK_CHANGED',
    isRetryable: false,
    isConflict: true,
    isAuthError: false,
  },
  COMMENT_CHANGED: {
    titleKey: 'errors.titles.conflict',
    messageKey: 'errors.codes.COMMENT_CHANGED',
    isRetryable: false,
    isConflict: true,
    isAuthError: false,
  },
  PRECONDITION_REQUIRED: {
    titleKey: 'errors.titles.preconditionRequired',
    messageKey: 'errors.codes.PRECONDITION_REQUIRED',
    isRetryable: false,
    isConflict: true,
    isAuthError: false,
  },
  FILE_TOO_LARGE: {
    titleKey: 'errors.titles.payloadTooLarge',
    messageKey: 'errors.codes.FILE_TOO_LARGE',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  PAYLOAD_TOO_LARGE: {
    titleKey: 'errors.titles.payloadTooLarge',
    messageKey: 'errors.codes.PAYLOAD_TOO_LARGE',
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  RATE_LIMIT_EXCEEDED: {
    titleKey: 'errors.titles.rateLimited',
    messageKey: 'errors.codes.RATE_LIMIT_EXCEEDED',
    retryFallbackMessageKey: 'errors.codes.RATE_LIMIT_EXCEEDED_NO_RETRY',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  NOTIFICATION_RATE_LIMITED: {
    titleKey: 'errors.titles.rateLimited',
    messageKey: 'errors.codes.NOTIFICATION_RATE_LIMITED',
    retryFallbackMessageKey: 'errors.codes.NOTIFICATION_RATE_LIMITED_NO_RETRY',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  DATABASE_BUSY: {
    titleKey: 'errors.titles.serviceUnavailable',
    messageKey: 'errors.codes.DATABASE_BUSY',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  STORAGE_UNAVAILABLE: {
    titleKey: 'errors.titles.serviceUnavailable',
    messageKey: 'errors.codes.STORAGE_UNAVAILABLE',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  AI_PROVIDER_UNAVAILABLE: {
    titleKey: 'errors.titles.serviceUnavailable',
    messageKey: 'errors.codes.AI_PROVIDER_UNAVAILABLE',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  NOTIFICATION_UNAVAILABLE: {
    titleKey: 'errors.titles.serviceUnavailable',
    messageKey: 'errors.codes.NOTIFICATION_UNAVAILABLE',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  BOT_PROTECTION_UNAVAILABLE: {
    titleKey: 'errors.titles.serviceUnavailable',
    messageKey: 'errors.codes.BOT_PROTECTION_UNAVAILABLE',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  PERMISSION_CHECK_UNAVAILABLE: {
    titleKey: 'errors.titles.serviceUnavailable',
    messageKey: 'errors.codes.PERMISSION_CHECK_UNAVAILABLE',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  DISCOVERY_UNAVAILABLE: {
    titleKey: 'errors.titles.serviceUnavailable',
    messageKey: 'errors.codes.DISCOVERY_UNAVAILABLE',
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
};

interface FallbackCodeMapping {
  titleKey?: TranslationKey;
  titles?: Record<AppLocale, string>;
  messages: Record<AppLocale, string>;
  isRetryable: boolean;
  isConflict: boolean;
  isAuthError: boolean;
}

/**
 * Phase 2 RFC 7807 error code mappings kept inline until Figma copy lands and
 * keys are migrated into `src/i18n/{vi,en}.ts`.
 */
const FALLBACK_ERROR_CODE_MAPPINGS: Record<string, FallbackCodeMapping> = {
  INVALID_CREDENTIALS: {
    titles: { vi: 'Sai thông tin đăng nhập', en: 'Invalid credentials' },
    messages: {
      vi: 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra và thử lại.',
      en: 'Incorrect email or password. Please check and try again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: true,
  },
  INVALID_TOKEN: {
    titleKey: 'errors.titles.unauthorized',
    messages: {
      vi: 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.',
      en: 'Your session token is no longer valid. Please sign in again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: true,
  },
  DISPOSABLE_EMAIL: {
    titles: { vi: 'Email không được hỗ trợ', en: 'Unsupported email domain' },
    messages: {
      vi: 'Không thể sử dụng địa chỉ email tạm thời. Vui lòng nhập email công việc hoặc cá nhân hợp lệ.',
      en: 'Disposable email addresses are not allowed. Please use a valid email address.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  EMAIL_DOMAIN_UNDELIVERABLE: {
    titles: { vi: 'Tên miền email không hợp lệ', en: 'Undeliverable email domain' },
    messages: {
      vi: 'Không thể gửi email tới tên miền này. Vui lòng kiểm tra lại địa chỉ email.',
      en: 'Emails cannot be delivered to this domain. Please check your email address.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  BOT_CHALLENGE_FAILED: {
    titles: { vi: 'Xác minh bảo mật thất bại', en: 'Security check failed' },
    messages: {
      vi: 'Không thể xác minh bạn không phải bot. Vui lòng thử hoàn thành lại bước kiểm tra.',
      en: 'Security verification failed. Please complete the challenge and try again.',
    },
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  INVALID_MFA_CODE: {
    titles: { vi: 'Mã xác thực không đúng', en: 'Incorrect verification code' },
    messages: {
      vi: 'Mã không đúng hoặc đã được dùng. Vui lòng nhập mã mới nhất.',
      en: 'The code is incorrect or already used. Please enter the latest code.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  MFA_CHALLENGE_INVALID: {
    titles: { vi: 'Phiên xác thực đã hết hạn', en: 'Verification session expired' },
    messages: {
      vi: 'Phiên xác thực hai bước đã hết hạn. Vui lòng đăng nhập lại.',
      en: 'The two-step verification session has expired. Please sign in again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: true,
  },
  MFA_UNAVAILABLE: {
    titles: { vi: 'Chưa xác thực được', en: 'Verification unavailable' },
    messages: {
      vi: 'Xác thực hai bước tạm thời gián đoạn. Vui lòng thử lại sau.',
      en: 'Two-step verification is temporarily unavailable. Please try again later.',
    },
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  VERIFICATION_TOKEN_INVALID: {
    titles: { vi: 'Liên kết xác minh không hợp lệ', en: 'Invalid verification link' },
    messages: {
      vi: 'Liên kết xác minh email không hợp lệ hoặc đã được sử dụng.',
      en: 'This email verification link is invalid or has already been used.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  VERIFICATION_TOKEN_EXPIRED: {
    titles: { vi: 'Liên kết xác minh đã hết hạn', en: 'Verification link expired' },
    messages: {
      vi: 'Liên kết xác minh email đã hết hạn. Vui lòng yêu cầu gửi lại email mới.',
      en: 'This email verification link has expired. Please request a new one.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  RESET_TOKEN_INVALID: {
    titles: { vi: 'Liên kết đặt lại không hợp lệ', en: 'Invalid reset link' },
    messages: {
      vi: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã được sử dụng.',
      en: 'This password reset link is invalid or has already been used.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  RESET_TOKEN_EXPIRED: {
    titles: { vi: 'Liên kết đặt lại đã hết hạn', en: 'Reset link expired' },
    messages: {
      vi: 'Liên kết đặt lại mật khẩu đã hết hạn. Vui lòng gửi yêu cầu mới.',
      en: 'This password reset link has expired. Please request a new one.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  VALIDATION_FAILED: {
    titles: { vi: 'Dữ liệu chưa hợp lệ', en: 'Validation failed' },
    messages: {
      vi: 'Một số trường thông tin chưa đúng định dạng. Vui lòng kiểm tra lại.',
      en: 'Some fields are invalid. Please review your input and try again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  MALFORMED_REQUEST: {
    titles: { vi: 'Yêu cầu không hợp lệ', en: 'Malformed request' },
    messages: {
      vi: 'Dữ liệu gửi lên không đúng định dạng. Vui lòng thử lại.',
      en: 'The request payload could not be parsed. Please try again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  INVALID_PARAMETER: {
    titles: { vi: 'Tham số không hợp lệ', en: 'Invalid parameter' },
    messages: {
      vi: 'Một tham số trong yêu cầu không hợp lệ. Vui lòng kiểm tra lại.',
      en: 'A request parameter is invalid. Please try again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  ACCESS_DENIED: {
    titleKey: 'errors.titles.forbidden',
    messages: {
      vi: 'Bạn không có quyền truy cập vào tài nguyên này.',
      en: 'You do not have permission to access this resource.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  INTERNAL_ERROR: {
    titleKey: 'errors.titles.serviceUnavailable',
    messages: {
      vi: 'Máy chủ đang gặp sự cố nội bộ. Vui lòng thử lại sau ít phút.',
      en: 'The server encountered an internal error. Please try again shortly.',
    },
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  OAUTH_PKCE_INVALID: {
    titles: { vi: 'Phiên GitHub không hợp lệ', en: 'Invalid GitHub session' },
    messages: {
      vi: 'Xác thực bảo mật PKCE thất bại. Vui lòng bắt đầu lại đăng nhập GitHub.',
      en: 'PKCE security verification failed. Please restart GitHub sign-in.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  OAUTH_HANDOFF_INVALID: {
    titles: { vi: 'Mã đăng nhập GitHub hết hạn', en: 'GitHub sign-in expired' },
    messages: {
      vi: 'Mã trao đổi GitHub không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
      en: 'The GitHub sign-in code is invalid or expired. Please try again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  OAUTH_STATE_INVALID: {
    titles: { vi: 'Phiên xác thực không khớp', en: 'OAuth state mismatch' },
    messages: {
      vi: 'Trạng thái bảo mật GitHub không khớp hoặc đã hết hạn. Vui lòng thử lại.',
      en: 'The GitHub OAuth state did not match or expired. Please try again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  OAUTH_CANCELLED: {
    titles: { vi: 'Đã huỷ đăng nhập GitHub', en: 'GitHub sign-in cancelled' },
    messages: {
      vi: 'Bạn đã huỷ quá trình xác thực bằng GitHub.',
      en: 'GitHub authentication was cancelled.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  OAUTH_PROVIDER_UNAVAILABLE: {
    titleKey: 'errors.titles.serviceUnavailable',
    messages: {
      vi: 'Dịch vụ đăng nhập GitHub hiện tạm gián đoạn. Vui lòng thử lại sau.',
      en: 'GitHub sign-in is temporarily unavailable. Please try again later.',
    },
    isRetryable: true,
    isConflict: false,
    isAuthError: false,
  },
  GITHUB_EMAIL_UNVERIFIED: {
    titles: { vi: 'Email GitHub chưa xác minh', en: 'Unverified GitHub email' },
    messages: {
      vi: 'Email chính trên tài khoản GitHub của bạn chưa được xác minh.',
      en: 'Your primary GitHub email address is not verified.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  EMAIL_DOMAIN_REJECTED: {
    titles: { vi: 'Tên miền email bị từ chối', en: 'Email domain rejected' },
    messages: {
      vi: 'Tên miền email từ tài khoản GitHub này không được phép đăng nhập.',
      en: 'The email domain associated with this GitHub account is not allowed.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  GITHUB_ACCOUNT_LINK_REQUIRED: {
    titles: { vi: 'Cần liên kết tài khoản', en: 'Account linking required' },
    messages: {
      vi: 'Email này đã có tài khoản DevFlow. Vui lòng đăng nhập bằng mật khẩu để liên kết GitHub.',
      en: 'An account with this email already exists. Sign in with password to link GitHub.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  GITHUB_IDENTITY_IN_USE: {
    titles: { vi: 'GitHub đã được liên kết', en: 'GitHub already in use' },
    messages: {
      vi: 'Tài khoản GitHub này đã được liên kết với một người dùng DevFlow khác.',
      en: 'This GitHub account is already linked to another DevFlow user.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  GITHUB_ALREADY_LINKED: {
    titles: { vi: 'Đã liên kết GitHub', en: 'GitHub already linked' },
    messages: {
      vi: 'Tài khoản DevFlow này đã được liên kết với GitHub.',
      en: 'This DevFlow account is already linked to GitHub.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  INVITATION_INVALID: {
    titles: { vi: 'Lời mời không hợp lệ', en: 'Invalid invitation' },
    messages: {
      vi: 'Liên kết mời tham gia không gian làm việc không hợp lệ hoặc đã bị thu hồi.',
      en: 'This workspace invitation link is invalid or has been revoked.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  INVITATION_EXPIRED: {
    titles: { vi: 'Lời mời đã hết hạn', en: 'Invitation expired' },
    messages: {
      vi: 'Lời mời tham gia không gian làm việc đã hết hạn. Hãy nhờ quản trị viên gửi lại.',
      en: 'This workspace invitation has expired. Ask an admin to send a new one.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  INVALID_NOTIFICATION_REQUEST: {
    titles: { vi: 'Cài đặt thông báo không hợp lệ', en: 'Invalid notification setting' },
    messages: {
      vi: 'Thông tin cấu hình thông báo chưa hợp lệ. Vui lòng kiểm tra khung giờ và thử lại.',
      en: 'The notification request is invalid. Please review your settings and try again.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  DEVICE_NOT_FOUND: {
    titleKey: 'errors.titles.notFound',
    messages: {
      vi: 'Không tìm thấy thiết bị nhận thông báo đẩy này.',
      en: 'The registered push notification device was not found.',
    },
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  },
  NOTIFICATION_PREFERENCES_CONFLICT: {
    titleKey: 'errors.titles.conflict',
    messages: {
      vi: 'Cài đặt thông báo vừa được cập nhật trên thiết bị khác. Hãy tải lại trước khi lưu.',
      en: 'Notification preferences were updated on another device. Reload before saving.',
    },
    isRetryable: false,
    isConflict: true,
    isAuthError: false,
  },
};

function resolveFallbackLocale(locale?: AppLocale): AppLocale {
  return locale ?? getCurrentLocale();
}

function normalizeRetryAfterSeconds(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.ceil(value);
  }
  return undefined;
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'AbortError'
  ) {
    return true;
  }
  return false;
}

function isTimeoutError(error: unknown): boolean {
  if (error instanceof Error && error.name === 'TimeoutError') {
    return true;
  }
  if (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: unknown }).name === 'TimeoutError'
  ) {
    return true;
  }
  return false;
}

function tForLocale(
  key: TranslationKey,
  locale?: AppLocale,
  params?: Record<string, string | number>,
): string {
  return translate(key, {
    ...(params ?? {}),
    ...(locale ? { lng: locale } : {}),
  });
}

function resolveFromHttpStatus(
  status: number,
  code: string | undefined,
  retryAfterSeconds: number | undefined,
  locale?: AppLocale,
): ErrorDescriptor {
  switch (status) {
    case 0:
      return {
        title: tForLocale('errors.titles.network', locale),
        message: tForLocale('errors.network', locale),
        isRetryable: true,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
    case 400:
    case 409:
    case 422:
      return {
        title: tForLocale('errors.titles.actionBlocked', locale),
        message: tForLocale(status === 409 ? 'errors.http.409' : 'errors.http.400', locale),
        isRetryable: false,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
    case 401:
      return {
        title: tForLocale('errors.titles.unauthorized', locale),
        message: tForLocale('errors.http.401', locale),
        isRetryable: false,
        isConflict: false,
        isAuthError: true,
        code,
        status,
      };
    case 403:
      return {
        title: tForLocale('errors.titles.forbidden', locale),
        message: tForLocale('errors.http.403', locale),
        isRetryable: false,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
    case 404:
      return {
        title: tForLocale('errors.titles.notFound', locale),
        message: tForLocale('errors.http.404', locale),
        isRetryable: false,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
    case 408:
    case 504:
      return {
        title: tForLocale('errors.titles.timeout', locale),
        message: tForLocale('errors.timeout', locale),
        isRetryable: true,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
    case 412:
      return {
        title: tForLocale('errors.titles.conflict', locale),
        message: tForLocale('errors.http.412', locale),
        isRetryable: false,
        isConflict: true,
        isAuthError: false,
        code,
        status,
      };
    case 413:
      return {
        title: tForLocale('errors.titles.payloadTooLarge', locale),
        message: tForLocale('errors.http.413', locale),
        isRetryable: false,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
    case 428:
      return {
        title: tForLocale('errors.titles.preconditionRequired', locale),
        message: tForLocale('errors.http.428', locale),
        isRetryable: false,
        isConflict: true,
        isAuthError: false,
        code,
        status,
      };
    case 429:
      return {
        title: tForLocale('errors.titles.rateLimited', locale),
        message:
          retryAfterSeconds !== undefined
            ? tForLocale('errors.http.429', locale, { seconds: retryAfterSeconds })
            : tForLocale('errors.http.429NoRetry', locale),
        retryAfterSeconds,
        isRetryable: true,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
    case 503:
      return {
        title: tForLocale('errors.titles.serviceUnavailable', locale),
        message: tForLocale('errors.http.503', locale),
        retryAfterSeconds,
        isRetryable: true,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
    default:
      if (status >= 500) {
        return {
          title: tForLocale('errors.titles.serviceUnavailable', locale),
          message: tForLocale('errors.http.503', locale),
          retryAfterSeconds,
          isRetryable: true,
          isConflict: false,
          isAuthError: false,
          code,
          status,
        };
      }
      return {
        title: tForLocale('errors.titles.unknown', locale),
        message: tForLocale('errors.unknown', locale),
        isRetryable: false,
        isConflict: false,
        isAuthError: false,
        code,
        status,
      };
  }
}

/**
 * Resolves an unknown error into a localized UI descriptor strictly from
 * `ApiError.code`, HTTP status, `retryAfterSeconds`, and transport error types.
 * Never branches on raw backend message strings.
 * Returns `null` for `AbortError` so cancelled requests never trigger toasts.
 */
export function resolveErrorDescriptor(
  error: unknown,
  locale?: AppLocale,
): ErrorDescriptor | null {
  if (isAbortError(error)) {
    return null;
  }

  if (error instanceof ApiError) {
    const code = typeof error.code === 'string' && error.code.length > 0 ? error.code : undefined;
    const retryAfterSeconds = normalizeRetryAfterSeconds(error.problem?.retryAfterSeconds);

    if (code && Object.prototype.hasOwnProperty.call(ERROR_CODE_MAPPINGS, code)) {
      const mapping = ERROR_CODE_MAPPINGS[code];
      const useRetryFallback =
        mapping.retryFallbackMessageKey !== undefined && retryAfterSeconds === undefined;
      const messageKey = useRetryFallback ? mapping.retryFallbackMessageKey! : mapping.messageKey;
      const params =
        !useRetryFallback && retryAfterSeconds !== undefined
          ? { seconds: retryAfterSeconds }
          : undefined;

      return {
        title: tForLocale(mapping.titleKey, locale),
        message: tForLocale(messageKey, locale, params),
        retryAfterSeconds,
        isRetryable: mapping.isRetryable,
        isConflict: mapping.isConflict || error.status === 412 || error.status === 428,
        isAuthError: mapping.isAuthError || error.status === 401,
        code,
        status: error.status,
      };
    }

    if (code && Object.prototype.hasOwnProperty.call(FALLBACK_ERROR_CODE_MAPPINGS, code)) {
      const mapping = FALLBACK_ERROR_CODE_MAPPINGS[code];
      const activeLocale = resolveFallbackLocale(locale);
      const title = mapping.titleKey
        ? tForLocale(mapping.titleKey, locale)
        : mapping.titles?.[activeLocale] ?? tForLocale('errors.titles.unknown', locale);

      return {
        title,
        message: mapping.messages[activeLocale],
        retryAfterSeconds,
        isRetryable: mapping.isRetryable,
        isConflict: mapping.isConflict || error.status === 412 || error.status === 428,
        isAuthError: mapping.isAuthError || error.status === 401,
        code,
        status: error.status,
      };
    }

    const statusDescriptor = resolveFromHttpStatus(error.status, code, retryAfterSeconds, locale);
    const businessCopy = getBusinessErrorCopy(code, resolveFallbackLocale(locale));
    if (businessCopy && !(error.status === 429 && retryAfterSeconds !== undefined)) {
      // Keep the HTTP semantics (conflict, auth) and only replace the wording.
      // A 429 with a countdown keeps the status copy because it names the wait time.
      return {
        ...statusDescriptor,
        title:
          error.status === 400 || error.status === 409
            ? tForLocale('errors.titles.actionBlocked', locale)
            : statusDescriptor.title,
        message: businessCopy.message,
        retryAfterSeconds,
        isRetryable: statusDescriptor.isRetryable || businessCopy.retryable,
      };
    }
    return statusDescriptor;
  }

  if (isTimeoutError(error)) {
    return {
      title: tForLocale('errors.titles.timeout', locale),
      message: tForLocale('errors.timeout', locale),
      isRetryable: true,
      isConflict: false,
      isAuthError: false,
    };
  }

  if (error instanceof TypeError) {
    return {
      title: tForLocale('errors.titles.network', locale),
      message: tForLocale('errors.network', locale),
      isRetryable: true,
      isConflict: false,
      isAuthError: false,
    };
  }

  return {
    title: tForLocale('errors.titles.unknown', locale),
    message: tForLocale('errors.unknown', locale),
    isRetryable: false,
    isConflict: false,
    isAuthError: false,
  };
}

/**
 * Returns a localized user-facing error message, or `null` when the error
 * represents an intentionally aborted request (`AbortError`).
 */
export function getErrorMessage(error: unknown, locale?: AppLocale): string | null {
  return resolveErrorDescriptor(error, locale)?.message ?? null;
}
