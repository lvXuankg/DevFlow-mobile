import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopAppBar } from '@/components/molecules/top-app-bar';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { AppText } from '@/components/ui/text';
import { formatRelativeTime } from '@/i18n/formatters';
import { boardApi } from '@/lib/board-api';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import { resolveErrorDescriptor } from '@/lib/error-messages';
import { queryKeys } from '@/lib/query-keys';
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

function formatActivityAction(item: BoardActivityItem): string {
  const target = item.resourceLabel ? ` ${item.resourceLabel}` : '';
  switch (item.action) {
    case 'TASK_CREATED':
      return `Tạo thẻ${target}`;
    case 'TASK_MOVED':
      if (item.sourceColumnName && item.destinationColumnName) {
        return `Chuyển${target}: ${item.sourceColumnName} → ${item.destinationColumnName}`;
      }
      return `Di chuyển${target}`;
    case 'TASK_UPDATED':
      return `Cập nhật${target}`;
    case 'TASK_ARCHIVED':
      return `Lưu trữ${target}`;
    case 'TASK_RESTORED':
      return `Khôi phục${target}`;
    case 'TASK_DELETED':
      return `Xóa${target}`;
    case 'COMMENT_CREATED':
      return `Bình luận mới${target}`;
    case 'COMMENT_UPDATED':
      return `Sửa bình luận${target}`;
    case 'COMMENT_DELETED':
      return `Xóa bình luận${target}`;
    case 'COLUMN_CREATED':
      return `Thêm cột${target}`;
    case 'COLUMN_UPDATED':
      return `Cập nhật cột${target}`;
    case 'COLUMN_DELETED':
      return `Xóa cột${target}`;
    case 'BOARD_UPDATED':
      return 'Cập nhật bảng';
    default:
      return `${item.action}${target}`;
  }
}

function formatPriorityLabel(priority: TaskPriority): string {
  switch (priority) {
    case 'URGENT':
      return 'Khẩn cấp';
    case 'HIGH':
      return 'Cao';
    case 'MEDIUM':
      return 'Trung bình';
    case 'LOW':
      return 'Thấp';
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
      { key: 'todo', label: 'Chờ', count: progress.todoTasks, color: colors.statusTodo },
      {
        key: 'inProgress',
        label: 'Đang làm',
        count: progress.inProgressTasks,
        color: colors.statusInProgress,
      },
      {
        key: 'inReview',
        label: 'Duyệt',
        count: progress.inReviewTasks,
        color: colors.statusInReview,
      },
      { key: 'done', label: 'Xong', count: progress.doneTasks, color: colors.statusDone },
    ];
    return raw.map((seg) => ({
      ...seg,
      percent: totalForBar > 0 ? Math.round((seg.count / totalForBar) * 100) : 0,
    }));
  }, [colors.statusDone, colors.statusInProgress, colors.statusInReview, colors.statusTodo, progress, totalForBar]);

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

  if (!boardId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
        <TopAppBar variant="subpage" title="Tiến độ và hoạt động" onBack={onBack} />
        <View style={styles.centeredState}>
          <AppText variant="bodyMedium" tone="muted">
            Không tìm thấy mã bảng hợp lệ.
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
      <TopAppBar
        variant="subpage"
        title="Tiến độ và hoạt động"
        onBack={onBack}
        rightActions={[
          {
            key: 'refresh',
            icon: 'Refresh',
            accessibilityLabel: 'Tải lại dữ liệu',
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
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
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
              { key: 'progress', label: 'Tiến độ' },
              { key: 'activity', label: 'Hoạt động' },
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
                style={[
                  styles.segmentButton,
                  active
                    ? { backgroundColor: colors.brandPrimary }
                    : { backgroundColor: 'transparent' },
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
                label="Thử lại"
                onPress={handleRefresh}
                testID={`${testID}-retry`}
              />
            ) : null}
          </View>
        ) : null}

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
                      {option} ngày
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {progressQuery.isLoading ? (
              <View style={styles.centeredState}>
                <ActivityIndicator color={colors.brandPrimary} />
                <AppText variant="bodySmall" tone="muted">
                  Đang tải số liệu tiến độ…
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
                      Hoàn thành
                    </AppText>
                    <AppText
                      variant="displayMedium"
                      color={colors.successFg}
                      selectable
                      style={styles.tabular}>
                      {progress.completionRatePercent}%
                    </AppText>
                    <AppText variant="microCaption" tone="secondary" style={styles.tabular}>
                      {progress.doneTasks}/{progress.totalTasks} thẻ
                    </AppText>
                  </View>

                  <View
                    testID={`${testID}-kpi-in-progress`}
                    style={[
                      styles.kpiCard,
                      { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                    ]}>
                    <AppText variant="microCaption" tone="muted">
                      Đang thực hiện
                    </AppText>
                    <AppText
                      variant="displayMedium"
                      color={colors.infoFg}
                      selectable
                      style={styles.tabular}>
                      {progress.inProgressTasks + progress.inReviewTasks}
                    </AppText>
                    <AppText variant="microCaption" tone="secondary" style={styles.tabular}>
                      {progress.inProgressTasks} làm · {progress.inReviewTasks} duyệt
                    </AppText>
                  </View>

                  <View
                    testID={`${testID}-kpi-todo`}
                    style={[
                      styles.kpiCard,
                      { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                    ]}>
                    <AppText variant="microCaption" tone="muted">
                      Cần làm
                    </AppText>
                    <AppText
                      variant="displayMedium"
                      color={colors.statusTodo}
                      selectable
                      style={styles.tabular}>
                      {progress.todoTasks}
                    </AppText>
                    <AppText variant="microCaption" tone="secondary" style={styles.tabular}>
                      {progress.pendingTasks} đang mở
                    </AppText>
                  </View>

                  <View
                    testID={`${testID}-kpi-attention`}
                    style={[
                      styles.kpiCard,
                      { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                    ]}>
                    <AppText variant="microCaption" tone="muted">
                      Cần chú ý
                    </AppText>
                    <AppText
                      variant="displayMedium"
                      color={progress.overdueTasks > 0 ? colors.dangerFg : colors.warningFg}
                      selectable
                      style={styles.tabular}>
                      {progress.overdueTasks + progress.unassignedTasks}
                    </AppText>
                    <AppText variant="microCaption" tone="secondary" style={styles.tabular}>
                      {progress.overdueTasks} trễ · {progress.unassignedTasks} chưa giao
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
                    Trạng thái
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
                      Thẻ mới và đã xong trong {days} ngày
                    </AppText>
                    <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                      Tối đa {maxDailyValue}
                    </AppText>
                  </View>

                  <View style={styles.legendWrap}>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: colors.brandCyan }]} />
                      <AppText variant="microCaption" tone="secondary">
                        Tạo mới
                      </AppText>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: colors.statusDone }]} />
                      <AppText variant="microCaption" tone="secondary">
                        Hoàn thành
                      </AppText>
                    </View>
                    {totalGitAutoMoves > 0 ? (
                      <Badge
                        label={`Git tự chuyển: ${totalGitAutoMoves}`}
                        tone="violet"
                        size="sm"
                      />
                    ) : null}
                  </View>

                  {series.length === 0 ? (
                    <AppText variant="bodySmall" tone="muted">
                      Chưa có dữ liệu biến động trong khoảng thời gian này.
                    </AppText>
                  ) : (
                    <ScrollView
                      horizontal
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
                            accessibilityLabel={`${formatShortDay(point.date)}: ${point.createdCount} tạo mới, ${point.completedCount} hoàn thành`}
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
                      Theo mức độ ưu tiên
                    </AppText>
                    <View style={styles.breakdownList}>
                      {progress.priorities.map((metric) => (
                        <View key={metric.priority} style={styles.breakdownRow}>
                          <Badge
                            label={formatPriorityLabel(metric.priority)}
                            tone={priorityTone(metric.priority)}
                            size="sm"
                          />
                          <AppText
                            variant="bodySmall"
                            tone="secondary"
                            style={styles.tabular}>
                            {metric.doneCount}/{metric.totalCount} xong · {metric.pendingCount} mở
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
                  Đang tải lịch sử hoạt động…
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
                  Chưa có hoạt động nào trên bảng này.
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
                          {formatActivityAction(item)}
                        </AppText>
                        {item.changedFields.length > 0 ? (
                          <AppText variant="microCaption" tone="muted">
                            Trường thay đổi: {item.changedFields.join(', ')}
                          </AppText>
                        ) : null}
                        <View style={styles.activityMeta}>
                          <AppText variant="microCaption" tone="muted">
                            {formatRelativeTime(item.createdAt, 'vi')}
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
                label="Xem thêm hoạt động"
                loading={activityQuery.isFetchingNextPage}
                onPress={() => void activityQuery.fetchNextPage()}
                testID={`${testID}-activity-load-more`}
              />
            ) : null}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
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
