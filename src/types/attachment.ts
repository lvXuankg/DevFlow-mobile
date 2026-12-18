export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_TASK = 20;
export const MAX_WORKSPACE_QUOTA_BYTES = 250 * 1024 * 1024;
export const DEFAULT_UPLOAD_TIMEOUT_MS = 60_000;

export const ALLOWED_ATTACHMENT_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
] as const;

export type AllowedAttachmentMimeType = (typeof ALLOWED_ATTACHMENT_MIME_TYPES)[number];

export interface PresignTaskAttachmentRequest {
  filename: string;
  contentType: string;
  byteSize: number;
}

export interface PresignTaskAttachmentResponse {
  attachmentId: string;
  uploadUrl: string;
  expiresAt: string;
  requiredHeaders: Record<string, string>;
  sanitizedFilename: string;
  contentType: string;
  byteSize: number;
}

export interface ConfirmTaskAttachmentRequest {
  attachmentId: string;
}

export interface TaskAttachmentResponse {
  id: string;
  taskId: string;
  filename: string;
  contentType: string;
  byteSize: number;
  uploaderId: string;
  createdAt: string;
  image: boolean;
}

export interface TaskAttachmentListResponse {
  items: TaskAttachmentResponse[];
  workspaceUsedBytes: number;
  workspaceQuotaBytes: number;
  maxFileBytes: number;
  maxAttachmentsPerTask: number;
}

export interface TaskAttachmentDownloadResponse {
  attachmentId: string;
  downloadUrl: string;
  expiresAt: string;
  contentType: string;
  filename: string;
  byteSize: number;
}

export interface FileUriUploadPayload {
  uri: string;
  type?: string;
  name?: string;
}

export type UploadPayload = Blob | ArrayBuffer | Uint8Array | FileUriUploadPayload;

export interface UploadProgress {
  loaded: number;
  total: number;
  progress: number;
}

export interface UploadToPresignedUrlOptions {
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface AttachmentCandidate {
  filename: string;
  contentType: string;
  byteSize: number;
  existingAttachmentCount?: number;
  workspaceUsedBytes?: number;
  workspaceQuotaBytes?: number;
  maxFileBytes?: number;
  maxAttachmentsPerTask?: number;
}

export type AttachmentValidationErrorCode =
  | 'INVALID_FILENAME'
  | 'EMPTY_FILE'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'TASK_ATTACHMENT_LIMIT_REACHED'
  | 'WORKSPACE_STORAGE_QUOTA_EXCEEDED';

export type AttachmentValidationResult =
  | { valid: true }
  | { valid: false; code: AttachmentValidationErrorCode; message: string };

export interface UploadTaskAttachmentParams {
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
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
}
