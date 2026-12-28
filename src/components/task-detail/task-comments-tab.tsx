import type { TFunction } from 'i18next';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputSelectionChangeEvent,
} from 'react-native';

import { ApiErrorCard, hasMutationProblemCard } from '@/components/error/api-error-card';
import { ModalDialogShell } from '@/components/molecules';
import { KeyboardAvoidingContent } from '@/components/molecules/keyboard-avoiding-content';
import {
  applyOptimisticReactionToggle,
  CommentReactionBar,
} from '@/components/task-detail/comment-reaction-bar';
import {
  deriveMemberHandle,
  EtagConflictDialog,
  findActiveMentionToken,
  insertMentionToken,
  MentionAutocompletePopup,
  type ActiveMentionToken,
} from '@/components/task-detail/mention-and-conflict-modals';
import { AppText, Avatar, Button, Icon } from '@/components/ui';
import { useDockedBottomPadding } from '@/hooks/use-keyboard-bottom-inset';
import { useRestoredDraft } from '@/hooks/use-session-draft';
import { formatElapsedTime } from '@/i18n';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import {
  isOutboxFullError,
  getOutboxFullMessage,
  notifyOutboxQueued,
  offlineCreateTaskComment,
  offlineUpdateTaskComment,
} from '@/lib/offline-mutations';
import { isValidCommentReactionEmoji, taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { setLiveDraft } from '@/stores/session-draft-store';
import {
  COMPONENT_RADIUS,
  FONT_FAMILIES,
  RADIUS,
  SPACING,
  TYPOGRAPHY,
  useDevFlowTheme,
} from '@/theme';
import type { WorkspaceSummary } from '@/types/auth';
import type { BoardActivityItem } from '@/types/board';
import {
  TASK_LIMITS,
  type CommentReactionEmoji,
  type CommentReactionsResponse,
  type TaskCommentMention,
  type TaskCommentPageResponse,
  type TaskCommentResponse,
  type WorkspaceMemberSummary,
} from '@/types/task';

export interface TaskCommentsTabProps {
  taskId: string;
  boardId: string;
  workspaceId: string;
  readOnly?: boolean;
  onDirtyChange?: (dirty: boolean) => void;
  testID?: string;
}

type CommentsFilterMode = 'comments' | 'activity';

interface MentionSegment {
  text: string;
  highlighted: boolean;
}

interface ConflictModalState {
  visible: boolean;
  draftText: string;
  clearEditOnReload: boolean;
}

interface CommentsDraft {
  composerText: string;
  mentionHandles: [string, string][];
  edit: { commentId: string; originalText: string; text: string; etag: string | null } | null;
}

interface DeleteTargetState {
  commentId: string;
  content: string;
  etag: string;
}

const COMMENTS_PAGE_SIZE = 20;
const ACTIVITY_PAGE_SIZE = 20;
const MEMBERS_PAGE_SIZE = 100;
const MENTION_FALLBACK_RE = /(^|[\s([{"'.,;:!?])(@[A-Za-z0-9._-]+)/g;

function isAdminOrOwnerRole(role: string | null | undefined): boolean {
  if (!role) {
    return false;
  }
  const normalized = role.toUpperCase();
  return normalized === 'ADMIN' || normalized === 'OWNER';
}

function isConflictError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.isPreconditionFailed || error.code === 'COMMENT_CHANGED')
  );
}

function buildMentionSegments(
  content: string,
  mentions: readonly TaskCommentMention[],
): MentionSegment[] {
  if (content.length === 0) {
    return [];
  }

  const validMentions = mentions
    .filter(
      (m) =>
        Number.isInteger(m.start) &&
        Number.isInteger(m.end) &&
        m.start >= 0 &&
        m.end > m.start &&
        m.end <= content.length,
    )
    .sort((a, b) => a.start - b.start);

  if (validMentions.length > 0) {
    const segments: MentionSegment[] = [];
    let cursor = 0;

    for (const mention of validMentions) {
      if (mention.start < cursor) {
        continue;
      }
      if (mention.start > cursor) {
        segments.push({
          text: content.slice(cursor, mention.start),
          highlighted: false,
        });
      }
      segments.push({
        text: content.slice(mention.start, mention.end),
        highlighted: true,
      });
      cursor = mention.end;
    }

    if (cursor < content.length) {
      segments.push({ text: content.slice(cursor), highlighted: false });
    }
    return segments;
  }

  const segments: MentionSegment[] = [];
  let cursor = 0;
  MENTION_FALLBACK_RE.lastIndex = 0;
  let match = MENTION_FALLBACK_RE.exec(content);

  while (match !== null) {
    const prefix = match[1] ?? '';
    const token = match[2] ?? '';
    const tokenStart = match.index + prefix.length;
    const tokenEnd = tokenStart + token.length;

    if (tokenStart > cursor) {
      segments.push({ text: content.slice(cursor, tokenStart), highlighted: false });
    }
    segments.push({ text: token, highlighted: true });
    cursor = tokenEnd;
    match = MENTION_FALLBACK_RE.exec(content);
  }

  if (cursor < content.length) {
    segments.push({ text: content.slice(cursor), highlighted: false });
  }

  return segments.length > 0 ? segments : [{ text: content, highlighted: false }];
}

function resolveCommentMentions(
  content: string,
  members: readonly WorkspaceMemberSummary[],
  selectedHandles: ReadonlyMap<string, string>,
): TaskCommentMention[] {
  const handleToUserId = new Map<string, string>();
  for (const member of members) {
    handleToUserId.set(deriveMemberHandle(member).toLowerCase(), member.userId);
  }
  for (const [handle, userId] of selectedHandles.entries()) {
    handleToUserId.set(handle.toLowerCase(), userId);
  }

  const mentions: TaskCommentMention[] = [];
  const seenUsers = new Set<string>();
  MENTION_FALLBACK_RE.lastIndex = 0;
  let match = MENTION_FALLBACK_RE.exec(content);

  while (match !== null && mentions.length < TASK_LIMITS.MAX_COMMENT_MENTIONS) {
    const prefix = match[1] ?? '';
    const rawToken = match[2] ?? '';
    const handle = rawToken.slice(1).toLowerCase();
    const userId = handleToUserId.get(handle);

    if (userId && !seenUsers.has(userId)) {
      const start = match.index + prefix.length;
      mentions.push({
        userId,
        start,
        end: start + rawToken.length,
      });
      seenUsers.add(userId);
    }

    match = MENTION_FALLBACK_RE.exec(content);
  }

  return mentions;
}

function formatActivityDescription(
  item: BoardActivityItem,
  t: TFunction,
): string {
  if (item.sourceColumnName && item.destinationColumnName) {
    return t('taskDetail.comments.activityMoved', { from: item.sourceColumnName, to: item.destinationColumnName });
  }
  if (item.commentOperation) {
    const op = item.commentOperation.toUpperCase();
    if (op === 'CREATED') {
      return t('taskDetail.comments.activityCommentAdded');
    }
    if (op === 'UPDATED') {
      return t('taskDetail.comments.activityCommentEdited');
    }
    if (op === 'DELETED') {
      return t('taskDetail.comments.activityCommentDeleted');
    }
  }
  if (item.changedFields.length > 0) {
    const activityFieldKeys: Record<string, string> = {
      title: 'taskDetail.comments.activityFieldLabels.title',
      description: 'taskDetail.comments.activityFieldLabels.description',
      priority: 'taskDetail.comments.activityFieldLabels.priority',
      comments: 'taskDetail.comments.activityFieldLabels.comments',
      checklist: 'taskDetail.comments.activityFieldLabels.checklist',
      dueDate: 'taskDetail.comments.activityFieldLabels.dueDate',
      startDate: 'taskDetail.comments.activityFieldLabels.startDate',
      storyPoints: 'taskDetail.comments.activityFieldLabels.storyPoints',
      estimatedHours: 'taskDetail.comments.activityFieldLabels.estimatedHours',
      assignees: 'taskDetail.comments.activityFieldLabels.assignees',
      assignee: 'taskDetail.comments.activityFieldLabels.assignee',
      assigneeId: 'taskDetail.comments.activityFieldLabels.assigneeId',
      assigneeIds: 'taskDetail.comments.activityFieldLabels.assigneeIds',
      labels: 'taskDetail.comments.activityFieldLabels.labels',
      customFields: 'taskDetail.comments.activityFieldLabels.customFields',
      columnId: 'taskDetail.comments.activityFieldLabels.columnId',
      wipLimit: 'taskDetail.comments.activityFieldLabels.wipLimit',
      archived: 'taskDetail.comments.activityFieldLabels.archived',
      status: 'taskDetail.comments.activityFieldLabels.status',
      attachments: 'taskDetail.comments.activityFieldLabels.attachments',
      links: 'taskDetail.comments.activityFieldLabels.links',
    };
    const seen = new Set<string>();
    const labels: string[] = [];
    for (const field of item.changedFields) {
      const key = activityFieldKeys[field];
      const label = key ? t(key as never) : field;
      if (!seen.has(label)) {
        seen.add(label);
        labels.push(label);
      }
    }
    return t('taskDetail.comments.activityUpdatedFields', {
      fields: labels.join(', '),
    });
  }
  if (item.resourceLabel && item.resourceLabel.trim().length > 0) {
    return item.resourceLabel;
  }
  return item.action.replace(/[._]/g, ' ');
}

function updateCommentReactionsInPages(
  data: InfiniteData<TaskCommentPageResponse> | undefined,
  commentId: string,
  updater: (current: TaskCommentResponse) => TaskCommentResponse['reactions'],
): InfiniteData<TaskCommentPageResponse> | undefined {
  if (!data) {
    return data;
  }
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) =>
        item.id === commentId ? { ...item, reactions: updater(item) } : item,
      ),
    })),
  };
}

/**
 * `SCR-19` Task Detail Tab 3: Comments, @mentions, PR #91 6-emoji reactions,
 * inline editing with `If-Match` / HTTP `412` conflict handling (`MOD-25`),
 * inline delete confirmation (`MOD-28`), and activity log view.
 */
export function TaskCommentsTab({
  taskId,
  workspaceId,
  readOnly = false,
  onDirtyChange,
  testID = 'task-comments-tab',
}: TaskCommentsTabProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const currentUser = useAuthStore((state) => state.user);
  const composerPaddingBottom = useDockedBottomPadding(SPACING.sm);
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<CommentsFilterMode>('comments');
  const [bannerError, setBannerError] = useState<string | null>(null);
  /** 429 / 5xx while sending the composer text: shown as an SCR-35 card with a retry. */
  const [sendProblem, setSendProblem] = useState<ApiError | null>(null);
  const draftKey = `task:${taskId}:comments`;
  const restoredDraft = useRestoredDraft<CommentsDraft>(draftKey);

  // Composer state (never clobbered by realtime refetches)
  const [composerText, setComposerText] = useState(restoredDraft?.composerText ?? '');
  const [composerSelection, setComposerSelection] = useState<{
    start: number;
    end: number;
  }>({ start: 0, end: 0 });
  const [mentionToken, setMentionToken] = useState<ActiveMentionToken | null>(null);
  const [mentionPopupDismissed, setMentionPopupDismissed] = useState(false);
  const selectedMentionHandlesRef = useRef<Map<string, string>>(
    new Map(restoredDraft?.mentionHandles),
  );
  const composerInputRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Inline edit state (frozen ETag captured when editing begins)
  const [editingCommentId, setEditingCommentId] = useState<string | null>(
    restoredDraft?.edit?.commentId ?? null,
  );
  const [editingOriginalText, setEditingOriginalText] = useState(
    restoredDraft?.edit?.originalText ?? '',
  );
  const [editingText, setEditingText] = useState(restoredDraft?.edit?.text ?? '');
  const [editingEtag, setEditingEtag] = useState<string | null>(
    restoredDraft?.edit?.etag ?? null,
  );

  // Delete confirm & HTTP 412 conflict dialog state
  const [deleteTarget, setDeleteTarget] = useState<DeleteTargetState | null>(null);
  const [conflictState, setConflictState] = useState<ConflictModalState>({
    visible: false,
    draftText: '',
    clearEditOnReload: false,
  });

  // Latest known comment ETags tracked by comment ID
  const commentEtagsRef = useRef<Map<string, string>>(new Map());

  const commentsQuery = useInfiniteQuery({
    queryKey: queryKeys.tasks.comments(taskId),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      taskApi.listTaskComments(
        taskId,
        { page: pageParam, size: COMMENTS_PAGE_SIZE },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.page + 1 < lastPage.totalPages ? lastPage.page + 1 : undefined,
    enabled: taskId.length > 0,
  });

  const activityQuery = useInfiniteQuery({
    queryKey: queryKeys.tasks.activity(taskId),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      taskApi.getTaskActivity(
        taskId,
        { page: pageParam, size: ACTIVITY_PAGE_SIZE },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.page + 1 < lastPage.totalPages ? lastPage.page + 1 : undefined,
    enabled: taskId.length > 0 && filter === 'activity',
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.workspaces.membersSearch(
      workspaceId,
      '',
      0,
      MEMBERS_PAGE_SIZE,
    ),
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(
        workspaceId,
        { page: 0, size: MEMBERS_PAGE_SIZE },
        signal,
      ),
    enabled: workspaceId.length > 0,
    staleTime: 60_000,
  });

  const comments = useMemo(
    () => commentsQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [commentsQuery.data],
  );

  const activities = useMemo(
    () => activityQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [activityQuery.data],
  );

  const members = useMemo(
    () => membersQuery.data?.items ?? [],
    [membersQuery.data],
  );

  const memberById = useMemo(() => {
    const map = new Map<string, WorkspaceMemberSummary>();
    for (const member of members) {
      map.set(member.userId, member);
    }
    return map;
  }, [members]);

  // Keep latest server ETags up to date without overwriting an active inline edit snapshot
  useEffect(() => {
    for (const comment of comments) {
      commentEtagsRef.current.set(
        comment.id,
        taskApi.formatCommentEtag(comment.id, comment.version),
      );
    }
  }, [comments]);

  // Notify parent host whenever composer or inline edit draft becomes dirty
  const composerDirty = composerText.trim().length > 0;
  const editingDirty =
    editingCommentId !== null && editingText !== editingOriginalText;

  useEffect(() => {
    onDirtyChange?.(composerDirty || editingDirty);
  }, [composerDirty, editingDirty, onDirtyChange]);

  // Hands the unsaved input over to the session draft store in case the session expires (M-019).
  useEffect(() => {
    const draft: CommentsDraft = {
      composerText,
      mentionHandles: [...selectedMentionHandlesRef.current],
      edit:
        editingDirty && editingCommentId
          ? {
              commentId: editingCommentId,
              originalText: editingOriginalText,
              text: editingText,
              etag: editingEtag,
            }
          : null,
    };
    const href = `/tasks/${encodeURIComponent(taskId)}?tab=comments`;
    setLiveDraft(draftKey, composerDirty || editingDirty ? { href, value: draft } : null);
  }, [
    composerDirty,
    composerText,
    draftKey,
    editingCommentId,
    editingDirty,
    editingEtag,
    editingOriginalText,
    editingText,
    taskId,
  ]);

  useEffect(() => () => setLiveDraft(draftKey, null), [draftKey]);

  const currentUserId = currentUser?.id ?? null;

  const isWorkspaceAdminOrOwner = useMemo(() => {
    if (!currentUserId) {
      return false;
    }
    const cachedWorkspaces = queryClient.getQueryData<WorkspaceSummary[]>(
      queryKeys.workspaces.list(),
    );
    const matchingWorkspace = cachedWorkspaces?.find(
      (ws) => ws.id === workspaceId,
    );
    if (isAdminOrOwnerRole(matchingWorkspace?.role)) {
      return true;
    }
    const memberSelf = memberById.get(currentUserId);
    return isAdminOrOwnerRole(memberSelf?.role);
  }, [currentUserId, memberById, queryClient, workspaceId]);

  const createCommentMutation = useMutation({
    networkMode: 'always',
    mutationFn: async (payload: {
      content: string;
      mentions: TaskCommentMention[];
    }) => offlineCreateTaskComment(taskId, payload),
    onSuccess: (outcome) => {
      if (outcome.status === 'queued') {
        notifyOutboxQueued(outcome.item);
      } else {
        commentEtagsRef.current.set(outcome.data.data.id, outcome.data.etag);
      }
      selectedMentionHandlesRef.current.clear();
      setComposerText('');
      setComposerSelection({ start: 0, end: 0 });
      setMentionToken(null);
      setMentionPopupDismissed(false);
      setBannerError(null);
      setSendProblem(null);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.comments(taskId),
      });
    },
    onError: (error) => {
      if (error instanceof ApiError && hasMutationProblemCard(error)) {
        setBannerError(null);
        setSendProblem(error);
        return;
      }
      setSendProblem(null);
      setBannerError(
        isOutboxFullError(error) ? getOutboxFullMessage() : getErrorMessage(error, locale),
      );
    },
  });

  const updateCommentMutation = useMutation({
    networkMode: 'always',
    mutationFn: async (payload: {
      commentId: string;
      content: string;
      ifMatch: string;
    }) =>
      offlineUpdateTaskComment(taskId, payload.commentId, payload.content, payload.ifMatch),
    onSuccess: (outcome, variables) => {
      setEditingCommentId(null);
      setEditingOriginalText('');
      setEditingText('');
      setEditingEtag(null);
      setBannerError(null);

      if (outcome.status === 'queued') {
        notifyOutboxQueued(outcome.item);
        queryClient.setQueryData<InfiniteData<TaskCommentPageResponse>>(
          queryKeys.tasks.comments(taskId),
          (prev) =>
            prev
              ? {
                  ...prev,
                  pages: prev.pages.map((page) => ({
                    ...page,
                    items: page.items.map((item) =>
                      item.id === variables.commentId
                        ? { ...item, content: variables.content }
                        : item,
                    ),
                  })),
                }
              : prev,
        );
        return;
      }

      const result = outcome.data;
      commentEtagsRef.current.set(result.data.id, result.etag);

      queryClient.setQueryData<InfiniteData<TaskCommentPageResponse>>(
        queryKeys.tasks.comments(taskId),
        (prev) => {
          if (!prev) {
            return prev;
          }
          return {
            ...prev,
            pages: prev.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === result.data.id ? result.data : item,
              ),
            })),
          };
        },
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.comments(taskId),
      });
    },
    onError: (error, variables) => {
      if (isConflictError(error)) {
        setConflictState({
          visible: true,
          draftText: variables.content,
          clearEditOnReload: true,
        });
        return;
      }
      setBannerError(
        isOutboxFullError(error) ? getOutboxFullMessage() : getErrorMessage(error, locale),
      );
    },
  });

  const deleteCommentMutation = useMutation({
    mutationFn: async (payload: { commentId: string; ifMatch: string }) =>
      taskApi.deleteTaskComment(taskId, payload.commentId, payload.ifMatch),
    onSuccess: (_data, variables) => {
      commentEtagsRef.current.delete(variables.commentId);
      setDeleteTarget(null);
      if (editingCommentId === variables.commentId) {
        setEditingCommentId(null);
        setEditingOriginalText('');
        setEditingText('');
        setEditingEtag(null);
      }
      setBannerError(null);

      queryClient.setQueryData<InfiniteData<TaskCommentPageResponse>>(
        queryKeys.tasks.comments(taskId),
        (prev) => {
          if (!prev) {
            return prev;
          }
          return {
            ...prev,
            pages: prev.pages.map((page) => ({
              ...page,
              items: page.items.filter((item) => item.id !== variables.commentId),
            })),
          };
        },
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.comments(taskId),
      });
    },
    onError: (error) => {
      const pendingDraft = deleteTarget?.content ?? '';
      setDeleteTarget(null);
      if (isConflictError(error)) {
        setConflictState({
          visible: true,
          draftText: pendingDraft,
          clearEditOnReload: false,
        });
        return;
      }
      setBannerError(getErrorMessage(error, locale));
    },
  });

  const toggleReactionMutation = useMutation<
    CommentReactionsResponse,
    unknown,
    { commentId: string; emoji: CommentReactionEmoji; nextActive: boolean },
    { previous?: InfiniteData<TaskCommentPageResponse> }
  >({
    mutationFn: async ({ commentId, emoji, nextActive }) => {
      if (!isValidCommentReactionEmoji(emoji)) {
        throw new Error(`Invalid reaction emoji: ${String(emoji)}`);
      }
      if (nextActive) {
        return taskApi.addCommentReaction(taskId, commentId, emoji);
      }
      return taskApi.removeCommentReaction(taskId, commentId, emoji);
    },
    onMutate: async ({ commentId, emoji, nextActive }) => {
      await queryClient.cancelQueries({
        queryKey: queryKeys.tasks.comments(taskId),
      });
      const previous = queryClient.getQueryData<
        InfiniteData<TaskCommentPageResponse>
      >(queryKeys.tasks.comments(taskId));

      queryClient.setQueryData<InfiniteData<TaskCommentPageResponse>>(
        queryKeys.tasks.comments(taskId),
        (old) =>
          updateCommentReactionsInPages(old, commentId, (item) =>
            applyOptimisticReactionToggle(item.reactions, emoji, nextActive),
          ),
      );

      return { previous };
    },
    onSuccess: (response, variables) => {
      queryClient.setQueryData<InfiniteData<TaskCommentPageResponse>>(
        queryKeys.tasks.comments(taskId),
        (old) =>
          updateCommentReactionsInPages(old, variables.commentId, () => [
            ...response.reactions,
          ]),
      );
      setBannerError(null);
    },
    onError: (error, _variables, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          queryKeys.tasks.comments(taskId),
          context.previous,
        );
      }
      setBannerError(getErrorMessage(error, locale));
      void queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.comments(taskId),
      });
    },
  });

  const handleComposerTextChange = (nextText: string) => {
    setComposerText(nextText);
    const token = findActiveMentionToken(nextText, nextText.length);
    setMentionToken(token);
    if (token) {
      setMentionPopupDismissed(false);
    }
  };

  const handleComposerSelectionChange = (
    event: TextInputSelectionChangeEvent,
  ) => {
    const nextSel = event.nativeEvent.selection;
    setComposerSelection(nextSel);
    const token = findActiveMentionToken(composerText, nextSel.end);
    setMentionToken(token);
  };

  const handleTriggerMentionButton = () => {
    if (readOnly) {
      return;
    }
    const existingToken = findActiveMentionToken(
      composerText,
      composerSelection.end || composerText.length,
    );
    if (existingToken) {
      setMentionToken(existingToken);
      setMentionPopupDismissed(false);
      composerInputRef.current?.focus();
      return;
    }
    const cursor = composerText.length;
    const needsSpace = cursor > 0 && !/\s/.test(composerText[cursor - 1]);
    const prefix = needsSpace ? ' @' : '@';
    const nextText = `${composerText}${prefix}`;
    const nextCursor = nextText.length;
    setComposerText(nextText);
    setComposerSelection({ start: nextCursor, end: nextCursor });
    setMentionToken({ start: nextCursor - 1, end: nextCursor, query: '' });
    setMentionPopupDismissed(false);
    composerInputRef.current?.focus();
  };

  const handleSelectMentionMember = (member: WorkspaceMemberSummary) => {
    const handle = deriveMemberHandle(member);
    const activeToken =
      mentionToken ??
      findActiveMentionToken(composerText, composerText.length) ?? {
        start: composerText.length,
        end: composerText.length,
        query: '',
      };
    const { nextText, nextCursor } = insertMentionToken(
      composerText,
      activeToken,
      handle,
    );
    selectedMentionHandlesRef.current.set(handle.toLowerCase(), member.userId);
    setComposerText(nextText);
    setComposerSelection({ start: nextCursor, end: nextCursor });
    setMentionToken(null);
    setMentionPopupDismissed(false);
  };

  const handleSendComment = () => {
    const trimmed = composerText.trim();
    if (readOnly || trimmed.length === 0 || createCommentMutation.isPending) {
      return;
    }
    const mentions = resolveCommentMentions(
      trimmed,
      members,
      selectedMentionHandlesRef.current,
    );
    createCommentMutation.mutate({ content: trimmed, mentions });
  };

  const handleStartEdit = (comment: TaskCommentResponse) => {
    setBannerError(null);
    const latestEtag =
      commentEtagsRef.current.get(comment.id) ??
      taskApi.formatCommentEtag(comment.id, comment.version);
    setEditingCommentId(comment.id);
    setEditingOriginalText(comment.content);
    setEditingText(comment.content);
    setEditingEtag(latestEtag);
  };

  const handleCancelEdit = () => {
    setEditingCommentId(null);
    setEditingOriginalText('');
    setEditingText('');
    setEditingEtag(null);
  };

  const handleSaveEdit = (comment: TaskCommentResponse) => {
    const trimmed = editingText.trim();
    if (trimmed.length === 0 || updateCommentMutation.isPending) {
      return;
    }
    const ifMatch =
      editingEtag ??
      commentEtagsRef.current.get(comment.id) ??
      taskApi.formatCommentEtag(comment.id, comment.version);
    updateCommentMutation.mutate({
      commentId: comment.id,
      content: trimmed,
      ifMatch,
    });
  };

  const handleOpenDeleteConfirm = (comment: TaskCommentResponse) => {
    const latestEtag =
      commentEtagsRef.current.get(comment.id) ??
      taskApi.formatCommentEtag(comment.id, comment.version);
    setDeleteTarget({
      commentId: comment.id,
      content: comment.content,
      etag: latestEtag,
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget || deleteCommentMutation.isPending) {
      return;
    }
    deleteCommentMutation.mutate({
      commentId: deleteTarget.commentId,
      ifMatch: deleteTarget.etag,
    });
  };

  const handleCopyConflictDraft = async () => {
    await Clipboard.setStringAsync(conflictState.draftText);
  };

  const handleReloadAfterConflict = () => {
    const shouldClearEdit = conflictState.clearEditOnReload;
    setConflictState({
      visible: false,
      draftText: '',
      clearEditOnReload: false,
    });
    if (shouldClearEdit) {
      handleCancelEdit();
    }
    void commentsQuery.refetch();
  };

  const showMentionPopup =
    !readOnly && mentionToken !== null && !mentionPopupDismissed;
  const nearLimit = composerText.length >= TASK_LIMITS.MAX_COMMENT_LENGTH - 500;
  const isRefreshing =
    filter === 'comments' ? commentsQuery.isRefetching : activityQuery.isRefetching;

  return (
    <KeyboardAvoidingContent
      style={styles.root}
      testID={testID}>
      {/* Filter chips: Bình luận / Hoạt động */}
      <View style={styles.filterBar}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: filter === 'comments' }}
          onPress={() => setFilter('comments')}
          testID={`${testID}-filter-comments`}
          style={[
            styles.filterChip,
            {
              backgroundColor:
                filter === 'comments'
                  ? colors.brandPrimarySubtle
                  : colors.bgSurfaceElevated,
              borderColor:
                filter === 'comments'
                  ? colors.brandPrimary
                  : colors.borderSubtle,
            },
          ]}>
          <Icon
            name="MessageSquare"
            size={14}
            color={
              filter === 'comments' ? colors.brandPrimary : colors.textMuted
            }
          />
          <AppText
            variant="labelSmall"
            color={
              filter === 'comments' ? colors.brandPrimary : colors.textSecondary
            }>
            {t('taskDetail.comments.filterComments')}
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: filter === 'activity' }}
          onPress={() => setFilter('activity')}
          testID={`${testID}-filter-activity`}
          style={[
            styles.filterChip,
            {
              backgroundColor:
                filter === 'activity'
                  ? colors.brandPrimarySubtle
                  : colors.bgSurfaceElevated,
              borderColor:
                filter === 'activity'
                  ? colors.brandPrimary
                  : colors.borderSubtle,
            },
          ]}>
          <Icon
            name="Clock"
            size={14}
            color={
              filter === 'activity' ? colors.brandPrimary : colors.textMuted
            }
          />
          <AppText
            variant="labelSmall"
            color={
              filter === 'activity' ? colors.brandPrimary : colors.textSecondary
            }>
            {t('taskDetail.comments.filterActivity')}
          </AppText>
        </Pressable>
      </View>

      {sendProblem ? (
        <ApiErrorCard
          error={sendProblem}
          context="mutation"
          onRetry={handleSendComment}
          testID={`${testID}-send-problem`}
          style={styles.sendProblem}
        />
      ) : null}

      {bannerError ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error-banner`}
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {bannerError}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            onPress={() => setBannerError(null)}>
            <Icon name="X" size={16} color={colors.dangerFg} />
          </Pressable>
        </View>
      ) : null}

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              if (filter === 'comments') {
                void commentsQuery.refetch();
              } else {
                void activityQuery.refetch();
              }
            }}
            tintColor={colors.brandPrimary}
          />
        }>
        {filter === 'comments' ? (
          commentsQuery.isLoading ? (
            <View style={styles.centerState} testID={`${testID}-comments-loading`}>
              <ActivityIndicator color={colors.brandPrimary} />
            </View>
          ) : commentsQuery.isError ? (
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}
              testID={`${testID}-comments-error`}>
              <AppText variant="bodySmall" tone="danger" align="center">
                {getErrorMessage(commentsQuery.error, locale) ??
                  t('errors.unknown')}
              </AppText>
              <Button
                variant="secondary"
                size="sm"
                leftIcon="Refresh"
                label={t('sync.retry')}
                onPress={() => {
                  void commentsQuery.refetch();
                }}
              />
            </View>
          ) : comments.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}
              testID={`${testID}-comments-empty`}>
              <Icon name="MessageSquare" size={24} color={colors.textMuted} />
              <AppText variant="bodySmall" tone="muted" align="center">
                {t('taskDetail.comments.emptyComments')}
              </AppText>
            </View>
          ) : (
            <View style={styles.listStack}>
              {comments.map((comment) => {
                const author = memberById.get(comment.authorId);
                const authorName =
                  author?.fullName ??
                  (comment.authorId === currentUserId
                    ? currentUser?.fullName ?? (t('taskDetail.comments.you'))
                    : comment.authorId.slice(0, 8));
                const canEdit =
                  !readOnly &&
                  currentUserId !== null &&
                  comment.authorId === currentUserId;
                const canDelete =
                  !readOnly &&
                  currentUserId !== null &&
                  (comment.authorId === currentUserId || isWorkspaceAdminOrOwner);
                const isEditing = editingCommentId === comment.id;
                const segments = buildMentionSegments(
                  comment.content,
                  comment.mentions,
                );

                return (
                  <View
                    key={comment.id}
                    testID={`${testID}-comment-${comment.id}`}
                    style={[
                      styles.commentCard,
                      {
                        backgroundColor: colors.bgSurface,
                        borderColor: isEditing
                          ? colors.brandPrimary
                          : colors.borderSubtle,
                      },
                    ]}>
                    <View style={styles.commentHeader}>
                      <Avatar
                        name={authorName}
                        uri={author?.avatarUrl ?? null}
                        size="sm"
                        tone="indigo"
                      />
                      <View style={styles.commentAuthorMeta}>
                        <View style={styles.commentNameRow}>
                          <AppText
                            variant="cardTitle"
                            tone="primary"
                            numberOfLines={1}>
                            {authorName}
                          </AppText>
                          {isEditing ? (
                            <AppText variant="microCaption" tone="brand">
                              {`· ${t('taskDetail.comments.editingLabel')}`}
                            </AppText>
                          ) : null}
                        </View>
                        <View style={styles.commentMetaRow}>
                          <AppText variant="microCaption" tone="muted">
                            {formatElapsedTime(comment.createdAt, locale)}
                          </AppText>
                          {comment.editedAt ? (
                            <AppText
                              variant="microCaption"
                              tone="muted"
                              testID={`${testID}-comment-${comment.id}-edited`}>
                              {t('taskDetail.comments.editedBadge')}
                            </AppText>
                          ) : null}
                        </View>
                      </View>

                      {canEdit || canDelete ? (
                        <View style={styles.commentActionRow}>
                          {canEdit && !isEditing ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={
                                t('taskDetail.comments.editComment')
                              }
                              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                              onPress={() => handleStartEdit(comment)}
                              testID={`${testID}-comment-${comment.id}-edit`}
                              style={({ pressed }) => [
                                styles.textActionButton,
                                pressed
                                  ? {
                                      backgroundColor:
                                        colors.bgSurfaceInteractive,
                                    }
                                  : null,
                              ]}>
                              <AppText variant="microCaption" tone="brand">
                                {t('taskDetail.overview.editMode')}
                              </AppText>
                            </Pressable>
                          ) : null}

                          {canDelete ? (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={
                                t('taskDetail.comments.deleteComment')
                              }
                              hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                              onPress={() => handleOpenDeleteConfirm(comment)}
                              testID={`${testID}-comment-${comment.id}-delete`}
                              style={({ pressed }) => [
                                styles.iconActionButton,
                                pressed
                                  ? { backgroundColor: colors.dangerBg }
                                  : null,
                              ]}>
                              <Icon
                                name="Trash"
                                size={15}
                                color={colors.dangerFg}
                              />
                            </Pressable>
                          ) : null}
                        </View>
                      ) : null}
                    </View>

                    {isEditing ? (
                      <View
                        style={styles.inlineEditContainer}
                        testID={`${testID}-comment-${comment.id}-editor`}>
                        <TextInput
                          multiline
                          value={editingText}
                          onChangeText={setEditingText}
                          maxLength={TASK_LIMITS.MAX_COMMENT_LENGTH}
                          placeholder={t('taskDetail.comments.composerPlaceholder')}
                          placeholderTextColor={colors.textMuted}
                          selectionColor={colors.brandPrimary}
                          testID={`${testID}-comment-${comment.id}-edit-input`}
                          style={[
                            TYPOGRAPHY.bodyMedium,
                            styles.inlineEditInput,
                            {
                              color: colors.textPrimary,
                              backgroundColor: colors.bgSurfaceElevated,
                              borderColor: colors.brandPrimary,
                            },
                          ]}
                        />
                        <View style={styles.inlineEditActions}>
                          <Button
                            variant="secondary"
                            size="sm"
                            label={t('taskDetail.overview.discardChanges')}
                            disabled={updateCommentMutation.isPending}
                            onPress={handleCancelEdit}
                            testID={`${testID}-comment-${comment.id}-edit-cancel`}
                          />
                          <Button
                            variant="primary"
                            size="sm"
                            label={t('taskDetail.overview.saveChanges')}
                            loading={updateCommentMutation.isPending}
                            disabled={editingText.trim().length === 0}
                            onPress={() => handleSaveEdit(comment)}
                            testID={`${testID}-comment-${comment.id}-edit-save`}
                          />
                        </View>
                      </View>
                    ) : (
                      <Text
                        selectable
                        style={[
                          TYPOGRAPHY.bodyMedium,
                          { color: colors.textSecondary },
                        ]}>
                        {segments.map((segment, index) => (
                          <Text
                            key={`${comment.id}-seg-${index}`}
                            style={
                              segment.highlighted
                                ? {
                                    color: colors.brandPrimary,
                                    fontFamily: FONT_FAMILIES.sansSemiBold,
                                  }
                                : undefined
                            }>
                            {segment.text}
                          </Text>
                        ))}
                      </Text>
                    )}

                    <CommentReactionBar
                      reactions={comment.reactions}
                      disabled={readOnly}
                      onToggleReaction={(emoji, nextActive) => {
                        toggleReactionMutation.mutate({
                          commentId: comment.id,
                          emoji,
                          nextActive,
                        });
                      }}
                      testID={`${testID}-comment-${comment.id}-reactions`}
                    />
                  </View>
                );
              })}

              {commentsQuery.hasNextPage ? (
                <Button
                  variant="secondary"
                  size="sm"
                  fullWidth
                  loading={commentsQuery.isFetchingNextPage}
                  label={
                    t('taskDetail.comments.loadMoreComments')
                  }
                  onPress={() => {
                    void commentsQuery.fetchNextPage();
                  }}
                  testID={`${testID}-comments-load-more`}
                />
              ) : null}
            </View>
          )
        ) : activityQuery.isLoading ? (
          <View style={styles.centerState} testID={`${testID}-activity-loading`}>
            <ActivityIndicator color={colors.brandPrimary} />
          </View>
        ) : activityQuery.isError ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}
            testID={`${testID}-activity-error`}>
            <AppText variant="bodySmall" tone="danger" align="center">
              {getErrorMessage(activityQuery.error, locale) ??
                t('errors.unknown')}
            </AppText>
            <Button
              variant="secondary"
              size="sm"
              leftIcon="Refresh"
              label={t('sync.retry')}
              onPress={() => {
                void activityQuery.refetch();
              }}
            />
          </View>
        ) : activities.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}
            testID={`${testID}-activity-empty`}>
            <Icon name="Clock" size={24} color={colors.textMuted} />
            <AppText variant="bodySmall" tone="muted" align="center">
              {t('taskDetail.comments.emptyActivity')}
            </AppText>
          </View>
        ) : (
          <View style={styles.listStack} testID={`${testID}-activity-list`}>
            <AppText variant="eyebrow" tone="muted">
              {t('taskDetail.comments.recentHeading')}
            </AppText>
            {activities.map((item) => {
              const actor = item.actorId ? memberById.get(item.actorId) : undefined;
              const actorName =
                actor?.fullName ??
                (item.cause?.toUpperCase().includes('GIT')
                  ? 'GitHub'
                  : t('taskDetail.comments.systemActor'));
              return (
                <View
                  key={item.id}
                  testID={`${testID}-activity-${item.id}`}
                  style={[
                    styles.activityRow,
                    {
                      backgroundColor: colors.bgSurface,
                      borderColor: colors.borderSubtle,
                    },
                  ]}>
                  <View
                    style={[
                      styles.activityIconCircle,
                      { backgroundColor: colors.bgSurfaceElevated },
                    ]}>
                    <Icon
                      name={
                        item.cause?.toUpperCase().includes('GIT')
                          ? 'GitPullRequest'
                          : 'Clock'
                      }
                      size={15}
                      color={colors.brandCyan}
                    />
                  </View>
                  <View style={styles.activityBody}>
                    <AppText variant="bodySmall" tone="secondary">
                      <AppText variant="labelSmall" tone="primary">
                        {`${actorName} · `}
                      </AppText>
                      {formatActivityDescription(item, t)}
                    </AppText>
                    <AppText variant="microCaption" tone="muted">
                      {formatElapsedTime(item.createdAt, locale)}
                    </AppText>
                  </View>
                </View>
              );
            })}

            {activityQuery.hasNextPage ? (
              <Button
                variant="secondary"
                size="sm"
                fullWidth
                loading={activityQuery.isFetchingNextPage}
                label={
                  t('taskDetail.comments.loadMoreActivity')
                }
                onPress={() => {
                  void activityQuery.fetchNextPage();
                }}
              />
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Sticky bottom composer with @mention autocomplete */}
      {!readOnly && filter === 'comments' ? (
        <View
          style={[
            styles.composerDock,
            {
              backgroundColor: colors.bgSurface,
              borderTopColor: colors.borderSubtle,
              paddingBottom: composerPaddingBottom,
            },
          ]}
          testID={`${testID}-composer-dock`}>
          <MentionAutocompletePopup
            visible={showMentionPopup}
            query={mentionToken?.query ?? ''}
            members={members}
            onSelectMember={handleSelectMentionMember}
            onClose={() => setMentionPopupDismissed(true)}
            testID={`${testID}-mention-popup`}
          />

          <View style={styles.composerRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('taskDetail.comments.mentionHeading')}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              onPress={handleTriggerMentionButton}
              testID={`${testID}-mention-trigger`}
              style={({ pressed }) => [
                styles.mentionTrigger,
                {
                  backgroundColor: showMentionPopup
                    ? colors.brandPrimarySubtle
                    : colors.bgSurfaceElevated,
                  borderColor: showMentionPopup
                    ? colors.brandPrimary
                    : colors.borderSubtle,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}>
              <AppText
                variant="cardTitle"
                color={
                  showMentionPopup ? colors.brandPrimary : colors.textSecondary
                }>
                @
              </AppText>
            </Pressable>

            <TextInput
              ref={composerInputRef}
              multiline
              value={composerText}
              onChangeText={handleComposerTextChange}
              onSelectionChange={handleComposerSelectionChange}
              maxLength={TASK_LIMITS.MAX_COMMENT_LENGTH}
              placeholder={t('taskDetail.comments.composerPlaceholder')}
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandPrimary}
              testID={`${testID}-composer-input`}
              style={[
                TYPOGRAPHY.bodyMedium,
                styles.composerInput,
                {
                  color: colors.textPrimary,
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor: colors.borderSubtle,
                },
              ]}
            />

            <Button
              variant="primary"
              size="md"
              label={t('taskDetail.comments.send')}
              leftIcon="Send"
              loading={createCommentMutation.isPending}
              disabled={composerText.trim().length === 0}
              onPress={handleSendComment}
              testID={`${testID}-composer-send`}
              style={styles.sendButton}
            />
          </View>

          {nearLimit ? (
            <AppText
              variant="microCaption"
              tone={
                composerText.length >= TASK_LIMITS.MAX_COMMENT_LENGTH
                  ? 'danger'
                  : 'warning'
              }
              style={styles.charCount}>
              {`${composerText.length}/${TASK_LIMITS.MAX_COMMENT_LENGTH}`}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {/* Inline MOD-28 delete confirmation dialog */}
      <ModalDialogShell
        visible={deleteTarget !== null}
        tone="danger"
        icon="AlertTriangle"
        title={t('taskDetail.confirms.deleteCommentTitle')}
        body={t('taskDetail.confirms.deleteCommentBody')}
        cancelLabel={t('taskDetail.confirms.keep')}
        confirmLabel={t('taskDetail.confirms.deleteCommentCta')}
        confirmLoading={deleteCommentMutation.isPending}
        onCancel={() => {
          if (!deleteCommentMutation.isPending) {
            setDeleteTarget(null);
          }
        }}
        onConfirm={handleConfirmDelete}
        testID={`${testID}-delete-dialog`}
      />

      {/* Reusable MOD-25 HTTP 412 conflict dialog preserving draft */}
      <EtagConflictDialog
        visible={conflictState.visible}
        resourceKind="comment"
        draftText={conflictState.draftText}
        onCopyDraft={handleCopyConflictDraft}
        onReloadLatest={handleReloadAfterConflict}
        onClose={() =>
          setConflictState((prev) => ({ ...prev, visible: false }))
        }
        testID={`${testID}-conflict-dialog`}
      />
    </KeyboardAvoidingContent>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  filterChip: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: COMPONENT_RADIUS.chip,
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sendProblem: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.sm,
  },
  errorBanner: {
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING.xl,
  },
  centerState: {
    paddingVertical: SPACING['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  listStack: {
    gap: SPACING.md,
  },
  commentCard: {
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  commentAuthorMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  commentNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  commentMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  commentActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  textActionButton: {
    minHeight: 28,
    paddingHorizontal: 8,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActionButton: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineEditContainer: {
    gap: SPACING.sm,
  },
  inlineEditInput: {
    minHeight: 72,
    maxHeight: 160,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    textAlignVertical: 'top',
  },
  inlineEditActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
  },
  activityRow: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  activityIconCircle: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  composerDock: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    gap: SPACING.xs,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
  },
  mentionTrigger: {
    width: 38,
    height: 40,
    borderRadius: COMPONENT_RADIUS.chip,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 112,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    textAlignVertical: 'top',
  },
  sendButton: {
    minHeight: 40,
    paddingHorizontal: SPACING.md,
  },
  charCount: {
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
});
