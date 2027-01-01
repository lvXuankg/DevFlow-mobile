import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SwipeNavigator } from '@/components/molecules/swipe-navigator';
import { TopAppBar } from '@/components/molecules/top-app-bar';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { useBoardAdminCopy, type BoardAdminCopy } from '@/i18n/board-admin-copy';
import { formatElapsedTime } from '@/i18n/formatters';
import { boardApi } from '@/lib/board-api';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import { formatChangedFields } from '@/lib/changed-field-labels';
import { resolveErrorDescriptor } from '@/lib/error-messages';
import { queryKeys } from '@/lib/query-keys';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { COMPONENT_RADIUS, RADIUS, SPACING } from '@/theme/tokens';
import type { BoardActivityItem, BoardProgressDayPoint, TaskPriority } from '@/types/board';

export interface BoardInsightsScreenProps {
  boardId: string;
  onBack?: () => void;
  testID?: string;
}

type InsightsTab = 'progress' | 'activity';

const PROGRESS_RANGE_OPTIONS: readonly number[] = [7, 14, 30] as const;
const ACTIVITY_PAGE_SIZE = 20;
const BAR_CHART_HEIGHT = 112;

function formatActivityAction(item: BoardActivityItem, copy: BoardAdminCopy): string {
  const target = item.resourceLabel ? ` ${item.resourceLabel}` : '';
  switch (item.action) {
    case 'TASK_CREATED':
      return copy.insights.activity.taskCreated(target);
    case 'TASK_MOVED':
      if (item.sourceColumnName && item.destinationColumnName) {
        return copy.insights.activity.taskMovedBetween(target, item.sourceColumnName, item.destinationColumnName);
      }
      return copy.insights.activity.taskMoved(target);
    case 'TASK_UPDATED':
      return copy.insights.activity.taskUpdated(target);
    case 'TASK_ARCHIVED':
      return copy.insights.activity.taskArchived(target);
    case 'TASK_RESTORED':
      return copy.insights.activity.taskRestored(target);
    case 'TASK_DELETED':
      return copy.insights.activity.taskDeleted(target);
    case 'COMMENT_CREATED':
      return copy.insights.activity.commentCreated(target);
    case 'COMMENT_UPDATED':
      return copy.insights.activity.commentUpdated(target);
    case 'COMMENT_DELETED':
      return copy.insights.activity.commentDeleted(target);
    case 'COLUMN_CREATED':
      return copy.insights.activity.columnCreated(target);
    case 'COLUMN_UPDATED':
      return copy.insights.activity.columnUpdated(target);
    case 'COLUMN_DELETED':
      return copy.insights.activity.columnDeleted(target);
    case 'BOARD_UPDATED':
      return copy.insights.activity.boardUpdated;
    default:
      return `${item.action}${target}`;
  }
}

function formatPriorityLabel(priority: TaskPriority, copy: BoardAdminCopy): string {
  switch (priority) {
    case 'URGENT':
      return copy.insights.priority.urgent;
    case 'HIGH':
      return copy.insights.priority.high;
    case 'MEDIUM':
      return copy.insights.priority.medium;
    case 'LOW':
      return copy.insights.priority.low;
  }
}

function priorityTone(priority: TaskPriority): BadgeTone {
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

function formatShortDay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return isoDate;
}

export function BoardInsightsScreen({
  boardId,
  onBack,
  testID = 'board-insights-screen',
}: BoardInsightsScreenProps) {
  const { t } = useTranslation();
  const chartRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const copy = useBoardAdminCopy();
  const locale = useLocaleStore((state) => state.locale);
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<InsightsTab>('progress');
  const [days, setDays] = useState<number>(14);

  useEffect(() => {
    if (!boardId) {
      return;
    }
    return subscribeToBoardRealtime(queryClient, boardId, {
      onBoardDeleted: () => {
        onBack?.();
      },
    });
  }, [boardId, onBack, queryClient]);

  const progressQuery = useQuery({
    queryKey: queryKeys.boards.progress(boardId, days),
    queryFn: ({ signal }) => boardApi.getBoardProgress(boardId, days, signal),
    enabled: Boolean(boardId) && activeTab === 'progress',
  });

  const activityQuery = useInfiniteQuery({
    queryKey: [...queryKeys.boards.activityRoot(boardId), 'infinite', ACTIVITY_PAGE_SIZE] as const,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      boardApi.getBoardActivity(boardId, { page: pageParam, size: ACTIVITY_PAGE_SIZE }, signal),
    getNextPageParam: (lastPage) =>
      lastPage.page + 1 < lastPage.totalPages ? lastPage.page + 1 : undefined,
    enabled: Boolean(boardId) && activeTab === 'activity',
  });

  const activityItems = useMemo(
    () => activityQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [activityQuery.data],
  );

  const progress = progressQuery.data;
  const totalForBar = progress && progress.totalTasks > 0 ? progress.totalTasks : 0;

  const statusSegments = useMemo(() => {
    if (!progress) {
      return [];
    }
    const raw = [
      { key: 'todo', label: copy.insights.segmentTodo, count: progress.todoTasks, color: colors.statusTodo },
      {
        key: 'inProgress',
        label: copy.insights.segmentInProgress,
        count: progress.inProgressTasks,
        color: colors.statusInProgress,
      },
      {
        key: 'inReview',
        label: copy.insights.segmentInReview,
        count: progress.inReviewTasks,
        color: colors.warningFg,
      },
      { key: 'done', label: copy.insights.segmentDone, count: progress.doneTasks, color: colors.statusDone },
    ];
    return raw.map((seg) => ({
      ...seg,
      percent: totalForBar > 0 ? Math.round((seg.count / totalForBar) * 100) : 0,
    }));
  }, [
    colors.statusDone,
    colors.statusInProgress,
    colors.warningFg,
    colors.statusTodo,
    copy,
    progress,
    totalForBar,
  ]);

  const series: readonly BoardProgressDayPoint[] = useMemo(
    () => progress?.dailySeries ?? [],
    [progress?.dailySeries],
  );

  const maxDailyValue = useMemo(() => {
    let maxVal = 1;
    for (const point of series) {
      maxVal = Math.max(maxVal, point.createdCount, point.completedCount);
    }
    return maxVal;
  }, [series]);

  const totalGitAutoMoves = useMemo(
    () => series.reduce((sum, point) => sum + point.gitAutoMovesCount, 0),
    [series],
  );

  const activeErrorDescriptor =
    activeTab === 'progress'
      ? progressQuery.error
        ? resolveErrorDescriptor(progressQuery.error)
        : null
      : activityQuery.error
        ? resolveErrorDescriptor(activityQuery.error)
        : null;

  const isRefreshing =
    activeTab === 'progress' ? progressQuery.isRefetching : activityQuery.isRefetching;

  const handleRefresh = () => {
    if (activeTab === 'progress') {
      void progressQuery.refetch();
    } else {
      void activityQuery.refetch();
    }
  };

  const pullRefresh = usePullRefresh(isRefreshing, handleRefresh);

  if (!boardId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
        <TopAppBar variant="subpage" title={copy.insights.title} onBack={onBack} />
        <View style={styles.centeredState}>
          <AppText variant="bodyMedium" tone="muted">
            {copy.common.invalidBoardId}
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
      <TopAppBar
        variant="subpage"
        title={copy.insights.title}
        onBack={onBack}
        rightActions={[
          {
            key: 'refresh',
            icon: 'Refresh',
            accessibilityLabel: copy.insights.reload,
            tone: 'secondary',
            onPress: handleRefresh,
            testID: `${testID}-refresh`,
          },
        ]}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, SPACING['2xl']) },
        ]}>
        {/* Segmented tab toggle */}
        <View
          accessibilityRole="tablist"
          style={[
            styles.segmentedBar,
            { backgroundColor: colors.bgSurfaceColumn, borderColor: colors.borderSubtle },
          ]}>
          {(
            [
              { key: 'progress', label: copy.insights.tabProgress },
              { key: 'activity', label: copy.insights.tabActivity },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveTab(tab.key)}
                testID={`${testID}-tab-${tab.key}`}
                style={({ pressed }) => [
                  styles.segmentButton,
                  {
                    backgroundColor: active
                      ? colors.brandPrimary
                      : pressed
                        ? colors.bgSurfaceInteractive
                        : 'transparent',
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={active ? colors.textOnBrand : colors.textSecondary}>
                  {tab.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {activeErrorDescriptor ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-error-banner`}
            style={[
              styles.errorBanner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
            <View style={styles.errorTextWrap}>
              <AppText variant="cardTitle" color={colors.dangerFg}>
                {activeErrorDescriptor.title}
              </AppText>
              <AppText variant="bodySmall" color={colors.dangerFg} selectable>
                {activeErrorDescriptor.message}
              </AppText>
            </View>
            {activeErrorDescriptor.isRetryable ? (
              <Button
                variant="secondary"
                size="sm"
                label={copy.common.retry}
                onPress={handleRefresh}
                testID={`${testID}-retry`}
              />
            ) : null}
          </View>
        ) : null}

        <SwipeNavigator
          index={activeTab === 'progress' ? 0 : 1}
          count={2}
          onIndexChange={(nextIndex) => setActiveTab(nextIndex === 0 ? 'progress' : 'activity')}
          style={styles.swipeArea}
          testID={`${testID}-swipe-area`}>
          {activeTab === 'progress' ? (
            <View style={styles.sectionGap}>
              {/* Range chips */}
              <View style={styles.chipRow}>
                {PROGRESS_RANGE_OPTIONS.map((option) => {
                  const selected = days === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setDays(option)}
                      testID={`${testID}-range-${option}`}
                      style={[
                        styles.rangeChip,
                        {
                          backgroundColor: selected
                            ? colors.brandPrimarySubtle
                            : colors.bgSurface,
                          borderColor: selected
                            ? colors.brandPrimary
                            : colors.borderSubtle,
                        },
                      ]}>
                      <AppText
                        variant="labelSmall"
                        color={selected ? colors.brandPrimary : colors.textSecondary}
                        style={styles.tabular}>
                        {option} {copy.common.daysUnit}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {progressQuery.isLoading ? (
                <View style={styles.centeredState}>
                  <ActivityIndicator color={colors.brandPrimary} />
                  <AppText variant="bodySmall" tone="muted">
                    {copy.insights.loadingProgress}
                  </AppText>
                </View>
              ) : progress ? (
                <>
                  {/* 4 KPI Cards */}
                  <View style={styles.kpiGrid}>
                    <View
                      testID={`${testID}-kpi-done`}
                      style={[
                        styles.kpiCard,
                        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                      ]}>
                      <AppText variant="microCaption" tone="muted">
                        {copy.insights.kpiDone}
                      </AppText>
                      <AppText
                        variant="displayMedium"
                        color={colors.successFg}
                        selectable
                        style={styles.tabular}>
                        {progress.completionRatePercent}%
                      </AppText>
                      <AppText variant="microCaption" tone="secondary" style={styles.tabular}>
                        {progress.doneTasks}/{progress.totalTasks} {copy.common.cardsUnit}
                      </AppText>
                    </View>

                    <View
                      testID={`${testID}-kpi-in-progress`}
                      style={[
                        styles.kpiCard,
                        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                      ]}>
                      <AppText variant="microCaption" tone="muted">
                        {copy.insights.kpiInProgress}
                      </AppText>
                      <AppText
                        variant="displayMedium"
                        color={colors.infoFg}
                        selectable
                        style={styles.tabular}>
                        {progress.inProgressTasks + progress.inReviewTasks}
                      </AppText>
                      <AppText variant="microCaption" tone="secondary" style={styles.tabular}>
                        {progress.inProgressTasks} {copy.insights.doingUnit} {progress.inReviewTasks} {copy.insights.reviewUnit}
                      </AppText>
                    </View>

                    <View
                      testID={`${testID}-kpi-todo`}
                      style={[
                        styles.kpiCard,
                        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                      ]}>
                      <AppText variant="microCaption" tone="muted">
                        {copy.insights.kpiTodo}
                      </AppText>
                      <AppText
                        variant="displayMedium"
                        color={colors.statusTodo}
                        selectable
                        style={styles.tabular}>
                        {progress.todoTasks}
                      </AppText>
                      <AppText variant="microCaption" tone="secondary" style={styles.tabular}>
                        {progress.pendingTasks} {copy.insights.openUnit}
                      </AppText>
                    </View>

                    <View
                      testID={`${testID}-kpi-attention`}
                      style={[
                        styles.kpiCard,
                        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                      ]}>
                      <AppText variant="microCaption" tone="muted">
                        {copy.insights.kpiAttention}
                      </AppText>
                      <AppText
                        variant="displayMedium"
                        color={progress.overdueTasks > 0 ? colors.dangerFg : colors.warningFg}
                        selectable
                        style={styles.tabular}>
                        {progress.overdueTasks + progress.unassignedTasks}
                      </AppText>
                      <AppText variant="microCaption" tone="secondary" style={styles.tabular}>
                        {progress.overdueTasks} {copy.insights.overdueUnit} {progress.unassignedTasks} {copy.insights.unassignedUnit}
                      </AppText>
                    </View>
                  </View>

                  {/* Stacked status bar */}
                  <View
                    testID={`${testID}-status-bar`}
                    style={[
                      styles.card,
                      { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                    ]}>
                    <AppText variant="headingSmall" tone="primary">
                      {copy.insights.statusHeading}
                    </AppText>

                    <View
                      style={[
                        styles.stackedTrack,
                        { backgroundColor: colors.bgSurfaceInteractive },
                      ]}>
                      {totalForBar > 0
                        ? statusSegments
                            .filter((seg) => seg.count > 0)
                            .map((seg) => (
                              <View
                                key={seg.key}
                                style={[
                                  styles.stackedSegment,
                                  {
                                    flex: seg.count,
                                    backgroundColor: seg.color,
                                  },
                                ]}
                              />
                            ))
                        : null}
                    </View>

                    <View style={styles.legendWrap}>
                      {statusSegments.map((seg) => (
                        <View key={seg.key} style={styles.legendItem}>
                          <View
                            style={[styles.legendDot, { backgroundColor: seg.color }]}
                          />
                          <AppText
                            variant="microCaption"
                            tone="secondary"
                            style={styles.tabular}>
                            {seg.label} {seg.percent}%
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>

                  {/* Created-vs-completed bar chart */}
                  <View
                    testID={`${testID}-daily-chart`}
                    style={[
                      styles.card,
                      { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                    ]}>
                    <View style={styles.cardHeaderRow}>
                      <AppText variant="headingSmall" tone="primary" style={styles.flexText}>
                        {copy.insights.seriesHeading} {days} {copy.common.daysUnit}
                      </AppText>
                      <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                        {copy.insights.maxLabel} {maxDailyValue}
                      </AppText>
                    </View>

                    <View style={styles.legendWrap}>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: colors.brandCyan }]} />
                        <AppText variant="microCaption" tone="secondary">
                          {copy.insights.legendCreated}
                        </AppText>
                      </View>
                      <View style={styles.legendItem}>
                        <View style={[styles.legendDot, { backgroundColor: colors.statusDone }]} />
                        <AppText variant="microCaption" tone="secondary">
                          {copy.insights.kpiDone}
                        </AppText>
                      </View>
                      {totalGitAutoMoves > 0 ? (
                        <Badge
                          label={copy.insights.gitAutoMoves(totalGitAutoMoves)}
                          tone="violet"
                          size="sm"
                        />
                      ) : null}
                    </View>

                    {series.length === 0 ? (
                      <AppText variant="bodySmall" tone="muted">
                        {copy.insights.seriesEmpty}
                      </AppText>
                    ) : (
                      <ScrollView
                        ref={chartRef}
                        horizontal
                        // Newest days sit at the right edge: open the chart there.
                        onContentSizeChange={() => chartRef.current?.scrollToEnd({ animated: false })}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.chartScroll}>
                        {series.map((point) => {
                          const createdHeight =
                            point.createdCount > 0
                              ? Math.max(4, Math.round((point.createdCount / maxDailyValue) * BAR_CHART_HEIGHT))
                              : 0;
                          const completedHeight =
                            point.completedCount > 0
                              ? Math.max(4, Math.round((point.completedCount / maxDailyValue) * BAR_CHART_HEIGHT))
                              : 0;
                          return (
                            <View
                              key={point.date}
                              accessibilityLabel={copy.insights.dayAccessibilityLabel(formatShortDay(point.date), point.createdCount, point.completedCount)}
                              style={styles.barGroup}>
                              <View
                                style={[
                                  styles.barTrack,
                                  {
                                    height: BAR_CHART_HEIGHT,
                                    borderBottomColor: colors.borderStrong,
                                  },
                                ]}>
                                <View
                                  style={[
                                    styles.bar,
                                    {
                                      height: createdHeight,
                                      backgroundColor: colors.brandCyan,
                                    },
                                  ]}
                                />
                                <View
                                  style={[
                                    styles.bar,
                                    {
                                      height: completedHeight,
                                      backgroundColor: colors.statusDone,
                                    },
                                  ]}
                                />
                              </View>
                              <AppText
                                variant="microCaption"
                                tone="muted"
                                numberOfLines={1}
                                style={styles.tabular}>
                                {formatShortDay(point.date)}
                              </AppText>
                            </View>
                          );
                        })}
                      </ScrollView>
                    )}
                  </View>

                  {/* Priority breakdown */}
                  {progress.priorities.length > 0 ? (
                    <View
                      style={[
                        styles.card,
                        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                      ]}>
                      <AppText variant="headingSmall" tone="primary">
                        {copy.insights.priorityHeading}
                      </AppText>
                      <View style={styles.breakdownList}>
                        {progress.priorities.map((metric) => (
                          <View key={metric.priority} style={styles.breakdownRow}>
                            <Badge
                              label={formatPriorityLabel(metric.priority, copy)}
                              tone={priorityTone(metric.priority)}
                              size="sm"
                            />
                            <AppText
                              variant="bodySmall"
                              tone="secondary"
                              style={styles.tabular}>
                              {metric.doneCount}/{metric.totalCount} {copy.insights.doneUnit} {metric.pendingCount} {copy.insights.openShortUnit}
                            </AppText>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>
          ) : (
            <View style={styles.sectionGap}>
              {activityQuery.isLoading ? (
                <View style={styles.centeredState}>
                  <ActivityIndicator color={colors.brandPrimary} />
                  <AppText variant="bodySmall" tone="muted">
                    {copy.insights.loadingActivity}
                  </AppText>
                </View>
              ) : activityItems.length === 0 ? (
                <View
                  style={[
                    styles.emptyCard,
                    { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  ]}>
                  <Icon name="Clock" size={28} color={colors.textMuted} />
                  <AppText variant="bodyMedium" tone="muted">
                    {copy.insights.activityEmpty}
                  </AppText>
                </View>
              ) : (
                <View
                  testID={`${testID}-activity-list`}
                  style={[
                    styles.activityCard,
                    { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  ]}>
                  {activityItems.map((item, idx) => {
                    const isLast = idx === activityItems.length - 1;
                    return (
                      <View
                        key={item.id}
                        style={[
                          styles.activityRow,
                          !isLast
                            ? {
                                borderBottomWidth: StyleSheet.hairlineWidth,
                                borderBottomColor: colors.borderSubtle,
                              }
                            : null,
                        ]}>
                        <View
                          style={[
                            styles.activityDot,
                            { backgroundColor: colors.brandPrimary },
                          ]}
                        />
                        <View style={styles.activityBody}>
                          <AppText variant="bodySmall" tone="primary">
                            {formatActivityAction(item, copy)}
                          </AppText>
                          {item.changedFields.length > 0 ? (
                            <AppText variant="microCaption" tone="muted">
                              {copy.insights.changedFields} {formatChangedFields(item.changedFields, t)}
                            </AppText>
                          ) : null}
                          <View style={styles.activityMeta}>
                            <AppText variant="microCaption" tone="muted">
                              {formatElapsedTime(item.createdAt, locale)}
                            </AppText>
                            {item.cause ? (
                              <Badge label={item.cause} tone="neutral" size="sm" />
                            ) : null}
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {activityQuery.hasNextPage ? (
                <Button
                  variant="secondary"
                  size="md"
                  fullWidth
                  label={copy.insights.loadMore}
                  loading={activityQuery.isFetchingNextPage}
                  onPress={() => void activityQuery.fetchNextPage()}
                  testID={`${testID}-activity-load-more`}
                />
              ) : null}
            </View>
          )}
        </SwipeNavigator>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  swipeArea: {
    flexBasis: 'auto',
    flexShrink: 0,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  sectionGap: {
    gap: SPACING.md,
  },
  segmentedBar: {
    flexDirection: 'row',
    padding: 4,
    gap: 4,
    borderRadius: COMPONENT_RADIUS.switcher,
    borderWidth: 1,
  },
  segmentButton: {
    flex: 1,
    minHeight: 36,
    borderRadius: COMPONENT_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  rangeChip: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: COMPONENT_RADIUS.chip,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  kpiCard: {
    width: '48%',
    flexGrow: 1,
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: 4,
  },
  card: {
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  flexText: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  stackedTrack: {
    height: 14,
    borderRadius: RADIUS.full,
    flexDirection: 'row',
    overflow: 'hidden',
    gap: 2,
  },
  stackedSegment: {
    height: '100%',
  },
  legendWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
  },
  chartScroll: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  barGroup: {
    alignItems: 'center',
    gap: 6,
    minWidth: 36,
  },
  barTrack: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    paddingBottom: 2,
    borderBottomWidth: 1,
    width: 32,
  },
  bar: {
    width: 10,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  breakdownList: {
    gap: SPACING.sm,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  activityCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: SPACING.md,
    gap: SPACING.md,
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
    marginTop: 6,
  },
  activityBody: {
    flex: 1,
    gap: 4,
  },
  activityMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyCard: {
    padding: SPACING['2xl'],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  centeredState: {
    paddingVertical: SPACING['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  errorTextWrap: {
    flex: 1,
    gap: 2,
  },
});
