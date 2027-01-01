import * as Haptics from 'expo-haptics';
import { memo, useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  TaskCard,
  type TaskCardCiStatus,
  type TaskCardLabel,
  type TaskCardPullRequest,
  type TaskCardUrgency,
} from '@/components/molecules';
import {
  AppText,
  Badge,
  Button,
  Icon,
  type BadgeTone,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useStableCallback } from '@/hooks/use-stable-callback';
import { useShellCopy, type ShellCopy } from '@/i18n/shell-copy';
import { buildAssigneeAvatars } from '@/lib/assignee-avatars';
import { isTaskOverdue } from '@/lib/board-filters';
import {
  COMPONENT_RADIUS,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';
import type {
  ColumnResponse,
  ColumnStatusCategory,
  TaskListItem,
  TaskPriority,
} from '@/types/board';
import type { GitCiTaskSummary } from '@/types/gitci';
import type { WorkspaceMemberSummary } from '@/types/task';

export const KANBAN_COLUMN_GAP = 12;
export const KANBAN_COLUMN_WIDTH_RATIO = 0.88;

const PILL_HIT_SLOP = { top: 6, bottom: 6 };
const NO_TASKS: readonly TaskListItem[] = [];

export interface KanbanBoardViewProps {
  boardId: string;
  columns: readonly ColumnResponse[];
  tasksByColumnId: Readonly<Record<string, readonly TaskListItem[]>>;
  /** Total server-side task count per column (used for WIP warning & pagination). */
  totalCountByColumnId: Readonly<Record<string, number>>;
  /** Unfiltered count of tasks currently fetched from server pages per column. */
  loadedCountByColumnId?: Readonly<Record<string, number>>;
  hasMoreByColumnId: Readonly<Record<string, boolean>>;
  loadingMoreByColumnId: Readonly<Record<string, boolean>>;
  membersById: Readonly<Record<string, WorkspaceMemberSummary>>;
  gitSummariesByTaskId: Readonly<Record<string, GitCiTaskSummary>>;
  currentUserId: string | null;
  activeColumnIndex: number;
  readOnly?: boolean;
  offline?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  onActiveColumnIndexChange: (index: number) => void;
  onLoadMore: (columnId: string) => void;
  onOpenTask: (taskId: string) => void;
  onLongPressTask: (task: TaskListItem) => void;
  onOpenColumnSettings: (column: ColumnResponse, index: number) => void;
  onAddColumn: () => void;
  onQuickAddTask: (columnId: string) => void;
  testID?: string;
}

function getStatusColorKey(category: ColumnStatusCategory) {
  switch (category) {
    case 'TODO':
      return 'statusTodo' as const;
    case 'IN_PROGRESS':
      return 'statusInProgress' as const;
    case 'IN_REVIEW':
      return 'statusInReview' as const;
    case 'DONE':
      return 'statusDone' as const;
  }
}

function mapUrgency(priority: TaskPriority): {
  urgency: TaskCardUrgency;
  tone: BadgeTone;
} {
  switch (priority) {
    case 'URGENT':
      return { urgency: 'urgent', tone: 'danger' };
    case 'HIGH':
      return { urgency: 'high', tone: 'warning' };
    case 'MEDIUM':
      return { urgency: 'normal', tone: 'info' };
    case 'LOW':
      return { urgency: 'normal', tone: 'neutral' };
  }
}

function mapLabelTone(color: string): BadgeTone {
  const upper = color.toUpperCase();
  if (upper.includes('FB7185') || upper.includes('F43F5E') || upper.includes('EF4444')) {
    return 'danger';
  }
  if (upper.includes('34D399') || upper.includes('10B981') || upper.includes('88D7B3')) {
    return 'success';
  }
  if (upper.includes('FBBF24') || upper.includes('F59E0B') || upper.includes('FFB477')) {
    return 'warning';
  }
  if (upper.includes('38BDF8') || upper.includes('0EA5E9') || upper.includes('9FC8EA')) {
    return 'info';
  }
  if (upper.includes('6366F1') || upper.includes('8B5CF6') || upper.includes('B5C9E3')) {
    return 'violet';
  }
  return 'neutral';
}

function formatDueDayMonth(isoDate: string | null): string | null {
  if (!isoDate) {
    return null;
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

function mapGitBadges(
  summary: GitCiTaskSummary | undefined,
  copy: ShellCopy,
): {
  pullRequest?: TaskCardPullRequest;
  ciStatus?: TaskCardCiStatus;
} {
  if (!summary) {
    return {};
  }

  let pullRequest: TaskCardPullRequest | undefined;
  if (summary.primaryPr) {
    const status = summary.primaryPr.status.toUpperCase();
    pullRequest = {
      label: `PR #${summary.primaryPr.prNumber}`,
      icon: status === 'MERGED' ? 'GitMerge' : 'GitPullRequest',
      tone: status === 'MERGED' ? 'violet' : status === 'OPEN' ? 'info' : 'neutral',
    };
  }

  let ciStatus: TaskCardCiStatus | undefined;
  if (summary.ci) {
    const status = summary.ci.status.toUpperCase();
    if (status === 'FAILED' || status === 'TIMED_OUT' || status === 'ACTION_REQUIRED') {
      const count = summary.ci.failedRunCount > 0 ? summary.ci.failedRunCount : 1;
      ciStatus = {
        label: count > 1 ? copy.ci.failedCount(count) : copy.ci.failed,
        state: 'danger',
      };
    } else if (status === 'SUCCESS') {
      ciStatus = {
        label: copy.ci.passed,
        state: 'success',
      };
    } else if (status === 'RUNNING' || status === 'PENDING') {
      ciStatus = {
        label: copy.ci.running,
        state: 'warning',
      };
    }
  }

  return { pullRequest, ciStatus };
}

interface KanbanTaskCardProps {
  task: TaskListItem;
  membersById: Readonly<Record<string, WorkspaceMemberSummary>>;
  gitSummary: GitCiTaskSummary | undefined;
  currentUserId: string | null;
  onOpenTask: (taskId: string) => void;
  onLongPressTask: (task: TaskListItem) => void;
  testID: string;
}

/** Memoized so paging, refreshing or changing column only renders the cards that changed. */
const KanbanTaskCard = memo(function KanbanTaskCard({
  task,
  membersById,
  gitSummary,
  currentUserId,
  onOpenTask,
  onLongPressTask,
  testID,
}: KanbanTaskCardProps) {
  const { t } = useTranslation();
  const shellCopy = useShellCopy();

  const priorityMeta = mapUrgency(task.priority);
  const priorityLabelKey =
    task.priority === 'URGENT'
      ? 'taskDetail.priority.urgent'
      : task.priority === 'HIGH'
        ? 'taskDetail.priority.high'
        : task.priority === 'LOW'
          ? 'taskDetail.priority.low'
          : 'taskDetail.priority.medium';

  const labels: TaskCardLabel[] = task.labels.slice(0, 3).map((label) => ({
    id: label.id,
    label: label.name,
    tone: mapLabelTone(label.color),
  }));

  const assignees = buildAssigneeAvatars(
    task,
    (userId) => membersById[userId],
    (member) =>
      member.userId === currentUserId
        ? `${member.fullName} ${t('taskDetail.assigneePicker.meSuffix')}`
        : member.fullName,
  );

  const overdue = isTaskOverdue(task);
  const formattedDue = formatDueDayMonth(task.dueDate);
  const dueDateLabel = formattedDue
    ? overdue
      ? `${formattedDue} · ${t('taskDetail.overdueTag')}`
      : formattedDue
    : undefined;

  const { pullRequest, ciStatus } = mapGitBadges(gitSummary, shellCopy);

  const handleLongPress = () => {
    if (process.env.EXPO_OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    onLongPressTask(task);
  };

  return (
    <TaskCard
      taskKey={task.taskKey}
      title={task.title}
      urgency={priorityMeta.urgency}
      priorityLabel={t(priorityLabelKey)}
      priorityTone={priorityMeta.tone}
      storyPoints={task.storyPoints ?? undefined}
      isBlocked={task.blocked}
      blockedLabel={t('taskDetail.blocked')}
      labels={labels.length > 0 ? labels : undefined}
      assignees={assignees}
      checklist={
        task.checklistTotal > 0
          ? { completed: task.checklistCompleted, total: task.checklistTotal }
          : undefined
      }
      dueDateLabel={dueDateLabel}
      isOverdue={overdue}
      pullRequest={pullRequest}
      ciStatus={ciStatus}
      onPress={() => onOpenTask(task.id)}
      onLongPress={handleLongPress}
      testID={testID}
    />
  );
});

interface KanbanColumnProps {
  column: ColumnResponse;
  index: number;
  width: number;
  tasks: readonly TaskListItem[];
  totalCount: number;
  loadedCount: number;
  hasMore: boolean;
  loadingMore: boolean;
  membersById: Readonly<Record<string, WorkspaceMemberSummary>>;
  gitSummariesByTaskId: Readonly<Record<string, GitCiTaskSummary>>;
  currentUserId: string | null;
  isInteractive: boolean;
  refreshing: boolean;
  onRefresh?: () => void;
  onLoadMore: (columnId: string) => void;
  onOpenTask: (taskId: string) => void;
  onLongPressTask: (task: TaskListItem) => void;
  onOpenColumnSettings: (column: ColumnResponse, index: number) => void;
  onQuickAddTask: (columnId: string) => void;
  prefix: string;
}

const KanbanColumn = memo(function KanbanColumn({
  column,
  index,
  width,
  tasks,
  totalCount,
  loadedCount,
  hasMore,
  loadingMore,
  membersById,
  gitSummariesByTaskId,
  currentUserId,
  isInteractive,
  refreshing,
  onRefresh,
  onLoadMore,
  onOpenTask,
  onLongPressTask,
  onOpenColumnSettings,
  onQuickAddTask,
  prefix,
}: KanbanColumnProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const bottomScrollPadding = Math.max(insets.bottom, SPACING.lg) + 84;
  const remainingCount = Math.max(1, totalCount - loadedCount);
  const isWipExceeded = column.wipLimit !== null && totalCount > column.wipLimit;
  const countBadgeLabel =
    column.wipLimit !== null
      ? t('board.wipCount', { count: totalCount, limit: column.wipLimit })
      : String(totalCount);

  const renderTask = useCallback(
    ({ item }: { item: TaskListItem }) => (
      <KanbanTaskCard
        task={item}
        membersById={membersById}
        gitSummary={gitSummariesByTaskId[item.id]}
        currentUserId={currentUserId}
        onOpenTask={onOpenTask}
        onLongPressTask={onLongPressTask}
        testID={`${prefix}-card-${item.taskKey}`}
      />
    ),
    [currentUserId, gitSummariesByTaskId, membersById, onLongPressTask, onOpenTask, prefix],
  );

  return (
    <View
      testID={`${prefix}-column-${column.id}`}
      style={[
        styles.columnCard,
        {
          width,
          backgroundColor: colors.bgSurfaceColumn,
          borderColor: isWipExceeded ? colors.warningFg : colors.borderSubtle,
        },
      ]}>
      <View style={styles.columnHeader}>
        <View style={styles.columnTitleGroup}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: colors[getStatusColorKey(column.statusCategory)] },
            ]}
          />
          <AppText
            variant="headingSmall"
            tone="primary"
            numberOfLines={1}
            style={styles.columnTitle}>
            {column.name}
          </AppText>
          <Badge
            label={countBadgeLabel}
            tone={isWipExceeded ? 'warning' : 'neutral'}
            size="sm"
            icon={isWipExceeded ? 'AlertTriangle' : undefined}
            testID={`${prefix}-column-wip-${column.id}`}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('board.columnEdit.title')} ${column.name}`}
          onPress={() => onOpenColumnSettings(column, index)}
          hitSlop={6}
          testID={`${prefix}-column-settings-${column.id}`}
          style={({ pressed }) => [
            styles.settingsButton,
            pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
          ]}>
          <Icon name="Settings" size={19} color={colors.textMuted} />
        </Pressable>
      </View>

      <FlatList
        data={tasks}
        keyExtractor={getItemId}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
        nestedScrollEnabled
        renderItem={renderTask}
        ItemSeparatorComponent={ColumnItemSeparator}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={onRefresh}
        contentContainerStyle={[
          styles.columnListContent,
          { paddingBottom: bottomScrollPadding },
        ]}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyColumnBox,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <AppText variant="bodySmall" tone="muted" align="center">
              {t('common.empty')}
            </AppText>
          </View>
        }
        ListFooterComponent={
          <View style={styles.columnFooter}>
            {hasMore ? (
              <Button
                label={t('board.loadMoreTasks', { count: remainingCount })}
                variant="secondary"
                size="md"
                fullWidth
                loading={loadingMore}
                disabled={loadingMore}
                onPress={() => onLoadMore(column.id)}
                testID={`${prefix}-load-more-${column.id}`}
              />
            ) : null}

            {isInteractive ? (
              <Button
                label={t('board.addTaskButton')}
                variant="primary"
                size="md"
                leftIcon="Plus"
                fullWidth
                onPress={() => onQuickAddTask(column.id)}
                testID={`${prefix}-add-task-${column.id}`}
              />
            ) : null}
          </View>
        }
      />
    </View>
  );
});

export function KanbanBoardView({
  columns,
  tasksByColumnId,
  totalCountByColumnId,
  loadedCountByColumnId,
  hasMoreByColumnId,
  loadingMoreByColumnId,
  membersById,
  gitSummariesByTaskId,
  currentUserId,
  activeColumnIndex,
  readOnly = false,
  offline = false,
  refreshing = false,
  onRefresh,
  onActiveColumnIndexChange,
  onLoadMore,
  onOpenTask,
  onLongPressTask,
  onOpenColumnSettings,
  onAddColumn,
  onQuickAddTask,
  testID,
}: KanbanBoardViewProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();

  const horizontalListRef = useRef<FlatList<ColumnResponse>>(null);
  const pillScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const pillLayouts = useRef(new Map<string, { x: number; width: number }>());

  const columnWidth = Math.max(240, Math.round(windowWidth * KANBAN_COLUMN_WIDTH_RATIO));
  const snapInterval = columnWidth + KANBAN_COLUMN_GAP;
  const clampedActiveIndex = Math.max(
    0,
    Math.min(Math.max(0, columns.length - 1), activeColumnIndex),
  );
  const activeColumnId = columns[clampedActiveIndex]?.id;

  /** Where the list was last sent, by a swipe, a pill or the effect below. */
  const settledAt = useRef({ index: 0, snapInterval });

  // Only jump when the position changed from outside or the width did. Re-scrolling after every
  // swipe cuts its animation short.
  useEffect(() => {
    if (columns.length === 0) {
      return;
    }
    const settled = settledAt.current;
    if (settled.index === clampedActiveIndex && settled.snapInterval === snapInterval) {
      return;
    }
    settledAt.current = { index: clampedActiveIndex, snapInterval };
    horizontalListRef.current?.scrollToOffset({
      offset: clampedActiveIndex * snapInterval,
      animated: false,
    });
  }, [columns.length, clampedActiveIndex, snapInterval]);

  // Keep the active pill in the middle of the strip, whichever way the column was reached.
  useEffect(() => {
    const layout = activeColumnId ? pillLayouts.current.get(activeColumnId) : undefined;
    if (layout) {
      pillScrollRef.current?.scrollTo({
        x: Math.max(0, layout.x + layout.width / 2 - windowWidth / 2),
        animated: true,
      });
    }
  }, [activeColumnId, windowWidth]);

  const handleSelectColumnPill = (index: number) => {
    if (index !== clampedActiveIndex && process.env.EXPO_OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    settledAt.current = { index, snapInterval };
    onActiveColumnIndexChange(index);
    horizontalListRef.current?.scrollToOffset({
      offset: index * snapInterval,
      animated: true,
    });
  };

  const handleHorizontalScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (columns.length === 0) {
      return;
    }
    const nextIndex = Math.max(
      0,
      Math.min(
        columns.length - 1,
        Math.round(event.nativeEvent.contentOffset.x / snapInterval),
      ),
    );
    settledAt.current = { index: nextIndex, snapInterval };
    if (nextIndex !== clampedActiveIndex) {
      onActiveColumnIndexChange(nextIndex);
    }
  };

  const handlePillLayout = (columnId: string, event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    pillLayouts.current.set(columnId, { x, width });
  };

  const isInteractive = !readOnly && !offline;
  const prefix = testID ?? 'kanban-board-view';

  const openTask = useStableCallback(onOpenTask);
  const longPressTask = useStableCallback(onLongPressTask);
  const openColumnSettings = useStableCallback(onOpenColumnSettings);
  const loadMore = useStableCallback(onLoadMore);
  const quickAddTask = useStableCallback(onQuickAddTask);
  const refresh = useStableCallback(() => onRefresh?.());
  const canRefresh = Boolean(onRefresh);

  const renderColumn = useCallback(
    ({ item: column, index }: { item: ColumnResponse; index: number }) => {
      const tasks = tasksByColumnId[column.id] ?? NO_TASKS;
      return (
        <KanbanColumn
          column={column}
          index={index}
          width={columnWidth}
          tasks={tasks}
          totalCount={totalCountByColumnId[column.id] ?? tasks.length}
          loadedCount={loadedCountByColumnId?.[column.id] ?? tasks.length}
          hasMore={Boolean(hasMoreByColumnId[column.id])}
          loadingMore={Boolean(loadingMoreByColumnId[column.id])}
          membersById={membersById}
          gitSummariesByTaskId={gitSummariesByTaskId}
          currentUserId={currentUserId}
          isInteractive={isInteractive}
          refreshing={refreshing}
          onRefresh={canRefresh ? refresh : undefined}
          onLoadMore={loadMore}
          onOpenTask={openTask}
          onLongPressTask={longPressTask}
          onOpenColumnSettings={openColumnSettings}
          onQuickAddTask={quickAddTask}
          prefix={prefix}
        />
      );
    },
    [
      canRefresh,
      columnWidth,
      currentUserId,
      gitSummariesByTaskId,
      hasMoreByColumnId,
      isInteractive,
      loadMore,
      loadedCountByColumnId,
      loadingMoreByColumnId,
      longPressTask,
      membersById,
      openColumnSettings,
      openTask,
      prefix,
      quickAddTask,
      refresh,
      refreshing,
      tasksByColumnId,
      totalCountByColumnId,
    ],
  );

  return (
    <View style={styles.container} testID={prefix}>
      {/* Two-way synced Column Pill Tabs */}
      <ScrollView
        ref={pillScrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillRow}
        testID={`${prefix}-pills`}>
        {columns.map((column, index) => {
          const isSelected = index === clampedActiveIndex;
          const totalCount =
            totalCountByColumnId[column.id] ?? (tasksByColumnId[column.id]?.length ?? 0);
          const isWipExceeded =
            column.wipLimit !== null && totalCount > column.wipLimit;
          const countLabel =
            column.wipLimit !== null
              ? `${totalCount}/${column.wipLimit}`
              : `(${totalCount})`;

          return (
            <Pressable
              key={column.id}
              accessibilityRole="tab"
              accessibilityLabel={`${column.name} ${countLabel}`}
              accessibilityState={{ selected: isSelected }}
              hitSlop={PILL_HIT_SLOP}
              onLayout={(event) => handlePillLayout(column.id, event)}
              onPress={() => handleSelectColumnPill(index)}
              testID={`${prefix}-pill-${column.id}`}
              style={({ pressed }) => [
                styles.columnPill,
                {
                  backgroundColor: isSelected
                    ? colors.brandPrimary
                    : isWipExceeded
                      ? colors.warningBg
                      : pressed
                        ? colors.bgSurfaceInteractive
                        : colors.bgSurface,
                  borderColor: isSelected
                    ? colors.brandPrimary
                    : isWipExceeded
                      ? colors.warningFg
                      : colors.borderSubtle,
                },
              ]}>
              <AppText
                variant="labelSmall"
                color={
                  isSelected
                    ? colors.textOnBrand
                    : isWipExceeded
                      ? colors.warningFg
                      : colors.textSecondary
                }
                numberOfLines={1}
                style={styles.tabular}>
                {`${column.name} ${countLabel}`}
              </AppText>
            </Pressable>
          );
        })}

        {isInteractive ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('board.addColumn')}
            hitSlop={PILL_HIT_SLOP}
            onPress={onAddColumn}
            testID={`${prefix}-add-column-pill`}
            style={({ pressed }) => [
              styles.columnPill,
              {
                backgroundColor: pressed
                  ? colors.bgSurfaceInteractive
                  : colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <AppText variant="labelSmall" tone="secondary" numberOfLines={1}>
              {t('board.addColumn')}
            </AppText>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Horizontal 88vw Peek Columns */}
      <FlatList
        ref={horizontalListRef}
        data={columns}
        horizontal
        keyExtractor={getItemId}
        renderItem={renderColumn}
        showsHorizontalScrollIndicator={false}
        snapToInterval={snapInterval}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        directionalLockEnabled
        initialNumToRender={2}
        maxToRenderPerBatch={1}
        windowSize={5}
        getItemLayout={(_data, index) => ({
          length: snapInterval,
          offset: snapInterval * index,
          index,
        })}
        onMomentumScrollEnd={handleHorizontalScrollEnd}
        contentContainerStyle={styles.horizontalContent}
        ItemSeparatorComponent={ColumnGapSeparator}
        testID={`${prefix}-columns-list`}
      />
    </View>
  );
}

function getItemId(item: { id: string }): string {
  return item.id;
}

function ColumnGapSeparator() {
  return <View style={styles.columnGap} />;
}

function ColumnItemSeparator() {
  return <View style={styles.cardGap} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: SPACING.sm,
  },
  pillRow: {
    paddingHorizontal: SPACING.lg,
    gap: 6,
    alignItems: 'center',
  },
  columnPill: {
    height: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderCurve: 'continuous',
  },
  horizontalContent: {
    paddingHorizontal: SPACING.lg,
  },
  columnGap: {
    width: KANBAN_COLUMN_GAP,
  },
  cardGap: {
    height: 10,
  },
  columnCard: {
    flex: 1,
    borderRadius: COMPONENT_RADIUS.column,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    gap: 10,
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  columnTitleGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
  },
  columnTitle: {
    flexShrink: 1,
  },
  settingsButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  columnListContent: {
    gap: 0,
  },
  emptyColumnBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingVertical: SPACING.lg,
    paddingHorizontal: SPACING.md,
    borderCurve: 'continuous',
  },
  columnFooter: {
    paddingTop: 10,
    gap: SPACING.sm,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
