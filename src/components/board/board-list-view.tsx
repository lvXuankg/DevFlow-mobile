import * as Haptics from 'expo-haptics';
import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TaskListRow, type TaskListRowAssignee } from '@/components/molecules/task-list-row';
import { AppText, Badge, Button, Icon, type AvatarTone, type BadgeTone } from '@/components/ui';
import { formatShortDate, getCurrentLocale } from '@/i18n';
import { isTaskOverdue, sortBoardTasks } from '@/lib/board-filters';
import { useBoardStore } from '@/stores/board-store';
import { COMPONENT_RADIUS, RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  BOARD_LIMITS,
  type BoardBulkActionType,
  type BoardListSortKey,
  type ColumnResponse,
  type ColumnStatusCategory,
  type TaskListItem,
  type TaskPriority,
} from '@/types/board';
import type { GitCiTaskSummary } from '@/types/gitci';
import type { WorkspaceMemberSummary } from '@/types/task';

export interface BoardListViewProps {
  boardId: string;
  columns: readonly ColumnResponse[];
  tasks: readonly TaskListItem[];
  members: readonly WorkspaceMemberSummary[];
  gitSummariesByTaskId?: Record<string, GitCiTaskSummary>;
  readOnly?: boolean;
  offline?: boolean;
  onOpenTask: (taskId: string) => void;
  onOpenBulkAction: (action: BoardBulkActionType) => void;
  testID?: string;
}

const AVATAR_TONES: readonly AvatarTone[] = ['indigo', 'sky', 'violet', 'emerald'];

function getAvatarToneForId(id: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getStatusBadgeTone(status: ColumnStatusCategory): BadgeTone {
  switch (status) {
    case 'TODO':
      return 'neutral';
    case 'IN_PROGRESS':
      return 'info';
    case 'IN_REVIEW':
      return 'violet';
    case 'DONE':
      return 'success';
  }
}

function getPriorityBadgeTone(priority: TaskPriority): BadgeTone {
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

const SORT_OPTIONS: readonly { key: BoardListSortKey; labelVi: string; labelEn: string }[] = [
  { key: 'dueDate', labelVi: 'Hạn chót', labelEn: 'Due date' },
  { key: 'priority', labelVi: 'Ưu tiên', labelEn: 'Priority' },
  { key: 'column', labelVi: 'Cột', labelEn: 'Column' },
  { key: 'updatedAt', labelVi: 'Cập nhật', labelEn: 'Updated' },
];

const BULK_BAR_ACTIONS: readonly {
  action: BoardBulkActionType;
  labelVi: string;
  labelEn: string;
  variant: 'primary' | 'secondary' | 'danger';
}[] = [
  { action: 'MOVE', labelVi: 'Chuyển cột', labelEn: 'Move', variant: 'primary' },
  { action: 'PRIORITY', labelVi: 'Ưu tiên', labelEn: 'Priority', variant: 'secondary' },
  { action: 'ASSIGN', labelVi: 'Giao việc', labelEn: 'Assign', variant: 'secondary' },
  { action: 'ARCHIVE', labelVi: 'Lưu trữ', labelEn: 'Archive', variant: 'danger' },
];

function formatGitSummaryInline(
  summary: GitCiTaskSummary | undefined,
  locale: 'vi' | 'en',
): string | null {
  if (!summary) {
    return null;
  }
  const parts: string[] = [];
  if (summary.primaryPr) {
    const statusLabel =
      summary.primaryPr.status === 'MERGED'
        ? locale === 'en'
          ? 'Merged'
          : 'Đã gộp'
        : summary.primaryPr.status === 'CLOSED'
          ? locale === 'en'
            ? 'Closed'
            : 'Đã đóng'
          : locale === 'en'
            ? 'Open'
            : 'Đang mở';
    parts.push(`PR #${summary.primaryPr.prNumber} · ${statusLabel}`);
  }
  if (summary.ci) {
    const ciStatus = summary.ci.status.toUpperCase();
    if (ciStatus === 'FAILED' || ciStatus === 'TIMED_OUT') {
      parts.push(
        summary.ci.failedRunCount > 0
          ? locale === 'en'
            ? `${summary.ci.failedRunCount} CI fail`
            : `${summary.ci.failedRunCount} lỗi CI`
          : locale === 'en'
            ? 'CI failed'
            : 'CI lỗi',
      );
    } else if (ciStatus === 'SUCCESS') {
      parts.push(locale === 'en' ? 'CI passed' : 'CI đạt');
    } else if (ciStatus === 'RUNNING' || ciStatus === 'PENDING') {
      parts.push(locale === 'en' ? 'CI running' : 'CI đang chạy');
    }
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export function BoardListView({
  columns,
  tasks,
  members,
  gitSummariesByTaskId,
  readOnly = false,
  offline = false,
  onOpenTask,
  onOpenBulkAction,
  testID = 'board-list-view',
}: BoardListViewProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = getCurrentLocale();
  const insets = useSafeAreaInsets();

  const selectedTaskIds = useBoardStore((state) => state.selectedTaskIds);
  const listSortBy = useBoardStore((state) => state.listSortBy);
  const listSortDirection = useBoardStore((state) => state.listSortDirection);
  const setListSort = useBoardStore((state) => state.setListSort);
  const toggleTaskSelection = useBoardStore((state) => state.toggleTaskSelection);
  const selectTasksUpToCap = useBoardStore((state) => state.selectTasksUpToCap);
  const clearSelection = useBoardStore((state) => state.clearSelection);

  const [capWarningTriggered, setCapWarningTriggered] = useState(false);

  const selectionDisabled = readOnly || offline;
  const selectedSet = useMemo(() => new Set(selectedTaskIds), [selectedTaskIds]);
  const selectedCount = selectedTaskIds.length;

  const columnById = useMemo(() => {
    const map = new Map<string, ColumnResponse>();
    for (const column of columns) {
      map.set(column.id, column);
    }
    return map;
  }, [columns]);

  const columnPositionById = useMemo(() => {
    const record: Record<string, number> = {};
    for (const column of columns) {
      record[column.id] = column.position;
    }
    return record;
  }, [columns]);

  const memberById = useMemo(() => {
    const map = new Map<string, WorkspaceMemberSummary>();
    for (const member of members) {
      map.set(member.userId, member);
    }
    return map;
  }, [members]);

  const sortedTasks = useMemo(
    () =>
      sortBoardTasks(tasks, {
        sortBy: listSortBy,
        direction: listSortDirection,
        columnPositionById,
      }),
    [columnPositionById, listSortBy, listSortDirection, tasks],
  );

  const priorityLabel = useCallback(
    (priority: TaskPriority): string => {
      switch (priority) {
        case 'URGENT':
          return t('taskDetail.priority.urgent');
        case 'HIGH':
          return t('taskDetail.priority.high');
        case 'MEDIUM':
          return t('taskDetail.priority.medium');
        case 'LOW':
          return t('taskDetail.priority.low');
      }
    },
    [t],
  );

  const handleToggleSelect = useCallback(
    (taskId: string) => {
      if (selectionDisabled) {
        return;
      }
      if (process.env.EXPO_OS !== 'web') {
        void Haptics.selectionAsync().catch(() => {});
      }
      const result = toggleTaskSelection(taskId);
      if (result.capped) {
        setCapWarningTriggered(true);
      } else if (result.selectedIds.length < BOARD_LIMITS.MAX_BULK_TASKS) {
        setCapWarningTriggered(false);
      }
    },
    [selectionDisabled, toggleTaskSelection],
  );

  const handleSelectAll = useCallback(() => {
    if (selectionDisabled || sortedTasks.length === 0) {
      return;
    }
    const candidateIds = sortedTasks.map((task) => task.id);
    const result = selectTasksUpToCap(candidateIds);
    setCapWarningTriggered(
      result.capped || sortedTasks.length > BOARD_LIMITS.MAX_BULK_TASKS,
    );
  }, [selectTasksUpToCap, selectionDisabled, sortedTasks]);

  const handleClearSelection = useCallback(() => {
    clearSelection();
    setCapWarningTriggered(false);
  }, [clearSelection]);

  const showBulkBar = !selectionDisabled && selectedCount > 0;
  const showCapWarning =
    !selectionDisabled &&
    (capWarningTriggered || tasks.length > BOARD_LIMITS.MAX_BULK_TASKS);

  const targetSelectCount = Math.min(sortedTasks.length, BOARD_LIMITS.MAX_BULK_TASKS);
  const allCapSelected =
    sortedTasks.length > 0 &&
    selectedCount >= targetSelectCount &&
    sortedTasks.slice(0, targetSelectCount).every((task) => selectedSet.has(task.id));

  const renderTaskItem = useCallback(
    ({ item }: ListRenderItemInfo<TaskListItem>) => {
      const column = columnById.get(item.columnId);
      const statusLabel = column?.name ?? item.statusCategory;
      const member = item.assigneeId ? memberById.get(item.assigneeId) : undefined;
      const assignee: TaskListRowAssignee | undefined = member
        ? {
            name: member.fullName,
            uri: member.avatarUrl,
            tone: getAvatarToneForId(member.userId),
          }
        : undefined;

      const overdue = isTaskOverdue(item);
      const dueStr = item.dueDate ? formatShortDate(item.dueDate, locale) : '';
      const gitInline = formatGitSummaryInline(
        gitSummariesByTaskId?.[item.id],
        locale,
      );

      const subtitleParts: string[] = [];
      if (dueStr) {
        subtitleParts.push(
          overdue ? `${dueStr} · ${t('taskDetail.overdueTag')}` : t('taskDetail.dueDate', { date: dueStr }),
        );
      }
      if (item.blocked) {
        subtitleParts.push(t('taskDetail.blocked'));
      }
      if (gitInline) {
        subtitleParts.push(gitInline);
      }

      const isSelected = selectedSet.has(item.id);

      return (
        <TaskListRow
          taskKey={item.taskKey}
          title={item.title}
          statusLabel={statusLabel}
          statusTone={getStatusBadgeTone(item.statusCategory)}
          priorityLabel={priorityLabel(item.priority)}
          priorityTone={getPriorityBadgeTone(item.priority)}
          subtitle={subtitleParts.length > 0 ? subtitleParts.join(' · ') : undefined}
          isOverdue={overdue}
          assignee={assignee}
          selectable={!selectionDisabled}
          selected={isSelected}
          onToggleSelect={() => handleToggleSelect(item.id)}
          onPress={() => onOpenTask(item.id)}
          onLongPress={selectionDisabled ? undefined : () => handleToggleSelect(item.id)}
          showChevron
          testID={`${testID}-row-${item.id}`}
          style={
            isSelected
              ? {
                  backgroundColor: colors.brandPrimarySubtle,
                  borderColor: colors.brandPrimary,
                }
              : undefined
          }
        />
      );
    },
    [
      colors.brandPrimary,
      colors.brandPrimarySubtle,
      columnById,
      gitSummariesByTaskId,
      handleToggleSelect,
      locale,
      memberById,
      onOpenTask,
      priorityLabel,
      selectedSet,
      selectionDisabled,
      t,
      testID,
    ],
  );

  const listHeader = (
    <View style={styles.headerContainer}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.sortRow}>
        {SORT_OPTIONS.map((option) => {
          const isActive = listSortBy === option.key;
          const arrow = isActive ? (listSortDirection === 'asc' ? ' ↑' : ' ↓') : '';
          const label = `${locale === 'en' ? option.labelEn : option.labelVi}${arrow}`;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              onPress={() => setListSort(option.key)}
              testID={`${testID}-sort-${option.key}`}
              style={[
                styles.sortChip,
                {
                  backgroundColor: isActive
                    ? colors.brandPrimarySubtle
                    : colors.bgSurfaceElevated,
                  borderColor: isActive ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}>
              <AppText
                variant="labelSmall"
                color={isActive ? colors.brandPrimary : colors.textSecondary}
                numberOfLines={1}>
                {label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>

      {!selectionDisabled ? (
        <View style={styles.bulkHeaderRow}>
          <View style={styles.bulkCountGroup}>
            <AppText
              variant="bodySmall"
              tone={selectedCount > 0 ? 'brand' : 'secondary'}
              style={styles.tabularText}
              testID={`${testID}-selected-count`}>
              {t('board.bulk.selectedCount', { count: selectedCount })}
            </AppText>
            <Badge
              label={`${selectedCount}/${BOARD_LIMITS.MAX_BULK_TASKS}`}
              tone={selectedCount >= BOARD_LIMITS.MAX_BULK_TASKS ? 'warning' : 'neutral'}
              size="sm"
            />
          </View>

          <View style={styles.bulkHeaderActions}>
            {selectedCount > 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleClearSelection}
                testID={`${testID}-header-clear`}
                style={[
                  styles.headerActionChip,
                  {
                    backgroundColor: colors.bgSurfaceInteractive,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <AppText variant="labelSmall" tone="secondary">
                  {t('board.bulk.clearSelection')}
                </AppText>
              </Pressable>
            ) : null}

            <Pressable
              accessibilityRole="button"
              onPress={allCapSelected ? handleClearSelection : handleSelectAll}
              disabled={sortedTasks.length === 0}
              testID={`${testID}-select-all`}
              style={[
                styles.headerActionChip,
                {
                  backgroundColor: colors.brandVioletSubtle,
                  borderColor: colors.brandViolet,
                  opacity: sortedTasks.length === 0 ? 0.5 : 1,
                },
              ]}>
              <AppText variant="labelSmall" color={colors.brandViolet}>
                {allCapSelected
                  ? t('board.bulk.clearSelection')
                  : t('board.bulk.selectAll')}
              </AppText>
            </Pressable>
          </View>
        </View>
      ) : null}

      {showCapWarning ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-cap-warning`}
          style={[
            styles.capWarningBanner,
            {
              backgroundColor: colors.warningBg,
              borderColor: colors.warningFg,
            },
          ]}>
          <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
          <AppText variant="labelSmall" color={colors.warningFg} style={styles.capWarningText}>
            {t('board.bulk.capWarning')}
          </AppText>
        </View>
      ) : null}
    </View>
  );

  const bottomPadding = showBulkBar
    ? 132 + Math.max(insets.bottom, SPACING.md)
    : 28 + Math.max(insets.bottom, SPACING.md);

  return (
    <View testID={testID} style={styles.container}>
      <FlatList
        data={sortedTasks}
        keyExtractor={(item) => item.id}
        renderItem={renderTaskItem}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={
          <View
            testID={`${testID}-empty`}
            style={[
              styles.emptyCard,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="List" size={28} color={colors.textMuted} />
            <AppText variant="cardTitle" tone="primary">
              {t('common.empty')}
            </AppText>
          </View>
        }
        ItemSeparatorComponent={() => <View style={styles.rowSeparator} />}
        contentContainerStyle={[styles.listContent, { paddingBottom: bottomPadding }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      {showBulkBar ? (
        <View
          testID={`${testID}-bulk-bar`}
          style={[
            styles.bulkBar,
            shadows.floating,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor: colors.borderStrong,
              bottom: Math.max(insets.bottom, SPACING.sm),
            },
          ]}>
          <View style={styles.bulkBarTopRow}>
            <AppText
              variant="cardTitle"
              tone="primary"
              style={styles.tabularText}
              testID={`${testID}-bulk-bar-count`}>
              {t('board.bulk.selectedCount', { count: selectedCount })}
            </AppText>

            <Pressable
              accessibilityRole="button"
              onPress={handleClearSelection}
              hitSlop={8}
              testID={`${testID}-bulk-bar-clear`}>
              <AppText variant="labelSmall" tone="brand">
                {t('board.bulk.clearSelection')}
              </AppText>
            </Pressable>
          </View>

          <View style={styles.bulkButtonsRow}>
            {BULK_BAR_ACTIONS.map((item) => (
              <Button
                key={item.action}
                variant={item.variant}
                size="sm"
                label={locale === 'en' ? item.labelEn : item.labelVi}
                onPress={() => onOpenBulkAction(item.action)}
                testID={`${testID}-bulk-action-${item.action}`}
                style={styles.bulkActionButton}
              />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
  },
  headerContainer: {
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  sortChip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: COMPONENT_RADIUS.chip,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  bulkHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    minHeight: 36,
  },
  bulkCountGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  bulkHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerActionChip: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  capWarningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  capWarningText: {
    flex: 1,
  },
  rowSeparator: {
    height: SPACING.sm,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING['3xl'],
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  bulkBar: {
    position: 'absolute',
    left: SPACING.md,
    right: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 10,
    borderCurve: 'continuous',
  },
  bulkBarTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  bulkButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bulkActionButton: {
    flex: 1,
    minHeight: 36,
    paddingHorizontal: 6,
    alignSelf: 'stretch',
    borderRadius: RADIUS.md,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
});
