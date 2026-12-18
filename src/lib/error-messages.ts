import { translate, type AppLocale, type TranslationKey } from '@/i18n';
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

    return resolveFromHttpStatus(error.status, code, retryAfterSeconds, locale);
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
