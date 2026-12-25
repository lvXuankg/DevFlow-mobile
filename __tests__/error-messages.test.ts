import { changeAppLanguage, i18n } from '@/i18n';
import {
  getErrorMessage,
  isAbortError,
  resolveErrorDescriptor,
} from '@/lib/error-messages';
import { BUSINESS_ERROR_COPY } from '@/lib/error-code-copy';
import { ApiError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';

describe('RFC 7807 centralized error-messages mapper', () => {
  beforeEach(async () => {
    await changeAppLanguage('vi');
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
  });

  afterAll(async () => {
    await changeAppLanguage('vi');
  });

  it('returns null for AbortError so cancelled requests never show toasts', () => {
    const abortError = new Error('The operation was aborted.');
    abortError.name = 'AbortError';

    expect(isAbortError(abortError)).toBe(true);
    expect(getErrorMessage(abortError)).toBeNull();
    expect(resolveErrorDescriptor(abortError)).toBeNull();

    const domLikeAbort = { name: 'AbortError', message: 'Aborted' };
    expect(isAbortError(domLikeAbort)).toBe(true);
    expect(getErrorMessage(domLikeAbort, 'en')).toBeNull();
  });

  it('maps HTTP 401, 403, 404, 412, 413, 428, 429, and 503 strictly by status & code', () => {
    // 401
    const err401 = new ApiError('RAW_BACKEND_401_TEXT', 401, { status: 401 });
    const desc401 = resolveErrorDescriptor(err401, 'vi');
    expect(desc401).toMatchObject({
      isAuthError: true,
      isConflict: false,
      isRetryable: false,
      status: 401,
    });
    expect(desc401?.message).toBe(i18n.t('errors.http.401', { lng: 'vi' }));
    expect(desc401?.message).not.toContain('RAW_BACKEND_401_TEXT');

    // 403
    const err403 = new ApiError('raw forbidden', 403, {
      status: 403,
      code: 'WORKSPACE_PERMISSION_DENIED',
    });
    expect(getErrorMessage(err403, 'vi')).toBe(
      i18n.t('errors.codes.WORKSPACE_PERMISSION_DENIED', { lng: 'vi' }),
    );

    // 404
    const err404 = new ApiError('raw not found', 404, {
      status: 404,
      code: 'RESOURCE_NOT_FOUND',
    });
    expect(getErrorMessage(err404, 'vi')).toBe(
      i18n.t('errors.codes.RESOURCE_NOT_FOUND', { lng: 'vi' }),
    );

    // 412 TASK_CHANGED
    const err412 = new ApiError('raw conflict', 412, {
      status: 412,
      code: 'TASK_CHANGED',
    });
    const desc412 = resolveErrorDescriptor(err412, 'vi');
    expect(desc412).toMatchObject({
      isConflict: true,
      isAuthError: false,
      isRetryable: false,
      code: 'TASK_CHANGED',
    });
    expect(desc412?.message).toBe(i18n.t('errors.codes.TASK_CHANGED', { lng: 'vi' }));

    // 413 FILE_TOO_LARGE
    const err413 = new ApiError('raw size', 413, {
      status: 413,
      code: 'FILE_TOO_LARGE',
    });
    expect(getErrorMessage(err413, 'vi')).toBe(
      i18n.t('errors.codes.FILE_TOO_LARGE', { lng: 'vi' }),
    );

    // 428 PRECONDITION_REQUIRED
    const err428 = new ApiError('missing if-match', 428, {
      status: 428,
      code: 'PRECONDITION_REQUIRED',
    });
    const desc428 = resolveErrorDescriptor(err428, 'vi');
    expect(desc428).toMatchObject({
      isConflict: true,
      isRetryable: false,
      status: 428,
    });
    expect(desc428?.message).toBe(i18n.t('errors.codes.PRECONDITION_REQUIRED', { lng: 'vi' }));

    // 429 RATE_LIMIT_EXCEEDED with retryAfterSeconds interpolation
    const err429 = new ApiError('too fast', 429, {
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfterSeconds: 45,
    });
    const desc429 = resolveErrorDescriptor(err429, 'vi');
    expect(desc429).toMatchObject({
      retryAfterSeconds: 45,
      isRetryable: true,
      isConflict: false,
      isAuthError: false,
    });
    expect(desc429?.message).toContain('45');

    // 429 without retryAfterSeconds falls back to generic rate-limit copy
    const err429NoRetry = new ApiError('too fast', 429, { status: 429 });
    const desc429NoRetry = resolveErrorDescriptor(err429NoRetry, 'vi');
    expect(desc429NoRetry?.retryAfterSeconds).toBeUndefined();
    expect(desc429NoRetry?.message).toBe(i18n.t('errors.http.429NoRetry', { lng: 'vi' }));

    // 503 DATABASE_BUSY / AI_PROVIDER_UNAVAILABLE / generic 503
    const err503Db = new ApiError('db lock', 503, {
      status: 503,
      code: 'DATABASE_BUSY',
      retryAfterSeconds: 2,
    });
    expect(resolveErrorDescriptor(err503Db, 'vi')).toMatchObject({
      isRetryable: true,
      retryAfterSeconds: 2,
      message: i18n.t('errors.codes.DATABASE_BUSY', { lng: 'vi' }),
    });

    const err503Generic = new ApiError('upstream down', 503, { status: 503 });
    expect(resolveErrorDescriptor(err503Generic, 'vi')).toMatchObject({
      isRetryable: true,
      message: i18n.t('errors.http.503', { lng: 'vi' }),
    });
  });

  it('explains business-rule codes in both languages without leaking raw server text', () => {
    const wrongPassword = new ApiError('Bad Request', 400, {
      status: 400,
      code: 'INVALID_CURRENT_PASSWORD',
      detail: 'Current password does not match',
    });
    expect(getErrorMessage(wrongPassword, 'vi')).toBe('Mật khẩu hiện tại không đúng.');
    expect(getErrorMessage(wrongPassword, 'en')).toBe('Your current password is incorrect.');

    for (const copy of Object.values(BUSINESS_ERROR_COPY)) {
      expect(copy.vi.trim()).not.toBe('');
      expect(copy.en.trim()).not.toBe('');
    }

    // An unknown code falls back to the HTTP status copy, never the raw server text.
    const unknownCode = new ApiError('Not Found', 404, {
      status: 404,
      code: 'SOMETHING_NEW',
      detail: 'internal: row 42 missing',
    });
    expect(getErrorMessage(unknownCode, 'vi')).toBe(
      getErrorMessage(new ApiError('Not Found', 404, { status: 404 }), 'vi'),
    );
  });

  it('switches localized messages cleanly between vi and en via locale parameter and store', async () => {
    const rateLimited = new ApiError('Raw server string', 429, {
      status: 429,
      code: 'NOTIFICATION_RATE_LIMITED',
      retryAfterSeconds: 12,
    });

    expect(getErrorMessage(rateLimited, 'vi')).toContain('12 giây');
    expect(getErrorMessage(rateLimited, 'en')).toContain('12 seconds');

    const conflict = new ApiError('Raw conflict string', 412, {
      status: 412,
      code: 'TASK_CHANGED',
    });

    await useLocaleStore.getState().setLocale('en');
    const enDescriptor = resolveErrorDescriptor(conflict);
    expect(enDescriptor?.title).toBe('Update conflict');
    expect(enDescriptor?.message).toContain('another teammate');

    await useLocaleStore.getState().setLocale('vi');
    const viDescriptor = resolveErrorDescriptor(conflict);
    expect(viDescriptor?.title).toBe('Dữ liệu đã thay đổi');
    expect(viDescriptor?.message).toContain('thành viên khác');
  });

  it('maps transport network, timeout, and unknown errors without inspecting raw strings', () => {
    const timeoutErr = new Error('custom timeout text');
    timeoutErr.name = 'TimeoutError';
    expect(resolveErrorDescriptor(timeoutErr, 'en')).toMatchObject({
      title: 'Request timed out',
      isRetryable: true,
      isAuthError: false,
      isConflict: false,
    });

    const networkErr = new TypeError('Network request failed');
    expect(resolveErrorDescriptor(networkErr, 'en')).toMatchObject({
      title: 'No internet connection',
      isRetryable: true,
    });

    const unknownErr = new Error('Leaked internal stack message');
    const unknownMsg = getErrorMessage(unknownErr, 'en');
    expect(unknownMsg).toBe('An unexpected error occurred. Please try again.');
    expect(unknownMsg).not.toContain('Leaked internal stack message');
  });
});
