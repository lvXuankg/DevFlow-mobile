import * as SecureStore from 'expo-secure-store';

import {
  FileUploadError,
  MAX_ATTACHMENTS_PER_TASK,
  MAX_ATTACHMENT_BYTES,
  MAX_WORKSPACE_QUOTA_BYTES,
  uploadTaskAttachment,
  uploadToPresignedUrl,
  validateAttachmentCandidate,
} from '@/lib/file-upload';
import { isAbortError } from '@/lib/problem-detail';
import { tokenStorage } from '@/lib/token-storage';
import type { UploadProgress } from '@/types/attachment';

type SecureStoreMock = typeof SecureStore & { __clearStore?: () => void };

interface MockXhrInstance {
  method: string;
  url: string;
  timeout: number;
  status: number;
  headers: Record<string, string>;
  sentBody: unknown;
  aborted: boolean;
  upload: {
    onprogress: ((event: ProgressEvent) => void) | null;
  };
  onload: (() => void) | null;
  onerror: (() => void) | null;
  ontimeout: (() => void) | null;
  onabort: (() => void) | null;
  open: (method: string, url: string) => void;
  setRequestHeader: (key: string, value: string) => void;
  send: (body: unknown) => void;
  abort: () => void;
}

class FakeXMLHttpRequest implements MockXhrInstance {
  static instances: FakeXMLHttpRequest[] = [];
  static onSend: ((instance: FakeXMLHttpRequest) => void) | null = null;

  method = '';
  url = '';
  timeout = 0;
  status = 200;
  headers: Record<string, string> = {};
  sentBody: unknown = null;
  aborted = false;
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = {
    onprogress: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeXMLHttpRequest.instances.push(this);
  }

  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(key: string, value: string): void {
    this.headers[key] = value;
  }

  send(body: unknown): void {
    this.sentBody = body;
    FakeXMLHttpRequest.onSend?.(this);
  }

  abort(): void {
    this.aborted = true;
    this.onabort?.();
  }
}

function makeJsonResponse(body: unknown, status = 200): Response {
  const payload = JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: () => null,
    } as unknown as Headers,
    text: async () => payload,
  } as Response;
}

describe('file-upload (3-step presigned S3 upload)', () => {
  const originalXhr = globalThis.XMLHttpRequest;
  const originalFetch = globalThis.fetch;
  const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__;
  let fetchMock: jest.Mock;

  beforeEach(async () => {
    (SecureStore as SecureStoreMock).__clearStore?.();
    await tokenStorage.saveTokens('secret-jwt-token', 'refresh-token');

    FakeXMLHttpRequest.instances = [];
    FakeXMLHttpRequest.onSend = null;
    globalThis.XMLHttpRequest = FakeXMLHttpRequest as unknown as typeof XMLHttpRequest;

    fetchMock = jest.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
  });

  afterEach(() => {
    globalThis.XMLHttpRequest = originalXhr;
    globalThis.fetch = originalFetch;
    (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
  });

  it('validates 10 MiB file limit, 20 files/task limit, 250 MiB workspace quota, and allowed MIME types', () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_ATTACHMENTS_PER_TASK).toBe(20);
    expect(MAX_WORKSPACE_QUOTA_BYTES).toBe(250 * 1024 * 1024);

    expect(
      validateAttachmentCandidate({
        filename: 'spec.pdf',
        contentType: 'application/pdf',
        byteSize: 1024,
        existingAttachmentCount: 5,
        workspaceUsedBytes: 1024,
      }),
    ).toEqual({ valid: true });

    expect(
      validateAttachmentCandidate({
        filename: 'notes.txt',
        contentType: 'text/plain; charset=utf-8',
        byteSize: 512,
      }),
    ).toEqual({ valid: true });

    expect(
      validateAttachmentCandidate({
        filename: 'empty.png',
        contentType: 'image/png',
        byteSize: 0,
      }),
    ).toMatchObject({ valid: false, code: 'EMPTY_FILE' });

    expect(
      validateAttachmentCandidate({
        filename: 'huge.zip',
        contentType: 'application/zip',
        byteSize: MAX_ATTACHMENT_BYTES + 1,
      }),
    ).toMatchObject({ valid: false, code: 'FILE_TOO_LARGE' });

    expect(
      validateAttachmentCandidate({
        filename: 'malware.exe',
        contentType: 'application/x-msdownload',
        byteSize: 2048,
      }),
    ).toMatchObject({ valid: false, code: 'UNSUPPORTED_FILE_TYPE' });

    expect(
      validateAttachmentCandidate({
        filename: 'img21.png',
        contentType: 'image/png',
        byteSize: 2048,
        existingAttachmentCount: MAX_ATTACHMENTS_PER_TASK,
      }),
    ).toMatchObject({ valid: false, code: 'TASK_ATTACHMENT_LIMIT_REACHED' });

    expect(
      validateAttachmentCandidate({
        filename: 'over-quota.pdf',
        contentType: 'application/pdf',
        byteSize: 5 * 1024 * 1024,
        workspaceUsedBytes: MAX_WORKSPACE_QUOTA_BYTES - 1024,
      }),
    ).toMatchObject({ valid: false, code: 'WORKSPACE_STORAGE_QUOTA_EXCEEDED' });
  });

  it('never leaks Authorization header to presigned S3 URL and attaches all safe requiredHeaders', async () => {
    FakeXMLHttpRequest.onSend = (xhr) => {
      xhr.status = 200;
      xhr.onload?.();
    };

    const payload = new Uint8Array([1, 2, 3, 4]);
    await uploadToPresignedUrl(
      'https://s3.amazonaws.com/devflow-staging/object-1?X-Amz-Signature=abc',
      payload,
      {
        'Content-Type': 'image/png',
        'x-amz-server-side-encryption': 'AES256',
        Authorization: 'Bearer MUST-NOT-BE-SENT',
        authorization: 'Bearer ALSO-STRIPPED',
      },
    );

    expect(FakeXMLHttpRequest.instances).toHaveLength(1);
    const xhr = FakeXMLHttpRequest.instances[0];
    expect(xhr.method).toBe('PUT');
    expect(xhr.headers['Content-Type']).toBe('image/png');
    expect(xhr.headers['x-amz-server-side-encryption']).toBe('AES256');
    const lowerHeaderKeys = Object.keys(xhr.headers).map((k) => k.toLowerCase());
    expect(lowerHeaderKeys).not.toContain('authorization');
    expect(xhr.sentBody).toBe(payload);
  });

  it('rejects insecure http:// presigned URLs when __DEV__ is false, but permits them in dev', async () => {
    FakeXMLHttpRequest.onSend = (xhr) => {
      xhr.status = 200;
      xhr.onload?.();
    };

    (globalThis as { __DEV__?: boolean }).__DEV__ = false;

    await expect(
      uploadToPresignedUrl(
        'http://minio.local:9000/bucket/file.png',
        new Uint8Array([9]),
        { 'Content-Type': 'image/png' },
      ),
    ).rejects.toMatchObject({
      name: 'FileUploadError',
      code: 'INSECURE_UPLOAD_URL',
    });
    expect(FakeXMLHttpRequest.instances).toHaveLength(0);

    // HTTPS still succeeds in production
    await uploadToPresignedUrl(
      'https://r2.devflow.app/bucket/file.png',
      new Uint8Array([9]),
      { 'Content-Type': 'image/png' },
    );
    expect(FakeXMLHttpRequest.instances).toHaveLength(1);

    // HTTP is permitted when __DEV__ is true
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    await uploadToPresignedUrl(
      'http://localhost:9000/bucket/file.png',
      new Uint8Array([9]),
      { 'Content-Type': 'image/png' },
    );
    expect(FakeXMLHttpRequest.instances).toHaveLength(2);
  });

  it('reports upload progress accurately and supports AbortSignal cancellation', async () => {
    const progressEvents: UploadProgress[] = [];

    FakeXMLHttpRequest.onSend = (xhr) => {
      xhr.upload.onprogress?.({
        lengthComputable: true,
        loaded: 250,
        total: 1000,
      } as ProgressEvent);
      xhr.upload.onprogress?.({
        lengthComputable: true,
        loaded: 1000,
        total: 1000,
      } as ProgressEvent);
      xhr.status = 200;
      xhr.onload?.();
    };

    await uploadToPresignedUrl(
      'https://s3.devflow.app/upload/1',
      { uri: 'file:///tmp/screenshot.png', type: 'image/png', name: 'screenshot.png' },
      { 'Content-Type': 'image/png' },
      {
        onProgress: (p) => progressEvents.push(p),
      },
    );

    expect(progressEvents).toEqual([
      { loaded: 250, total: 1000, progress: 0.25 },
      { loaded: 1000, total: 1000, progress: 1 },
    ]);

    // Abort in flight
    FakeXMLHttpRequest.onSend = () => {
      // Keep pending until aborted
    };
    const controller = new AbortController();
    const uploadPromise = uploadToPresignedUrl(
      'https://s3.devflow.app/upload/2',
      new Uint8Array([1, 2, 3]),
      { 'Content-Type': 'image/png' },
      { signal: controller.signal },
    );

    controller.abort();

    try {
      await uploadPromise;
      throw new Error('Expected AbortError');
    } catch (error) {
      expect(isAbortError(error)).toBe(true);
      expect(error).not.toBeInstanceOf(FileUploadError);
    }
    expect(FakeXMLHttpRequest.instances[1].aborted).toBe(true);
  });

  it('executes the full 3-step presign -> S3 PUT -> confirm flow', async () => {
    const taskId = 'task-uuid-123';
    const attachmentId = 'att-uuid-456';
    const presignedUrl = 'https://s3.devflow.app/staging/att-uuid-456?sig=123';

    fetchMock
      .mockResolvedValueOnce(
        makeJsonResponse({
          attachmentId,
          uploadUrl: presignedUrl,
          expiresAt: '2026-12-16T05:00:00Z',
          requiredHeaders: { 'Content-Type': 'image/png' },
          sanitizedFilename: 'wireframe.png',
          contentType: 'image/png',
          byteSize: 4096,
        }),
      )
      .mockResolvedValueOnce(
        makeJsonResponse(
          {
            id: attachmentId,
            taskId,
            filename: 'wireframe.png',
            contentType: 'image/png',
            byteSize: 4096,
            uploaderId: 'user-1',
            createdAt: '2026-12-16T04:55:00Z',
            image: true,
          },
          201,
        ),
      );

    FakeXMLHttpRequest.onSend = (xhr) => {
      xhr.upload.onprogress?.({
        lengthComputable: true,
        loaded: 4096,
        total: 4096,
      } as ProgressEvent);
      xhr.status = 200;
      xhr.onload?.();
    };

    const progressSpy = jest.fn();
    const result = await uploadTaskAttachment({
      taskId,
      filename: 'wireframe.png',
      contentType: 'image/png',
      byteSize: 4096,
      payload: { uri: 'file:///cache/wireframe.png', type: 'image/png', name: 'wireframe.png' },
      existingAttachmentCount: 2,
      workspaceUsedBytes: 1024,
      onProgress: progressSpy,
    });

    expect(result).toMatchObject({
      id: attachmentId,
      taskId,
      filename: 'wireframe.png',
      image: true,
    });

    // Step 1: presign had Bearer auth
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toContain(`/api/v1/tasks/${taskId}/attachments/presign`);
    const presignHeaders = (fetchMock.mock.calls[0][1] as RequestInit).headers as Record<
      string,
      string
    >;
    expect(presignHeaders.Authorization).toBe('Bearer secret-jwt-token');

    // Step 2: PUT to S3 had NO Authorization header
    expect(FakeXMLHttpRequest.instances).toHaveLength(1);
    const putXhr = FakeXMLHttpRequest.instances[0];
    expect(putXhr.method).toBe('PUT');
    expect(putXhr.url).toBe(presignedUrl);
    expect(putXhr.headers['Content-Type']).toBe('image/png');
    expect(putXhr.headers.Authorization).toBeUndefined();
    expect(progressSpy).toHaveBeenCalledWith({ loaded: 4096, total: 4096, progress: 1 });

    // Step 3: confirm sent attachmentId with Bearer auth
    expect(fetchMock.mock.calls[1][0]).toContain(`/api/v1/tasks/${taskId}/attachments`);
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ attachmentId }));
  });

  it('fails fast before presigning when client-side validation rejects the file', async () => {
    await expect(
      uploadTaskAttachment({
        taskId: 'task-1',
        filename: 'oversized.pdf',
        contentType: 'application/pdf',
        byteSize: MAX_ATTACHMENT_BYTES + 100,
        payload: new Uint8Array([0]),
      }),
    ).rejects.toMatchObject({
      name: 'FileUploadError',
      status: 413,
      code: 'FILE_TOO_LARGE',
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(FakeXMLHttpRequest.instances).toHaveLength(0);
  });
});
