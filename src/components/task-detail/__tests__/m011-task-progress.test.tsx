import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ComponentRef, ForwardedRef, ReactElement } from 'react';
import type { View as RNView } from 'react-native';

import { AddDependencySheet } from '@/components/task-detail/add-dependency-sheet';
import { AttachmentLightboxModal } from '@/components/task-detail/attachment-lightbox-modal';
import {
  downloadAndShareAttachment,
  mapAttachmentErrorMessage,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_TASK,
  MAX_WORKSPACE_QUOTA_BYTES,
  uploadAttachmentWith3Phase,
} from '@/components/task-detail/s3-attachment-uploader';
import { TaskProgressFilesTab } from '@/components/task-detail/task-progress-files-tab';
import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { DARK_COLORS, DevFlowThemeProvider } from '@/theme';
import type { TaskAttachmentListResponse, TaskAttachmentResponse } from '@/types/attachment';
import type { TaskChecklistItemResponse, TaskLinksResponse } from '@/types/task';

// Mock SDK 58 expo-file-system, expo-sharing, expo-image, expo-image-picker, expo-document-picker
const mockFileCreate = jest.fn();
const mockFileWrite = jest.fn(async () => undefined);
const mockFileDelete = jest.fn();
const mockFileExists = true;

jest.mock('expo-file-system', () => ({
  Paths: {
    cache: { uri: 'file:///cache/' },
  },
  File: jest.fn().mockImplementation((_dirOrUri: unknown, name?: string) => ({
    uri: name ? `file:///cache/${name}` : String(_dirOrUri),
    size: 1024,
    get exists() {
      return mockFileExists;
    },
    create: mockFileCreate,
    write: mockFileWrite,
    delete: mockFileDelete,
  })),
}));

const mockIsSharingAvailable = jest.fn<Promise<boolean>, []>(async () => true);
const mockShareAsync = jest.fn<Promise<void>, [string, unknown?]>(async () => undefined);

jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsSharingAvailable(),
  shareAsync: (uri: string, opts?: unknown) => mockShareAsync(uri, opts),
}));

jest.mock('expo-image', () => {
  const ReactLib = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    Image: ReactLib.forwardRef(
      (
        props: { testID?: string; accessibilityLabel?: string },
        ref: ForwardedRef<ComponentRef<typeof RNView>>,
      ) =>
        ReactLib.createElement(View, {
          ref,
          testID: props.testID ?? 'expo-image',
          accessibilityLabel: props.accessibilityLabel,
        }),
    ),
  };
});

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

interface MockXhrInstance {
  method: string;
  url: string;
  headers: Record<string, string>;
  timeout: number;
  status: number;
  upload: { onprogress: ((e: { loaded: number; total: number; lengthComputable: boolean }) => void) | null };
  onload: (() => void) | null;
  onerror: (() => void) | null;
  ontimeout: (() => void) | null;
  onabort: (() => void) | null;
  open: jest.Mock;
  setRequestHeader: jest.Mock;
  send: jest.Mock;
  abort: jest.Mock;
}

function installMockXhr(responseStatus = 200) {
  const instances: MockXhrInstance[] = [];
  const OriginalXhr = globalThis.XMLHttpRequest;

  class FakeXMLHttpRequest {
    method = '';
    url = '';
    headers: Record<string, string> = {};
    timeout = 0;
    status = responseStatus;
    upload: MockXhrInstance['upload'] = { onprogress: null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ontimeout: (() => void) | null = null;
    onabort: (() => void) | null = null;

    open = jest.fn((method: string, url: string) => {
      this.method = method;
      this.url = url;
    });

    setRequestHeader = jest.fn((key: string, value: string) => {
      this.headers[key] = value;
    });

    abort = jest.fn(() => {
      this.onabort?.();
    });

    send = jest.fn(() => {
      this.upload.onprogress?.({ loaded: 512, total: 1024, lengthComputable: true });
      this.upload.onprogress?.({ loaded: 1024, total: 1024, lengthComputable: true });
      this.onload?.();
    });

    constructor() {
      instances.push(this as unknown as MockXhrInstance);
    }
  }

  Object.defineProperty(globalThis, 'XMLHttpRequest', {
    configurable: true,
    writable: true,
    value: FakeXMLHttpRequest,
  });

  return {
    instances,
    restore: () => {
      Object.defineProperty(globalThis, 'XMLHttpRequest', {
        configurable: true,
        writable: true,
        value: OriginalXhr,
      });
    },
  };
}

function createTestWrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: ReactElement }) {
    return (
      <QueryClientProvider client={queryClient}>
        <DevFlowThemeProvider forcedScheme="dark">{children}</DevFlowThemeProvider>
      </QueryClientProvider>
    );
  };
}

function makeChecklistItems(): TaskChecklistItemResponse[] {
  return [
    {
      id: 'chk-1',
      taskId: 'task-104',
      title: 'Cấu hình PKCE challenge',
      completed: true,
      position: 0,
      createdBy: 'user-1',
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'chk-2',
      taskId: 'task-104',
      title: 'Xác thực redirect URI',
      completed: true,
      position: 1,
      createdBy: 'user-1',
      createdAt: '2026-12-10T10:05:00Z',
      updatedAt: '2026-12-10T10:05:00Z',
    },
    {
      id: 'chk-3',
      taskId: 'task-104',
      title: 'Lưu token vào SecureStore',
      completed: true,
      position: 2,
      createdBy: 'user-1',
      createdAt: '2026-12-10T10:10:00Z',
      updatedAt: '2026-12-10T10:10:00Z',
    },
    {
      id: 'chk-4',
      taskId: 'task-104',
      title: 'Kiểm thử đăng nhập trên Android',
      completed: false,
      position: 3,
      createdBy: 'user-1',
      createdAt: '2026-12-10T10:15:00Z',
      updatedAt: '2026-12-10T10:15:00Z',
    },
  ];
}

function makeLinks(): TaskLinksResponse {
  return {
    taskId: 'task-104',
    blockedByCount: 1,
    blocked: true,
    blockedBy: [
      {
        linkId: 'lnk-1',
        taskId: 'task-102',
        taskKey: 'T-102',
        title: 'Đăng nhập trên điện thoại',
        columnId: 'col-1',
        statusCategory: 'IN_PROGRESS',
        issueType: 'FEATURE',
        storyPoints: 5,
        archived: false,
        createdAt: '2026-12-10T09:00:00Z',
      },
    ],
    blocks: [
      {
        linkId: 'lnk-2',
        taskId: 'task-115',
        taskKey: 'T-115',
        title: 'Đồng bộ khóa bảo mật',
        columnId: 'col-2',
        statusCategory: 'TODO',
        issueType: 'TASK',
        storyPoints: 3,
        archived: false,
        createdAt: '2026-12-10T09:30:00Z',
      },
    ],
  };
}

function makeAttachment(overrides: Partial<TaskAttachmentResponse> = {}): TaskAttachmentResponse {
  return {
    id: overrides.id ?? 'att-1',
    taskId: overrides.taskId ?? 'task-104',
    filename: overrides.filename ?? 'pkce-flow-diagram.png',
    contentType: overrides.contentType ?? 'image/png',
    byteSize: overrides.byteSize ?? 1_468_006,
    uploaderId: overrides.uploaderId ?? 'user-tienlam',
    createdAt: overrides.createdAt ?? '2026-12-12T08:00:00Z',
    image: overrides.image ?? true,
  };
}

function makeAttachmentsList(
  overrides: Partial<TaskAttachmentListResponse> = {},
): TaskAttachmentListResponse {
  return {
    items: overrides.items ?? [makeAttachment()],
    workspaceUsedBytes: overrides.workspaceUsedBytes ?? 67_318_579,
    workspaceQuotaBytes: overrides.workspaceQuotaBytes ?? MAX_WORKSPACE_QUOTA_BYTES,
    maxFileBytes: overrides.maxFileBytes ?? MAX_ATTACHMENT_BYTES,
    maxAttachmentsPerTask: overrides.maxAttachmentsPerTask ?? MAX_ATTACHMENTS_PER_TASK,
  };
}

describe('s3-attachment-uploader (M-011)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('executes 3-phase presign -> S3 PUT (NO Authorization header) -> confirm', async () => {
    const xhrMock = installMockXhr(200);
    const postSpy = jest
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({
        attachmentId: 'att-new',
        uploadUrl: 'https://s3.devflow.example/bucket/temp-obj?sig=abc',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        requiredHeaders: {
          'Content-Type': 'image/png',
          Authorization: 'Bearer MUST_BE_STRIPPED',
          'x-amz-acl': 'private',
        },
        sanitizedFilename: 'diagram.png',
        contentType: 'image/png',
        byteSize: 1024,
      })
      .mockResolvedValueOnce(makeAttachment({ id: 'att-new', filename: 'diagram.png', byteSize: 1024 }));

    const phases: string[] = [];
    const result = await uploadAttachmentWith3Phase({
      taskId: 'task-104',
      filename: 'diagram.png',
      contentType: 'image/png',
      byteSize: 1024,
      payload: { uri: 'file:///tmp/diagram.png', type: 'image/png', name: 'diagram.png' },
      existingAttachmentCount: 1,
      workspaceUsedBytes: 1024,
      onProgress: (event) => phases.push(event.phase),
    });

    expect(result.id).toBe('att-new');
    expect(postSpy).toHaveBeenNthCalledWith(
      1,
      '/api/v1/tasks/task-104/attachments/presign',
      { filename: 'diagram.png', contentType: 'image/png', byteSize: 1024 },
      expect.any(Object),
    );
    expect(postSpy).toHaveBeenNthCalledWith(
      2,
      '/api/v1/tasks/task-104/attachments',
      { attachmentId: 'att-new' },
      expect.any(Object),
    );

    expect(xhrMock.instances).toHaveLength(1);
    const s3Req = xhrMock.instances[0];
    expect(s3Req.method).toBe('PUT');
    expect(s3Req.url).toBe('https://s3.devflow.example/bucket/temp-obj?sig=abc');
    const sentHeaderKeys = Object.keys(s3Req.headers).map((k) => k.toLowerCase());
    expect(sentHeaderKeys).not.toContain('authorization');
    expect(s3Req.headers['Content-Type']).toBe('image/png');
    expect(s3Req.headers['x-amz-acl']).toBe('private');
    expect(phases).toContain('presigning');
    expect(phases).toContain('uploading');
    expect(phases).toContain('confirming');
    expect(phases).toContain('done');

    postSpy.mockRestore();
    xhrMock.restore();
  });

  it('blocks >10 MB, 20-file cap, and 250 MiB quota BEFORE calling /presign', async () => {
    const postSpy = jest.spyOn(apiClient, 'post');

    await expect(
      uploadAttachmentWith3Phase({
        taskId: 'task-104',
        filename: 'huge.pdf',
        contentType: 'application/pdf',
        byteSize: MAX_ATTACHMENT_BYTES + 1,
        payload: { uri: 'file:///huge.pdf' },
        existingAttachmentCount: 0,
        workspaceUsedBytes: 0,
      }),
    ).rejects.toThrow('Tệp vượt quá 10 MB.');

    await expect(
      uploadAttachmentWith3Phase({
        taskId: 'task-104',
        filename: 'cap.png',
        contentType: 'image/png',
        byteSize: 1024,
        payload: { uri: 'file:///cap.png' },
        existingAttachmentCount: MAX_ATTACHMENTS_PER_TASK,
        workspaceUsedBytes: 0,
      }),
    ).rejects.toThrow('Đạt giới hạn 20 tệp/thẻ.');

    await expect(
      uploadAttachmentWith3Phase({
        taskId: 'task-104',
        filename: 'quota.zip',
        contentType: 'application/zip',
        byteSize: 2 * 1024 * 1024,
        payload: { uri: 'file:///quota.zip' },
        existingAttachmentCount: 1,
        workspaceUsedBytes: MAX_WORKSPACE_QUOTA_BYTES - 1024,
      }),
    ).rejects.toThrow('Vượt hạn mức 250 MiB của workspace.');

    expect(postSpy).not.toHaveBeenCalled();
    postSpy.mockRestore();
  });

  it('maps HTTP 413 from S3 storage and re-presigns once if presign TTL expired', async () => {
    const xhr413 = installMockXhr(413);
    const postSpy = jest.spyOn(apiClient, 'post').mockResolvedValueOnce({
      attachmentId: 'att-413',
      uploadUrl: 'https://s3.devflow.example/bucket/too-big',
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      requiredHeaders: {},
      sanitizedFilename: 'doc.pdf',
      contentType: 'application/pdf',
      byteSize: 1000,
    });

    await expect(
      uploadAttachmentWith3Phase({
        taskId: 'task-104',
        filename: 'doc.pdf',
        contentType: 'application/pdf',
        byteSize: 1000,
        payload: { uri: 'file:///doc.pdf' },
      }),
    ).rejects.toThrow('Tệp vượt quá 10 MB.');
    xhr413.restore();

    const xhrOk = installMockXhr(200);
    postSpy
      .mockResolvedValueOnce({
        attachmentId: 'att-expired',
        uploadUrl: 'https://s3.devflow.example/bucket/expired',
        expiresAt: new Date(Date.now() - 10_000).toISOString(),
        requiredHeaders: {},
        sanitizedFilename: 'ok.png',
        contentType: 'image/png',
        byteSize: 1000,
      })
      .mockResolvedValueOnce({
        attachmentId: 'att-fresh',
        uploadUrl: 'https://s3.devflow.example/bucket/fresh',
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
        requiredHeaders: {},
        sanitizedFilename: 'ok.png',
        contentType: 'image/png',
        byteSize: 1000,
      })
      .mockResolvedValueOnce(makeAttachment({ id: 'att-fresh', filename: 'ok.png' }));

    const uploaded = await uploadAttachmentWith3Phase({
      taskId: 'task-104',
      filename: 'ok.png',
      contentType: 'image/png',
      byteSize: 1000,
      payload: { uri: 'file:///ok.png' },
    });
    expect(uploaded.id).toBe('att-fresh');
    expect(xhrOk.instances).toHaveLength(1);
    expect(xhrOk.instances[0].url).toBe('https://s3.devflow.example/bucket/fresh');

    expect(
      mapAttachmentErrorMessage(
        new ApiError('quota', 409, { status: 409, code: 'WORKSPACE_STORAGE_QUOTA_EXCEEDED' }),
      ),
    ).toBe('Vượt hạn mức 250 MiB của workspace.');

    postSpy.mockRestore();
    xhrOk.restore();
  });

  it('downloads without Authorization header and cleans up cache file even when sharing fails', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
    } as Response);

    const res = await downloadAndShareAttachment({
      downloadUrl: 'https://s3.devflow.example/files/report.pdf?sig=xyz',
      filename: '../../report.pdf',
      contentType: 'application/pdf',
    });

    expect(res.filename).toBe('report.pdf');
    expect(res.shared).toBe(true);
    expect(fetchSpy).toHaveBeenCalledWith(
      'https://s3.devflow.example/files/report.pdf?sig=xyz',
      expect.not.objectContaining({ headers: expect.anything() }),
    );
    expect(mockFileCreate).toHaveBeenCalledTimes(1);
    expect(mockFileWrite).toHaveBeenCalledTimes(1);
    expect(mockShareAsync).toHaveBeenCalledWith(
      'file:///cache/report.pdf',
      expect.objectContaining({ mimeType: 'application/pdf' }),
    );
    expect(mockFileDelete).toHaveBeenCalledTimes(1);

    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([4, 5]).buffer,
    } as Response);
    mockShareAsync.mockRejectedValueOnce(new Error('Cancelled'));

    await expect(
      downloadAndShareAttachment({
        downloadUrl: 'https://s3.devflow.example/files/a.pdf',
        filename: 'a.pdf',
      }),
    ).rejects.toThrow('Cancelled');
    expect(mockFileDelete).toHaveBeenCalledTimes(2);
    fetchSpy.mockRestore();
  });
});

describe('TaskProgressFilesTab (SCR-18)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(taskApi, 'listChecklistItems').mockResolvedValue(makeChecklistItems());
    jest.spyOn(taskApi, 'getTaskLinks').mockResolvedValue(makeLinks());
    jest.spyOn(taskApi, 'listTaskAttachments').mockResolvedValue(makeAttachmentsList());
    jest.spyOn(taskApi, 'searchWorkspaceMembers').mockResolvedValue({
      items: [{ userId: 'user-tienlam', fullName: 'Tien Lam', avatarUrl: null, role: 'MEMBER' }],
      page: 0,
      size: 100,
      totalElements: 1,
      totalPages: 1,
    });
    jest.spyOn(taskApi, 'getAttachmentDownloadUrl').mockResolvedValue({
      attachmentId: 'att-1',
      downloadUrl: 'https://s3.devflow.example/pkce.png',
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      contentType: 'image/png',
      filename: 'pkce-flow-diagram.png',
      byteSize: 1_468_006,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders checklist ratio 3/4, collapses completed items, and rolls back optimistic toggle on error', async () => {
    let rejectToggle!: (err: Error) => void;
    jest.spyOn(taskApi, 'updateChecklistItem').mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectToggle = reject;
        }),
    );

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const Wrapper = createTestWrapper(qc);
    const { getByTestId, findByText, queryByTestId, getByText } = await render(
      <Wrapper>
        <TaskProgressFilesTab taskId="task-104" boardId="board-1" workspaceId="ws-1" />
      </Wrapper>,
    );

    expect(await findByText('Đã xong 3/4 mục')).toBeTruthy();
    expect(queryByTestId('scr-18-task-progress-tab-checklist-item-chk-1')).toBeNull();
    expect(getByTestId('scr-18-task-progress-tab-checklist-item-chk-4')).toBeTruthy();

    // Expand completed items
    await fireEvent.press(getByTestId('scr-18-task-progress-tab-checklist-toggle-completed'));
    expect(getByTestId('scr-18-task-progress-tab-checklist-item-chk-1')).toBeTruthy();
    expect(getByText('Ẩn 3 mục đã xong')).toBeTruthy();

    // Optimistic toggle chk-1 (true -> false): expect 2/4 immediately
    await fireEvent.press(getByTestId('scr-18-task-progress-tab-checklist-toggle-chk-1'));
    await waitFor(() => {
      expect(getByTestId('scr-18-task-progress-tab-checklist-progress-text').props.children).toBe(
        'Đã xong 2/4 mục',
      );
    });

    // Reject server request -> rollback back to 3/4 and show error banner
    rejectToggle(new ApiError('Server error', 500, { status: 500 }));
    await waitFor(() => {
      expect(getByTestId('scr-18-task-progress-tab-checklist-progress-text').props.children).toBe(
        'Đã xong 3/4 mục',
      );
      expect(getByTestId('scr-18-task-progress-tab-checklist-error')).toBeTruthy();
    });
    qc.clear();
  });

  it('creates and deletes checklist items and renders links + warning quota bar > 85%', async () => {
    let serverChecklist = makeChecklistItems();
    jest.spyOn(taskApi, 'listChecklistItems').mockImplementation(async () => [...serverChecklist]);
    const createSpy = jest.spyOn(taskApi, 'createChecklistItem').mockImplementationOnce(async (_taskId, req) => {
      const created: TaskChecklistItemResponse = {
        id: 'chk-5',
        taskId: 'task-104',
        title: req.title,
        completed: false,
        position: 4,
        createdBy: 'user-1',
        createdAt: '2026-12-10T10:20:00Z',
        updatedAt: '2026-12-10T10:20:00Z',
      };
      serverChecklist = [...serverChecklist, created];
      return created;
    });
    const deleteSpy = jest.spyOn(taskApi, 'deleteChecklistItem').mockImplementationOnce(async (_taskId, itemId) => {
      serverChecklist = serverChecklist.filter((item) => item.id !== itemId);
    });
    const deleteLinkSpy = jest.spyOn(taskApi, 'deleteTaskLink').mockResolvedValueOnce(undefined);
    const onOpenTask = jest.fn();

    jest.spyOn(taskApi, 'listTaskAttachments').mockResolvedValueOnce(
      makeAttachmentsList({
        workspaceUsedBytes: Math.round(MAX_WORKSPACE_QUOTA_BYTES * 0.9),
      }),
    );

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const invalidateSpy = jest.spyOn(qc, 'invalidateQueries');
    const Wrapper = createTestWrapper(qc);
    const { getByTestId, findByText } = await render(
      <Wrapper>
        <TaskProgressFilesTab
          taskId="task-104"
          boardId="board-1"
          workspaceId="ws-1"
          onOpenTask={onOpenTask}
        />
      </Wrapper>,
    );

    await findByText('Đã xong 3/4 mục');

    // Add checklist item
    await fireEvent.press(getByTestId('scr-18-task-progress-tab-checklist-add-toggle'));
    await fireEvent.changeText(
      getByTestId('scr-18-task-progress-tab-checklist-input'),
      'Viết tài liệu API',
    );
    await fireEvent.press(getByTestId('scr-18-task-progress-tab-checklist-submit'));
    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith('task-104', { title: 'Viết tài liệu API' });
      expect(getByTestId('scr-18-task-progress-tab-checklist-progress-text').props.children).toBe(
        'Đã xong 3/5 mục',
      );
    });

    // Delete checklist item
    await fireEvent.press(getByTestId('scr-18-task-progress-tab-checklist-delete-chk-4'));
    await waitFor(() => {
      expect(deleteSpy).toHaveBeenCalledWith('task-104', 'chk-4');
    });

    // Dependency links: open task & remove link
    await fireEvent.press(await findByText('T-102'));
    expect(onOpenTask).toHaveBeenCalledWith('task-102');
    await fireEvent.press(getByTestId('scr-18-task-progress-tab-link-remove-lnk-1'));
    await waitFor(() => {
      expect(deleteLinkSpy).toHaveBeenCalledWith('task-104', 'lnk-1');
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: queryKeys.boards.columnTasksRoot('board-1') });
    });

    // Quota > 85% uses warningFg color
    const quotaText = getByTestId('scr-18-task-progress-tab-quota-text');
    expect(quotaText.props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ color: DARK_COLORS.warningFg })]),
    );
    qc.clear();
  });

  it('disables upload CTA when task already has 20/20 attachments', async () => {
    const twentyItems = Array.from({ length: MAX_ATTACHMENTS_PER_TASK }, (_, idx) =>
      makeAttachment({ id: `att-${idx + 1}`, filename: `file-${idx + 1}.png` }),
    );
    jest.spyOn(taskApi, 'listTaskAttachments').mockResolvedValueOnce(
      makeAttachmentsList({ items: twentyItems }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const Wrapper = createTestWrapper(qc);
    const { getByTestId, findByText } = await render(
      <Wrapper>
        <TaskProgressFilesTab taskId="task-104" boardId="board-1" workspaceId="ws-1" />
      </Wrapper>,
    );

    expect(await findByText('Tệp đính kèm (20/20)')).toBeTruthy();
    const uploadCta = getByTestId('scr-18-task-progress-tab-upload-cta');
    expect(uploadCta.props.accessibilityState?.disabled).toBe(true);
    qc.clear();
  });
});

describe('AddDependencySheet (MOD-24)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('maps TASK_SELF_LINK and TASK_DEPENDENCY_CYCLE inline and keeps the sheet OPEN', async () => {
    const searchSpy = jest.spyOn(taskApi, 'searchWorkspaceTasks').mockResolvedValue({
      items: [
        {
          taskId: 'task-104',
          workspaceId: 'ws-1',
          boardId: 'board-1',
          boardName: 'Core',
          taskKey: 'T-104',
          title: 'Self task (should be excluded)',
          status: 'IN_PROGRESS',
          priority: 'HIGH',
          dueDate: null,
        },
        {
          taskId: 'task-201',
          workspaceId: 'ws-1',
          boardId: 'board-1',
          boardName: 'Core',
          taskKey: 'T-201',
          title: 'Cấu hình OAuth callback',
          status: 'TODO',
          priority: 'MEDIUM',
          dueDate: null,
        },
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    });

    const createLinkSpy = jest
      .spyOn(taskApi, 'createTaskLink')
      .mockRejectedValueOnce(
        new ApiError('Cannot link task to itself', 400, { status: 400, code: 'TASK_SELF_LINK' }),
      )
      .mockRejectedValueOnce(
        new ApiError('Cycle detected', 422, { status: 422, code: 'TASK_DEPENDENCY_CYCLE' }),
      );

    const onClose = jest.fn();
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const Wrapper = createTestWrapper(qc);
    const { getByTestId, findByTestId, queryByTestId, findByText } = await render(
      <Wrapper>
        <AddDependencySheet
          visible
          onClose={onClose}
          taskId="task-104"
          boardId="board-1"
          workspaceId="ws-1"
          existingLinks={null}
        />
      </Wrapper>,
    );

    // The endpoint needs at least 3 characters: opening the sheet or typing 2 must not call it
    expect(getByTestId('mod-24-add-dependency-sheet-hint')).toBeTruthy();
    await fireEvent.changeText(getByTestId('mod-24-add-dependency-sheet-search'), 'ca');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(searchSpy).not.toHaveBeenCalled();
    expect(getByTestId('mod-24-add-dependency-sheet-hint')).toBeTruthy();

    await fireEvent.changeText(getByTestId('mod-24-add-dependency-sheet-search'), 'cấu');

    // Self task excluded from search list
    const candidate = await findByTestId('mod-24-add-dependency-sheet-item-task-201');
    expect(queryByTestId('mod-24-add-dependency-sheet-item-task-104')).toBeNull();

    // 1st click -> TASK_SELF_LINK inline error, sheet stays open
    await fireEvent.press(candidate);
    expect(await findByText('Không thể liên kết thẻ với chính nó.')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    // Switch direction to BLOCKS and click again -> TASK_DEPENDENCY_CYCLE inline error, sheet stays open
    await fireEvent.press(getByTestId('mod-24-add-dependency-sheet-direction-BLOCKS'));
    await fireEvent.press(candidate);
    expect(await findByText('Hai thẻ không thể chờ nhau. Hãy chọn thẻ khác.')).toBeTruthy();
    expect(createLinkSpy).toHaveBeenLastCalledWith('task-104', {
      direction: 'BLOCKS',
      targetTaskId: 'task-201',
    });
    expect(onClose).not.toHaveBeenCalled();
    qc.clear();
  });
});

describe('AttachmentLightboxModal (MOD-26)', () => {
  it('renders image preview, zoom controls, error banner, and delete confirmation', async () => {
    const onDelete = jest.fn();
    const onDownloadShare = jest.fn();
    const onClose = jest.fn();
    const qc = new QueryClient();
    const Wrapper = createTestWrapper(qc);
    const imageAtt = makeAttachment();

    const { getByTestId, getByText } = await render(
      <Wrapper>
        <AttachmentLightboxModal
          visible
          attachment={imageAtt}
          downloadUrl="https://s3.devflow.example/pkce.png"
          uploaderName="Tien Lam"
          errorMessage="Tệp vượt quá 10 MB."
          onDownloadShare={onDownloadShare}
          onDelete={onDelete}
          onClose={onClose}
        />
      </Wrapper>,
    );

    expect(getByTestId('mod-26-attachment-lightbox-image')).toBeTruthy();
    expect(getByTestId('mod-26-attachment-lightbox-error-banner')).toBeTruthy();
    expect(getByText('Tệp vượt quá 10 MB.')).toBeTruthy();
    expect(getByText(/Tien Lam/)).toBeTruthy();

    // Zoom in control increments badge 100% -> 150%
    await fireEvent.press(getByTestId('mod-26-attachment-lightbox-zoom-in'));
    expect(getByTestId('mod-26-attachment-lightbox-zoom-badge').props.accessibilityLabel).toBe(
      '150%',
    );

    // Download & Share
    await fireEvent.press(getByTestId('mod-26-attachment-lightbox-download'));
    expect(onDownloadShare).toHaveBeenCalledWith(imageAtt);

    // Delete asks confirmation first
    await fireEvent.press(getByTestId('mod-26-attachment-lightbox-delete'));
    expect(onDelete).not.toHaveBeenCalled();
    await fireEvent.press(getByTestId('mod-26-attachment-lightbox-delete-confirm-confirm'));
    expect(onDelete).toHaveBeenCalledWith(imageAtt);
  });

  it('renders non-image PDF info card with download action', async () => {
    const onDownloadShare = jest.fn();
    const qc = new QueryClient();
    const Wrapper = createTestWrapper(qc);
    const pdfAtt = makeAttachment({
      id: 'att-pdf',
      filename: 'spec.pdf',
      contentType: 'application/pdf',
      image: false,
      byteSize: 204_800,
    });

    const { getByTestId, getByText } = await render(
      <Wrapper>
        <AttachmentLightboxModal
          visible
          attachment={pdfAtt}
          uploaderName="Xuan Le"
          onDownloadShare={onDownloadShare}
          onClose={jest.fn()}
        />
      </Wrapper>,
    );

    expect(getByTestId('mod-26-attachment-lightbox-non-image-card')).toBeTruthy();
    expect(getByText('PDF')).toBeTruthy();
    expect(getByText('application/pdf')).toBeTruthy();
    await fireEvent.press(getByTestId('mod-26-attachment-lightbox-card-download'));
    expect(onDownloadShare).toHaveBeenCalledWith(pdfAtt);
  });
});
