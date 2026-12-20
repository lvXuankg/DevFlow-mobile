import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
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
  type AvatarTone,
  type BadgeTone,
} from '@/components/ui';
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

const AVATAR_TONES: readonly AvatarTone[] = ['indigo', 'sky', 'violet', 'emerald'];

function getAvatarTone(userId: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash + userId.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[hash] ?? 'indigo';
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
        label: count > 1 ? `${count} lỗi kiểm thử` : 'Lỗi CI',
        state: 'danger',
      };
    } else if (status === 'SUCCESS') {
      ciStatus = {
        label: 'CI đạt',
        state: 'success',
      };
    } else if (status === 'RUNNING' || status === 'PENDING') {
      ciStatus = {
        label: 'Đang kiểm thử',
        state: 'warning',
      };
    }
  }

  return { pullRequest, ciStatus };
}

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
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();

  const horizontalListRef = useRef<FlatList<ColumnResponse>>(null);
  const pillScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const columnWidth = Math.max(240, Math.round(windowWidth * KANBAN_COLUMN_WIDTH_RATIO));
  const snapInterval = columnWidth + KANBAN_COLUMN_GAP;
  const clampedActiveIndex = Math.max(
    0,
    Math.min(Math.max(0, columns.length - 1), activeColumnIndex),
  );

  useEffect(() => {
    if (columns.length === 0) {
      return;
    }
    const targetOffset = clampedActiveIndex * snapInterval;
    horizontalListRef.current?.scrollToOffset({
      offset: targetOffset,
      animated: false,
    });
  }, [columns.length, clampedActiveIndex, snapInterval]);

  const handleSelectColumnPill = useCallback(
    (index: number) => {
      if (index !== clampedActiveIndex && process.env.EXPO_OS !== 'web') {
        void Haptics.selectionAsync().catch(() => {});
      }
      onActiveColumnIndexChange(index);
      horizontalListRef.current?.scrollToOffset({
        offset: index * snapInterval,
        animated: true,
      });
    },
    [clampedActiveIndex, onActiveColumnIndexChange, snapInterval],
  );

  const handleHorizontalScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (columns.length === 0) {
        return;
      }
      const offsetX = event.nativeEvent.contentOffset.x;
      const nextIndex = Math.max(
        0,
        Math.min(columns.length - 1, Math.round(offsetX / snapInterval)),
      );
      if (nextIndex !== clampedActiveIndex) {
        onActiveColumnIndexChange(nextIndex);
        pillScrollRef.current?.scrollTo({
          x: Math.max(0, nextIndex * 100 - 40),
          animated: true,
        });
      }
    },
    [clampedActiveIndex, columns.length, onActiveColumnIndexChange, snapInterval],
  );

  const handleCardLongPress = useCallback(
    (task: TaskListItem) => {
      if (process.env.EXPO_OS !== 'web') {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      }
      onLongPressTask(task);
    },
    [onLongPressTask],
  );

  const isInteractive = !readOnly && !offline;
  const bottomScrollPadding = Math.max(insets.bottom, SPACING.lg) + 84;
  const prefix = testID ?? 'kanban-board-view';

  const renderTaskCard = useCallback(
    (item: TaskListItem) => {
      const priorityMeta = mapUrgency(item.priority);
      const priorityLabelKey =
        item.priority === 'URGENT'
          ? 'taskDetail.priority.urgent'
          : item.priority === 'HIGH'
            ? 'taskDetail.priority.high'
            : item.priority === 'LOW'
              ? 'taskDetail.priority.low'
              : 'taskDetail.priority.medium';

      const labels: TaskCardLabel[] = item.labels.slice(0, 3).map((label) => ({
        id: label.id,
        label: label.name,
        tone: mapLabelTone(label.color),
      }));

      const member = item.assigneeId ? membersById[item.assigneeId] : undefined;
      const assignee = member
        ? {
            name:
              item.assigneeId === currentUserId
                ? `${member.fullName} (Tôi)`
                : member.fullName,
            uri: member.avatarUrl,
            tone: getAvatarTone(member.userId),
          }
        : undefined;

      const overdue = isTaskOverdue(item);
      const formattedDue = formatDueDayMonth(item.dueDate);
      const dueDateLabel = formattedDue
        ? overdue
          ? `${formattedDue} · ${t('taskDetail.overdueTag')}`
          : formattedDue
        : undefined;

      const { pullRequest, ciStatus } = mapGitBadges(gitSummariesByTaskId[item.id]);

      return (
        <TaskCard
          taskKey={item.taskKey}
          title={item.title}
          urgency={priorityMeta.urgency}
          priorityLabel={t(priorityLabelKey)}
          priorityTone={priorityMeta.tone}
          storyPoints={item.storyPoints ?? undefined}
          isBlocked={item.blocked}
          blockedLabel={t('taskDetail.blocked')}
          labels={labels.length > 0 ? labels : undefined}
          assignee={assignee}
          checklist={
            item.checklistTotal > 0
              ? { completed: item.checklistCompleted, total: item.checklistTotal }
              : undefined
          }
          dueDateLabel={dueDateLabel}
          isOverdue={overdue}
          pullRequest={pullRequest}
          ciStatus={ciStatus}
          onPress={() => onOpenTask(item.id)}
          onLongPress={() => handleCardLongPress(item)}
          testID={`${prefix}-card-${item.taskKey}`}
        />
      );
    },
    [currentUserId, gitSummariesByTaskId, handleCardLongPress, membersById, onOpenTask, prefix, t],
  );

  const renderColumn = useCallback(
    ({ item: column, index }: { item: ColumnResponse; index: number }) => {
      const tasks = tasksByColumnId[column.id] ?? [];
      const totalCount = totalCountByColumnId[column.id] ?? tasks.length;
      const loadedCount = loadedCountByColumnId?.[column.id] ?? tasks.length;
      const hasMore = Boolean(hasMoreByColumnId[column.id]);
      const loadingMore = Boolean(loadingMoreByColumnId[column.id]);
      const remainingCount = Math.max(1, totalCount - loadedCount);
      const isWipExceeded =
        column.wipLimit !== null && totalCount > column.wipLimit;
      const countBadgeLabel =
        column.wipLimit !== null
          ? t('board.wipCount', { count: totalCount, limit: column.wipLimit })
          : String(totalCount);

      return (
        <View
          testID={`${prefix}-column-${column.id}`}
          style={[
            styles.columnCard,
            {
              width: columnWidth,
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
            keyExtractor={(task) => task.id}
            renderItem={({ item }) => renderTaskCard(item)}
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
    },
    [
      bottomScrollPadding,
      colors,
      columnWidth,
      hasMoreByColumnId,
      isInteractive,
      loadedCountByColumnId,
      loadingMoreByColumnId,
      onLoadMore,
      onOpenColumnSettings,
      onQuickAddTask,
      onRefresh,
      prefix,
      refreshing,
      renderTaskCard,
      t,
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
        keyExtractor={(col) => col.id}
        renderItem={renderColumn}
        showsHorizontalScrollIndicator={false}
        snapToInterval={snapInterval}
        snapToAlignment="start"
        decelerationRate="fast"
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
