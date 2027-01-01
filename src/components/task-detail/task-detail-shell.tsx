import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AiRiskDiagnosisSheet,
  type AiRiskDiagnosisTarget,
} from '@/components/inbox/ai-risk-diagnosis-sheet';
import { BottomSheetShell, SwipeNavigator } from '@/components/molecules';
import { EtagConflictDialog } from '@/components/task-detail/mention-and-conflict-modals';
import {
  SuggestedFixSheet,
  type SuggestedFixTarget,
} from '@/components/task-detail/suggested-fix-sheet';
import { ApiErrorCard } from '@/components/error/api-error-card';
import { TaskCommentsTab } from '@/components/task-detail/task-comments-tab';
import { TaskConfirmModal } from '@/components/task-detail/task-confirm-modal';
import { TaskGitCiTab } from '@/components/task-detail/task-gitci-tab';
import {
  TaskOverviewTab,
  type TaskOverviewDraftHandle,
} from '@/components/task-detail/task-overview-tab';
import { TaskProgressFilesTab } from '@/components/task-detail/task-progress-files-tab';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { boardApi } from '@/lib/board-api';
import { isValidDeepLinkResourceId } from '@/lib/deep-links';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import { getErrorMessage } from '@/lib/error-messages';
import { isTransientError } from '@/lib/offline-cache';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { COMPONENT_RADIUS, FONT_FAMILIES, RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { ColumnStatusCategory } from '@/types/board';
import type { Phase3TaskDetailTabKey } from '@/types/phase3-contracts';
import type { TaskCommentPageResponse, TaskWatchersResponse, TaskWithEtag } from '@/types/task';

const CANONICAL_TABS: readonly {
  readonly key: Phase3TaskDetailTabKey;
  readonly labelKey:
    | 'taskDetail.tabs.overview'
    | 'taskDetail.tabs.progress'
    | 'taskDetail.tabs.comments'
    | 'taskDetail.tabs.devops';
}[] = [
  { key: 'overview', labelKey: 'taskDetail.tabs.overview' },
  { key: 'progress', labelKey: 'taskDetail.tabs.progress' },
  { key: 'comments', labelKey: 'taskDetail.tabs.comments' },
  { key: 'git', labelKey: 'taskDetail.tabs.devops' },
];

const TAB_HIT_SLOP = { top: 6, bottom: 6 };

function statusDotColorKey(status: ColumnStatusCategory) {
  switch (status) {
    case 'IN_PROGRESS':
      return 'statusInProgress' as const;
    case 'IN_REVIEW':
      return 'statusInReview' as const;
    case 'DONE':
      return 'statusDone' as const;
    case 'TODO':
    default:
      return 'statusTodo' as const;
  }
}

function isCommentOnlyMutation(changedFields: readonly string[] | undefined): boolean {
  if (!changedFields || changedFields.length === 0) {
    return false;
  }
  return changedFields.every((field) => field === 'comments' || field === 'commentReactions');
}

export interface TaskDetailShellProps {
  taskId?: string;
  initialTab?: Phase3TaskDetailTabKey;
  onClose: () => void;
  onOpenTask?: (taskId: string) => void;
  testID?: string;
}

/**
 * `PG-06` Task Detail 4-tab modal shell (`SCR-17..20`).
 * Owns canonical `{ data, etag }`, column move sheet, optimistic watcher toggle,
 * archive/delete actions (`MOD-28`), `usePreventRemove` dirty-exit guard,
 * STOMP `/topic/boards/{boardId}` sync with dirty-draft protection,
 * and shared `MOD-04`, `MOD-05`, and `MOD-25` dialogs.
 */
export function TaskDetailShell({
  taskId,
  initialTab = 'overview',
  onClose,
  onOpenTask,
  testID = 'task-detail-shell',
}: TaskDetailShellProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);

  const normalizedId = typeof taskId === 'string' ? taskId.trim() : '';
  const isValidId = normalizedId.length > 0 && isValidDeepLinkResourceId(normalizedId);

  if (!isValidId) {
    return (
      <View
        testID={testID}
        style={[
          styles.screen,
          {
            backgroundColor: colors.bgCanvas,
            paddingTop: isGlobalSyncBannerVisible ? 0 : insets.top,
          },
        ]}>
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.bgCanvas,
              borderBottomColor: colors.borderSubtle,
            },
          ]}>
          <AppText
            variant="monoKey"
            color={colors.brandPrimary}
            style={styles.taskKeyText}
            testID={`${testID}-task-key`}>
            {t('taskDetail.title')}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            testID={`${testID}-close-button`}
            style={({ pressed }) => [
              styles.iconButton,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <Icon name="X" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>
        <View style={styles.centerBox}>
          <View
            style={[
              styles.stateCard,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="AlertCircle" size={24} color={colors.dangerFg} />
            <AppText variant="headingSmall" tone="primary">
              {t('taskDetail.invalidTaskId')}
            </AppText>
          </View>
        </View>
      </View>
    );
  }

  return (
    <TaskDetailShellContent
      key={`${normalizedId}:${initialTab}`}
      normalizedId={normalizedId}
      initialTab={initialTab}
      onClose={onClose}
      onOpenTask={onOpenTask}
      testID={testID}
    />
  );
}

interface TaskDetailShellContentProps {
  normalizedId: string;
  initialTab: Phase3TaskDetailTabKey;
  onClose: () => void;
  onOpenTask?: (taskId: string) => void;
  testID: string;
}

function TaskDetailShellContent({
  normalizedId,
  initialTab,
  onClose,
  onOpenTask,
  testID,
}: TaskDetailShellContentProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const queryClient = useQueryClient();
  const syncState = useSyncStore((state) => state.syncState);
  const previousSyncStateRef = useRef(syncState);
  const isValidId = true;

  const [activeTab, setActiveTab] = useState<Phase3TaskDetailTabKey>(initialTab);
  const [fetchedTaskState, setTaskState] = useState<TaskWithEtag | null>(null);
  const [serverUnreachable, setServerUnreachable] = useState(false);
  // Subscribed rather than read once: on a cold start the saved cache may be restored after the
  // request has already failed.
  const { data: savedTaskState } = useQuery<TaskWithEtag>({
    queryKey: queryKeys.tasks.detail(normalizedId),
    queryFn: skipToken,
  });
  const taskState = fetchedTaskState ?? (serverUnreachable ? (savedTaskState ?? null) : null);
  const [loadingTask, setLoadingTask] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<unknown>(null);

  const [overviewDirty, setOverviewDirty] = useState(false);
  const [overviewDraftText, setOverviewDraftText] = useState('');
  const [commentsDirty, setCommentsDirty] = useState(false);
  const [remoteUpdatePending, setRemoteUpdatePending] = useState(false);
  const [reloadRevision, setReloadRevision] = useState(0);

  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const [movingColumnId, setMovingColumnId] = useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  const [confirmVariant, setConfirmVariant] = useState<
    'delete-task' | 'discard-or-archive' | null
  >(null);
  const [conflictDialog, setConflictDialog] = useState<{
    visible: boolean;
    draftText: string;
  }>({ visible: false, draftText: '' });
  const [aiRiskTarget, setAiRiskTarget] = useState<AiRiskDiagnosisTarget | null>(null);
  const [suggestedFixTarget, setSuggestedFixTarget] = useState<SuggestedFixTarget | null>(null);
  const [watcherBusy, setWatcherBusy] = useState(false);
  const [bypassPreventRemove, setBypassPreventRemove] = useState(false);

  const hasTaskRef = useRef(false);
  const overviewDirtyRef = useRef(overviewDirty);
  const draftHandleRef = useRef<TaskOverviewDraftHandle | null>(null);
  const pendingRepeatRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    overviewDirtyRef.current = overviewDirty;
  }, [overviewDirty]);

  const fetchTaskLatest = useCallback(
    async (options?: {
      resetDraft?: boolean;
      /** Background refresh: never swap the base task under a draft the user started meanwhile. */
      onlyIfClean?: boolean;
      signal?: AbortSignal;
    }) => {
      if (!isValidId) {
        return;
      }
      if (!hasTaskRef.current) {
        setLoadingTask(true);
      }
      setLoadError(null);
      try {
        const fetched = await taskApi.getTaskWithEtag(normalizedId, options?.signal);
        if (options?.onlyIfClean && overviewDirtyRef.current) {
          setRemoteUpdatePending(true);
          return;
        }
        setTaskState(fetched);
        setServerUnreachable(false);
        queryClient.setQueryData(queryKeys.tasks.detail(normalizedId), fetched);
        setRemoteUpdatePending(false);
        if (options?.resetDraft) {
          setOverviewDirty(false);
          setReloadRevision((rev) => rev + 1);
        }
      } catch (error) {
        if (options?.signal?.aborted) {
          return;
        }
        setServerUnreachable(isTransientError(error));
        setLoadError(error ?? new Error('load failed'));
      } finally {
        if (!options?.signal?.aborted) {
          setLoadingTask(false);
        }
      }
    },
    [isValidId, normalizedId, queryClient],
  );

  useEffect(() => {
    const previous = previousSyncStateRef.current;
    previousSyncStateRef.current = syncState;
    const recovered =
      (previous === 'offline' || previous === 'error') && syncState === 'online';
    if (recovered && loadError && !fetchedTaskState) {
      void fetchTaskLatest({ resetDraft: true, onlyIfClean: true });
    }
  }, [fetchTaskLatest, fetchedTaskState, loadError, syncState]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    taskApi
      .getTaskWithEtag(normalizedId, controller.signal)
      .then((fetched) => {
        if (!active) {
          return;
        }
        setTaskState(fetched);
        setServerUnreachable(false);
        queryClient.setQueryData(queryKeys.tasks.detail(normalizedId), fetched);
        setRemoteUpdatePending(false);
        setOverviewDirty(false);
        setReloadRevision((rev) => rev + 1);
        setLoadingTask(false);
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) {
          return;
        }
        setServerUnreachable(isTransientError(error));
        setLoadError(error ?? new Error('load failed'));
        setLoadingTask(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [normalizedId, queryClient, t]);

  const task = taskState?.data ?? null;
  const boardId = task?.boardId ?? '';
  const workspaceId = task?.workspaceId ?? '';
  const readOnly = Boolean(task?.archived);
  const isDirty = (overviewDirty || commentsDirty) && !readOnly;

  // An expired or locked session must always reach the sign-in or unlock screen; the session draft
  // store keeps the unsaved input.
  const sessionEnded = useAuthStore(
    (state) => state.status === 'unauthenticated' || state.status === 'locked',
  );
  const disablePrevention = usePreventRemove(
    isDirty && !bypassPreventRemove && !sessionEnded,
    ({ repeat }) => {
      pendingRepeatRef.current = repeat;
      setConfirmVariant('discard-or-archive');
    },
  );

  const disablePreventionRef = useRef(disablePrevention);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    hasTaskRef.current = taskState !== null;
    disablePreventionRef.current = disablePrevention;
    onCloseRef.current = onClose;
  }, [disablePrevention, onClose, taskState]);

  const columnsQuery = useQuery({
    queryKey: queryKeys.boards.columns(boardId),
    queryFn: ({ signal }) => boardApi.listColumns(boardId, signal),
    enabled: boardId.length > 0,
    staleTime: 30_000,
  });

  const watchersQuery = useQuery({
    queryKey: queryKeys.tasks.watchers(normalizedId),
    queryFn: ({ signal }) => taskApi.getTaskWatchers(normalizedId, signal),
    enabled: isValidId && Boolean(task),
    staleTime: 15_000,
  });

  const commentsCountQuery = useQuery({
    queryKey: queryKeys.tasks.commentsPage(normalizedId, 0, 20),
    queryFn: ({ signal }) =>
      taskApi.listTaskComments(normalizedId, { page: 0, size: 20 }, signal),
    enabled: false,
  });

  // Subscribe to board realtime STOMP channel with dirty-draft protection.
  useEffect(() => {
    if (!boardId || !isValidId) {
      return;
    }

    return subscribeToBoardRealtime(queryClient, boardId, {
      activeTaskId: normalizedId,
      onActiveTaskMutated: (_mutatedTaskId, event) => {
        if (event.type === 'CARD_DELETED') {
          setBypassPreventRemove(true);
          disablePreventionRef.current();
          onCloseRef.current();
          return;
        }
        if (event.type === 'CARD_UPDATED' && isCommentOnlyMutation(event.data?.changedFields)) {
          return;
        }
        if (overviewDirtyRef.current) {
          setRemoteUpdatePending(true);
          return;
        }
        // Reset the pristine draft too, otherwise stale fields look like user edits and a save
        // would silently revert the teammate's change.
        void fetchTaskLatest({ resetDraft: true, onlyIfClean: true });
      },
      onBoardDeleted: () => {
        setBypassPreventRemove(true);
        disablePreventionRef.current();
        onCloseRef.current();
      },
    });
  }, [boardId, fetchTaskLatest, isValidId, normalizedId, queryClient]);

  const columns = useMemo(
    () => [...(columnsQuery.data ?? [])].sort((a, b) => a.position - b.position),
    [columnsQuery.data],
  );

  const currentColumn = useMemo(
    () => columns.find((col) => col.id === task?.columnId) ?? null,
    [columns, task?.columnId],
  );

  const handleTaskSynced = useCallback(
    (next: TaskWithEtag) => {
      setTaskState(next);
      queryClient.setQueryData(queryKeys.tasks.detail(next.data.id), next);
    },
    [queryClient],
  );

  const taskVersion = task?.version;
  const handleOverviewSynced = useCallback(
    (next: TaskWithEtag) => {
      // The realtime echo of our own save can land before the PUT response, while the draft is
      // still dirty. A save that passed `If-Match` is already the latest version, so the
      // "updated elsewhere" notice no longer applies. Offline and partial syncs keep the version.
      if (taskVersion !== undefined && next.data.version > taskVersion) {
        setRemoteUpdatePending(false);
      }
      handleTaskSynced(next);
    },
    [handleTaskSynced, taskVersion],
  );

  const handleOverviewDirtyChange = useCallback((dirty: boolean, draftText?: string) => {
    setOverviewDirty(dirty);
    if (typeof draftText === 'string') {
      setOverviewDraftText(draftText);
    }
  }, []);

  const handleOpenConflict = useCallback((draftText: string) => {
    setConflictDialog({
      visible: true,
      draftText,
    });
  }, []);

  const handleCopyConflictDraft = useCallback(async () => {
    const text =
      conflictDialog.draftText ||
      draftHandleRef.current?.getDraftText() ||
      overviewDraftText;
    if (text.length > 0) {
      await Clipboard.setStringAsync(text);
    }
  }, [conflictDialog.draftText, overviewDraftText]);

  const handleReloadAfterConflict = useCallback(() => {
    setConflictDialog({ visible: false, draftText: '' });
    void fetchTaskLatest({ resetDraft: true });
  }, [fetchTaskLatest]);

  const handleSelectTab = (nextTab: Phase3TaskDetailTabKey) => {
    if (nextTab !== activeTab && process.env.EXPO_OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    setActiveTab(nextTab);
  };

  const handleRequestClose = () => {
    if (isDirty) {
      pendingRepeatRef.current = null;
      setConfirmVariant('discard-or-archive');
      return;
    }
    onClose();
  };

  const handleConfirmDiscard = () => {
    draftHandleRef.current?.discardDraft();
    setOverviewDirty(false);
    setCommentsDirty(false);
    setConfirmVariant(null);
    setBypassPreventRemove(true);
    disablePrevention();
    const repeat = pendingRepeatRef.current;
    pendingRepeatRef.current = null;
    if (repeat) {
      repeat();
    } else {
      onClose();
    }
  };

  const handleToggleWatcher = async () => {
    if (!task || watcherBusy) {
      return;
    }
    const previous = watchersQuery.data ?? {
      taskId: task.id,
      watcherCount: 0,
      watching: false,
      watcherIds: [],
    };
    const nextWatching = !previous.watching;
    const optimistic: TaskWatchersResponse = {
      ...previous,
      watching: nextWatching,
      watcherCount: Math.max(0, previous.watcherCount + (nextWatching ? 1 : -1)),
    };

    setWatcherBusy(true);
    setActionError(null);
    queryClient.setQueryData(queryKeys.tasks.watchers(task.id), optimistic);

    try {
      const serverState = nextWatching
        ? await taskApi.watchTask(task.id)
        : await taskApi.unwatchTask(task.id);
      queryClient.setQueryData(queryKeys.tasks.watchers(task.id), serverState);
    } catch (error) {
      queryClient.setQueryData(queryKeys.tasks.watchers(task.id), previous);
      setActionError(
        getErrorMessage(error) ?? t('taskDetail.errors.watchFailed'),
      );
    } finally {
      setWatcherBusy(false);
    }
  };

  const handleMoveToColumn = async (destinationColumnId: string) => {
    if (!task || readOnly || movingColumnId || destinationColumnId === task.columnId) {
      setMoveSheetOpen(false);
      return;
    }
    setMovingColumnId(destinationColumnId);
    setActionError(null);
    try {
      const moveRes = await taskApi.moveTask(task.id, {
        columnId: destinationColumnId,
        position: 0,
      });
      const freshEtag = taskApi.formatTaskEtag(moveRes.task.id, moveRes.task.version);
      handleTaskSynced({ data: moveRes.task, etag: freshEtag });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      setMoveSheetOpen(false);
    } catch (error) {
      setActionError(
        getErrorMessage(error) ?? t('taskDetail.errors.moveFailed'),
      );
    } finally {
      setMovingColumnId(null);
    }
  };

  const handleArchiveOrRestore = async (options?: { closeAfter?: boolean }) => {
    if (!taskState || actionBusy) {
      return;
    }
    setMoreMenuOpen(false);
    setActionBusy(true);
    setActionError(null);
    try {
      const updated = taskState.data.archived
        ? await taskApi.restoreTask(taskState.data.id, taskState.etag)
        : await taskApi.archiveTask(taskState.data.id, taskState.etag);
      handleTaskSynced(updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.archived(boardId) });
      if (options?.closeAfter) {
        setConfirmVariant(null);
        setOverviewDirty(false);
        setCommentsDirty(false);
        setBypassPreventRemove(true);
        disablePrevention();
        const repeat = pendingRepeatRef.current;
        pendingRepeatRef.current = null;
        if (repeat) {
          repeat();
        } else {
          onClose();
        }
      }
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.isPreconditionFailed || error.isPreconditionRequired)
      ) {
        setConfirmVariant(null);
        handleOpenConflict(
          draftHandleRef.current?.getDraftText() ?? overviewDraftText,
        );
        return;
      }
      setActionError(
        getErrorMessage(error) ?? t('taskDetail.errors.actionFailed'),
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDeleteTask = async () => {
    if (!task || actionBusy) {
      return;
    }
    setActionBusy(true);
    setActionError(null);
    try {
      await taskApi.deleteTask(task.id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.archived(boardId) });
      setConfirmVariant(null);
      setOverviewDirty(false);
      setCommentsDirty(false);
      setBypassPreventRemove(true);
      disablePrevention();
      pendingRepeatRef.current = null;
      onClose();
    } catch (error) {
      setActionError(
        getErrorMessage(error) ?? t('taskDetail.errors.deleteFailed'),
      );
      setConfirmVariant(null);
    } finally {
      setActionBusy(false);
    }
  };

  const cachedCommentsPage = queryClient.getQueryData<TaskCommentPageResponse>(
    queryKeys.tasks.commentsPage(normalizedId, 0, 20),
  );
  const commentsCount =
    commentsCountQuery.data?.totalElements ?? cachedCommentsPage?.totalElements ?? null;

  const tabCountLabel = (key: Phase3TaskDetailTabKey): string | null => {
    if (!task) {
      return null;
    }
    if (key === 'progress') {
      if (task.checklistTotal > 0) {
        return `${task.checklistCompleted}/${task.checklistTotal}`;
      }
      if (task.attachmentCount > 0) {
        return String(task.attachmentCount);
      }
    }
    if (key === 'comments' && commentsCount !== null && commentsCount > 0) {
      return String(commentsCount);
    }
    return null;
  };

  const watcherData = watchersQuery.data;
  const watching = Boolean(watcherData?.watching);
  const watcherCount = watcherData?.watcherCount ?? 0;

  return (
    <View
      testID={testID}
      style={[
        styles.screen,
        {
          backgroundColor: colors.bgCanvas,
          paddingTop: isGlobalSyncBannerVisible ? 0 : insets.top,
        },
      ]}>
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.bgCanvas,
            borderBottomColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.headerLeft}>
          <AppText
            selectable
            variant="monoKey"
            color={colors.brandPrimary}
            style={styles.taskKeyText}
            testID={`${testID}-task-key`}>
            {task?.taskKey ?? (isValidId ? normalizedId.slice(0, 8) : t('taskDetail.title'))}
          </AppText>

          {task ? (
            <Pressable
              accessibilityRole="button"
              disabled={readOnly}
              onPress={() => setMoveSheetOpen(true)}
              testID={`${testID}-column-pill`}
              style={[
                styles.columnPill,
                {
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <View
                style={[
                  styles.columnDot,
                  { backgroundColor: colors[statusDotColorKey(task.statusCategory)] },
                ]}
              />
              <AppText variant="labelSmall" tone="primary" numberOfLines={1}>
                {currentColumn?.name ??
                  t(
                    task.statusCategory === 'IN_PROGRESS'
                      ? 'board.columns.inProgress'
                      : task.statusCategory === 'IN_REVIEW'
                        ? 'board.columns.inReview'
                        : task.statusCategory === 'DONE'
                          ? 'board.columns.done'
                          : 'board.columns.todo',
                  )}
              </AppText>
              {!readOnly ? (
                <Icon name="ChevronDown" size={14} color={colors.textMuted} />
              ) : null}
            </Pressable>
          ) : null}
        </View>

        <View style={styles.headerRight}>
          {task ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                watching
                  ? t('board.quickActions.unwatchTask')
                  : t('board.quickActions.watchTask')
              }
              accessibilityState={{ selected: watching, busy: watcherBusy }}
              disabled={watcherBusy}
              onPress={() => void handleToggleWatcher()}
              testID={`${testID}-watcher-button`}
              style={[
                styles.watcherPill,
                {
                  backgroundColor: watching
                    ? colors.brandPrimarySubtle
                    : colors.bgSurfaceElevated,
                  borderColor: watching ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}>
              <Icon
                name="Eye"
                size={15}
                color={watching ? colors.brandPrimary : colors.textSecondary}
              />
              <AppText
                variant="labelSmall"
                color={watching ? colors.brandPrimary : colors.textSecondary}
                style={styles.tabular}>
                {String(watcherCount)}
              </AppText>
            </Pressable>
          ) : null}

          {task ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('taskDetail.moreOptions')}
              onPress={() => setMoreMenuOpen(true)}
              testID={`${testID}-more-button`}
              style={({ pressed }) => [
                styles.iconButton,
                pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
              ]}>
              <Icon name="MoreHorizontal" size={20} color={colors.textSecondary} />
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            onPress={handleRequestClose}
            testID={`${testID}-close-button`}
            style={({ pressed }) => [
              styles.iconButton,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <Icon name="X" size={20} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>

      {actionError ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-action-error`}
          style={[
            styles.banner,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {actionError}
          </AppText>
        </View>
      ) : null}

      {task?.archived ? (
        <View
          testID={`${testID}-archived-banner`}
          style={[
            styles.banner,
            {
              backgroundColor: colors.warningBg,
              borderColor: colors.warningFg,
            },
          ]}>
          <Icon name="Archive" size={16} color={colors.warningFg} />
          <AppText variant="bodySmall" tone="warning" style={styles.flexOne}>
            {t('taskDetail.archivedBanner')}
          </AppText>
          <Button
            variant="secondary"
            size="sm"
            loading={actionBusy}
            label={t('boardAdmin.archived.restoreCta')}
            onPress={() => void handleArchiveOrRestore()}
            testID={`${testID}-restore-inline`}
          />
        </View>
      ) : null}

      {!isValidId ? (
        <View style={styles.centerBox}>
          <View
            style={[
              styles.stateCard,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="AlertCircle" size={24} color={colors.dangerFg} />
            <AppText variant="headingSmall" tone="primary">
              {t('taskDetail.invalidTaskId')}
            </AppText>
          </View>
        </View>
      ) : loadingTask && !task ? (
        <View style={styles.centerBox} testID={`${testID}-loading`}>
          <ActivityIndicator size="large" color={colors.brandPrimary} />
        </View>
      ) : loadError && !task ? (
        <View style={styles.centerBox} testID={`${testID}-error`}>
          <ApiErrorCard
            error={loadError}
            onRetry={() => void fetchTaskLatest({ resetDraft: true })}
            retryTestID={`${testID}-retry`}
            style={styles.errorCard}
          />
        </View>
      ) : task && taskState ? (
        <View style={styles.flexOne}>
          <View style={styles.tabBarWrap}>
            <View
              accessibilityRole="tablist"
              testID={`${testID}-tabs`}
              style={[
                styles.tabBar,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              {CANONICAL_TABS.map((tab) => {
                const selected = activeTab === tab.key;
                const label = t(tab.labelKey);
                const countBadge = tabCountLabel(tab.key);
                return (
                  <Pressable
                    key={tab.key}
                    accessibilityRole="tab"
                    accessibilityLabel={label}
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectTab(tab.key)}
                    testID={`${testID}-tab-${tab.key}`}
                    hitSlop={TAB_HIT_SLOP}
                    style={({ pressed }) => [
                      styles.tabItem,
                      selected || pressed
                        ? { backgroundColor: colors.bgSurfaceInteractive }
                        : null,
                    ]}>
                    <AppText
                      variant="microCaption"
                      color={selected ? colors.brandPrimary : colors.textSecondary}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.2}
                      style={styles.tabLabel}>
                      {countBadge ? `${label} · ${countBadge}` : label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <SwipeNavigator
            index={CANONICAL_TABS.findIndex((tab) => tab.key === activeTab)}
            count={CANONICAL_TABS.length}
            onIndexChange={(nextIndex) => handleSelectTab(CANONICAL_TABS[nextIndex].key)}
            testID={`${testID}-swipe-area`}>
            <View
              style={activeTab === 'overview' ? styles.flexOne : styles.hiddenPanel}>
              <TaskOverviewTab
                task={task}
                etag={taskState.etag}
                boardId={boardId}
                workspaceId={workspaceId}
                readOnly={readOnly}
                reloadRevision={reloadRevision}
                remoteUpdatePending={remoteUpdatePending}
                onReloadLatest={() => void fetchTaskLatest({ resetDraft: true })}
                onTaskSynced={handleOverviewSynced}
                onDirtyChange={handleOverviewDirtyChange}
                onOpenAiRisk={(target) => setAiRiskTarget(target)}
                onConflict={handleOpenConflict}
                onRegisterDraftHandle={(handle) => {
                  draftHandleRef.current = handle;
                }}
                testID={`${testID}-overview-tab`}
              />
            </View>

            {activeTab === 'progress' ? (
              <TaskProgressFilesTab
                taskId={task.id}
                boardId={boardId}
                workspaceId={workspaceId}
                readOnly={readOnly}
                onOpenTask={onOpenTask}
                testID={`${testID}-progress-tab`}
              />
            ) : null}

            {activeTab === 'comments' ? (
              <TaskCommentsTab
                taskId={task.id}
                boardId={boardId}
                workspaceId={workspaceId}
                readOnly={readOnly}
                onDirtyChange={setCommentsDirty}
                testID={`${testID}-comments-tab`}
              />
            ) : null}

            {activeTab === 'git' ? (
              <TaskGitCiTab
                taskId={task.id}
                workspaceId={workspaceId}
                onOpenSuggestedFix={setSuggestedFixTarget}
                testID={`${testID}-git-tab`}
              />
            ) : null}
          </SwipeNavigator>
        </View>
      ) : null}

      <BottomSheetShell
        visible={moveSheetOpen && task !== null}
        onClose={() => setMoveSheetOpen(false)}
        title={t('board.quickActions.moveColumnHeading')}
        subtitle={task?.taskKey}
        surfaceVariant="surface"
        closeAccessibilityLabel={t('common.close')}
        testID={`${testID}-move-sheet`}>
        {columns.map((column) => {
          const isCurrent = column.id === task?.columnId;
          const isMoving = movingColumnId === column.id;
          return (
            <Pressable
              key={column.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isCurrent, disabled: movingColumnId !== null }}
              disabled={movingColumnId !== null}
              onPress={() => void handleMoveToColumn(column.id)}
              testID={`${testID}-move-col-${column.id}`}
              style={[
                styles.sheetRow,
                {
                  backgroundColor: isCurrent
                    ? colors.brandPrimarySubtle
                    : colors.bgSurfaceElevated,
                  borderColor: isCurrent ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}>
              <View style={styles.sheetRowLeft}>
                <View
                  style={[
                    styles.columnDot,
                    { backgroundColor: colors[statusDotColorKey(column.statusCategory)] },
                  ]}
                />
                <AppText variant="cardTitle" tone="primary">
                  {column.name}
                </AppText>
                {column.wipLimit !== null ? (
                  <Badge label={`WIP ${column.wipLimit}`} tone="neutral" size="sm" />
                ) : null}
              </View>
              {isMoving ? (
                <ActivityIndicator size="small" color={colors.brandPrimary} />
              ) : isCurrent ? (
                <Icon name="Check" size={18} color={colors.brandPrimary} />
              ) : null}
            </Pressable>
          );
        })}
      </BottomSheetShell>

      <BottomSheetShell
        visible={moreMenuOpen && task !== null}
        onClose={() => setMoreMenuOpen(false)}
        title={task?.taskKey ?? t('taskDetail.title')}
        surfaceVariant="surface"
        closeAccessibilityLabel={t('common.close')}
        testID={`${testID}-more-sheet`}>
        <Pressable
          accessibilityRole="button"
          disabled={actionBusy}
          onPress={() => void handleArchiveOrRestore()}
          testID={`${testID}-menu-archive`}
          style={[
            styles.sheetRow,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <View style={styles.sheetRowLeft}>
            <Icon
              name={task?.archived ? 'RotateCcw' : 'Archive'}
              size={18}
              color={colors.textPrimary}
            />
            <AppText variant="cardTitle" tone="primary">
              {task?.archived
                ? t('boardAdmin.archived.restoreCta')
                : t('board.quickActions.archiveTask')}
            </AppText>
          </View>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={actionBusy}
          onPress={() => {
            setMoreMenuOpen(false);
            setConfirmVariant('delete-task');
          }}
          testID={`${testID}-menu-delete`}
          style={[
            styles.sheetRow,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <View style={styles.sheetRowLeft}>
            <Icon name="Trash" size={18} color={colors.dangerFg} />
            <AppText variant="cardTitle" tone="danger">
              {t('taskDetail.confirms.deleteTaskCta')}
            </AppText>
          </View>
        </Pressable>
      </BottomSheetShell>

      <TaskConfirmModal
        visible={confirmVariant !== null}
        variant={confirmVariant ?? 'discard-or-archive'}
        taskKey={task?.taskKey}
        loading={actionBusy}
        onCancel={() => {
          pendingRepeatRef.current = null;
          setConfirmVariant(null);
        }}
        onConfirm={() => {
          if (confirmVariant === 'delete-task') {
            void handleConfirmDeleteTask();
          } else {
            handleConfirmDiscard();
          }
        }}
        onSecondaryAction={
          confirmVariant === 'discard-or-archive' && task && !task.archived
            ? () => void handleArchiveOrRestore({ closeAfter: true })
            : undefined
        }
        testID={`${testID}-confirm-modal`}
      />

      <EtagConflictDialog
        visible={conflictDialog.visible}
        resourceKind="task"
        draftText={conflictDialog.draftText}
        onCopyDraft={handleCopyConflictDraft}
        onReloadLatest={handleReloadAfterConflict}
        onClose={() => setConflictDialog((prev) => ({ ...prev, visible: false }))}
        testID={`${testID}-conflict-dialog`}
      />

      <AiRiskDiagnosisSheet
        visible={aiRiskTarget !== null}
        onClose={() => setAiRiskTarget(null)}
        target={aiRiskTarget}
        onViewTask={() => {
          setAiRiskTarget(null);
          setActiveTab('overview');
        }}
        testID={`${testID}-ai-risk-sheet`}
      />

      <SuggestedFixSheet
        visible={suggestedFixTarget !== null}
        onClose={() => setSuggestedFixTarget(null)}
        target={suggestedFixTarget}
        testID={`${testID}-suggested-fix-sheet`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  hiddenPanel: {
    display: 'none',
  },
  header: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderBottomWidth: 1,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
    minWidth: 0,
  },
  taskKeyText: {
    fontSize: 14,
  },
  columnPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    maxWidth: 160,
    paddingHorizontal: 10,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
  },
  columnDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  watcherPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  tabBarWrap: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  tabBar: {
    width: '100%',
    height: 44,
    borderRadius: COMPONENT_RADIUS.switcher,
    padding: SPACING.xs,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xxs,
  },
  tabItem: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    height: 36,
    borderRadius: COMPONENT_RADIUS.pill,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontSize: 11,
    textAlign: 'center',
  },
  centerBox: {
    flex: 1,
    padding: SPACING.lg,
    justifyContent: 'center',
  },
  errorCard: {
    alignSelf: 'stretch',
  },
  stateCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.md,
    alignItems: 'center',
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  sheetRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
    minWidth: 0,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
