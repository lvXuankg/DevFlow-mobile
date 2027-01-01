import type { TFunction } from 'i18next';
import * as Haptics from 'expo-haptics';
import { memo, useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TaskListRow } from '@/components/molecules/task-list-row';
import { AppText, Badge, Button, Icon, type BadgeTone } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useStableCallback } from '@/hooks/use-stable-callback';
import { formatShortDate, getCurrentLocale, type TranslationKey } from '@/i18n';
import { buildAssigneeAvatars } from '@/lib/assignee-avatars';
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
  refreshing?: boolean;
  onRefresh?: () => void;
  onOpenTask: (taskId: string) => void;
  onOpenBulkAction: (action: BoardBulkActionType) => void;
  testID?: string;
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

const SORT_OPTIONS: readonly { key: BoardListSortKey; labelKey: TranslationKey }[] = [
  { key: 'dueDate', labelKey: 'board.quickCreate.dueLabel' },
  { key: 'priority', labelKey: 'board.bulk.sortPriority' },
  { key: 'column', labelKey: 'board.bulk.sortColumn' },
  { key: 'updatedAt', labelKey: 'board.bulk.sortUpdated' },
];

const BULK_BAR_ACTIONS: readonly {
  action: BoardBulkActionType;
  labelKey: TranslationKey;
  variant: 'primary' | 'secondary' | 'danger';
}[] = [
  { action: 'MOVE', labelKey: 'board.bulk.actionMove', variant: 'primary' },
  { action: 'PRIORITY', labelKey: 'board.bulk.actionPriority', variant: 'secondary' },
  { action: 'ASSIGN', labelKey: 'board.bulk.actionAssign', variant: 'secondary' },
  { action: 'ARCHIVE', labelKey: 'board.bulk.actionArchive', variant: 'danger' },
];

function formatGitSummaryInline(
  summary: GitCiTaskSummary | undefined,
  t: TFunction,
): string | null {
  if (!summary) {
    return null;
  }
  const parts: string[] = [];
  if (summary.primaryPr) {
    const statusLabel =
      summary.primaryPr.status === 'MERGED'
        ? t('gitci.prStatus.MERGED')
        : summary.primaryPr.status === 'CLOSED'
          ? t('gitci.prStatus.CLOSED')
          : t('gitci.prStatus.OPEN');
    parts.push(`PR #${summary.primaryPr.prNumber} · ${statusLabel}`);
  }
  if (summary.ci) {
    const ciStatus = summary.ci.status.toUpperCase();
    if (ciStatus === 'FAILED' || ciStatus === 'TIMED_OUT') {
      parts.push(
        summary.ci.failedRunCount > 0
          ? t('gitci.ciSummaryFailedRuns', { count: summary.ci.failedRunCount })
          : t('gitci.ciSummaryFailed'),
      );
    } else if (ciStatus === 'SUCCESS') {
      parts.push(t('gitci.ciSummaryPassed'));
    } else if (ciStatus === 'RUNNING' || ciStatus === 'PENDING') {
      parts.push(t('gitci.ciSummaryRunning'));
    }
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

const PRIORITY_LABEL_KEYS: Record<TaskPriority, TranslationKey> = {
  URGENT: 'taskDetail.priority.urgent',
  HIGH: 'taskDetail.priority.high',
  MEDIUM: 'taskDetail.priority.medium',
  LOW: 'taskDetail.priority.low',
};

interface BoardListRowProps {
  task: TaskListItem;
  columnName: string | undefined;
  memberById: ReadonlyMap<string, WorkspaceMemberSummary>;
  gitSummary: GitCiTaskSummary | undefined;
  selectable: boolean;
  selected: boolean;
  onToggleSelect: (taskId: string) => void;
  onOpenTask: (taskId: string) => void;
  testID: string;
}

/** Memoized so ticking one task does not render every row again. */
const BoardListRow = memo(function BoardListRow({
  task,
  columnName,
  memberById,
  gitSummary,
  selectable,
  selected,
  onToggleSelect,
  onOpenTask,
  testID,
}: BoardListRowProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  const assignees = buildAssigneeAvatars(task, (userId) => memberById.get(userId));
  const overdue = isTaskOverdue(task);
  const dueStr = task.dueDate ? formatShortDate(task.dueDate, getCurrentLocale()) : '';
  const gitInline = formatGitSummaryInline(gitSummary, t);

  const subtitleParts: string[] = [];
  if (dueStr) {
    subtitleParts.push(
      overdue
        ? `${dueStr} · ${t('taskDetail.overdueTag')}`
        : t('taskDetail.dueDate', { date: dueStr }),
    );
  }
  if (task.blocked) {
    subtitleParts.push(t('taskDetail.blocked'));
  }
  if (gitInline) {
    subtitleParts.push(gitInline);
  }

  const handleToggle = () => onToggleSelect(task.id);

  return (
    <TaskListRow
      taskKey={task.taskKey}
      title={task.title}
      statusLabel={columnName ?? task.statusCategory}
      statusTone={getStatusBadgeTone(task.statusCategory)}
      priorityLabel={t(PRIORITY_LABEL_KEYS[task.priority])}
      priorityTone={getPriorityBadgeTone(task.priority)}
      subtitle={subtitleParts.length > 0 ? subtitleParts.join(' · ') : undefined}
      isOverdue={overdue}
      assignees={assignees}
      selectable={selectable}
      selected={selected}
      onToggleSelect={handleToggle}
      onPress={() => onOpenTask(task.id)}
      onLongPress={selectable ? handleToggle : undefined}
      showChevron
      testID={testID}
      style={
        selected
          ? { backgroundColor: colors.brandPrimarySubtle, borderColor: colors.brandPrimary }
          : undefined
      }
    />
  );
});

function RowSeparator() {
  return <View style={styles.rowSeparator} />;
}

function getTaskId(task: TaskListItem): string {
  return task.id;
}

export function BoardListView({
  columns,
  tasks,
  members,
  gitSummariesByTaskId,
  readOnly = false,
  offline = false,
  refreshing = false,
  onRefresh,
  onOpenTask,
  onOpenBulkAction,
  testID = 'board-list-view',
}: BoardListViewProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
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

  const openTask = useStableCallback(onOpenTask);

  const renderTaskItem = useCallback(
    ({ item }: ListRenderItemInfo<TaskListItem>) => (
      <BoardListRow
        task={item}
        columnName={columnById.get(item.columnId)?.name}
        memberById={memberById}
        gitSummary={gitSummariesByTaskId?.[item.id]}
        selectable={!selectionDisabled}
        selected={selectedSet.has(item.id)}
        onToggleSelect={handleToggleSelect}
        onOpenTask={openTask}
        testID={`${testID}-row-${item.id}`}
      />
    ),
    [
      columnById,
      gitSummariesByTaskId,
      handleToggleSelect,
      memberById,
      openTask,
      selectedSet,
      selectionDisabled,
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
          const label = `${t(option.labelKey)}${arrow}`;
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
        keyExtractor={getTaskId}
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
        ItemSeparatorComponent={RowSeparator}
        contentContainerStyle={[styles.listContent, { paddingBottom: bottomPadding }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={9}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.brandPrimary}
              colors={[colors.brandPrimary]}
            />
          ) : undefined
        }
      />

      {showBulkBar ? (
        <Animated.View
          entering={FadeInDown.duration(200)}
          exiting={FadeOutDown.duration(160)}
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
                label={t(item.labelKey)}
                onPress={() => onOpenBulkAction(item.action)}
                testID={`${testID}-bulk-action-${item.action}`}
                style={styles.bulkActionButton}
              />
            ))}
          </View>
        </Animated.View>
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
    // Grow from the label's own width so "Chuyển cột" is not cut to match "Giao".
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minHeight: 36,
    paddingHorizontal: 6,
    alignSelf: 'stretch',
    borderRadius: RADIUS.md,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
});
