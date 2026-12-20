import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BottomSheetShell } from '@/components/molecules/bottom-sheet-shell';
import { AppText, Avatar, Badge, Button, Icon, InputField, type AvatarTone } from '@/components/ui';
import { getCurrentLocale } from '@/i18n';
import { ApiError } from '@/lib/problem-detail';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  TASK_PRIORITIES,
  type BoardBulkActionResponse,
  type BoardBulkActionType,
  type ColumnStatusCategory,
  type TaskPriority,
} from '@/types/board';
import type { BulkActionSheetProps } from '@/types/phase3-contracts';

const AVATAR_TONES: readonly AvatarTone[] = ['indigo', 'sky', 'violet', 'emerald'];

function getAvatarToneForId(id: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getStatusColor(
  status: ColumnStatusCategory,
  colors: ReturnType<typeof useDevFlowTheme>['colors'],
): string {
  switch (status) {
    case 'TODO':
      return colors.statusTodo;
    case 'IN_PROGRESS':
      return colors.statusInProgress;
    case 'IN_REVIEW':
      return colors.statusInReview;
    case 'DONE':
      return colors.statusDone;
  }
}

function getActionSubtitle(action: BoardBulkActionType | null, locale: 'vi' | 'en'): string {
  switch (action) {
    case 'MOVE':
      return locale === 'en' ? 'Move cards to another column' : 'Chọn cột đích cho các thẻ đã chọn';
    case 'ASSIGN':
      return locale === 'en' ? 'Assign or unassign owner' : 'Chọn người phụ trách hoặc bỏ giao';
    case 'PRIORITY':
      return locale === 'en' ? 'Change task priority' : 'Chọn mức ưu tiên mới';
    case 'ARCHIVE':
      return locale === 'en' ? 'Archive or restore selected cards' : 'Lưu trữ hoặc khôi phục các thẻ đã chọn';
    default:
      return '';
  }
}

export function BulkActionSheet(props: BulkActionSheetProps) {
  if (!props.visible) {
    return null;
  }
  return <BulkActionSheetContent key={props.action ?? 'none'} {...props} />;
}

function BulkActionSheetContent({
  visible,
  onClose,
  action,
  selectedTaskIds,
  columns,
  members,
  lastResult,
  onSubmit,
  onKeepFailedSelection,
  testID = 'bulk-action-sheet',
}: BulkActionSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = getCurrentLocale();

  const [destinationColumnId, setDestinationColumnId] = useState<string | null>(
    columns[0]?.id ?? null,
  );
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [memberQuery, setMemberQuery] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [archived, setArchived] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [localResult, setLocalResult] = useState<BoardBulkActionResponse | null>(null);

  const effectiveDestinationColumnId = destinationColumnId ?? columns[0]?.id ?? null;

  const activeResult = localResult ?? lastResult ?? null;
  const failedItems = useMemo(
    () => (activeResult ? activeResult.results.filter((item) => item.status === 'FAILED') : []),
    [activeResult],
  );
  const failedTaskIds = useMemo(
    () => failedItems.map((item) => item.taskId),
    [failedItems],
  );

  const filteredMembers = useMemo(() => {
    const trimmed = memberQuery.trim().toLowerCase();
    if (!trimmed) {
      return members;
    }
    return members.filter((member) => member.fullName.toLowerCase().includes(trimmed));
  }, [memberQuery, members]);

  const canSubmit = (() => {
    if (!action || selectedTaskIds.length === 0 || submitting) {
      return false;
    }
    if (action === 'MOVE') {
      return Boolean(effectiveDestinationColumnId);
    }
    return true;
  })();

  const priorityLabel = (value: TaskPriority): string => {
    switch (value) {
      case 'URGENT':
        return t('taskDetail.priority.urgent');
      case 'HIGH':
        return t('taskDetail.priority.high');
      case 'MEDIUM':
        return t('taskDetail.priority.medium');
      case 'LOW':
        return t('taskDetail.priority.low');
    }
  };

  const priorityTone = (value: TaskPriority) => {
    switch (value) {
      case 'URGENT':
        return 'danger' as const;
      case 'HIGH':
        return 'warning' as const;
      case 'MEDIUM':
        return 'info' as const;
      case 'LOW':
        return 'neutral' as const;
    }
  };

  const handleConfirm = async () => {
    if (!action || !canSubmit) {
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    setLocalResult(null);

    try {
      let response: BoardBulkActionResponse | void;
      switch (action) {
        case 'MOVE':
          response = await onSubmit({
            action: 'MOVE',
            destinationColumnId: effectiveDestinationColumnId,
          });
          break;
        case 'ASSIGN':
          response = await onSubmit({ action: 'ASSIGN', assigneeId });
          break;
        case 'PRIORITY':
          response = await onSubmit({ action: 'PRIORITY', priority });
          break;
        case 'ARCHIVE':
          response = await onSubmit({ action: 'ARCHIVE', archived });
          break;
      }

      if (response) {
        setLocalResult(response);
        if (response.failedCount === 0) {
          onClose();
        }
      }
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message);
      } else if (error instanceof Error) {
        setSubmitError(error.message);
      } else {
        setSubmitError(t('errors.unknown'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleKeepFailed = () => {
    if (failedTaskIds.length > 0) {
      onKeepFailedSelection?.(failedTaskIds);
    }
    onClose();
  };

  const hasPartialFailure = Boolean(activeResult && activeResult.failedCount > 0);

  const footer = hasPartialFailure ? (
    <View style={styles.footerRow}>
      <Button
        variant="secondary"
        label={t('common.close')}
        onPress={onClose}
        testID={`${testID}-close-btn`}
        style={styles.footerButton}
      />
      {onKeepFailedSelection ? (
        <Button
          variant="primary"
          label={t('board.bulk.keepFailedSelection')}
          onPress={handleKeepFailed}
          testID={`${testID}-keep-failed-btn`}
          style={styles.footerButton}
        />
      ) : null}
    </View>
  ) : (
    <View style={styles.footerRow}>
      <Button
        variant="secondary"
        label={t('common.close')}
        onPress={onClose}
        disabled={submitting}
        testID={`${testID}-cancel-btn`}
        style={styles.footerButton}
      />
      <Button
        variant={action === 'ARCHIVE' && archived ? 'danger' : 'primary'}
        label={
          action === 'ARCHIVE'
            ? archived
              ? locale === 'en'
                ? 'Archive cards'
                : 'Lưu trữ thẻ'
              : locale === 'en'
                ? 'Restore cards'
                : 'Khôi phục thẻ'
            : t('common.confirm')
        }
        loading={submitting}
        disabled={!canSubmit}
        onPress={() => {
          void handleConfirm();
        }}
        testID={`${testID}-submit-btn`}
        style={styles.footerButton}
      />
    </View>
  );

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={t('board.bulk.modalTitle', { count: selectedTaskIds.length })}
      subtitle={getActionSubtitle(action, locale)}
      footer={footer}
      dismissOnBackdropPress={!submitting}
      testID={testID}>
      {activeResult ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-result-banner`}
          style={[
            styles.resultBanner,
            {
              backgroundColor:
                activeResult.failedCount > 0 ? colors.warningBg : colors.successBg,
              borderColor:
                activeResult.failedCount > 0 ? colors.warningFg : colors.successFg,
            },
          ]}>
          <View style={styles.resultHeader}>
            <Icon
              name={activeResult.failedCount > 0 ? 'AlertTriangle' : 'CheckCircle'}
              size={18}
              color={activeResult.failedCount > 0 ? colors.warningFg : colors.successFg}
            />
            <AppText
              variant="cardTitle"
              color={activeResult.failedCount > 0 ? colors.warningFg : colors.successFg}
              style={styles.tabularText}
              testID={`${testID}-result-summary`}>
              {t('board.bulk.partialSummary', {
                succeeded: activeResult.succeededCount,
                total: activeResult.totalCount,
              })}
            </AppText>
          </View>

          {failedItems.map((item) => (
            <View
              key={item.taskId}
              testID={`${testID}-failed-item-${item.taskId}`}
              style={[
                styles.failedItemRow,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <View style={styles.failedItemHeader}>
                <AppText variant="monoKey" tone="danger" numberOfLines={1}>
                  {item.taskId}
                </AppText>
                {item.errorCode ? (
                  <Badge label={item.errorCode} tone="danger" size="sm" />
                ) : null}
              </View>
              <AppText variant="bodySmall" tone="secondary">
                {item.message ?? t('errors.unknown')}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {submitError ? (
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
          <AppText variant="bodySmall" color={colors.dangerFg} style={styles.flexText}>
            {submitError}
          </AppText>
        </View>
      ) : null}

      {action === 'MOVE' ? (
        <View style={styles.optionsList} testID={`${testID}-move-picker`}>
          {columns.map((column) => {
            const isSelected = effectiveDestinationColumnId === column.id;
            return (
              <Pressable
                key={column.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected, checked: isSelected }}
                onPress={() => setDestinationColumnId(column.id)}
                testID={`${testID}-column-${column.id}`}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <View style={styles.optionLeft}>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: getStatusColor(column.statusCategory, colors) },
                    ]}
                  />
                  <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                    {column.name}
                  </AppText>
                </View>
                {isSelected ? (
                  <Icon name="Check" size={18} color={colors.brandPrimary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {action === 'ASSIGN' ? (
        <View style={styles.optionsList} testID={`${testID}-assign-picker`}>
          {members.length > 6 ? (
            <InputField
              value={memberQuery}
              onChangeText={setMemberQuery}
              placeholder={t('taskDetail.assigneePicker.searchPlaceholder')}
              leftIcon="Search"
              testID={`${testID}-member-search`}
            />
          ) : null}

          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: assigneeId === null, checked: assigneeId === null }}
            onPress={() => setAssigneeId(null)}
            testID={`${testID}-assignee-unassigned`}
            style={[
              styles.optionRow,
              {
                backgroundColor:
                  assigneeId === null ? colors.brandPrimarySubtle : colors.bgSurface,
                borderColor:
                  assigneeId === null ? colors.brandPrimary : colors.borderSubtle,
              },
            ]}>
            <View style={styles.optionLeft}>
              <View
                style={[
                  styles.unassignIconBox,
                  { backgroundColor: colors.bgSurfaceInteractive },
                ]}>
                <Icon name="Users" size={16} color={colors.textMuted} />
              </View>
              <AppText variant="cardTitle" tone="primary">
                {t('taskDetail.assigneePicker.unassign')}
              </AppText>
            </View>
            {assigneeId === null ? (
              <Icon name="Check" size={18} color={colors.brandPrimary} />
            ) : null}
          </Pressable>

          {filteredMembers.map((member) => {
            const isSelected = assigneeId === member.userId;
            return (
              <Pressable
                key={member.userId}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected, checked: isSelected }}
                onPress={() => setAssigneeId(member.userId)}
                testID={`${testID}-assignee-${member.userId}`}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <View style={styles.optionLeft}>
                  <Avatar
                    name={member.fullName}
                    uri={member.avatarUrl}
                    size="md"
                    tone={getAvatarToneForId(member.userId)}
                  />
                  <View style={styles.memberMeta}>
                    <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                      {member.fullName}
                    </AppText>
                    <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                      {member.role}
                    </AppText>
                  </View>
                </View>
                {isSelected ? (
                  <Icon name="Check" size={18} color={colors.brandPrimary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {action === 'PRIORITY' ? (
        <View style={styles.optionsList} testID={`${testID}-priority-picker`}>
          {TASK_PRIORITIES.map((option) => {
            const isSelected = priority === option;
            return (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected, checked: isSelected }}
                onPress={() => setPriority(option)}
                testID={`${testID}-priority-${option}`}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <Badge
                  label={priorityLabel(option)}
                  tone={priorityTone(option)}
                  size="md"
                  dot
                />
                {isSelected ? (
                  <Icon name="Check" size={18} color={colors.brandPrimary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {action === 'ARCHIVE' ? (
        <View style={styles.optionsList} testID={`${testID}-archive-picker`}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: archived, checked: archived }}
            onPress={() => setArchived(true)}
            testID={`${testID}-archive-true`}
            style={[
              styles.optionRow,
              {
                backgroundColor: archived ? colors.dangerBg : colors.bgSurface,
                borderColor: archived ? colors.dangerFg : colors.borderSubtle,
              },
            ]}>
            <View style={styles.optionLeft}>
              <Icon
                name="Archive"
                size={18}
                color={archived ? colors.dangerFg : colors.textMuted}
              />
              <View style={styles.memberMeta}>
                <AppText variant="cardTitle" color={archived ? colors.dangerFg : colors.textPrimary}>
                  {locale === 'en' ? 'Archive selected cards' : 'Lưu trữ các thẻ đã chọn'}
                </AppText>
                <AppText variant="microCaption" tone="muted">
                  {locale === 'en'
                    ? 'Cards move to Archived drawer and can be restored.'
                    : 'Thẻ sẽ chuyển vào mục Thẻ đã lưu trữ và có thể khôi phục.'}
                </AppText>
              </View>
            </View>
            {archived ? <Icon name="Check" size={18} color={colors.dangerFg} /> : null}
          </Pressable>

          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ selected: !archived, checked: !archived }}
            onPress={() => setArchived(false)}
            testID={`${testID}-archive-false`}
            style={[
              styles.optionRow,
              {
                backgroundColor: !archived ? colors.brandPrimarySubtle : colors.bgSurface,
                borderColor: !archived ? colors.brandPrimary : colors.borderSubtle,
              },
            ]}>
            <View style={styles.optionLeft}>
              <Icon
                name="RotateCcw"
                size={18}
                color={!archived ? colors.brandPrimary : colors.textMuted}
              />
              <View style={styles.memberMeta}>
                <AppText variant="cardTitle" tone="primary">
                  {locale === 'en' ? 'Restore selected cards' : 'Khôi phục các thẻ đã chọn'}
                </AppText>
                <AppText variant="microCaption" tone="muted">
                  {locale === 'en'
                    ? 'Return archived cards back to their active columns.'
                    : 'Đưa các thẻ đã lưu trữ quay lại cột hoạt động.'}
                </AppText>
              </View>
            </View>
            {!archived ? (
              <Icon name="Check" size={18} color={colors.brandPrimary} />
            ) : null}
          </Pressable>
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  optionsList: {
    gap: SPACING.sm,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
    borderCurve: 'continuous',
  },
  optionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: RADIUS.full,
  },
  unassignIconBox: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  resultBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    borderCurve: 'continuous',
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  failedItemRow: {
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    padding: 10,
    gap: 4,
    borderCurve: 'continuous',
  },
  failedItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  flexText: {
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  footerButton: {
    flex: 1,
    alignSelf: 'stretch',
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
});
