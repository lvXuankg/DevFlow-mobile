import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { translate } from '@/i18n';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  confirmTaskAttachment,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  FileUploadError,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_TASK,
  MAX_WORKSPACE_QUOTA_BYTES,
  presignTaskAttachment,
  uploadToPresignedUrl,
  validateAttachmentCandidate,
} from '@/lib/file-upload';
import { getErrorMessage } from '@/lib/error-messages';
import { createAbortError, isAbortError, isApiError } from '@/lib/problem-detail';
import type {
  AttachmentCandidate,
  AttachmentValidationErrorCode,
  AttachmentValidationResult,
  TaskAttachmentResponse,
  UploadPayload,
  UploadProgress,
} from '@/types/attachment';

export {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  FileUploadError,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_TASK,
  MAX_WORKSPACE_QUOTA_BYTES,
};

export type AttachmentUploadPhase = 'presigning' | 'uploading' | 'confirming' | 'done';

export interface AttachmentUploadProgressEvent extends UploadProgress {
  phase: AttachmentUploadPhase;
}

export interface ThreePhaseAttachmentUploadParams {
  taskId: string;
  filename: string;
  contentType: string;
  byteSize: number;
  payload: UploadPayload;
  existingAttachmentCount?: number;
  workspaceUsedBytes?: number;
  workspaceQuotaBytes?: number;
  maxFileBytes?: number;
  maxAttachmentsPerTask?: number;
  onProgress?: (event: AttachmentUploadProgressEvent) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
  retryOnExpiredPresign?: boolean;
  maxNetworkRetries?: number;
}

export interface PickedFileAssetLike {
  uri: string;
  name?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  size?: number | null;
  fileSize?: number | null;
  file?: Blob | null;
}

export interface DownloadAndShareAttachmentParams {
  downloadUrl: string;
  filename: string;
  contentType?: string | null;
  dialogTitle?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface DownloadAndShareAttachmentResult {
  filename: string;
  shared: boolean;
  platform: 'web' | 'native';
}

const EXTENSION_MIME_MAP: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
  log: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
  markdown: 'text/markdown',
  json: 'application/json',
};

const IMAGE_MIME_SET: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]);

const UNSAFE_FILENAME_CHARS_REGEX = /[<>:"/\\|?*\u0000-\u001F\u007F]/g;
const MAX_LOCAL_FILENAME_LENGTH = 120;
const PRESIGN_EXPIRY_SKEW_MS = 2_000;
const DEFAULT_DOWNLOAD_TIMEOUT_MS = 60_000;

function isDevRuntime(): boolean {
  const globalScope = globalThis as { __DEV__?: unknown };
  if (typeof globalScope.__DEV__ === 'boolean') {
    return globalScope.__DEV__;
  }
  return typeof __DEV__ !== 'undefined' ? Boolean(__DEV__) : false;
}

function normalizeMimeType(contentType: string): string {
  const semiColonIndex = contentType.indexOf(';');
  const base = semiColonIndex >= 0 ? contentType.slice(0, semiColonIndex) : contentType;
  return base.trim().toLowerCase();
}

function extractExtension(filename: string): string {
  const cleaned = filename.split(/[?#]/)[0] ?? filename;
  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot < 0 || lastDot === cleaned.length - 1) {
    return '';
  }
  return cleaned.slice(lastDot + 1).trim().toLowerCase();
}

export function inferMimeType(filename: string, explicitMimeType?: string | null): string {
  const normalizedExplicit = explicitMimeType ? normalizeMimeType(explicitMimeType) : '';
  if (normalizedExplicit.length > 0 && normalizedExplicit !== 'application/octet-stream') {
    return normalizedExplicit;
  }
  const ext = extractExtension(filename);
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  return normalizedExplicit;
}

export function isImageAttachment(
  attachment: Pick<TaskAttachmentResponse, 'image' | 'contentType'>,
): boolean {
  if (attachment.image) {
    return true;
  }
  return IMAGE_MIME_SET.has(normalizeMimeType(attachment.contentType));
}

export function getAttachmentKindLabel(contentType: string, filename: string): string {
  const normalized = normalizeMimeType(contentType);
  if (IMAGE_MIME_SET.has(normalized)) {
    return 'IMG';
  }
  switch (normalized) {
    case 'application/pdf':
      return 'PDF';
    case 'application/zip':
      return 'ZIP';
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return 'DOC';
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      return 'XLS';
    case 'text/csv':
      return 'CSV';
    case 'text/markdown':
      return 'MD';
    case 'application/json':
      return 'JSON';
    case 'text/plain': {
      const ext = extractExtension(filename);
      return ext === 'log' ? 'LOG' : 'TXT';
    }
    default: {
      const ext = extractExtension(filename).toUpperCase();
      return ext.length > 0 && ext.length <= 4 ? ext : 'FILE';
    }
  }
}

export function formatMiB(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0';
  }
  const mib = bytes / (1024 * 1024);
  if (mib >= 100) {
    return Number.isInteger(mib) ? String(mib) : mib.toFixed(1).replace(/\.0$/, '');
  }
  return mib.toFixed(1).replace(/\.0$/, '');
}

export function formatQuotaSummary(
  usedBytes: number,
  quotaBytes: number = MAX_WORKSPACE_QUOTA_BYTES,
): string {
  return `${formatMiB(usedBytes)} / ${formatMiB(quotaBytes)} MiB`;
}

export function isExpiredTimestamp(
  expiresAt: string | null | undefined,
  nowMs: number = Date.now(),
  skewMs: number = PRESIGN_EXPIRY_SKEW_MS,
): boolean {
  if (!expiresAt) {
    return false;
  }
  const parsedMs = Date.parse(expiresAt);
  if (!Number.isFinite(parsedMs)) {
    return false;
  }
  return parsedMs - skewMs <= nowMs;
}

export function sanitizeAttachmentFilename(rawFilename: string | null | undefined): string {
  const fallback = 'attachment';
  if (!rawFilename || typeof rawFilename !== 'string') {
    return fallback;
  }
  const basename = rawFilename.split(/[\\/]/).pop() ?? '';
  const cleaned = basename
    .replace(UNSAFE_FILENAME_CHARS_REGEX, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .trim();

  if (cleaned.length === 0 || cleaned === '.' || cleaned === '..') {
    return fallback;
  }

  if (cleaned.length <= MAX_LOCAL_FILENAME_LENGTH) {
    return cleaned;
  }

  const ext = extractExtension(cleaned);
  const extSuffix = ext ? `.${ext}` : '';
  const maxBase = Math.max(1, MAX_LOCAL_FILENAME_LENGTH - extSuffix.length);
  return `${cleaned.slice(0, maxBase).replace(/[\s.]+$/g, '') || fallback}${extSuffix}`;
}

export function assertValidDownloadUrl(downloadUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(downloadUrl);
  } catch {
    throw new FileUploadError('URL tải tệp không hợp lệ.', 400, 'INSECURE_UPLOAD_URL');
  }

  if (parsed.protocol === 'https:') {
    return parsed;
  }
  if (parsed.protocol === 'http:' && isDevRuntime()) {
    return parsed;
  }

  throw new FileUploadError(
    'URL tải tệp phải sử dụng giao thức HTTPS.',
    400,
    'INSECURE_UPLOAD_URL',
  );
}

function localizedValidationMessage(
  code: AttachmentValidationErrorCode,
  maxAttachmentsPerTask: number,
): string {
  switch (code) {
    case 'FILE_TOO_LARGE':
      return 'Tệp vượt quá 10 MB.';
    case 'TASK_ATTACHMENT_LIMIT_REACHED':
      return `Đạt giới hạn ${maxAttachmentsPerTask} tệp/thẻ.`;
    case 'WORKSPACE_STORAGE_QUOTA_EXCEEDED':
      return 'Vượt hạn mức 250 MiB của workspace.';
    case 'UNSUPPORTED_FILE_TYPE':
      return 'Định dạng tệp không được hỗ trợ.';
    case 'EMPTY_FILE':
      return 'Tệp đính kèm không được rỗng.';
    case 'INVALID_FILENAME':
      return 'Tên tệp không hợp lệ (tối đa 255 ký tự).';
  }
}

function statusForValidationCode(code: AttachmentValidationErrorCode): number {
  switch (code) {
    case 'FILE_TOO_LARGE':
      return 413;
    case 'TASK_ATTACHMENT_LIMIT_REACHED':
    case 'WORKSPACE_STORAGE_QUOTA_EXCEEDED':
      return 409;
    default:
      return 400;
  }
}

export function precheckAttachmentUpload(candidate: AttachmentCandidate): AttachmentValidationResult {
  const normalizedMime = inferMimeType(candidate.filename, candidate.contentType);
  const maxFileBytes = candidate.maxFileBytes ?? MAX_ATTACHMENT_BYTES;
  const maxAttachmentsPerTask = candidate.maxAttachmentsPerTask ?? MAX_ATTACHMENTS_PER_TASK;
  const workspaceQuotaBytes = candidate.workspaceQuotaBytes ?? MAX_WORKSPACE_QUOTA_BYTES;

  const result = validateAttachmentCandidate({
    ...candidate,
    contentType: normalizedMime,
    maxFileBytes,
    maxAttachmentsPerTask,
    workspaceQuotaBytes,
  });

  if (result.valid) {
    return result;
  }

  return {
    valid: false,
    code: result.code,
    message: localizedValidationMessage(result.code, maxAttachmentsPerTask),
  };
}

export function mapAttachmentErrorMessage(error: unknown): string {
  if (isAbortError(error)) {
    return 'Đã hủy tải tệp.';
  }

  const code =
    error instanceof FileUploadError
      ? error.uploadCode
      : isApiError(error)
        ? error.code
        : undefined;
  const status = isApiError(error) ? error.status : undefined;

  if (code === 'FILE_TOO_LARGE' || status === 413) {
    return 'Tệp vượt quá 10 MB.';
  }
  if (code === 'TASK_ATTACHMENT_LIMIT_REACHED') {
    return 'Đạt giới hạn 20 tệp/thẻ.';
  }
  if (code === 'WORKSPACE_STORAGE_QUOTA_EXCEEDED') {
    return 'Vượt hạn mức 250 MiB của workspace.';
  }
  if (code === 'UNSUPPORTED_FILE_TYPE' || code === 'INVALID_CONTENT_TYPE') {
    return 'Định dạng tệp không được hỗ trợ.';
  }
  if (code === 'EXECUTABLE_FILE_REJECTED') {
    return 'Không cho phép tải lên tệp thực thi.';
  }
  if (code === 'EMPTY_FILE' || code === 'INVALID_FILE_SIZE') {
    return 'Tệp đính kèm không được rỗng.';
  }
  if (code === 'INVALID_FILENAME') {
    return 'Tên tệp không hợp lệ.';
  }
  if (code === 'UPLOAD_EXPIRED') {
    return 'Phiên tải lên đã hết hạn. Vui lòng thử lại.';
  }
  if (code === 'FILE_SIZE_MISMATCH') {
    return 'Dung lượng tệp không khớp với thông tin đã đăng ký.';
  }
  if (code === 'MIME_TYPE_MISMATCH') {
    return 'Định dạng nội dung tệp không khớp.';
  }
  if (code === 'UPLOAD_NOT_FOUND') {
    return 'Không tìm thấy tệp trên máy chủ lưu trữ. Vui lòng thử lại.';
  }
  if (code === 'UPLOAD_CONFLICT' || code === 'ATTACHMENT_ALREADY_CONFIRMED') {
    return 'Tệp này đã được xác nhận hoặc đang xử lý.';
  }
  if (code === 'STORAGE_UNAVAILABLE' || status === 503) {
    return 'Dịch vụ lưu trữ tạm thời gián đoạn. Vui lòng thử lại sau.';
  }
  if (code === 'REQUEST_TIMEOUT' || status === 408) {
    return 'Tải tệp lên vượt quá thời gian chờ. Vui lòng thử lại.';
  }
  if (code === 'NETWORK_ERROR') {
    return 'Không thể kết nối máy chủ lưu trữ. Vui lòng kiểm tra kết nối mạng.';
  }
  if (code === 'INSECURE_UPLOAD_URL') {
    return 'URL tải tệp không an toàn.';
  }
  if (code === 'RATE_LIMIT_EXCEEDED' || status === 429) {
    return 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.';
  }
  if (status === 403) {
    return 'Bạn không có quyền thao tác với tệp đính kèm này.';
  }
  return getErrorMessage(error) ?? translate('taskDetail.errors.attachmentFailed');
}

export function resolvePickedFileSize(asset: PickedFileAssetLike): number {
  if (typeof asset.size === 'number' && Number.isFinite(asset.size) && asset.size >= 0) {
    return asset.size;
  }
  if (typeof asset.fileSize === 'number' && Number.isFinite(asset.fileSize) && asset.fileSize >= 0) {
    return asset.fileSize;
  }
  if (asset.file && typeof asset.file.size === 'number' && Number.isFinite(asset.file.size)) {
    return asset.file.size;
  }
  if (process.env.EXPO_OS !== 'web' && asset.uri) {
    try {
      const localFile = new File(asset.uri);
      if (typeof localFile.size === 'number' && Number.isFinite(localFile.size)) {
        return localFile.size;
      }
    } catch {
      return 0;
    }
  }
  return 0;
}

export function resolvePickedFilename(asset: PickedFileAssetLike, fallback = 'upload'): string {
  const candidate = asset.name ?? asset.fileName;
  if (typeof candidate === 'string' && candidate.trim().length > 0) {
    return candidate.trim();
  }
  const fromUri = asset.uri.split(/[?#]/)[0]?.split('/').pop();
  if (fromUri && fromUri.trim().length > 0) {
    return decodeSafeSegment(fromUri.trim());
  }
  return fallback;
}

function decodeSafeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

export function resolvePickedUploadPayload(
  asset: PickedFileAssetLike,
  filename: string,
  contentType: string,
): UploadPayload {
  if (process.env.EXPO_OS === 'web' && asset.file && typeof Blob !== 'undefined' && asset.file instanceof Blob) {
    return asset.file;
  }
  return {
    uri: asset.uri,
    type: contentType,
    name: filename,
  };
}

function sleepWithAbort(delayMs: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, delayMs);
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isRetryableNetworkFailure(error: unknown): boolean {
  if (isAbortError(error)) {
    return false;
  }
  if (error instanceof FileUploadError) {
    return error.uploadCode === 'NETWORK_ERROR' || error.uploadCode === 'REQUEST_TIMEOUT';
  }
  return false;
}

/**
 * Strict 3-phase S3 attachment uploader reusing `@/lib/file-upload`:
 * 1. Client pre-checks (10 MB / 20 files / 250 MiB / MIME) BEFORE `/presign`
 * 2. Presign (`POST /tasks/{taskId}/attachments/presign`) + TTL check
 * 3. Direct S3 `PUT` (via `uploadToPresignedUrl`, NO `Authorization` Bearer header)
 * 4. Confirm (`POST /tasks/{taskId}/attachments` `{ attachmentId }`)
 */
export async function uploadAttachmentWith3Phase(
  params: ThreePhaseAttachmentUploadParams,
): Promise<TaskAttachmentResponse> {
  const {
    taskId,
    filename,
    contentType,
    byteSize,
    payload,
    existingAttachmentCount,
    workspaceUsedBytes,
    workspaceQuotaBytes = MAX_WORKSPACE_QUOTA_BYTES,
    maxFileBytes = MAX_ATTACHMENT_BYTES,
    maxAttachmentsPerTask = MAX_ATTACHMENTS_PER_TASK,
    onProgress,
    signal,
    timeoutMs = DEFAULT_UPLOAD_TIMEOUT_MS,
    retryOnExpiredPresign = true,
    maxNetworkRetries = 0,
  } = params;

  const trimmedFilename = filename.trim();
  const normalizedMime = inferMimeType(trimmedFilename, contentType);

  // Strict client pre-checks BEFORE touching `/presign`.
  const validation = precheckAttachmentUpload({
    filename: trimmedFilename,
    contentType: normalizedMime,
    byteSize,
    existingAttachmentCount,
    workspaceUsedBytes,
    workspaceQuotaBytes,
    maxFileBytes,
    maxAttachmentsPerTask,
  });

  if (!validation.valid) {
    throw new FileUploadError(
      validation.message,
      statusForValidationCode(validation.code),
      validation.code,
    );
  }

  let presignAttemptsRemaining = retryOnExpiredPresign ? 1 : 0;

  while (true) {
    if (signal?.aborted) {
      throw createAbortError();
    }

    onProgress?.({ phase: 'presigning', loaded: 0, total: byteSize, progress: 0.05 });

    const presigned = await presignTaskAttachment(
      taskId,
      {
        filename: trimmedFilename,
        contentType: normalizedMime,
        byteSize,
      },
      signal,
    );

    if (isExpiredTimestamp(presigned.expiresAt)) {
      if (presignAttemptsRemaining > 0) {
        presignAttemptsRemaining -= 1;
        continue;
      }
      throw new FileUploadError(
        'Phiên tải lên đã hết hạn. Vui lòng thử lại.',
        403,
        'STORAGE_UPLOAD_FAILED',
      );
    }

    let putAttempt = 0;
    let shouldRepresign = false;

    while (true) {
      try {
        await uploadToPresignedUrl(presigned.uploadUrl, payload, presigned.requiredHeaders, {
          timeoutMs,
          signal,
          onProgress: (event) => {
            onProgress?.({
              phase: 'uploading',
              loaded: event.loaded,
              total: event.total > 0 ? event.total : byteSize,
              // Reserve 0.05 for presign and 0.1 for confirm so progress advances smoothly.
              progress: Math.min(0.9, 0.05 + event.progress * 0.85),
            });
          },
        });
        break;
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }
        if (isApiError(error) && error.status === 413) {
          throw new FileUploadError('Tệp vượt quá 10 MB.', 413, 'FILE_TOO_LARGE');
        }
        if (
          isApiError(error) &&
          error.status === 403 &&
          isExpiredTimestamp(presigned.expiresAt)
        ) {
          if (presignAttemptsRemaining > 0) {
            presignAttemptsRemaining -= 1;
            shouldRepresign = true;
            break;
          }
          throw new FileUploadError(
            'Phiên tải lên đã hết hạn. Vui lòng thử lại.',
            403,
            'STORAGE_UPLOAD_FAILED',
          );
        }
        if (putAttempt < maxNetworkRetries && isRetryableNetworkFailure(error)) {
          putAttempt += 1;
          await sleepWithAbort(400 * putAttempt, signal);
          continue;
        }
        throw error;
      }
    }

    if (shouldRepresign) {
      continue;
    }

    onProgress?.({ phase: 'confirming', loaded: byteSize, total: byteSize, progress: 0.92 });

    const confirmed = await confirmTaskAttachment(
      taskId,
      { attachmentId: presigned.attachmentId },
      signal,
    );

    onProgress?.({ phase: 'done', loaded: byteSize, total: byteSize, progress: 1 });
    return confirmed;
  }
}

/**
 * Downloads an attachment from a presigned S3 URL (NO `Authorization` header!)
 * using SDK 58 `expo-file-system` (`File`, `Paths.cache`) + `expo-sharing`,
 * with web Blob download fallback and guaranteed cache cleanup.
 */
export async function downloadAndShareAttachment(
  params: DownloadAndShareAttachmentParams,
): Promise<DownloadAndShareAttachmentResult> {
  const {
    downloadUrl,
    filename,
    contentType,
    dialogTitle,
    signal,
    timeoutMs = DEFAULT_DOWNLOAD_TIMEOUT_MS,
  } = params;

  if (signal?.aborted) {
    throw createAbortError();
  }

  assertValidDownloadUrl(downloadUrl);
  const safeFilename = sanitizeAttachmentFilename(filename);
  const resolvedMime =
    contentType && contentType.trim().length > 0
      ? normalizeMimeType(contentType)
      : inferMimeType(safeFilename, 'application/octet-stream') || 'application/octet-stream';

  const controller = new AbortController();
  let timedOut = false;
  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort();
  };
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  let bytesBuffer: ArrayBuffer;
  try {
    // Deliberately omit Authorization header on third-party presigned storage URLs.
    const response = await fetch(downloadUrl, {
      method: 'GET',
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 413) {
        throw new FileUploadError('Tệp vượt quá 10 MB.', 413, 'FILE_TOO_LARGE');
      }
      throw new FileUploadError(
        `Không thể tải tệp xuống (HTTP ${response.status}).`,
        response.status,
        'STORAGE_UPLOAD_FAILED',
      );
    }

    bytesBuffer = await response.arrayBuffer();
  } catch (error) {
    if (timedOut) {
      throw new FileUploadError(
        'Tải tệp xuống vượt quá thời gian chờ. Vui lòng thử lại.',
        408,
        'REQUEST_TIMEOUT',
      );
    }
    if (isAbortError(error)) {
      throw createAbortError();
    }
    if (error instanceof FileUploadError) {
      throw error;
    }
    throw new FileUploadError(
      'Không thể tải tệp xuống. Vui lòng kiểm tra kết nối mạng.',
      0,
      'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timeoutHandle);
    signal?.removeEventListener('abort', onExternalAbort);
  }

  if (process.env.EXPO_OS === 'web') {
    if (
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function' ||
      typeof document === 'undefined'
    ) {
      return { filename: safeFilename, shared: false, platform: 'web' };
    }

    const blob = new Blob([bytesBuffer], { type: resolvedMime });
    const objectUrl = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = safeFilename;
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return { filename: safeFilename, shared: true, platform: 'web' };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const tempFile = new File(Paths.cache, safeFilename);
  try {
    tempFile.create({ intermediates: true, overwrite: true });
    await tempFile.write(new Uint8Array(bytesBuffer));

    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return { filename: safeFilename, shared: false, platform: 'native' };
    }

    await Sharing.shareAsync(tempFile.uri, {
      mimeType: resolvedMime,
      dialogTitle: dialogTitle ?? safeFilename,
    });
    return { filename: safeFilename, shared: true, platform: 'native' };
  } finally {
    try {
      if (tempFile.exists) {
        tempFile.delete();
      }
    } catch {
      // Best-effort cleanup of cached attachment file.
    }
  }
}
