import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProblemDetailCard, resolveProblemCardKind } from '@/components/error/problem-detail-card';
import { BottomSheetShell } from '@/components/molecules/bottom-sheet-shell';
import { KeyboardAvoidingContent } from '@/components/molecules/keyboard-avoiding-content';
import { AddDependencySheet } from '@/components/task-detail/add-dependency-sheet';
import { AiChecklistSheet } from '@/components/task-detail/ai-checklist-sheet';
import { AttachmentLightboxModal } from '@/components/task-detail/attachment-lightbox-modal';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  downloadAndShareAttachment,
  formatQuotaSummary,
  getAttachmentKindLabel,
  inferMimeType,
  isExpiredTimestamp,
  isImageAttachment,
  mapAttachmentErrorMessage,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS_PER_TASK,
  MAX_WORKSPACE_QUOTA_BYTES,
  precheckAttachmentUpload,
  resolvePickedFilename,
  resolvePickedFileSize,
  resolvePickedUploadPayload,
  uploadAttachmentWith3Phase,
  type AttachmentUploadPhase,
} from '@/components/task-detail/s3-attachment-uploader';
import { AppText, Badge, Button, Icon, InputField, type BadgeTone } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { formatBytes } from '@/i18n/formatters';
import { translate } from '@/i18n';
import { useAiToolsCopy } from '@/i18n/ai-tools-copy';
import { useTaskFilesCopy, type TaskFilesCopy } from '@/i18n/task-files-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { isAbortError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import {
  getOutboxFullMessage,
  isOutboxFullError,
  notifyOutboxQueued,
  offlineCreateChecklistItem,
  offlineUpdateChecklistItem,
} from '@/lib/offline-mutations';
import { taskApi } from '@/lib/task-api';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';
import type { TaskAttachmentResponse, UploadPayload } from '@/types/attachment';
import type { ColumnStatusCategory } from '@/types/board';
import {
  TASK_LIMITS,
  type TaskChecklistItemResponse,
  type TaskLinkItemResponse,
} from '@/types/task';

export interface TaskProgressFilesTabProps {
  taskId: string;
  boardId: string;
  workspaceId: string;
  readOnly?: boolean;
  onOpenTask?: (taskId: string) => void;
  testID?: string;
}

interface PendingUploadCandidate {
  filename: string;
  contentType: string;
  byteSize: number;
  payload: UploadPayload;
}

interface UploadTaskState {
  status: 'idle' | 'uploading' | 'error';
  phase: AttachmentUploadPhase;
  progress: number;
  candidate: PendingUploadCandidate | null;
  errorMessage: string | null;
}

interface CachedDownloadEntry {
  url: string;
  expiresAt: string;
}

const STATUS_TONE: Record<ColumnStatusCategory, BadgeTone> = {
  TODO: 'neutral',
  IN_PROGRESS: 'info',
  IN_REVIEW: 'violet',
  DONE: 'success',
};

const QUOTA_WARNING_THRESHOLD = 0.85;

function mapChecklistErrorMessage(error: unknown): string {
  if (isOutboxFullError(error)) {
    return getOutboxFullMessage();
  }
  return getErrorMessage(error) ?? translate('taskDetail.errors.checklistFailed');
}

function phaseLabel(phase: AttachmentUploadPhase, copy: TaskFilesCopy): string {
  switch (phase) {
    case 'presigning':
      return copy.progress.phase.presigning;
    case 'uploading':
      return copy.progress.phase.uploading;
    case 'confirming':
      return copy.progress.phase.confirming;
    case 'done':
      return copy.progress.phase.done;
  }
}

export function TaskProgressFilesTab({
  taskId,
  boardId,
  workspaceId,
  readOnly = false,
  onOpenTask,
  testID = 'scr-18-task-progress-tab',
}: TaskProgressFilesTabProps) {
  const copy = useTaskFilesCopy();
  const { colors, shadows } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const locale = useLocaleStore((state) => state.locale);
  const queryClient = useQueryClient();

  // Checklist UI state
  const [showAddChecklist, setShowAddChecklist] = useState(false);
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemTitle, setEditingItemTitle] = useState('');
  const [showCompletedItems, setShowCompletedItems] = useState(false);
  const [checklistError, setChecklistError] = useState<string | null>(null);
  const [aiChecklistOpen, setAiChecklistOpen] = useState(false);
  const aiCopy = useAiToolsCopy();

  // Dependency Links UI state
  const [dependencySheetOpen, setDependencySheetOpen] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [removingLinkId, setRemovingLinkId] = useState<string | null>(null);

  // Attachments & Lightbox UI state
  const [sourceSheetOpen, setSourceSheetOpen] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attachmentTooLarge, setAttachmentTooLarge] = useState(false);
  const [uploadState, setUploadState] = useState<UploadTaskState>({
    status: 'idle',
    phase: 'presigning',
    progress: 0,
    candidate: null,
    errorMessage: null,
  });
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [thumbnailMap, setThumbnailMap] = useState<Record<string, CachedDownloadEntry>>({});
  const requestedThumbsRef = useRef<Set<string>>(new Set());

  const [activeLightboxAttachment, setActiveLightboxAttachment] =
    useState<TaskAttachmentResponse | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxLoadingUrl, setLightboxLoadingUrl] = useState(false);
  const [lightboxError, setLightboxError] = useState<string | null>(null);
  const [downloadingAttachmentId, setDownloadingAttachmentId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
    };
  }, []);

  // Queries (aligned with `queryKeys.tasks.*` used by `board-realtime.ts`)
  const checklistQuery = useQuery({
    queryKey: queryKeys.tasks.checklist(taskId),
    queryFn: ({ signal }) => taskApi.listChecklistItems(taskId, signal),
    enabled: taskId.trim().length > 0,
  });

  const linksQuery = useQuery({
    queryKey: queryKeys.tasks.links(taskId),
    queryFn: ({ signal }) => taskApi.getTaskLinks(taskId, signal),
    enabled: taskId.trim().length > 0,
  });

  const attachmentsQuery = useQuery({
    queryKey: queryKeys.tasks.attachments(taskId),
    queryFn: ({ signal }) => taskApi.listTaskAttachments(taskId, signal),
    enabled: taskId.trim().length > 0,
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.workspaces.membersSearch(workspaceId, '', 0, 100),
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(workspaceId, { page: 0, size: 100 }, signal),
    enabled: workspaceId.trim().length > 0,
    staleTime: 60_000,
  });

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const member of membersQuery.data?.items ?? []) {
      map.set(member.userId, member.fullName);
    }
    return map;
  }, [membersQuery.data?.items]);

  // Checklist derived values
  const checklistItems = useMemo(() => checklistQuery.data ?? [], [checklistQuery.data]);
  const completedItems = useMemo(
    () => checklistItems.filter((item) => item.completed),
    [checklistItems],
  );
  const pendingItems = useMemo(
    () => checklistItems.filter((item) => !item.completed),
    [checklistItems],
  );
  const checklistTotal = checklistItems.length;
  const checklistDone = completedItems.length;
  const checklistRatio = checklistTotal > 0 ? checklistDone / checklistTotal : 0;

  // Attachment derived values
  const attachmentData = attachmentsQuery.data;
  const attachments = useMemo(() => attachmentData?.items ?? [], [attachmentData?.items]);
  const maxAttachmentsPerTask = attachmentData?.maxAttachmentsPerTask ?? MAX_ATTACHMENTS_PER_TASK;
  const maxFileBytes = attachmentData?.maxFileBytes ?? MAX_ATTACHMENT_BYTES;
  const workspaceUsedBytes = attachmentData?.workspaceUsedBytes ?? 0;
  const workspaceQuotaBytes = attachmentData?.workspaceQuotaBytes ?? MAX_WORKSPACE_QUOTA_BYTES;
  const quotaRatio = workspaceQuotaBytes > 0 ? Math.min(1, workspaceUsedBytes / workspaceQuotaBytes) : 0;
  const isQuotaExceeded = workspaceUsedBytes >= workspaceQuotaBytes;
  const isQuotaWarning = quotaRatio > QUOTA_WARNING_THRESHOLD;
  const isAttachmentCapReached = attachments.length >= maxAttachmentsPerTask;

  // Lazily fetch inline thumbnail URLs for image attachments
  useEffect(() => {
    let active = true;
    const imageItems = attachments.filter((item) => isImageAttachment(item));

    for (const item of imageItems) {
      const existing = thumbnailMap[item.id];
      if (existing && !isExpiredTimestamp(existing.expiresAt)) {
        continue;
      }
      if (requestedThumbsRef.current.has(item.id)) {
        continue;
      }
      requestedThumbsRef.current.add(item.id);

      void taskApi
        .getAttachmentDownloadUrl(item.id, 'inline')
        .then((res) => {
          if (!active) {
            return;
          }
          setThumbnailMap((prev) => ({
            ...prev,
            [item.id]: { url: res.downloadUrl, expiresAt: res.expiresAt },
          }));
        })
        .catch(() => {
          // Leave icon fallback if thumbnail presign fails.
        });
    }

    return () => {
      active = false;
    };
  }, [attachments, thumbnailMap]);

  // Checklist mutations (optimistic toggle with rollback on error)
  const createChecklistMutation = useMutation({
    networkMode: 'always',
    mutationFn: (title: string) => offlineCreateChecklistItem(taskId, title),
    onMutate: async (title) => {
      setChecklistError(null);
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.checklist(taskId) });
      const previous =
        queryClient.getQueryData<TaskChecklistItemResponse[]>(queryKeys.tasks.checklist(taskId)) ?? [];
      const optimisticItem: TaskChecklistItemResponse = {
        id: `optimistic-${Date.now()}`,
        taskId,
        title,
        completed: false,
        position: previous.length,
        createdBy: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      queryClient.setQueryData<TaskChecklistItemResponse[]>(queryKeys.tasks.checklist(taskId), [
        ...previous,
        optimisticItem,
      ]);
      return { previous };
    },
    onSuccess: (outcome) => {
      setNewChecklistTitle('');
      setShowAddChecklist(false);
      if (outcome.status === 'queued') {
        // Keep the optimistic row; the outbox creates it once the device is back online.
        notifyOutboxQueued(outcome.item);
        return;
      }
      const created = outcome.data;
      queryClient.setQueryData<TaskChecklistItemResponse[]>(
        queryKeys.tasks.checklist(taskId),
        (old) => {
          const base = (old ?? []).filter((item) => !item.id.startsWith('optimistic-'));
          return base.some((item) => item.id === created.id) ? base : [...base, created];
        },
      );
    },
    onError: (error, _title, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.tasks.checklist(taskId), context.previous);
      }
      setChecklistError(mapChecklistErrorMessage(error));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.checklist(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
    },
  });

  const updateChecklistMutation = useMutation({
    networkMode: 'always',
    mutationFn: ({
      itemId,
      completed,
      title,
    }: {
      itemId: string;
      completed?: boolean;
      title?: string;
    }) => offlineUpdateChecklistItem(taskId, itemId, { completed, title }),
    onMutate: async ({ itemId, completed, title }) => {
      setChecklistError(null);
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.checklist(taskId) });
      const previous = queryClient.getQueryData<TaskChecklistItemResponse[]>(
        queryKeys.tasks.checklist(taskId),
      );
      queryClient.setQueryData<TaskChecklistItemResponse[]>(
        queryKeys.tasks.checklist(taskId),
        (old) =>
          (old ?? []).map((item) => {
            if (item.id !== itemId) {
              return item;
            }
            return {
              ...item,
              ...(completed !== undefined ? { completed } : {}),
              ...(title !== undefined ? { title } : {}),
            };
          }),
      );
      return { previous };
    },
    onSuccess: (outcome, variables) => {
      if (outcome.status === 'queued') {
        setEditingItemId((current) => (current === variables.itemId ? null : current));
        notifyOutboxQueued(outcome.item);
        return;
      }
      const updated = outcome.data;
      setEditingItemId((current) => (current === updated.id ? null : current));
      queryClient.setQueryData<TaskChecklistItemResponse[]>(
        queryKeys.tasks.checklist(taskId),
        (old) => (old ?? []).map((item) => (item.id === updated.id ? updated : item)),
      );
    },
    onError: (error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.tasks.checklist(taskId), context.previous);
      }
      setChecklistError(mapChecklistErrorMessage(error));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.checklist(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
    },
  });

  const deleteChecklistMutation = useMutation({
    mutationFn: (itemId: string) => taskApi.deleteChecklistItem(taskId, itemId),
    onMutate: async (itemId) => {
      setChecklistError(null);
      await queryClient.cancelQueries({ queryKey: queryKeys.tasks.checklist(taskId) });
      const previous = queryClient.getQueryData<TaskChecklistItemResponse[]>(
        queryKeys.tasks.checklist(taskId),
      );
      queryClient.setQueryData<TaskChecklistItemResponse[]>(
        queryKeys.tasks.checklist(taskId),
        (old) => (old ?? []).filter((item) => item.id !== itemId),
      );
      return { previous };
    },
    onError: (error, _itemId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.tasks.checklist(taskId), context.previous);
      }
      setChecklistError(mapChecklistErrorMessage(error));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.checklist(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
    },
  });

  // Dependency Link delete mutation
  const deleteLinkMutation = useMutation({
    mutationFn: ({ linkId }: { linkId: string; targetTaskId: string }) =>
      taskApi.deleteTaskLink(taskId, linkId),
    onMutate: ({ linkId }) => {
      setLinkError(null);
      setRemovingLinkId(linkId);
    },
    onSuccess: (_res, { targetTaskId }) => {
      setRemovingLinkId(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.links(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.links(targetTaskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(targetTaskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.scheduleRoot(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.progressRoot(boardId) });
    },
    onError: (error) => {
      setRemovingLinkId(null);
      setLinkError(
        getErrorMessage(error) ?? translate('taskDetail.errors.unlinkFailed'),
      );
    },
  });

  // Attachment delete mutation
  const deleteAttachmentMutation = useMutation({
    mutationFn: (attachmentId: string) => taskApi.deleteTaskAttachment(attachmentId),
    onSuccess: (_res, attachmentId) => {
      setLightboxError(null);
      setActiveLightboxAttachment(null);
      setLightboxUrl(null);
      setThumbnailMap((prev) => {
        if (!(attachmentId in prev)) {
          return prev;
        }
        const next = { ...prev };
        delete next[attachmentId];
        return next;
      });
      requestedThumbsRef.current.delete(attachmentId);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.attachments(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
    },
    onError: (error) => {
      setLightboxError(mapAttachmentErrorMessage(error));
    },
  });

  const handleSubmitChecklist = () => {
    const trimmed = newChecklistTitle.trim();
    if (trimmed.length === 0) {
      setChecklistError(copy.progress.itemRequired);
      return;
    }
    if (trimmed.length > TASK_LIMITS.MAX_CHECKLIST_TITLE_LENGTH) {
      setChecklistError(copy.progress.itemTooLong(TASK_LIMITS.MAX_CHECKLIST_TITLE_LENGTH));
      return;
    }
    createChecklistMutation.mutate(trimmed);
  };

  const handleSaveEditChecklist = () => {
    if (!editingItemId) {
      return;
    }
    const trimmed = editingItemTitle.trim();
    if (trimmed.length === 0) {
      setChecklistError(copy.progress.itemEmpty);
      return;
    }
    if (trimmed.length > TASK_LIMITS.MAX_CHECKLIST_TITLE_LENGTH) {
      setChecklistError(copy.progress.itemTooLong(TASK_LIMITS.MAX_CHECKLIST_TITLE_LENGTH));
      return;
    }
    updateChecklistMutation.mutate({ itemId: editingItemId, title: trimmed });
  };

  const startUploadCandidate = useCallback(
    async (candidate: PendingUploadCandidate) => {
      setAttachmentError(null);
      setAttachmentTooLarge(false);

      // Strict client pre-checks BEFORE calling `/presign`.
      const precheck = precheckAttachmentUpload({
        filename: candidate.filename,
        contentType: candidate.contentType,
        byteSize: candidate.byteSize,
        existingAttachmentCount: attachments.length,
        workspaceUsedBytes,
        workspaceQuotaBytes,
        maxFileBytes,
        maxAttachmentsPerTask,
      });

      if (!precheck.valid) {
        if (precheck.code === 'FILE_TOO_LARGE') {
          setAttachmentTooLarge(true);
        } else {
          setAttachmentError(precheck.message);
        }
        setUploadState({
          status: 'idle',
          phase: 'presigning',
          progress: 0,
          candidate: null,
          errorMessage: null,
        });
        return;
      }

      uploadAbortRef.current?.abort();
      const controller = new AbortController();
      uploadAbortRef.current = controller;

      setUploadState({
        status: 'uploading',
        phase: 'presigning',
        progress: 0.05,
        candidate,
        errorMessage: null,
      });

      try {
        await uploadAttachmentWith3Phase({
          taskId,
          filename: candidate.filename,
          contentType: candidate.contentType,
          byteSize: candidate.byteSize,
          payload: candidate.payload,
          existingAttachmentCount: attachments.length,
          workspaceUsedBytes,
          workspaceQuotaBytes,
          maxFileBytes,
          maxAttachmentsPerTask,
          signal: controller.signal,
          onProgress: (event) => {
            setUploadState((prev) => ({
              ...prev,
              status: 'uploading',
              phase: event.phase,
              progress: event.progress,
            }));
          },
        });

        setUploadState({
          status: 'idle',
          phase: 'done',
          progress: 1,
          candidate: null,
          errorMessage: null,
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.attachments(taskId) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      } catch (error) {
        if (isAbortError(error)) {
          setUploadState({
            status: 'idle',
            phase: 'presigning',
            progress: 0,
            candidate: null,
            errorMessage: null,
          });
          return;
        }
        if (resolveProblemCardKind(error) === 'payloadTooLarge') {
          // Sending the same file again cannot work, so offer another one instead of a retry.
          setAttachmentTooLarge(true);
          setUploadState({
            status: 'idle',
            phase: 'presigning',
            progress: 0,
            candidate: null,
            errorMessage: null,
          });
          return;
        }
        const message = mapAttachmentErrorMessage(error);
        setAttachmentError(message);
        setUploadState({
          status: 'error',
          phase: 'uploading',
          progress: 0,
          candidate,
          errorMessage: message,
        });
      } finally {
        if (uploadAbortRef.current === controller) {
          uploadAbortRef.current = null;
        }
      }
    },
    [
      attachments.length,
      boardId,
      maxAttachmentsPerTask,
      maxFileBytes,
      queryClient,
      taskId,
      workspaceQuotaBytes,
      workspaceUsedBytes,
    ],
  );

  const handlePickFromLibrary = async () => {
    setSourceSheetOpen(false);
    setAttachmentError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const asset = result.assets[0];
      const filename = resolvePickedFilename(asset, 'image.jpg');
      const contentType = inferMimeType(filename, asset.mimeType ?? 'image/jpeg');
      const byteSize = resolvePickedFileSize(asset);
      const payload = resolvePickedUploadPayload(asset, filename, contentType);
      await startUploadCandidate({ filename, contentType, byteSize, payload });
    } catch (error) {
      setAttachmentError(mapAttachmentErrorMessage(error));
    }
  };

  const handleTakePhoto = async () => {
    setSourceSheetOpen(false);
    setAttachmentError(null);
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setAttachmentError(copy.progress.cameraPermission);
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.9,
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const asset = result.assets[0];
      const filename = resolvePickedFilename(asset, `photo-${Date.now()}.jpg`);
      const contentType = inferMimeType(filename, asset.mimeType ?? 'image/jpeg');
      const byteSize = resolvePickedFileSize(asset);
      const payload = resolvePickedUploadPayload(asset, filename, contentType);
      await startUploadCandidate({ filename, contentType, byteSize, payload });
    } catch (error) {
      setAttachmentError(mapAttachmentErrorMessage(error));
    }
  };

  const handlePickDocument = async () => {
    setSourceSheetOpen(false);
    setAttachmentError(null);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
        type: [...ALLOWED_ATTACHMENT_MIME_TYPES],
      });
      if (result.canceled || !result.assets?.[0]) {
        return;
      }
      const asset = result.assets[0];
      const filename = resolvePickedFilename(asset, 'document');
      const contentType = inferMimeType(filename, asset.mimeType);
      const byteSize = resolvePickedFileSize(asset);
      const payload = resolvePickedUploadPayload(asset, filename, contentType);
      await startUploadCandidate({ filename, contentType, byteSize, payload });
    } catch (error) {
      setAttachmentError(mapAttachmentErrorMessage(error));
    }
  };

  const handleOpenLightbox = async (attachment: TaskAttachmentResponse) => {
    setActiveLightboxAttachment(attachment);
    setLightboxError(null);
    const cached = thumbnailMap[attachment.id];
    if (isImageAttachment(attachment) && cached && !isExpiredTimestamp(cached.expiresAt)) {
      setLightboxUrl(cached.url);
      setLightboxLoadingUrl(false);
      return;
    }

    setLightboxUrl(null);
    setLightboxLoadingUrl(true);
    try {
      const disposition = isImageAttachment(attachment) ? 'inline' : 'attachment';
      const res = await taskApi.getAttachmentDownloadUrl(attachment.id, disposition);
      setLightboxUrl(res.downloadUrl);
      if (isImageAttachment(attachment)) {
        setThumbnailMap((prev) => ({
          ...prev,
          [attachment.id]: { url: res.downloadUrl, expiresAt: res.expiresAt },
        }));
      }
    } catch (error) {
      setLightboxError(mapAttachmentErrorMessage(error));
    } finally {
      setLightboxLoadingUrl(false);
    }
  };

  const handleDownloadShare = async (attachment: TaskAttachmentResponse) => {
    setDownloadingAttachmentId(attachment.id);
    setAttachmentError(null);
    setLightboxError(null);
    try {
      const res = await taskApi.getAttachmentDownloadUrl(attachment.id, 'attachment');
      await downloadAndShareAttachment({
        downloadUrl: res.downloadUrl,
        filename: res.filename || attachment.filename,
        contentType: res.contentType || attachment.contentType,
        dialogTitle: attachment.filename,
      });
    } catch (error) {
      const message = mapAttachmentErrorMessage(error);
      if (activeLightboxAttachment?.id === attachment.id) {
        setLightboxError(message);
      } else {
        setAttachmentError(message);
      }
    } finally {
      setDownloadingAttachmentId(null);
    }
  };

  const renderChecklistRow = (item: TaskChecklistItemResponse) => {
    const isEditing = editingItemId === item.id;
    const isOptimistic = item.id.startsWith('optimistic-');

    return (
      <View
        key={item.id}
        testID={`${testID}-checklist-item-${item.id}`}
        style={[
          styles.checklistRow,
          {
            backgroundColor: colors.bgSurfaceColumn,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.completed, disabled: readOnly || isOptimistic }}
          accessibilityLabel={item.title}
          disabled={readOnly || isOptimistic}
          onPress={() =>
            updateChecklistMutation.mutate({
              itemId: item.id,
              completed: !item.completed,
            })
          }
          testID={`${testID}-checklist-toggle-${item.id}`}
          style={({ pressed }) => [
            styles.checkboxBox,
            {
              backgroundColor: item.completed
                ? colors.successFg
                : pressed
                  ? colors.bgSurfaceInteractive
                  : colors.bgSurface,
              borderColor: item.completed ? colors.successFg : colors.borderStrong,
            },
          ]}>
          {item.completed ? <Icon name="Check" size={14} color={colors.textOnBrand} strokeWidth={2.5} /> : null}
        </Pressable>

        {isEditing ? (
          <View style={styles.checklistEditGroup}>
            <InputField
              value={editingItemTitle}
              onChangeText={setEditingItemTitle}
              maxLength={TASK_LIMITS.MAX_CHECKLIST_TITLE_LENGTH}
              surfaceVariant="surface"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSaveEditChecklist}
              testID={`${testID}-checklist-edit-input-${item.id}`}
            />
            <View style={styles.inlineActions}>
              <Button
                variant="secondary"
                size="sm"
                label={copy.common.cancel}
                onPress={() => setEditingItemId(null)}
                testID={`${testID}-checklist-edit-cancel-${item.id}`}
              />
              <Button
                variant="primary"
                size="sm"
                label={copy.common.save}
                loading={updateChecklistMutation.isPending}
                onPress={handleSaveEditChecklist}
                testID={`${testID}-checklist-edit-save-${item.id}`}
              />
            </View>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityHint={readOnly ? undefined : copy.progress.editItemHint}
            disabled={readOnly || isOptimistic}
            onPress={() => {
              setEditingItemId(item.id);
              setEditingItemTitle(item.title);
              setChecklistError(null);
            }}
            style={styles.flexOne}>
            <AppText
              variant="bodySmall"
              color={item.completed ? colors.textMuted : colors.textPrimary}
              style={item.completed ? styles.strikethrough : undefined}>
              {item.title}
            </AppText>
          </Pressable>
        )}

        {!readOnly && !isEditing && !isOptimistic ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.progress.deleteItem(item.title)}
            onPress={() => deleteChecklistMutation.mutate(item.id)}
            hitSlop={6}
            testID={`${testID}-checklist-delete-${item.id}`}
            style={({ pressed }) => [
              styles.rowIconButton,
              pressed ? { backgroundColor: colors.dangerBg } : null,
            ]}>
            <Icon name="Trash" size={16} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
    );
  };

  const renderLinkRow = (item: TaskLinkItemResponse, kind: 'BLOCKED_BY' | 'BLOCKS') => {
    const status = item.statusCategory in STATUS_TONE ? item.statusCategory : 'TODO';
    const isBlockedBy = kind === 'BLOCKED_BY';
    const isRemoving = removingLinkId === item.linkId && deleteLinkMutation.isPending;

    return (
      <View
        key={item.linkId}
        testID={`${testID}-link-item-${item.linkId}`}
        style={[
          styles.linkRow,
          {
            backgroundColor: colors.bgSurfaceColumn,
            borderColor: isBlockedBy ? colors.warningBg : colors.borderSubtle,
          },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${isBlockedBy ? copy.progress.waitingOn : copy.progress.blocking} ${item.taskKey} ${item.title}`}
          onPress={() => onOpenTask?.(item.taskId)}
          style={styles.linkPressable}>
          <View style={styles.linkHeader}>
            <Icon
              name={isBlockedBy ? 'Ban' : 'ArrowRight'}
              size={14}
              color={isBlockedBy ? colors.warningFg : colors.infoFg}
            />
            <AppText
              variant="microCaption"
              color={isBlockedBy ? colors.warningFg : colors.infoFg}>
              {isBlockedBy ? copy.progress.waitingOn : copy.progress.blocking}
            </AppText>
            <AppText variant="monoKey" tone="brand" selectable>
              {item.taskKey}
            </AppText>
            <Badge label={copy.status[status]} tone={STATUS_TONE[status]} size="sm" />
          </View>
          <AppText variant="bodySmall" tone="primary" numberOfLines={2}>
            {item.title}
          </AppText>
        </Pressable>

        {!readOnly ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.progress.removeLink(item.taskKey)}
            disabled={deleteLinkMutation.isPending}
            onPress={() =>
              deleteLinkMutation.mutate({ linkId: item.linkId, targetTaskId: item.taskId })
            }
            hitSlop={6}
            testID={`${testID}-link-remove-${item.linkId}`}
            style={({ pressed }) => [
              styles.rowIconButton,
              pressed ? { backgroundColor: colors.dangerBg } : null,
            ]}>
            {isRemoving ? (
              <ActivityIndicator size="small" color={colors.dangerFg} />
            ) : (
              <Icon name="X" size={16} color={colors.textMuted} />
            )}
          </Pressable>
        ) : null}
      </View>
    );
  };

  const blockedByLinks = linksQuery.data?.blockedBy ?? [];
  const blocksLinks = linksQuery.data?.blocks ?? [];
  const hasAnyLinks = blockedByLinks.length > 0 || blocksLinks.length > 0;
  const quotaBarColor = isQuotaExceeded
    ? colors.dangerFg
    : isQuotaWarning
      ? colors.warningFg
      : colors.brandPrimary;

  return (
    <KeyboardAvoidingContent style={styles.flexOne}>
      <ScrollView
        testID={testID}
        style={styles.flexOne}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.root,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
        ]}>
      {/* Card 1: Checklist */}
      <View
        testID={`${testID}-checklist-card`}
        style={[
          styles.card,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <Icon name="CheckSquare" size={18} color={colors.brandPrimary} />
            <AppText
              variant="cardTitle"
              tone="primary"
              style={styles.tabular}
              testID={`${testID}-checklist-progress-text`}>
              {copy.progress.checklistProgress(checklistDone, checklistTotal)}
            </AppText>
          </View>

          {!readOnly && checklistTotal < TASK_LIMITS.MAX_CHECKLIST_ITEMS ? (
            <Button
              variant="secondary"
              size="sm"
              label={copy.progress.addItem}
              onPress={() => {
                setShowAddChecklist((prev) => !prev);
                setChecklistError(null);
              }}
              testID={`${testID}-checklist-add-toggle`}
            />
          ) : null}
        </View>

        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: Math.max(checklistTotal, 1), now: checklistDone }}
          testID={`${testID}-checklist-progress-bar`}
          style={[styles.progressTrack, { backgroundColor: colors.bgSurfaceInteractive }]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.round(checklistRatio * 100)}%`,
                backgroundColor:
                  checklistTotal > 0 && checklistDone === checklistTotal
                    ? colors.successFg
                    : colors.brandPrimary,
              },
            ]}
          />
        </View>

        {!readOnly &&
        checklistQuery.isSuccess &&
        checklistTotal < TASK_LIMITS.MAX_CHECKLIST_ITEMS ? (
          <Button
            variant="ghost"
            size="sm"
            leftIcon="Sparkles"
            label={aiCopy.checklist.open}
            onPress={() => setAiChecklistOpen(true)}
            testID={`${testID}-checklist-ai`}
          />
        ) : null}

        {checklistError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-checklist-error`}
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertTriangle" size={15} color={colors.dangerFg} />
            <AppText variant="microCaption" color={colors.dangerFg} selectable style={styles.flexOne}>
              {checklistError}
            </AppText>
          </View>
        ) : null}

        {showAddChecklist && !readOnly ? (
          <View style={styles.addForm}>
            <InputField
              value={newChecklistTitle}
              onChangeText={setNewChecklistTitle}
              placeholder={copy.progress.itemPlaceholder}
              maxLength={TASK_LIMITS.MAX_CHECKLIST_TITLE_LENGTH}
              surfaceVariant="surface"
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSubmitChecklist}
              testID={`${testID}-checklist-input`}
            />
            <View style={styles.inlineActions}>
              <Button
                variant="ghost"
                size="sm"
                label={copy.common.cancel}
                onPress={() => {
                  setShowAddChecklist(false);
                  setNewChecklistTitle('');
                  setChecklistError(null);
                }}
              />
              <Button
                variant="primary"
                size="sm"
                label={copy.common.add}
                loading={createChecklistMutation.isPending}
                onPress={handleSubmitChecklist}
                testID={`${testID}-checklist-submit`}
              />
            </View>
          </View>
        ) : null}

        {checklistQuery.isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="muted">
              {copy.progress.checklistLoading}
            </AppText>
          </View>
        ) : checklistQuery.isError ? (
          <View style={styles.inlineErrorState}>
            <AppText variant="bodySmall" tone="danger">
              {copy.progress.checklistLoadFailed}
            </AppText>
            <Button
              variant="secondary"
              size="sm"
              label={copy.common.retry}
              onPress={() => void checklistQuery.refetch()}
            />
          </View>
        ) : checklistTotal === 0 ? (
          <AppText variant="bodySmall" tone="muted">
            {copy.progress.checklistEmpty}
          </AppText>
        ) : (
          <View style={styles.listStack}>
            {pendingItems.map(renderChecklistRow)}

            {completedItems.length > 0 ? (
              <View style={styles.completedSection}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showCompletedItems }}
                  onPress={() => setShowCompletedItems((prev) => !prev)}
                  testID={`${testID}-checklist-toggle-completed`}
                  style={({ pressed }) => [
                    styles.collapseHeader,
                    {
                      backgroundColor: pressed ? colors.bgSurfaceInteractive : 'transparent',
                    },
                  ]}>
                  <Icon
                    name={showCompletedItems ? 'ChevronDown' : 'ChevronRight'}
                    size={16}
                    color={colors.textMuted}
                  />
                  <AppText variant="labelSmall" tone="muted" style={styles.tabular}>
                    {showCompletedItems
                      ? copy.progress.hideCompleted(completedItems.length)
                      : copy.progress.showCompleted(completedItems.length)}
                  </AppText>
                </Pressable>

                {showCompletedItems ? (
                  <View style={styles.listStack}>{completedItems.map(renderChecklistRow)}</View>
                ) : null}
              </View>
            ) : null}
          </View>
        )}
      </View>

      {/* Card 2: Dependency Links */}
      <View
        testID={`${testID}-links-card`}
        style={[
          styles.card,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <Icon name="Ban" size={18} color={colors.warningFg} />
            <AppText variant="cardTitle" tone="primary">
              {copy.progress.linksHeading}
            </AppText>
          </View>

          {!readOnly ? (
            <Button
              variant="secondary"
              size="sm"
              label={copy.progress.addLink}
              onPress={() => {
                setLinkError(null);
                setDependencySheetOpen(true);
              }}
              testID={`${testID}-links-add-button`}
            />
          ) : null}
        </View>

        {linkError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-links-error`}
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertTriangle" size={15} color={colors.dangerFg} />
            <AppText variant="microCaption" color={colors.dangerFg} selectable style={styles.flexOne}>
              {linkError}
            </AppText>
          </View>
        ) : null}

        {linksQuery.isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="muted">
              {copy.progress.linksLoading}
            </AppText>
          </View>
        ) : linksQuery.isError ? (
          <View style={styles.inlineErrorState}>
            <AppText variant="bodySmall" tone="danger">
              {copy.progress.linksLoadFailed}
            </AppText>
            <Button
              variant="secondary"
              size="sm"
              label={copy.common.retry}
              onPress={() => void linksQuery.refetch()}
            />
          </View>
        ) : !hasAnyLinks ? (
          <AppText variant="bodySmall" tone="muted">
            {copy.progress.linksEmpty}
          </AppText>
        ) : (
          <View style={styles.listStack}>
            {blockedByLinks.length > 0 ? (
              <View testID={`${testID}-links-blocked-by-group`} style={styles.listStack}>
                <AppText variant="eyebrow" tone="muted">
                  {copy.progress.blockedByCount(blockedByLinks.length)}
                </AppText>
                {blockedByLinks.map((item) => renderLinkRow(item, 'BLOCKED_BY'))}
              </View>
            ) : null}

            {blocksLinks.length > 0 ? (
              <View testID={`${testID}-links-blocks-group`} style={styles.listStack}>
                <AppText variant="eyebrow" tone="muted">
                  {copy.progress.blocksCount(blocksLinks.length)}
                </AppText>
                {blocksLinks.map((item) => renderLinkRow(item, 'BLOCKS'))}
              </View>
            ) : null}
          </View>
        )}
      </View>

      {/* Card 3: Attachments */}
      <View
        testID={`${testID}-attachments-card`}
        style={[
          styles.card,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleGroup}>
            <Icon name="Paperclip" size={18} color={colors.infoFg} />
            <AppText
              variant="cardTitle"
              tone="primary"
              style={styles.tabular}
              testID={`${testID}-attachments-count`}>
              {copy.progress.attachmentsTitle(attachments.length, maxAttachmentsPerTask)}
            </AppText>
          </View>

          <AppText
            variant="microCaption"
            color={isQuotaExceeded ? colors.dangerFg : isQuotaWarning ? colors.warningFg : colors.textMuted}
            style={styles.tabular}
            testID={`${testID}-quota-text`}>
            {formatQuotaSummary(workspaceUsedBytes, workspaceQuotaBytes)}
          </AppText>
        </View>

        <View
          accessibilityRole="progressbar"
          accessibilityValue={{
            min: 0,
            max: workspaceQuotaBytes,
            now: workspaceUsedBytes,
          }}
          testID={`${testID}-quota-bar`}
          style={[styles.progressTrack, { backgroundColor: colors.bgSurfaceInteractive }]}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.round(quotaRatio * 100)}%`,
                backgroundColor: quotaBarColor,
              },
            ]}
          />
        </View>

        {attachmentTooLarge ? (
          <ProblemDetailCard
            kind="payloadTooLarge"
            onPressCta={() => {
              setAttachmentTooLarge(false);
              setSourceSheetOpen(true);
            }}
            testID={`${testID}-attachments-too-large`}
          />
        ) : null}

        {attachmentError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-attachments-error`}
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertTriangle" size={15} color={colors.dangerFg} />
            <AppText variant="microCaption" color={colors.dangerFg} selectable style={styles.flexOne}>
              {attachmentError}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.progress.dismissError}
              onPress={() => setAttachmentError(null)}
              hitSlop={6}>
              <Icon name="X" size={14} color={colors.dangerFg} />
            </Pressable>
          </View>
        ) : null}

        {uploadState.status !== 'idle' && uploadState.candidate ? (
          <View
            testID={`${testID}-upload-progress-card`}
            style={[
              styles.uploadCard,
              {
                backgroundColor: colors.bgSurfaceColumn,
                borderColor:
                  uploadState.status === 'error' ? colors.dangerFg : colors.brandPrimary,
              },
            ]}>
            <View style={styles.uploadHeader}>
              <AppText variant="labelSmall" tone="primary" numberOfLines={1} style={styles.flexOne}>
                {uploadState.candidate.filename}
              </AppText>
              <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                {uploadState.status === 'uploading'
                  ? `${Math.round(uploadState.progress * 100)}%`
                  : copy.progress.errorShort}
              </AppText>
            </View>

            <AppText
              variant="microCaption"
              color={uploadState.status === 'error' ? colors.dangerFg : colors.textMuted}>
              {uploadState.status === 'error'
                ? uploadState.errorMessage ?? copy.progress.uploadFailed
                : phaseLabel(uploadState.phase, copy)}
            </AppText>

            {uploadState.status === 'uploading' ? (
              <View style={[styles.progressTrack, { backgroundColor: colors.bgSurfaceInteractive }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.round(uploadState.progress * 100)}%`,
                      backgroundColor: colors.brandPrimary,
                    },
                  ]}
                />
              </View>
            ) : null}

            <View style={styles.inlineActions}>
              {uploadState.status === 'uploading' ? (
                <Button
                  variant="ghost"
                  size="sm"
                  label={copy.progress.cancelUpload}
                  onPress={() => uploadAbortRef.current?.abort()}
                  testID={`${testID}-upload-cancel`}
                />
              ) : (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    label={copy.common.close}
                    onPress={() =>
                      setUploadState({
                        status: 'idle',
                        phase: 'presigning',
                        progress: 0,
                        candidate: null,
                        errorMessage: null,
                      })
                    }
                    testID={`${testID}-upload-dismiss`}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    label={copy.common.retry}
                    onPress={() => {
                      if (uploadState.candidate) {
                        void startUploadCandidate(uploadState.candidate);
                      }
                    }}
                    testID={`${testID}-upload-retry`}
                  />
                </>
              )}
            </View>
          </View>
        ) : null}

        {attachmentsQuery.isLoading ? (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="muted">
              {copy.progress.attachmentsLoading}
            </AppText>
          </View>
        ) : attachmentsQuery.isError ? (
          <View style={styles.inlineErrorState}>
            <AppText variant="bodySmall" tone="danger">
              {copy.progress.attachmentsLoadFailed}
            </AppText>
            <Button
              variant="secondary"
              size="sm"
              label={copy.common.retry}
              onPress={() => void attachmentsQuery.refetch()}
            />
          </View>
        ) : attachments.length === 0 ? (
          <AppText variant="bodySmall" tone="muted">
            {copy.progress.attachmentsEmpty}
          </AppText>
        ) : (
          <View style={styles.listStack}>
            {attachments.map((item) => {
              const isImage = isImageAttachment(item);
              const thumb = thumbnailMap[item.id];
              const hasThumb = isImage && thumb && !isExpiredTimestamp(thumb.expiresAt);
              const uploaderName =
                memberNameById.get(item.uploaderId) ?? `${item.uploaderId.slice(0, 8)}…`;
              const isDownloading = downloadingAttachmentId === item.id;

              return (
                <View
                  key={item.id}
                  testID={`${testID}-attachment-item-${item.id}`}
                  style={[
                    styles.attachmentRow,
                    {
                      backgroundColor: colors.bgSurfaceColumn,
                      borderColor: colors.borderSubtle,
                    },
                  ]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Xem ${item.filename}`}
                    onPress={() => void handleOpenLightbox(item)}
                    style={styles.attachmentPressable}>
                    {hasThumb ? (
                      <Image
                        source={{ uri: thumb.url }}
                        contentFit="cover"
                        transition={150}
                        accessibilityLabel={item.filename}
                        testID={`${testID}-attachment-thumb-${item.id}`}
                        style={[
                          styles.attachmentThumb,
                          { borderColor: colors.borderSubtle },
                        ]}
                      />
                    ) : (
                      <View
                        style={[
                          styles.attachmentIconBox,
                          {
                            backgroundColor: isImage
                              ? colors.infoBg
                              : colors.brandPrimarySubtle,
                          },
                        ]}>
                        <AppText
                          variant="microCaption"
                          color={isImage ? colors.infoFg : colors.brandPrimary}>
                          {getAttachmentKindLabel(item.contentType, item.filename)}
                        </AppText>
                      </View>
                    )}

                    <View style={styles.attachmentMeta}>
                      <AppText variant="bodySmall" tone="primary" numberOfLines={1}>
                        {item.filename}
                      </AppText>
                      <AppText
                        variant="microCaption"
                        tone="muted"
                        numberOfLines={1}
                        style={styles.tabular}>
                        {`${formatBytes(item.byteSize, locale)} · ${uploaderName}`}
                      </AppText>
                    </View>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={copy.progress.downloadFile(item.filename)}
                    disabled={isDownloading}
                    onPress={() => void handleDownloadShare(item)}
                    hitSlop={6}
                    testID={`${testID}-attachment-download-${item.id}`}
                    style={({ pressed }) => [
                      styles.rowIconButton,
                      pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
                    ]}>
                    {isDownloading ? (
                      <ActivityIndicator size="small" color={colors.brandPrimary} />
                    ) : (
                      <Icon name="Download" size={17} color={colors.textSecondary} />
                    )}
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        <Button
          variant="primary"
          size="md"
          fullWidth
          label={copy.progress.uploadCta}
          leftIcon="Paperclip"
          disabled={readOnly || isAttachmentCapReached || uploadState.status === 'uploading'}
          onPress={() => {
            setAttachmentError(null);
            setSourceSheetOpen(true);
          }}
          testID={`${testID}-upload-cta`}
        />

        {isAttachmentCapReached ? (
          <AppText variant="microCaption" tone="warning" align="center">
            {copy.progress.limitReached(maxAttachmentsPerTask)}
          </AppText>
        ) : null}
      </View>

      {/* Upload Source Picker Sheet */}
      <BottomSheetShell
        visible={sourceSheetOpen}
        onClose={() => setSourceSheetOpen(false)}
        title={copy.progress.sourceTitle}
        subtitle={copy.progress.sourceSubtitle}
        testID={`${testID}-upload-source-sheet`}>
        <View style={styles.listStack}>
          <Pressable
            accessibilityRole="button"
            onPress={() => void handlePickFromLibrary()}
            testID={`${testID}-source-library`}
            style={({ pressed }) => [
              styles.sourceOption,
              {
                backgroundColor: pressed ? colors.bgSurfaceInteractive : colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={[styles.sourceIconBox, { backgroundColor: colors.infoBg }]}>
              <Icon name="LayoutGrid" size={18} color={colors.infoFg} />
            </View>
            <View style={styles.flexOne}>
              <AppText variant="cardTitle" tone="primary">
                {copy.progress.sourceLibrary}
              </AppText>
              <AppText variant="microCaption" tone="muted">
                PNG, JPEG, GIF, WEBP
              </AppText>
            </View>
            <Icon name="ChevronRight" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => void handleTakePhoto()}
            testID={`${testID}-source-camera`}
            style={({ pressed }) => [
              styles.sourceOption,
              {
                backgroundColor: pressed ? colors.bgSurfaceInteractive : colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={[styles.sourceIconBox, { backgroundColor: colors.brandPrimarySubtle }]}>
              <Icon name="Eye" size={18} color={colors.brandPrimary} />
            </View>
            <View style={styles.flexOne}>
              <AppText variant="cardTitle" tone="primary">
                {copy.progress.sourceCamera}
              </AppText>
              <AppText variant="microCaption" tone="muted">
                {copy.progress.sourceCameraHint}
              </AppText>
            </View>
            <Icon name="ChevronRight" size={18} color={colors.textMuted} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => void handlePickDocument()}
            testID={`${testID}-source-document`}
            style={({ pressed }) => [
              styles.sourceOption,
              {
                backgroundColor: pressed ? colors.bgSurfaceInteractive : colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={[styles.sourceIconBox, { backgroundColor: colors.successBg }]}>
              <Icon name="Paperclip" size={18} color={colors.successFg} />
            </View>
            <View style={styles.flexOne}>
              <AppText variant="cardTitle" tone="primary">
                {copy.progress.sourceDocument}
              </AppText>
              <AppText variant="microCaption" tone="muted">
                PDF, ZIP, DOCX, XLSX, TXT, CSV, MD, JSON
              </AppText>
            </View>
            <Icon name="ChevronRight" size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      </BottomSheetShell>

      {aiChecklistOpen ? (
        <AiChecklistSheet
          taskId={taskId}
          remainingSlots={TASK_LIMITS.MAX_CHECKLIST_ITEMS - checklistTotal}
          onChanged={() =>
            void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.checklist(taskId) })
          }
          onClose={() => setAiChecklistOpen(false)}
        />
      ) : null}

      {/* MOD-24 Add Dependency Sheet */}
      <AddDependencySheet
        visible={dependencySheetOpen}
        onClose={() => setDependencySheetOpen(false)}
        taskId={taskId}
        boardId={boardId}
        workspaceId={workspaceId}
        existingLinks={linksQuery.data}
        testID={`${testID}-mod-24`}
      />

      {/* MOD-26 Attachment Lightbox Modal */}
      <AttachmentLightboxModal
        visible={activeLightboxAttachment !== null}
        attachment={activeLightboxAttachment}
        downloadUrl={lightboxUrl}
        loadingUrl={lightboxLoadingUrl}
        uploaderName={
          activeLightboxAttachment
            ? memberNameById.get(activeLightboxAttachment.uploaderId) ?? null
            : null
        }
        errorMessage={lightboxError}
        onDismissError={() => setLightboxError(null)}
        readOnly={readOnly}
        deleting={deleteAttachmentMutation.isPending}
        downloading={
          activeLightboxAttachment !== null &&
          downloadingAttachmentId === activeLightboxAttachment.id
        }
        onDownloadShare={(attachment) => void handleDownloadShare(attachment)}
        onDelete={(attachment) => deleteAttachmentMutation.mutate(attachment.id)}
        onClose={() => {
          setActiveLightboxAttachment(null);
          setLightboxUrl(null);
          setLightboxError(null);
        }}
        testID={`${testID}-mod-26`}
      />
      </ScrollView>
    </KeyboardAvoidingContent>
  );
}

const styles = StyleSheet.create({
  root: {
    padding: SPACING.lg,
    gap: 14,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexShrink: 1,
  },
  progressTrack: {
    height: 6,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: RADIUS.full,
  },
  errorBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  inlineErrorState: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  addForm: {
    gap: SPACING.sm,
  },
  inlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
  },
  listStack: {
    gap: SPACING.sm,
  },
  checklistRow: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: RADIUS.micro,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checklistEditGroup: {
    flex: 1,
    gap: SPACING.sm,
  },
  completedSection: {
    gap: SPACING.sm,
  },
  collapseHeader: {
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  strikethrough: {
    textDecorationLine: 'line-through',
  },
  rowIconButton: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkRow: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  linkPressable: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  linkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  uploadCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  uploadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  attachmentRow: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  attachmentPressable: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  attachmentThumb: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  attachmentIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachmentMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sourceOption: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  sourceIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  flexOne: {
    flex: 1,
  },
});
