import type { TFunction } from 'i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AiRiskDiagnosisTarget } from '@/components/inbox/ai-risk-diagnosis-sheet';
import { ApiErrorCard, hasMutationProblemCard } from '@/components/error/api-error-card';
import { resolveProblemCardKind } from '@/components/error/problem-detail-card';
import { KeyboardAvoidingContent } from '@/components/molecules/keyboard-avoiding-content';
import { AiTaskSummarySheet } from '@/components/task-detail/ai-task-summary-sheet';
import { AssigneePickerSheet } from '@/components/task-detail/assignee-picker-sheet';
import {
  extractSafeHttpsLinks,
  openSafeExternalHttpsUrl,
  SafeMarkdownPreview,
} from '@/components/task-detail/safe-markdown-preview';
import { ScheduleEstimationSheet } from '@/components/task-detail/schedule-estimation-sheet';
import { TaskLabelsPickerSheet } from '@/components/task-detail/task-labels-picker-sheet';
import { AppText, AvatarGroup, Badge, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useDockedBottomPadding } from '@/hooks/use-keyboard-bottom-inset';
import { useRestoredDraft } from '@/hooks/use-session-draft';
import { formatShortDate } from '@/i18n';
import { useAiToolsCopy } from '@/i18n/ai-tools-copy';
import { getAvatarToneForId } from '@/lib/assignee-avatars';
import { hasSameAssignees, readAssigneeIds, toAssigneeFields } from '@/lib/assignees';
import { isTaskOverdue } from '@/lib/board-filters';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import {
  getOutboxFullMessage,
  isOutboxFullError,
  notifyOutboxQueued,
  offlineUpdateTask,
} from '@/lib/offline-mutations';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { setLiveDraft } from '@/stores/session-draft-store';
import { COMPONENT_RADIUS, FONT_FAMILIES, RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  BOARD_LIMITS,
  TASK_PRIORITIES,
  type TaskIssueType,
  type TaskLabelRef,
  type TaskPriority,
} from '@/types/board';
import type {
  TaskCustomFieldValueEntry,
  TaskCustomFieldValueResponse,
  TaskResponse,
  TaskWithEtag,
  WorkspaceMemberSummary,
} from '@/types/task';

const SAFE_HEX_RE = /^#[0-9A-Fa-f]{6}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const NUMBER_RE = /^-?\d+(?:\.\d{1,4})?$/;
const MAX_CUSTOM_NUMBER = 999_999_999_999.9999;

function priorityBadgeTone(priority: TaskPriority): 'neutral' | 'info' | 'warning' | 'danger' {
  switch (priority) {
    case 'URGENT':
      return 'danger';
    case 'HIGH':
      return 'warning';
    case 'MEDIUM':
      return 'info';
    case 'LOW':
      return 'neutral';
  }
}

function priorityLabelKey(priority: TaskPriority) {
  switch (priority) {
    case 'URGENT':
      return 'taskDetail.priority.urgent' as const;
    case 'HIGH':
      return 'taskDetail.priority.high' as const;
    case 'MEDIUM':
      return 'taskDetail.priority.medium' as const;
    case 'LOW':
      return 'taskDetail.priority.low' as const;
  }
}

function resolveLabelHex(raw: string, fallback: string): string {
  return SAFE_HEX_RE.test(raw.trim()) ? raw.trim().toUpperCase() : fallback;
}

function normalizeCustomFieldDraftValue(raw: string | number | null): string {
  if (raw === null || raw === undefined) {
    return '';
  }
  return String(raw);
}

function formatScheduleSummary(
  startDate: string | null,
  dueDate: string | null,
  locale: 'vi' | 'en',
  t: TFunction,
  overdue: boolean,
  overdueTag: string,
): string {
  const startLabel = startDate ? formatShortDate(startDate, locale) : null;
  const dueLabel = dueDate ? formatShortDate(dueDate, locale) : null;
  if (startLabel && dueLabel) {
    return `${startLabel} → ${dueLabel}${overdue ? ` · ${overdueTag}` : ''}`;
  }
  if (dueLabel) {
    return `${dueLabel}${overdue ? ` · ${overdueTag}` : ''}`;
  }
  if (startLabel) {
    return `${startLabel} → —`;
  }
  return t('taskDetail.overview.setDates');
}

function buildDraftSnapshotText(title: string, description: string): string {
  const trimmedTitle = title.trim();
  const trimmedDesc = description.trim();
  if (trimmedDesc.length === 0) {
    return trimmedTitle;
  }
  return `${trimmedTitle}\n\n${trimmedDesc}`;
}

function serializeCustomFieldValue(
  field: TaskCustomFieldValueResponse,
  rawDraft: string,
): { ok: true; value: string | number | null } | { ok: false; error: string } {
  const trimmed = rawDraft.trim();
  if (trimmed.length === 0) {
    if (field.required) {
      return { ok: false, error: `${field.name} *` };
    }
    return { ok: true, value: null };
  }

  switch (field.fieldType) {
    case 'TEXT':
      if (trimmed.length > BOARD_LIMITS.MAX_CUSTOM_FIELD_TEXT_LENGTH) {
        return {
          ok: false,
          error: `${field.name}: ≤ ${BOARD_LIMITS.MAX_CUSTOM_FIELD_TEXT_LENGTH}`,
        };
      }
      return { ok: true, value: trimmed };
    case 'NUMBER': {
      if (!NUMBER_RE.test(trimmed)) {
        return { ok: false, error: `${field.name}: invalid number` };
      }
      const numeric = Number(trimmed);
      if (!Number.isFinite(numeric) || Math.abs(numeric) > MAX_CUSTOM_NUMBER) {
        return { ok: false, error: `${field.name}: out of range` };
      }
      return { ok: true, value: numeric };
    }
    case 'SELECT':
      return { ok: true, value: trimmed };
    case 'DATE':
      if (!ISO_DATE_RE.test(trimmed)) {
        return { ok: false, error: `${field.name}: YYYY-MM-DD` };
      }
      return { ok: true, value: trimmed };
  }
}

export interface TaskOverviewDraftHandle {
  discardDraft: () => void;
  getDraftText: () => string;
}

export interface TaskOverviewTabProps {
  task: TaskResponse;
  etag: string;
  boardId: string;
  workspaceId: string;
  readOnly?: boolean;
  /** Increment to force resetting drafts to the latest `task` prop (e.g. after conflict reload). */
  reloadRevision?: number;
  remoteUpdatePending?: boolean;
  onReloadLatest?: () => void;
  onTaskSynced: (next: TaskWithEtag) => void;
  onDirtyChange?: (dirty: boolean, draftText?: string) => void;
  onOpenAiRisk?: (target: AiRiskDiagnosisTarget) => void;
  onConflict?: (draftText: string) => void;
  onRegisterDraftHandle?: (handle: TaskOverviewDraftHandle | null) => void;
  testID?: string;
}

interface OverviewDraft {
  title: string;
  description: string;
  priority: TaskPriority;
  assigneeIds: string[];
  customDrafts: Record<string, string>;
  /** Version the draft was based on, so newer changes still surface as a 412 conflict. */
  etag: string;
}

/**
 * `SCR-17` Task Overview tab with inline title editing, summary pickers (`MOD-21..23`),
 * AI risk strip (`MOD-04`), Markdown edit/preview (`SafeMarkdownPreview`),
 * custom fields (`PUT` strict `{ values: [{ fieldId, value }] }`), ETag optimistic locking,
 * and sticky unsaved-changes footer.
 */
export function TaskOverviewTab({
  task,
  etag,
  boardId,
  workspaceId,
  readOnly = false,
  reloadRevision = 0,
  remoteUpdatePending = false,
  onReloadLatest,
  onTaskSynced,
  onDirtyChange,
  onOpenAiRisk,
  onConflict,
  onRegisterDraftHandle,
  testID = 'task-overview-tab',
}: TaskOverviewTabProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const aiCopy = useAiToolsCopy();
  const locale = useLocaleStore((state) => state.locale);
  const insets = useSafeAreaInsets();
  const footerPaddingBottom = useDockedBottomPadding(SPACING.md);
  const queryClient = useQueryClient();
  const currentUser = useAuthStore((state) => state.user);

  const draftKey = `task:${task.id}:overview`;
  const restoredDraft = useRestoredDraft<OverviewDraft>(draftKey);

  const [draftTitle, setDraftTitle] = useState(restoredDraft?.title ?? task.title);
  const [draftDescription, setDraftDescription] = useState(
    restoredDraft?.description ?? task.description ?? '',
  );
  const [draftPriority, setDraftPriority] = useState<TaskPriority>(
    restoredDraft?.priority ?? task.priority,
  );
  const [draftAssigneeIds, setDraftAssigneeIds] = useState<string[]>(
    () => restoredDraft?.assigneeIds ?? readAssigneeIds(task),
  );
  // Profiles picked from search results that may not be on the first members page.
  const [pickedMembers, setPickedMembers] = useState<readonly WorkspaceMemberSummary[]>([]);

  const [descriptionMode, setDescriptionMode] = useState<'edit' | 'preview'>('preview');
  const [priorityPickerOpen, setPriorityPickerOpen] = useState(false);
  const [assigneeSheetOpen, setAssigneeSheetOpen] = useState(false);
  const [labelsSheetOpen, setLabelsSheetOpen] = useState(false);
  const [scheduleSheetOpen, setScheduleSheetOpen] = useState(false);
  const [aiSummaryOpen, setAiSummaryOpen] = useState(false);

  const [customDrafts, setCustomDrafts] = useState<Record<string, string>>(
    restoredDraft?.customDrafts ?? {},
  );
  const [customFieldErrors, setCustomFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** 429 / 5xx / unknown outcome while saving: shown as an SCR-35 card instead of a text line. */
  const [saveProblem, setSaveProblem] = useState<ApiError | null>(null);

  const currentEtagRef = useRef(restoredDraft?.etag ?? etag);
  const lastEtagPropRef = useRef(etag);
  const lastSyncedTaskIdRef = useRef(task.id);
  const lastSyncedVersionRef = useRef(task.version);
  const lastReloadRevisionRef = useRef(reloadRevision);

  useEffect(() => {
    // Skips the first run, which would replace the ETag of a restored draft.
    if (lastEtagPropRef.current !== etag) {
      lastEtagPropRef.current = etag;
      currentEtagRef.current = etag;
    }
  }, [etag]);

  const membersQuery = useQuery({
    queryKey: queryKeys.workspaces.membersSearch(workspaceId, '', 0, 20),
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(workspaceId, { q: '', page: 0, size: 20 }, signal),
    enabled: workspaceId.trim().length > 0,
    staleTime: 60_000,
  });

  const customFieldsQuery = useQuery({
    queryKey: queryKeys.tasks.customFields(task.id),
    queryFn: ({ signal }) => taskApi.getTaskCustomFields(task.id, signal),
    enabled: task.id.trim().length > 0,
    staleTime: 30_000,
  });

  const serverCustomFields = useMemo(
    () =>
      [...(customFieldsQuery.data?.fields ?? [])].sort((a, b) => a.position - b.position),
    [customFieldsQuery.data?.fields],
  );

  const serverCustomBaseline = useMemo(() => {
    const map: Record<string, string> = {};
    for (const field of serverCustomFields) {
      map[field.fieldId] = normalizeCustomFieldDraftValue(field.value);
    }
    return map;
  }, [serverCustomFields]);

  const coreDirty =
    draftTitle !== task.title ||
    draftDescription !== (task.description ?? '') ||
    draftPriority !== task.priority ||
    !hasSameAssignees(draftAssigneeIds, readAssigneeIds(task));

  const customFieldsDirty = useMemo(() => {
    for (const [fieldId, draftValue] of Object.entries(customDrafts)) {
      if (draftValue !== (serverCustomBaseline[fieldId] ?? '')) {
        return true;
      }
    }
    return false;
  }, [customDrafts, serverCustomBaseline]);

  const isDirty = !readOnly && (coreDirty || customFieldsDirty);

  // Hands the unsaved input over to the session draft store in case the session expires (M-019).
  useEffect(() => {
    const draft: OverviewDraft = {
      title: draftTitle,
      description: draftDescription,
      priority: draftPriority,
      assigneeIds: draftAssigneeIds,
      customDrafts,
      etag: currentEtagRef.current,
    };
    const href = `/tasks/${encodeURIComponent(task.id)}?tab=overview`;
    setLiveDraft(draftKey, isDirty ? { href, value: draft } : null);
  }, [
    customDrafts,
    draftAssigneeIds,
    draftDescription,
    draftKey,
    draftPriority,
    draftTitle,
    etag,
    isDirty,
    task.id,
  ]);

  useEffect(() => () => setLiveDraft(draftKey, null), [draftKey]);

  const discardDraft = useCallback(() => {
    currentEtagRef.current = etag;
    setDraftTitle(task.title);
    setDraftDescription(task.description ?? '');
    setDraftPriority(task.priority);
    setDraftAssigneeIds(readAssigneeIds(task));
    setCustomDrafts({});
    setCustomFieldErrors({});
    setSaveError(null);
    setSaveProblem(null);
    setPriorityPickerOpen(false);
  }, [etag, task]);

  const draftSnapshotText = useMemo(
    () => buildDraftSnapshotText(draftTitle, draftDescription),
    [draftDescription, draftTitle],
  );

  // Sync drafts cleanly when switching tasks, reloading explicitly, or receiving non-dirty updates.
  useEffect(() => {
    const taskSwitched = lastSyncedTaskIdRef.current !== task.id;
    const explicitReload = lastReloadRevisionRef.current !== reloadRevision;
    const versionAdvanced = lastSyncedVersionRef.current !== task.version;

    if (taskSwitched || explicitReload) {
      lastSyncedTaskIdRef.current = task.id;
      lastSyncedVersionRef.current = task.version;
      lastReloadRevisionRef.current = reloadRevision;
      currentEtagRef.current = etag;
      setDraftTitle(task.title);
      setDraftDescription(task.description ?? '');
      setDraftPriority(task.priority);
      setDraftAssigneeIds(readAssigneeIds(task));
      setCustomDrafts({});
      setCustomFieldErrors({});
      setSaveError(null);
      setSaveProblem(null);
      setPriorityPickerOpen(false);
      return;
    }

    if (versionAdvanced && !isDirty) {
      lastSyncedVersionRef.current = task.version;
      setDraftTitle(task.title);
      setDraftDescription(task.description ?? '');
      setDraftPriority(task.priority);
      setDraftAssigneeIds(readAssigneeIds(task));
    }
  }, [etag, isDirty, reloadRevision, task]);

  useEffect(() => {
    onDirtyChange?.(isDirty, draftSnapshotText);
  }, [draftSnapshotText, isDirty, onDirtyChange]);

  useEffect(() => {
    onRegisterDraftHandle?.({
      discardDraft,
      getDraftText: () => draftSnapshotText,
    });
    return () => {
      onRegisterDraftHandle?.(null);
    };
  }, [discardDraft, draftSnapshotText, onRegisterDraftHandle]);

  const resolvedAssignees = useMemo(
    () =>
      draftAssigneeIds.map((userId): WorkspaceMemberSummary => {
        const known =
          pickedMembers.find((member) => member.userId === userId) ??
          membersQuery.data?.items.find((member) => member.userId === userId);
        if (known) {
          return known;
        }
        const isSelf = currentUser?.id === userId;
        return {
          userId,
          fullName: isSelf ? currentUser.fullName : userId.slice(0, 8),
          avatarUrl: isSelf ? currentUser.avatarUrl : null,
          role: 'MEMBER',
        };
      }),
    [currentUser, draftAssigneeIds, membersQuery.data?.items, pickedMembers],
  );
  const assigneeSummary =
    resolvedAssignees.length === 0
      ? t('board.filters.unassigned')
      : resolvedAssignees.length === 1
        ? resolvedAssignees[0].fullName
        : t('taskDetail.assigneePicker.peopleCount', { count: resolvedAssignees.length });

  const [mountNowMs] = useState(() => Date.now());
  const overdue = isTaskOverdue(task, new Date(mountNowMs));
  const dueSoon = useMemo(() => {
    if (!task.dueDate || task.statusCategory === 'DONE' || overdue) {
      return false;
    }
    const dueMs = Date.parse(task.dueDate);
    if (!Number.isFinite(dueMs)) {
      return false;
    }
    const deltaMs = dueMs - mountNowMs;
    return deltaMs > 0 && deltaMs <= 48 * 60 * 60 * 1_000;
  }, [mountNowMs, overdue, task.dueDate, task.statusCategory]);

  const showAiRiskStrip = overdue || dueSoon || task.blocked || task.priority === 'URGENT';

  const handleOpenAiRisk = () => {
    onOpenAiRisk?.({
      taskId: task.id,
      taskKey: task.taskKey,
      title: draftTitle.trim() || task.title,
      status: task.statusCategory,
      dueDate: task.dueDate,
      workspaceId: task.workspaceId,
      isOverdue: overdue,
      isDueSoon: dueSoon,
    });
  };

  const handleAssigneesChange = (nextAssignees: WorkspaceMemberSummary[]) => {
    setSaveError(null);
    setSaveProblem(null);
    setPickedMembers(nextAssignees);
    setDraftAssigneeIds(nextAssignees.map((member) => member.userId));
  };

  const handleLabelsSaved = (nextLabels: TaskLabelRef[]) => {
    onTaskSynced({
      data: { ...task, labels: nextLabels },
      etag: currentEtagRef.current,
    });
  };

  const handleScheduleSaved = (payload: {
    startDate: string | null;
    dueDate: string | null;
    issueType: TaskIssueType;
    storyPoints: number | null;
    nextEtag: string | null;
  }) => {
    const updatedEtag = payload.nextEtag ?? currentEtagRef.current;
    currentEtagRef.current = updatedEtag;
    onTaskSynced({
      data: {
        ...task,
        startDate: payload.startDate,
        dueDate: payload.dueDate,
        issueType: payload.issueType,
        storyPoints: payload.storyPoints,
      },
      etag: updatedEtag,
    });
  };

  const handleCustomFieldChange = (fieldId: string, nextValue: string) => {
    setSaveError(null);
    setSaveProblem(null);
    setCustomFieldErrors((prev) => {
      if (!(fieldId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
    setCustomDrafts((prev) => ({ ...prev, [fieldId]: nextValue }));
  };

  const handleSaveProblemAction = async () => {
    if (saveProblem && resolveProblemCardKind(saveProblem) === 'uncertainMutation') {
      // The write may have landed: compare with the server instead of sending it twice.
      const { isSuccess } = await customFieldsQuery.refetch();
      if (isSuccess) {
        setSaveProblem(null);
      }
      return;
    }
    await handleSave();
  };

  const handleSave = async () => {
    if (readOnly || saving || !isDirty) {
      return;
    }

    const trimmedTitle = draftTitle.trim();
    if (trimmedTitle.length === 0) {
      setSaveError(
        t('taskDetail.overview.titleRequired'),
      );
      return;
    }

    // Validate dirty custom fields before issuing any network write.
    const customFieldPayload: TaskCustomFieldValueEntry[] = [];
    const nextFieldErrors: Record<string, string> = {};
    if (customFieldsDirty) {
      for (const field of serverCustomFields) {
        if (!(field.fieldId in customDrafts)) {
          continue;
        }
        const rawDraft = customDrafts[field.fieldId];
        if (rawDraft === (serverCustomBaseline[field.fieldId] ?? '')) {
          continue;
        }
        const validated = serializeCustomFieldValue(field, rawDraft);
        if (!validated.ok) {
          nextFieldErrors[field.fieldId] = validated.error;
        } else {
          customFieldPayload.push({ fieldId: field.fieldId, value: validated.value });
        }
      }
      if (Object.keys(nextFieldErrors).length > 0) {
        setCustomFieldErrors(nextFieldErrors);
        setSaveError(
          t('taskDetail.overview.reviewCustomFields'),
        );
        return;
      }
    }

    setSaving(true);
    setSaveError(null);
    setSaveProblem(null);
    setCustomFieldErrors({});

    try {
      // Save core task via PUT + If-Match FIRST so HTTP 412 stops cleanly before touching custom fields.
      if (coreDirty) {
        const request = {
          title: trimmedTitle,
          priority: draftPriority,
          description: draftDescription.length > 0 ? draftDescription : null,
          assigneeIds: draftAssigneeIds,
          // Explicitly forward dueDate so backend PUT never clears it unintentionally.
          dueDate: task.dueDate,
        };
        const outcome = await offlineUpdateTask(
          task.id,
          request,
          currentEtagRef.current,
          task.title,
        );
        if (outcome.status === 'queued') {
          // M-019: keep the draft as an optimistic local copy; the outbox replays it with
          // the original If-Match ETag, so a teammate's edit surfaces as a MOD-44 conflict.
          notifyOutboxQueued(outcome.item);
          onTaskSynced({
            data: {
              ...task,
              title: request.title,
              priority: request.priority,
              description: request.description,
              ...toAssigneeFields(request.assigneeIds),
            },
            etag: currentEtagRef.current,
          });
          if (customFieldPayload.length > 0) {
            setSaveError(
              t('taskDetail.overview.customFieldsOffline'),
            );
          }
          return;
        }
        const updated = outcome.data;
        currentEtagRef.current = updated.etag;
        lastSyncedVersionRef.current = updated.data.version;
        setDraftTitle(updated.data.title);
        setDraftDescription(updated.data.description ?? '');
        setDraftPriority(updated.data.priority);
        setDraftAssigneeIds(readAssigneeIds(updated.data));
        onTaskSynced(updated);
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      }

      if (customFieldPayload.length > 0) {
        const updatedFields = await taskApi.updateTaskCustomFields(task.id, {
          values: customFieldPayload,
        });
        queryClient.setQueryData(queryKeys.tasks.customFields(task.id), updatedFields);
        setCustomDrafts({});
      }
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.isPreconditionFailed || error.isPreconditionRequired)
      ) {
        // Never lose user's typed draft on HTTP 412 / 428 conflict.
        onConflict?.(draftSnapshotText);
        return;
      }
      if (isOutboxFullError(error)) {
        setSaveError(getOutboxFullMessage());
        return;
      }
      if (error instanceof ApiError && hasMutationProblemCard(error)) {
        setSaveProblem(error);
        return;
      }
      setSaveError(
        getErrorMessage(error) ?? t('taskDetail.errors.saveFailed'),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingContent style={styles.flexOne}>
      <ScrollView
        style={styles.flexOne}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom: isDirty
              ? SPACING.lg
              : Math.max(insets.bottom, SPACING.lg) + SPACING.lg,
          },
        ]}
        testID={testID}>
        {remoteUpdatePending ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-remote-update-banner`}
            style={[
              styles.noticeBanner,
              {
                backgroundColor: colors.infoBg,
                borderColor: colors.infoFg,
              },
            ]}>
            <Icon name="Refresh" size={16} color={colors.infoFg} />
            <AppText variant="bodySmall" tone="info" style={styles.flexOne}>
              {t('taskDetail.overview.remoteUpdateNotice')}
            </AppText>
            {onReloadLatest ? (
              <Button
                variant="secondary"
                size="sm"
                label={t('taskDetail.conflict.reloadLatest')}
                onPress={onReloadLatest}
                testID={`${testID}-remote-reload`}
              />
            ) : null}
          </View>
        ) : null}

        {saveProblem ? (
          <ApiErrorCard
            error={saveProblem}
            context="mutation"
            onRetry={() => void handleSaveProblemAction()}
            testID={`${testID}-save-problem`}
          />
        ) : null}

        {saveError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-save-error`}
            style={[
              styles.noticeBanner,
              {
                backgroundColor: colors.dangerBg,
                borderColor: colors.dangerFg,
              },
            ]}>
            <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
            <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
              {saveError}
            </AppText>
          </View>
        ) : null}

        <TextInput
          value={draftTitle}
          onChangeText={(text) => {
            setSaveError(null);
            setSaveProblem(null);
            setDraftTitle(text);
          }}
          editable={!readOnly}
          multiline
          scrollEnabled={false}
          placeholder={t('taskDetail.overview.titlePlaceholder')}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.brandPrimary}
          testID={`${testID}-title-input`}
          style={[styles.titleInput, { color: colors.textPrimary }]}
        />

        <Button
          label={aiCopy.summary.open}
          variant="secondary"
          size="sm"
          leftIcon="Sparkles"
          onPress={() => setAiSummaryOpen(true)}
          testID={`${testID}-ai-summary`}
        />

        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <AppText variant="eyebrow" tone="muted">
            {t('taskDetail.overview.summaryHeading')}
          </AppText>

          <View style={styles.chipsRow}>
            <Pressable
              accessibilityRole="button"
              disabled={readOnly}
              onPress={() => setPriorityPickerOpen((prev) => !prev)}
              testID={`${testID}-priority-trigger`}>
              <Badge
                tone={priorityBadgeTone(draftPriority)}
                size="md"
                dot
                label={t(priorityLabelKey(draftPriority))}
              />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={readOnly}
              onPress={() => setScheduleSheetOpen(true)}
              testID={`${testID}-issue-type-trigger`}>
              <Badge
                tone="neutral"
                size="md"
                label={t(`taskDetail.issueType.${task.issueType}`)}
              />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={readOnly}
              onPress={() => setScheduleSheetOpen(true)}
              testID={`${testID}-points-trigger`}>
              <Badge
                tone="brand"
                size="md"
                label={
                  task.storyPoints !== null
                    ? t('taskDetail.storyPoints', { count: task.storyPoints })
                    : t('taskDetail.overview.addPoints')
                }
              />
            </Pressable>

            {task.sprintId ? (
              <Badge
                tone="violet"
                size="md"
                label={t('taskDetail.overview.sprintBadge')}
                testID={`${testID}-sprint-badge`}
              />
            ) : null}

            {task.blocked ? (
              <Badge
                tone="danger"
                size="md"
                icon="Ban"
                label={t('taskDetail.blocked')}
              />
            ) : null}
          </View>

          {priorityPickerOpen && !readOnly ? (
            <View
              testID={`${testID}-priority-options`}
              style={[
                styles.priorityDrawer,
                {
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              {TASK_PRIORITIES.map((option) => {
                const selected = draftPriority === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      setSaveError(null);
                      setSaveProblem(null);
                      setDraftPriority(option);
                      setPriorityPickerOpen(false);
                    }}
                    testID={`${testID}-priority-option-${option}`}
                    style={[
                      styles.priorityOption,
                      {
                        borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                        backgroundColor: selected
                          ? colors.brandPrimarySubtle
                          : colors.bgSurface,
                      },
                    ]}>
                    <Badge
                      tone={priorityBadgeTone(option)}
                      size="sm"
                      dot
                      label={t(priorityLabelKey(option))}
                    />
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={styles.metaSplitRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={assigneeSummary}
              disabled={readOnly}
              onPress={() => setAssigneeSheetOpen(true)}
              testID={`${testID}-assignee-trigger`}
              style={[
                styles.metaTile,
                {
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              {resolvedAssignees.length > 0 ? (
                <AvatarGroup
                  people={resolvedAssignees.map((member) => ({
                    name: member.fullName,
                    uri: member.avatarUrl,
                    tone: getAvatarToneForId(member.userId),
                  }))}
                  size="sm"
                  max={2}
                />
              ) : (
                <Icon name="Users" size={16} color={colors.textMuted} />
              )}
              <AppText
                variant="bodySmall"
                tone={resolvedAssignees.length > 0 ? 'primary' : 'muted'}
                numberOfLines={1}
                style={styles.flexOne}>
                {/* From three people on, the avatar group already shows "+N" and the tile has no room left. */}
                {resolvedAssignees.length > 2 ? '' : assigneeSummary}
              </AppText>
              <Icon name="ChevronDown" size={14} color={colors.textMuted} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={readOnly}
              onPress={() => setScheduleSheetOpen(true)}
              testID={`${testID}-schedule-trigger`}
              style={[
                styles.metaTile,
                {
                  backgroundColor: overdue ? colors.dangerBg : colors.bgSurfaceElevated,
                  borderColor: overdue ? colors.dangerFg : colors.borderSubtle,
                },
              ]}>
              <Icon
                name="Calendar"
                size={15}
                color={overdue ? colors.dangerFg : colors.textMuted}
              />
              <AppText
                variant="bodySmall"
                color={overdue ? colors.dangerFg : colors.textPrimary}
                numberOfLines={1}
                style={[styles.flexOne, styles.tabular]}>
                {formatScheduleSummary(
                  task.startDate,
                  task.dueDate,
                  locale,
                  t,
                  overdue,
                  t('taskDetail.overdueTag'),
                )}
              </AppText>
            </Pressable>
          </View>

          <View style={styles.chipsRow}>
            {task.labels.map((label) => {
              const hex = resolveLabelHex(label.color, colors.brandViolet);
              return (
                <Pressable
                  key={label.id}
                  accessibilityRole="button"
                  disabled={readOnly}
                  onPress={() => setLabelsSheetOpen(true)}
                  testID={`${testID}-label-${label.id}`}
                  style={[
                    styles.labelChip,
                    {
                      backgroundColor: `${hex}22`,
                      borderColor: `${hex}66`,
                    },
                  ]}>
                  <View style={[styles.labelDot, { backgroundColor: hex }]} />
                  <AppText variant="labelSmall" tone="primary" numberOfLines={1}>
                    {label.name}
                  </AppText>
                </Pressable>
              );
            })}

            {!readOnly ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setLabelsSheetOpen(true)}
                testID={`${testID}-add-label`}
                style={[
                  styles.addLabelButton,
                  {
                    backgroundColor: colors.bgSurfaceElevated,
                    borderColor: colors.borderStrong,
                  },
                ]}>
                <AppText variant="labelSmall" tone="secondary">
                  {t('taskDetail.overview.addLabel')}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>

        {showAiRiskStrip ? (
          <Pressable
            accessibilityRole="button"
            onPress={handleOpenAiRisk}
            testID={`${testID}-ai-risk-strip`}
            style={[
              styles.aiRiskStrip,
              {
                backgroundColor: overdue ? colors.dangerBg : colors.warningBg,
                borderColor: overdue ? colors.dangerFg : colors.warningFg,
              },
            ]}>
            <View style={styles.aiRiskLeft}>
              <Icon
                name="AlertTriangle"
                size={16}
                color={overdue ? colors.dangerFg : colors.warningFg}
              />
              <AppText
                variant="cardTitle"
                color={overdue ? colors.dangerFg : colors.warningFg}
                numberOfLines={1}>
                {t('taskDetail.overview.aiRiskStrip')}
              </AppText>
            </View>
            <AppText
              variant="labelSmall"
              color={overdue ? colors.dangerFg : colors.warningFg}>
              {t('taskDetail.overview.aiRiskAction')}
            </AppText>
          </Pressable>
        ) : null}

        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <View style={styles.sectionHeader}>
            <AppText variant="eyebrow" tone="muted">
              {t('taskDetail.overview.descriptionHeading')}
            </AppText>

            <View
              style={[
                styles.modeSwitcher,
                {
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: descriptionMode === 'preview' }}
                onPress={() => setDescriptionMode('preview')}
                testID={`${testID}-desc-preview-toggle`}
                style={[
                  styles.modePill,
                  descriptionMode === 'preview'
                    ? { backgroundColor: colors.bgSurfaceInteractive }
                    : null,
                ]}>
                <AppText
                  variant="microCaption"
                  color={
                    descriptionMode === 'preview'
                      ? colors.brandPrimary
                      : colors.textSecondary
                  }>
                  {t('taskDetail.overview.previewMode')}
                </AppText>
              </Pressable>

              {!readOnly ? (
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: descriptionMode === 'edit' }}
                  onPress={() => setDescriptionMode('edit')}
                  testID={`${testID}-desc-edit-toggle`}
                  style={[
                    styles.modePill,
                    descriptionMode === 'edit'
                      ? { backgroundColor: colors.bgSurfaceInteractive }
                      : null,
                  ]}>
                  <AppText
                    variant="microCaption"
                    color={
                      descriptionMode === 'edit'
                        ? colors.brandPrimary
                        : colors.textSecondary
                    }>
                    {t('taskDetail.overview.editMode')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          </View>

          {descriptionMode === 'edit' && !readOnly ? (
            <TextInput
              value={draftDescription}
              onChangeText={(text) => {
                setSaveError(null);
                setSaveProblem(null);
                setDraftDescription(text);
              }}
              multiline
              textAlignVertical="top"
              placeholder={
                t('taskDetail.overview.descriptionPlaceholder')
              }
              placeholderTextColor={colors.textMuted}
              selectionColor={colors.brandPrimary}
              testID={`${testID}-description-input`}
              style={[
                styles.descriptionInput,
                {
                  color: colors.textPrimary,
                  backgroundColor: colors.bgCanvas,
                  borderColor: colors.borderSubtle,
                },
              ]}
            />
          ) : (
            <SafeMarkdownPreview
              content={draftDescription}
              emptyText={
                t('taskDetail.overview.emptyDescription')
              }
              testID={`${testID}-description-preview`}
            />
          )}
        </View>

        {customFieldsQuery.isLoading || serverCustomFields.length > 0 ? (
          <View
            style={[
              styles.card,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}
            testID={`${testID}-custom-fields`}>
            <AppText variant="eyebrow" tone="muted">
              {t('taskDetail.overview.customFieldsHeading')}
            </AppText>

            {customFieldsQuery.isLoading ? (
              <ActivityIndicator size="small" color={colors.brandPrimary} />
            ) : (
              serverCustomFields.map((field) => {
                const draftVal =
                  field.fieldId in customDrafts
                    ? customDrafts[field.fieldId]
                    : normalizeCustomFieldDraftValue(field.value);
                const fieldError = customFieldErrors[field.fieldId];
                const fieldLabel = field.required ? `${field.name} *` : field.name;

                if (field.fieldType === 'SELECT') {
                  const options = field.options ?? [];
                  return (
                    <View key={field.fieldId} style={styles.customFieldBlock}>
                      <AppText variant="labelSmall" tone="secondary">
                        {fieldLabel}
                      </AppText>
                      <View style={styles.chipsRow}>
                        {options.map((option) => {
                          const selected = draftVal === option;
                          return (
                            <Pressable
                              key={option}
                              accessibilityRole="button"
                              accessibilityState={{ selected, disabled: readOnly }}
                              disabled={readOnly}
                              onPress={() =>
                                handleCustomFieldChange(
                                  field.fieldId,
                                  selected && !field.required ? '' : option,
                                )
                              }
                              testID={`${testID}-cf-${field.fieldId}-opt-${option}`}
                              style={[
                                styles.selectChip,
                                {
                                  backgroundColor: selected
                                    ? colors.brandPrimarySubtle
                                    : colors.bgSurfaceElevated,
                                  borderColor: selected
                                    ? colors.brandPrimary
                                    : colors.borderSubtle,
                                },
                              ]}>
                              <AppText
                                variant="labelSmall"
                                color={selected ? colors.brandPrimary : colors.textPrimary}>
                                {option}
                              </AppText>
                            </Pressable>
                          );
                        })}
                      </View>
                      {fieldError ? (
                        <AppText variant="microCaption" tone="danger">
                          {fieldError}
                        </AppText>
                      ) : null}
                    </View>
                  );
                }

                const textLinks =
                  field.fieldType === 'TEXT' ? extractSafeHttpsLinks(draftVal) : [];

                return (
                  <View key={field.fieldId} style={styles.customFieldBlock}>
                    <InputField
                      label={fieldLabel}
                      value={draftVal}
                      disabled={readOnly}
                      errorText={fieldError}
                      helperText={
                        field.fieldType === 'TEXT'
                          ? `${draftVal.length}/${BOARD_LIMITS.MAX_CUSTOM_FIELD_TEXT_LENGTH}`
                          : field.fieldType === 'DATE'
                            ? 'YYYY-MM-DD'
                            : undefined
                      }
                      maxLength={
                        field.fieldType === 'TEXT'
                          ? BOARD_LIMITS.MAX_CUSTOM_FIELD_TEXT_LENGTH
                          : undefined
                      }
                      keyboardType={
                        field.fieldType === 'NUMBER' ? 'decimal-pad' : 'default'
                      }
                      placeholder={
                        field.fieldType === 'DATE'
                          ? '2026-12-31'
                          : field.fieldType === 'NUMBER'
                            ? '0'
                            : t('taskDetail.overview.customFieldPlaceholder')
                      }
                      onChangeText={(text) =>
                        handleCustomFieldChange(field.fieldId, text)
                      }
                      testID={`${testID}-cf-${field.fieldId}`}
                    />
                    {textLinks.length > 0 ? (
                      <View style={styles.chipsRow}>
                        {textLinks.map((url) => (
                          <Pressable
                            key={url}
                            accessibilityRole="link"
                            onPress={() => void openSafeExternalHttpsUrl(url)}
                            testID={`${testID}-cf-${field.fieldId}-link`}
                            style={[
                              styles.linkPreviewChip,
                              {
                                backgroundColor: colors.infoBg,
                                borderColor: colors.borderSubtle,
                              },
                            ]}>
                            <Icon name="ExternalLink" size={12} color={colors.brandCyan} />
                            <AppText
                              variant="monoCode"
                              color={colors.brandCyan}
                              numberOfLines={1}
                              style={styles.linkPreviewText}>
                              {url}
                            </AppText>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </View>
        ) : null}
      </ScrollView>

      {isDirty ? (
        <View
          testID={`${testID}-dirty-footer`}
          style={[
            styles.stickyFooter,
            shadows.sheet,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderTopColor: colors.borderStrong,
              paddingBottom: footerPaddingBottom,
            },
          ]}>
          <View style={styles.unsavedIndicator}>
            <View style={[styles.unsavedDot, { backgroundColor: colors.warningFg }]} />
            <AppText variant="labelSmall" tone="warning">
              {t('taskDetail.overview.unsavedChanges')}
            </AppText>
          </View>

          <View style={styles.footerButtons}>
            <Button
              variant="secondary"
              size="md"
              label={t('taskDetail.overview.discardChanges')}
              disabled={saving}
              onPress={discardDraft}
              testID={`${testID}-discard-button`}
            />
            <Button
              variant="primary"
              size="md"
              label={t('taskDetail.overview.saveChanges')}
              loading={saving}
              onPress={() => void handleSave()}
              testID={`${testID}-save-button`}
            />
          </View>
        </View>
      ) : null}

      {aiSummaryOpen ? (
        <AiTaskSummarySheet taskId={task.id} onClose={() => setAiSummaryOpen(false)} />
      ) : null}

      <AssigneePickerSheet
        visible={assigneeSheetOpen}
        onClose={() => setAssigneeSheetOpen(false)}
        workspaceId={workspaceId}
        selectedMembers={resolvedAssignees}
        currentUserId={currentUser?.id ?? null}
        currentUserName={currentUser?.fullName ?? null}
        currentUserAvatarUrl={currentUser?.avatarUrl ?? null}
        readOnly={readOnly}
        onChange={handleAssigneesChange}
        testID={`${testID}-assignee-sheet`}
      />

      <TaskLabelsPickerSheet
        visible={labelsSheetOpen}
        onClose={() => setLabelsSheetOpen(false)}
        taskId={task.id}
        boardId={boardId}
        selectedLabels={task.labels}
        readOnly={readOnly}
        onSaved={handleLabelsSaved}
        testID={`${testID}-labels-sheet`}
      />

      <ScheduleEstimationSheet
        visible={scheduleSheetOpen}
        onClose={() => setScheduleSheetOpen(false)}
        taskId={task.id}
        taskKey={task.taskKey}
        etag={etag}
        startDate={task.startDate}
        dueDate={task.dueDate}
        issueType={task.issueType}
        storyPoints={task.storyPoints}
        readOnly={readOnly}
        onSaved={handleScheduleSaved}
        onConflict={() => {
          setScheduleSheetOpen(false);
          onConflict?.(draftSnapshotText);
        }}
        testID={`${testID}-schedule-sheet`}
      />
    </KeyboardAvoidingContent>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  titleInput: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.35,
    paddingVertical: 4,
    paddingHorizontal: 0,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  priorityDrawer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  priorityOption: {
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    padding: 4,
  },
  metaSplitRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  metaTile: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: SPACING.xs,
  },
  labelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
  },
  labelDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
  },
  addLabelButton: {
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiRiskStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
  },
  aiRiskLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  modeSwitcher: {
    flexDirection: 'row',
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  modePill: {
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  descriptionInput: {
    minHeight: 120,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    fontFamily: FONT_FAMILIES.sansRegular,
    fontSize: 14,
    lineHeight: 21,
  },
  customFieldBlock: {
    gap: SPACING.xs,
  },
  selectChip: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: COMPONENT_RADIUS.chip,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkPreviewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  linkPreviewText: {
    flexShrink: 1,
  },
  stickyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  unsavedIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unsavedDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
  },
  footerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
