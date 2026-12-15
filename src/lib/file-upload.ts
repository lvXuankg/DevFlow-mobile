import { apiClient } from '@/lib/api-client';
import { ApiError, createAbortError } from '@/lib/problem-detail';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  MAX_ATTACHMENTS_PER_TASK,
  MAX_ATTACHMENT_BYTES,
  MAX_WORKSPACE_QUOTA_BYTES,
  type AttachmentCandidate,
  type AttachmentValidationErrorCode,
  type AttachmentValidationResult,
  type ConfirmTaskAttachmentRequest,
  type PresignTaskAttachmentRequest,
  type PresignTaskAttachmentResponse,
  type TaskAttachmentResponse,
  type UploadPayload,
  type UploadTaskAttachmentParams,
  type UploadToPresignedUrlOptions,
} from '@/types/attachment';

export {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  DEFAULT_UPLOAD_TIMEOUT_MS,
  MAX_ATTACHMENTS_PER_TASK,
  MAX_ATTACHMENT_BYTES,
  MAX_WORKSPACE_QUOTA_BYTES,
};

const ALLOWED_MIME_SET: ReadonlySet<string> = new Set<string>(ALLOWED_ATTACHMENT_MIME_TYPES);

export type FileUploadErrorCode =
  | AttachmentValidationErrorCode
  | 'INSECURE_UPLOAD_URL'
  | 'STORAGE_UPLOAD_FAILED'
  | 'REQUEST_TIMEOUT'
  | 'NETWORK_ERROR';

export class FileUploadError extends ApiError {
  readonly uploadCode: FileUploadErrorCode;

  constructor(message: string, status: number, code: FileUploadErrorCode) {
    super(message, status, {
      status,
      code,
      detail: message,
    });
    this.name = 'FileUploadError';
    this.uploadCode = code;
  }
}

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

function statusForValidationError(code: AttachmentValidationErrorCode): number {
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

export function validateAttachmentCandidate(
  candidate: AttachmentCandidate,
): AttachmentValidationResult {
  const trimmedName = candidate.filename.trim();
  if (trimmedName.length === 0 || trimmedName.length > 255) {
    return {
      valid: false,
      code: 'INVALID_FILENAME',
      message: 'Tên tệp không hợp lệ (tối đa 255 ký tự).',
    };
  }

  if (!Number.isFinite(candidate.byteSize) || candidate.byteSize <= 0) {
    return {
      valid: false,
      code: 'EMPTY_FILE',
      message: 'Tệp đính kèm không được rỗng.',
    };
  }

  const maxFileBytes = candidate.maxFileBytes ?? MAX_ATTACHMENT_BYTES;
  if (candidate.byteSize > maxFileBytes) {
    return {
      valid: false,
      code: 'FILE_TOO_LARGE',
      message: 'Tệp vượt quá dung lượng tối đa 10 MiB.',
    };
  }

  const normalizedMime = normalizeMimeType(candidate.contentType);
  if (!ALLOWED_MIME_SET.has(normalizedMime)) {
    return {
      valid: false,
      code: 'UNSUPPORTED_FILE_TYPE',
      message: `Định dạng tệp không được hỗ trợ (${candidate.contentType}).`,
    };
  }

  const maxAttachmentsPerTask = candidate.maxAttachmentsPerTask ?? MAX_ATTACHMENTS_PER_TASK;
  if (
    typeof candidate.existingAttachmentCount === 'number' &&
    candidate.existingAttachmentCount >= maxAttachmentsPerTask
  ) {
    return {
      valid: false,
      code: 'TASK_ATTACHMENT_LIMIT_REACHED',
      message: `Mỗi thẻ việc chỉ hỗ trợ tối đa ${maxAttachmentsPerTask} tệp đính kèm.`,
    };
  }

  const workspaceQuotaBytes = candidate.workspaceQuotaBytes ?? MAX_WORKSPACE_QUOTA_BYTES;
  if (
    typeof candidate.workspaceUsedBytes === 'number' &&
    candidate.workspaceUsedBytes + candidate.byteSize > workspaceQuotaBytes
  ) {
    return {
      valid: false,
      code: 'WORKSPACE_STORAGE_QUOTA_EXCEEDED',
      message: 'Không gian làm việc đã vượt giới hạn lưu trữ 250 MiB.',
    };
  }

  return { valid: true };
}

export function assertValidPresignedUploadUrl(uploadUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(uploadUrl);
  } catch {
    throw new FileUploadError('URL tải lên không hợp lệ.', 400, 'INSECURE_UPLOAD_URL');
  }

  if (parsed.protocol === 'https:') {
    return parsed;
  }

  if (parsed.protocol === 'http:' && isDevRuntime()) {
    return parsed;
  }

  throw new FileUploadError(
    'URL tải tệp lên phải sử dụng giao thức HTTPS.',
    400,
    'INSECURE_UPLOAD_URL',
  );
}

export function presignTaskAttachment(
  taskId: string,
  request: PresignTaskAttachmentRequest,
  signal?: AbortSignal,
): Promise<PresignTaskAttachmentResponse> {
  return apiClient.post<PresignTaskAttachmentResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/attachments/presign`,
    request,
    { signal },
  );
}

export function uploadToPresignedUrl(
  uploadUrl: string,
  payload: UploadPayload,
  requiredHeaders: Record<string, string> = {},
  options: UploadToPresignedUrlOptions = {},
): Promise<void> {
  const { onProgress, signal, timeoutMs = DEFAULT_UPLOAD_TIMEOUT_MS } = options;

  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }

  try {
    assertValidPresignedUploadUrl(uploadUrl);
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let settled = false;
    let abortedBySignal = false;

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
    };

    const finishResolve = () => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve();
    };

    const finishReject = (error: unknown) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };

    const onAbort = () => {
      abortedBySignal = true;
      xhr.abort();
      finishReject(createAbortError());
    };

    if (signal) {
      if (signal.aborted) {
        finishReject(createAbortError());
        return;
      }
      signal.addEventListener('abort', onAbort, { once: true });
    }

    xhr.open('PUT', uploadUrl, true);
    xhr.timeout = timeoutMs;

    // Never leak Authorization headers to third-party presigned storage URLs.
    for (const [headerName, headerValue] of Object.entries(requiredHeaders)) {
      const normalizedKey = headerName.trim().toLowerCase();
      if (normalizedKey.length === 0 || normalizedKey === 'authorization') {
        continue;
      }
      xhr.setRequestHeader(headerName, headerValue);
    }

    if (xhr.upload && onProgress) {
      xhr.upload.onprogress = (event) => {
        const loaded = typeof event.loaded === 'number' && Number.isFinite(event.loaded)
          ? Math.max(0, event.loaded)
          : 0;
        const total =
          event.lengthComputable &&
          typeof event.total === 'number' &&
          Number.isFinite(event.total) &&
          event.total > 0
            ? event.total
            : 0;
        const progress = total > 0 ? Math.min(1, Math.max(0, loaded / total)) : 0;
        onProgress({ loaded, total, progress });
      };
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        finishResolve();
        return;
      }
      finishReject(
        new FileUploadError(
          `Tải tệp lên máy chủ lưu trữ thất bại (HTTP ${xhr.status}).`,
          xhr.status,
          'STORAGE_UPLOAD_FAILED',
        ),
      );
    };

    xhr.onerror = () => {
      if (abortedBySignal) {
        finishReject(createAbortError());
        return;
      }
      finishReject(
        new FileUploadError(
          'Không thể tải tệp lên máy chủ lưu trữ. Vui lòng kiểm tra kết nối mạng.',
          0,
          'NETWORK_ERROR',
        ),
      );
    };

    xhr.ontimeout = () => {
      finishReject(
        new FileUploadError(
          'Tải tệp lên vượt quá thời gian chờ. Vui lòng thử lại.',
          408,
          'REQUEST_TIMEOUT',
        ),
      );
    };

    xhr.onabort = () => {
      finishReject(createAbortError());
    };

    // React Native's XMLHttpRequest natively accepts Blob, ArrayBuffer, Uint8Array, and { uri }.
    xhr.send(payload as XMLHttpRequestBodyInit);
  });
}

export function confirmTaskAttachment(
  taskId: string,
  request: ConfirmTaskAttachmentRequest,
  signal?: AbortSignal,
): Promise<TaskAttachmentResponse> {
  return apiClient.post<TaskAttachmentResponse>(
    `/api/v1/tasks/${encodeURIComponent(taskId)}/attachments`,
    request,
    { signal },
  );
}

export async function uploadTaskAttachment(
  params: UploadTaskAttachmentParams,
): Promise<TaskAttachmentResponse> {
  const {
    taskId,
    filename,
    contentType,
    byteSize,
    payload,
    existingAttachmentCount,
    workspaceUsedBytes,
    workspaceQuotaBytes,
    maxFileBytes,
    maxAttachmentsPerTask,
    onProgress,
    signal,
    timeoutMs,
  } = params;

  const validation = validateAttachmentCandidate({
    filename,
    contentType,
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
      statusForValidationError(validation.code),
      validation.code,
    );
  }

  const presigned = await presignTaskAttachment(
    taskId,
    {
      filename: filename.trim(),
      contentType: normalizeMimeType(contentType),
      byteSize,
    },
    signal,
  );

  await uploadToPresignedUrl(presigned.uploadUrl, payload, presigned.requiredHeaders, {
    onProgress,
    signal,
    timeoutMs,
  });

  return confirmTaskAttachment(taskId, { attachmentId: presigned.attachmentId }, signal);
}
