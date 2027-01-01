import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ApiErrorCard, hasMutationProblemCard } from '@/components/error/api-error-card';
import { BottomSheetShell } from '@/components/molecules';
import { AppText, Avatar, Button, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { addAssigneeId } from '@/lib/assignees';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  STORY_POINT_OPTIONS,
  TASK_ISSUE_TYPES,
  TASK_PRIORITIES,
  type TaskIssueType,
  type TaskPriority,
  type TaskTemplateResponse,
} from '@/types/board';
import type { QuickCreateTaskSheetProps } from '@/types/phase3-contracts';

type QuickDuePreset = 'none' | 'today' | 'tomorrow' | 'nextWeek';

function resolveDueDateIso(preset: QuickDuePreset): string | null {
  if (preset === 'none') {
    return null;
  }
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 18, 0, 0, 0);
  if (preset === 'tomorrow') {
    target.setDate(target.getDate() + 1);
  } else if (preset === 'nextWeek') {
    target.setDate(target.getDate() + 7);
  }
  return target.toISOString();
}

const PRIORITY_LABEL_KEYS: Record<
  TaskPriority,
  | 'taskDetail.priority.low'
  | 'taskDetail.priority.medium'
  | 'taskDetail.priority.high'
  | 'taskDetail.priority.urgent'
> = {
  LOW: 'taskDetail.priority.low',
  MEDIUM: 'taskDetail.priority.medium',
  HIGH: 'taskDetail.priority.high',
  URGENT: 'taskDetail.priority.urgent',
};

const ISSUE_TYPE_LABEL_KEYS: Record<
  TaskIssueType,
  | 'taskDetail.issueType.TASK'
  | 'taskDetail.issueType.BUG'
  | 'taskDetail.issueType.FEATURE'
  | 'taskDetail.issueType.CHORE'
> = {
  TASK: 'taskDetail.issueType.TASK',
  BUG: 'taskDetail.issueType.BUG',
  FEATURE: 'taskDetail.issueType.FEATURE',
  CHORE: 'taskDetail.issueType.CHORE',
};

export function QuickCaptureSheet(props: QuickCreateTaskSheetProps) {
  if (!props.visible) {
    return null;
  }
  return (
    <QuickCaptureSheetContent
      key={`${props.boardId}:${props.defaultColumnId ?? 'first'}`}
      {...props}
    />
  );
}

function QuickCaptureSheetContent({
  visible,
  onClose,
  boardId,
  columns,
  defaultColumnId,
  templates,
  members,
  onCreated,
  testID,
}: QuickCreateTaskSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [columnId, setColumnId] = useState<string | null>(defaultColumnId ?? columns[0]?.id ?? null);
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [issueType, setIssueType] = useState<TaskIssueType>('TASK');
  const [storyPoints, setStoryPoints] = useState<number | null>(null);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [duePreset, setDuePreset] = useState<QuickDuePreset>('none');
  const [submitting, setSubmitting] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  /** Timeout / 429 / 5xx: the card may or may not exist already, so say so (SCR-35). */
  const [submitProblem, setSubmitProblem] = useState<ApiError | null>(null);

  const selectedTemplate: TaskTemplateResponse | null = selectedTemplateId
    ? templates.find((tpl) => tpl.id === selectedTemplateId) ?? null
    : null;

  const handleToggleTemplate = (tpl: TaskTemplateResponse) => {
    if (selectedTemplateId === tpl.id) {
      setSelectedTemplateId(null);
      return;
    }
    setSelectedTemplateId(tpl.id);
    setPriority(tpl.defaultPriority);
    setIssueType(tpl.defaultIssueType);
    setStoryPoints(tpl.defaultStoryPoints);
    setAssigneeIds((prev) => prev.slice(0, 1));
    if (!description.trim() && tpl.descriptionTemplate) {
      setDescription(tpl.descriptionTemplate);
    }
    setTitleError(null);
    setSubmitError(null);
  };

  const handleToggleAssignee = (userId: string) => {
    setAssigneeIds((prev) => {
      if (prev.includes(userId)) {
        return prev.filter((id) => id !== userId);
      }
      return selectedTemplate ? [userId] : (addAssigneeId(prev, userId) ?? prev);
    });
  };

  const handleSubmit = async () => {
    const targetColumnId = columnId ?? columns[0]?.id ?? null;
    if (!targetColumnId) {
      setSubmitError(t('board.states.noColumnsBadge'));
      return;
    }

    const trimmedTitle = title.trim();
    const resolvedTitle =
      trimmedTitle.length > 0 ? trimmedTitle : (selectedTemplate?.name ?? '');

    if (resolvedTitle.length === 0) {
      setTitleError(t('board.quickCreate.titlePlaceholder'));
      return;
    }
    if (resolvedTitle.length > 255) {
      setTitleError(t('auth.register.validationNameTooLong'));
      return;
    }

    setSubmitting(true);
    setTitleError(null);
    setSubmitError(null);
    setSubmitProblem(null);

    try {
      const dueDate = resolveDueDateIso(duePreset);
      const trimmedDescription = description.trim();

      const created = selectedTemplate
        ? await taskApi.createTaskFromTemplate(targetColumnId, {
            templateId: selectedTemplate.id,
            title: resolvedTitle,
            ...(trimmedDescription.length > 0 ? { description: trimmedDescription } : {}),
            priority,
            issueType,
            ...(storyPoints !== null ? { storyPoints } : {}),
            // The template endpoint only accepts one assignee; the picker enforces it.
            ...(assigneeIds.length > 0 ? { assigneeId: assigneeIds[0] } : {}),
            ...(dueDate ? { dueDate } : {}),
          })
        : await taskApi.createTask(targetColumnId, {
            title: resolvedTitle,
            ...(trimmedDescription.length > 0 ? { description: trimmedDescription } : {}),
            priority,
            issueType,
            ...(storyPoints !== null ? { storyPoints } : {}),
            ...(assigneeIds.length > 0 ? { assigneeIds } : {}),
            ...(dueDate ? { dueDate } : {}),
          });

      void queryClient.invalidateQueries({
        queryKey: queryKeys.boards.columnTasksRoot(boardId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.boards.scheduleRoot(boardId),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.boards.progressRoot(boardId),
      });

      onCreated?.(created.id);
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.problem?.errors?.title) {
        setTitleError(error.problem.errors.title);
      } else if (error instanceof ApiError && hasMutationProblemCard(error)) {
        setSubmitProblem(error);
      } else {
        setSubmitError(getErrorMessage(error) ?? t('errors.unknown'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const prefix = testID ?? 'quick-capture-sheet';

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={t('board.quickCreate.title')}
      closeAccessibilityLabel={t('common.close')}
      testID={prefix}
      footer={
        <Button
          label={t('board.quickCreate.submit')}
          variant="primary"
          size="lg"
          leftIcon="Plus"
          fullWidth
          loading={submitting}
          disabled={submitting || columns.length === 0}
          onPress={() => {
            void handleSubmit();
          }}
          testID={`${prefix}-submit`}
        />
      }>
      {submitProblem ? (
        <ApiErrorCard
          error={submitProblem}
          context="mutation"
          testID={`${prefix}-problem`}
        />
      ) : null}

      {submitError ? (
        <View
          accessibilityRole="alert"
          style={[
            styles.errorBanner,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <AppText selectable variant="bodySmall" tone="danger">
            {submitError}
          </AppText>
        </View>
      ) : null}

      {templates.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="eyebrow" tone="muted">
            {t('board.quickCreate.templatesHeading')}
          </AppText>
          <View style={styles.chipWrap}>
            {templates.map((tpl) => {
              const selected = selectedTemplateId === tpl.id;
              return (
                <Pressable
                  key={tpl.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => handleToggleTemplate(tpl)}
                  testID={`${prefix}-template-${tpl.id}`}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? colors.brandPrimarySubtle
                        : colors.bgSurface,
                      borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                    },
                  ]}>
                  <AppText
                    variant="labelSmall"
                    color={selected ? colors.brandPrimary : colors.textSecondary}
                    numberOfLines={1}>
                    {tpl.name}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <InputField
        label={t('board.quickCreate.titleLabel')}
        value={title}
        onChangeText={(value) => {
          setTitle(value);
          if (titleError) {
            setTitleError(null);
          }
        }}
        placeholder={selectedTemplate ? selectedTemplate.name : t('board.quickCreate.titlePlaceholder')}
        errorText={titleError ?? undefined}
        maxLength={255}
        surfaceVariant="surface"
        testID={`${prefix}-title`}
      />

      <InputField
        label={t('board.quickCreate.descriptionLabel')}
        value={description}
        onChangeText={setDescription}
        placeholder={t('board.quickCreate.descriptionPlaceholder')}
        multiline
        numberOfLines={3}
        surfaceVariant="surface"
        inputStyle={styles.multilineInput}
        testID={`${prefix}-description`}
      />

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.quickCreate.columnLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          {columns.map((col) => {
            const selected = columnId === col.id;
            return (
              <Pressable
                key={col.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setColumnId(col.id)}
                testID={`${prefix}-column-${col.id}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={selected ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {col.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.quickCreate.priorityLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          {TASK_PRIORITIES.map((item) => {
            const selected = priority === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setPriority(item)}
                testID={`${prefix}-priority-${item}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={selected ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {t(PRIORITY_LABEL_KEYS[item])}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.quickCreate.issueTypeLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          {TASK_ISSUE_TYPES.map((item) => {
            const selected = issueType === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setIssueType(item)}
                testID={`${prefix}-issue-type-${item}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={selected ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {t(ISSUE_TYPE_LABEL_KEYS[item])}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('taskDetail.storyPoints', { count: storyPoints ?? 0 })}
        </AppText>
        <View style={styles.chipWrap}>
          {STORY_POINT_OPTIONS.map((points) => {
            const selected = storyPoints === points;
            return (
              <Pressable
                key={points}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setStoryPoints((prev) => (prev === points ? null : points))}
                testID={`${prefix}-points-${points}`}
                style={[
                  styles.pointChip,
                  {
                    backgroundColor: selected
                      ? colors.brandVioletSubtle
                      : colors.bgSurface,
                    borderColor: selected ? colors.brandViolet : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={selected ? colors.brandViolet : colors.textSecondary}
                  style={styles.tabular}>
                  {String(points)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.quickCreate.dueLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          {(
            [
              { key: 'none', label: '—' },
              { key: 'today', label: t('board.filters.dueToday') },
              { key: 'tomorrow', label: t('taskDetail.schedulePicker.tomorrow', { defaultValue: 'Ngày mai' }) },
              { key: 'nextWeek', label: t('taskDetail.schedulePicker.nextWeek', { defaultValue: 'Tuần sau' }) },
            ] as const
          ).map((option) => {
            const selected = duePreset === option.key;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setDuePreset(option.key)}
                testID={`${prefix}-due-${option.key}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={selected ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {option.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {members.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="eyebrow" tone="muted">
            {t('board.quickCreate.assigneeLabel')}
          </AppText>
          {selectedTemplate ? (
            <AppText variant="microCaption" tone="muted">
              {t('board.quickCreate.templateSingleAssignee')}
            </AppText>
          ) : null}
          <View style={styles.chipWrap}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: assigneeIds.length === 0 }}
              onPress={() => setAssigneeIds([])}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    assigneeIds.length === 0 ? colors.brandPrimarySubtle : colors.bgSurface,
                  borderColor:
                    assigneeIds.length === 0 ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}>
              <AppText
                variant="labelSmall"
                color={assigneeIds.length === 0 ? colors.brandPrimary : colors.textSecondary}>
                {t('board.filters.unassigned')}
              </AppText>
            </Pressable>
            {members.map((member) => {
              const selected = assigneeIds.includes(member.userId);
              return (
                <Pressable
                  key={member.userId}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => handleToggleAssignee(member.userId)}
                  testID={`${prefix}-assignee-${member.userId}`}
                  style={[
                    styles.memberChip,
                    {
                      backgroundColor: selected
                        ? colors.brandPrimarySubtle
                        : colors.bgSurface,
                      borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                    },
                  ]}>
                  <Avatar name={member.fullName} uri={member.avatarUrl} size="xs" />
                  <AppText
                    variant="labelSmall"
                    color={selected ? colors.brandPrimary : colors.textSecondary}
                    numberOfLines={1}>
                    {member.fullName}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  pointChip: {
    minWidth: 40,
    minHeight: 34,
    paddingHorizontal: SPACING.sm,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  memberChip: {
    minHeight: 34,
    paddingLeft: 6,
    paddingRight: SPACING.md,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderCurve: 'continuous',
  },
  multilineInput: {
    minHeight: 76,
    textAlignVertical: 'top',
  },
  errorBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    borderCurve: 'continuous',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
