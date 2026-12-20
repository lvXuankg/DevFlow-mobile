import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  computeGanttBarLayout,
  computeTodayLineOffset,
  formatDateRangeLabel,
  formatDayMonth,
  getDayColumnWidth,
  getTimelineWindow,
  getWeekdayShortLabel,
  isSameLocalDay,
  partitionScheduledTasks,
  scheduleTaskToTaskListItem,
  shiftTimelineAnchor,
  toLocalDayStart,
  type TimelineZoom,
} from '@/components/board/board-schedule-math';
import { AppText, Avatar, Badge, Button, Icon, type AvatarTone, type BadgeTone } from '@/components/ui';
import { getCurrentLocale } from '@/i18n';
import { boardApi } from '@/lib/board-api';
import { filterBoardTasks, isTaskOverdue } from '@/lib/board-filters';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { COMPONENT_RADIUS, RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type {
  ActiveBoardFilters,
  BoardScheduleTaskItem,
  ColumnResponse,
  ColumnStatusCategory,
} from '@/types/board';
import type { WorkspaceMemberSummary } from '@/types/task';

export interface BoardTimelineViewProps {
  boardId: string;
  columns: readonly ColumnResponse[];
  members: readonly WorkspaceMemberSummary[];
  filters: ActiveBoardFilters;
  readOnly?: boolean;
  offline?: boolean;
  onOpenTask: (taskId: string) => void;
  onEditSchedule?: (taskId: string) => void;
  testID?: string;
}

const ZOOM_OPTIONS: readonly { key: TimelineZoom; labelVi: string; labelEn: string }[] = [
  { key: 'week', labelVi: 'Tuần', labelEn: 'Week' },
  { key: 'twoWeeks', labelVi: '2 Tuần', labelEn: '2 Weeks' },
  { key: 'month', labelVi: 'Tháng', labelEn: 'Month' },
];

const AVATAR_TONES: readonly AvatarTone[] = ['indigo', 'sky', 'violet', 'emerald'];

function getAvatarToneForId(id: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getStatusBarPalette(
  status: ColumnStatusCategory,
  colors: ReturnType<typeof useDevFlowTheme>['colors'],
): { bg: string; border: string; accent: string; badgeTone: BadgeTone } {
  switch (status) {
    case 'TODO':
      return {
        bg: colors.bgSurfaceInteractive,
        border: colors.borderStrong,
        accent: colors.statusTodo,
        badgeTone: 'neutral',
      };
    case 'IN_PROGRESS':
      return {
        bg: colors.infoBg,
        border: colors.statusInProgress,
        accent: colors.statusInProgress,
        badgeTone: 'info',
      };
    case 'IN_REVIEW':
      return {
        bg: colors.brandVioletSubtle,
        border: colors.statusInReview,
        accent: colors.statusInReview,
        badgeTone: 'violet',
      };
    case 'DONE':
      return {
        bg: colors.successBg,
        border: colors.statusDone,
        accent: colors.statusDone,
        badgeTone: 'success',
      };
  }
}

export function BoardTimelineView({
  boardId,
  columns,
  members,
  filters,
  readOnly = false,
  offline = false,
  onOpenTask,
  onEditSchedule,
  testID = 'board-timeline-view',
}: BoardTimelineViewProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = getCurrentLocale();
  const insets = useSafeAreaInsets();

  const [zoom, setZoom] = useState<TimelineZoom>('twoWeeks');
  const [anchorDate, setAnchorDate] = useState<Date>(() => toLocalDayStart(new Date()));

  const today = useMemo(() => toLocalDayStart(new Date()), []);
  const window = useMemo(() => getTimelineWindow(anchorDate, zoom), [anchorDate, zoom]);
  const dayWidth = getDayColumnWidth(zoom);
  const timelineWidth = window.totalDays * dayWidth;
  const todayLineOffset = useMemo(
    () => computeTodayLineOffset(window.fromDate, window.totalDays, dayWidth, today),
    [dayWidth, today, window.fromDate, window.totalDays],
  );

  const scheduleQuery = useQuery({
    queryKey: queryKeys.boards.schedule(boardId, window.fromIso, window.toIso),
    queryFn: ({ signal }) =>
      boardApi.getBoardSchedule(
        boardId,
        { from: window.fromIso, to: window.toIso },
        signal,
      ),
    enabled: Boolean(boardId),
    staleTime: 30_000,
  });

  const columnById = useMemo(() => {
    const map = new Map<string, ColumnResponse>();
    for (const column of columns) {
      map.set(column.id, column);
    }
    return map;
  }, [columns]);

  const memberById = useMemo(() => {
    const map = new Map<string, WorkspaceMemberSummary>();
    for (const member of members) {
      map.set(member.userId, member);
    }
    return map;
  }, [members]);

  const filteredTasks = useMemo<BoardScheduleTaskItem[]>(() => {
    const rawTasks = scheduleQuery.data?.tasks ?? [];
    if (rawTasks.length === 0) {
      return [];
    }
    const scheduleById = new Map<string, BoardScheduleTaskItem>();
    const listItems = rawTasks.map((task) => {
      scheduleById.set(task.id, task);
      return scheduleTaskToTaskListItem(task);
    });
    const matched = filterBoardTasks(listItems, filters);
    const out: BoardScheduleTaskItem[] = [];
    for (const item of matched) {
      const original = scheduleById.get(item.id);
      if (original) {
        out.push(original);
      }
    }
    return out;
  }, [filters, scheduleQuery.data?.tasks]);

  const { scheduled, unscheduled } = useMemo(
    () => partitionScheduledTasks(filteredTasks),
    [filteredTasks],
  );

  const visibleBars = useMemo(() => {
    const rows: {
      task: BoardScheduleTaskItem;
      layout: NonNullable<ReturnType<typeof computeGanttBarLayout>>;
      overdue: boolean;
    }[] = [];

    for (const task of scheduled) {
      const layout = computeGanttBarLayout(task, window.fromDate, window.totalDays, dayWidth);
      if (!layout) {
        continue;
      }
      rows.push({
        task,
        layout,
        overdue: isTaskOverdue({ dueDate: task.dueDate, statusCategory: task.statusCategory }),
      });
    }
    return rows;
  }, [dayWidth, scheduled, window.fromDate, window.totalDays]);

  const canEditSchedule = !readOnly && !offline && Boolean(onEditSchedule);

  const handleTapTask = useCallback(
    (taskId: string) => {
      if (canEditSchedule && onEditSchedule) {
        onEditSchedule(taskId);
        return;
      }
      onOpenTask(taskId);
    },
    [canEditSchedule, onEditSchedule, onOpenTask],
  );

  const handleShift = (direction: -1 | 1) => {
    setAnchorDate((current) => shiftTimelineAnchor(current, zoom, direction));
  };

  const handleJumpToday = () => {
    setAnchorDate(toLocalDayStart(new Date()));
  };

  const rangeLabel = formatDateRangeLabel(window.fromDate, window.toDate, locale);
  const errorMessage =
    scheduleQuery.error instanceof ApiError
      ? scheduleQuery.error.message
      : scheduleQuery.error instanceof Error
        ? scheduleQuery.error.message
        : t('errors.unknown');

  const unscheduledServerTotal = Math.max(
    unscheduled.length,
    scheduleQuery.data?.unscheduledCount ?? 0,
  );

  return (
    <ScrollView
      testID={testID}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.container,
        { paddingBottom: 32 + Math.max(insets.bottom, SPACING.md) },
      ]}>
      <View
        style={[
          styles.toolbarCard,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.rangeNavRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={locale === 'en' ? 'Previous range' : 'Khoảng trước'}
            onPress={() => handleShift(-1)}
            testID={`${testID}-prev`}
            style={[
              styles.iconNavButton,
              {
                backgroundColor: colors.bgSurfaceElevated,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="ChevronLeft" size={18} color={colors.textPrimary} />
          </Pressable>

          <AppText
            variant="cardTitle"
            tone="primary"
            numberOfLines={1}
            style={[styles.rangeLabel, styles.tabularText]}
            testID={`${testID}-range-label`}>
            {rangeLabel}
          </AppText>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={locale === 'en' ? 'Next range' : 'Khoảng sau'}
            onPress={() => handleShift(1)}
            testID={`${testID}-next`}
            style={[
              styles.iconNavButton,
              {
                backgroundColor: colors.bgSurfaceElevated,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="ChevronRight" size={18} color={colors.textPrimary} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={handleJumpToday}
            testID={`${testID}-today-btn`}
            style={[
              styles.todayChip,
              {
                backgroundColor: colors.brandPrimarySubtle,
                borderColor: colors.brandPrimary,
              },
            ]}>
            <AppText variant="labelSmall" color={colors.brandPrimary}>
              {t('board.timeline.today')}
            </AppText>
          </Pressable>
        </View>

        <View
          style={[
            styles.zoomSwitcher,
            { backgroundColor: colors.bgSurfaceInteractive },
          ]}>
          {ZOOM_OPTIONS.map((option) => {
            const isActive = zoom === option.key;
            return (
              <Pressable
                key={option.key}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                onPress={() => setZoom(option.key)}
                testID={`${testID}-zoom-${option.key}`}
                style={[
                  styles.zoomPill,
                  isActive ? { backgroundColor: colors.brandPrimary } : null,
                ]}>
                <AppText
                  variant="labelSmall"
                  color={isActive ? colors.textOnBrand : colors.textSecondary}
                  numberOfLines={1}>
                  {locale === 'en' ? option.labelEn : option.labelVi}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <AppText variant="microCaption" tone="muted">
          {t('board.timeline.hint')}
        </AppText>
      </View>

      {scheduleQuery.data?.truncated ? (
        <View
          style={[
            styles.noticeBanner,
            {
              backgroundColor: colors.warningBg,
              borderColor: colors.warningFg,
            },
          ]}>
          <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
          <AppText variant="microCaption" color={colors.warningFg} style={styles.flexText}>
            {locale === 'en'
              ? 'Showing partial schedule due to board size limit.'
              : 'Đang hiển thị một phần lịch trình do giới hạn kích thước bảng.'}
          </AppText>
        </View>
      ) : null}

      {scheduleQuery.isLoading ? (
        <View
          testID={`${testID}-loading`}
          style={[
            styles.stateCard,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <ActivityIndicator size="small" color={colors.brandPrimary} />
          <AppText variant="bodySmall" tone="muted">
            {t('common.loading')}
          </AppText>
        </View>
      ) : scheduleQuery.isError ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[
            styles.stateCard,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertCircle" size={24} color={colors.dangerFg} />
          <AppText variant="bodySmall" color={colors.dangerFg} style={styles.centerText}>
            {errorMessage}
          </AppText>
          <Button
            variant="secondary"
            size="sm"
            label={t('common.retry')}
            onPress={() => {
              void scheduleQuery.refetch();
            }}
            testID={`${testID}-retry`}
          />
        </View>
      ) : (
        <>
          <View
            style={[
              styles.ganttCard,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator
              nestedScrollEnabled
              testID={`${testID}-horizontal-scroll`}>
              <View style={{ width: timelineWidth }}>
                <View
                  style={[
                    styles.dateHeaderRow,
                    {
                      borderBottomColor: colors.borderSubtle,
                      backgroundColor: colors.bgSurfaceColumn,
                    },
                  ]}>
                  {window.days.map((day) => {
                    const isToday = isSameLocalDay(day, today);
                    const isWeekend = day.getDay() === 0 || day.getDay() === 6;
                    return (
                      <View
                        key={formatDayMonth(day)}
                        style={[
                          styles.dateHeaderCell,
                          {
                            width: dayWidth,
                            borderRightColor: colors.borderSubtle,
                            backgroundColor: isToday
                              ? colors.brandPrimarySubtle
                              : isWeekend
                                ? colors.bgSurfaceInteractive
                                : 'transparent',
                          },
                        ]}>
                        <AppText
                          variant="eyebrow"
                          color={isToday ? colors.brandPrimary : colors.textMuted}
                          numberOfLines={1}>
                          {getWeekdayShortLabel(day, locale)}
                        </AppText>
                        <AppText
                          variant="microCaption"
                          color={isToday ? colors.brandPrimary : colors.textSecondary}
                          style={styles.tabularText}
                          numberOfLines={1}>
                          {formatDayMonth(day)}
                        </AppText>
                      </View>
                    );
                  })}
                </View>

                <View style={[styles.barsCanvas, { minHeight: Math.max(visibleBars.length * 52, 120) }]}>
                  {window.days.map((day, idx) => (
                    <View
                      key={`grid-${formatDayMonth(day)}`}
                      pointerEvents="none"
                      style={[
                        styles.gridLine,
                        {
                          left: idx * dayWidth,
                          width: dayWidth,
                          borderRightColor: colors.borderSubtle,
                          backgroundColor:
                            day.getDay() === 0 || day.getDay() === 6
                              ? colors.bgCanvas
                              : 'transparent',
                          opacity: day.getDay() === 0 || day.getDay() === 6 ? 0.45 : 1,
                        },
                      ]}
                    />
                  ))}

                  {todayLineOffset !== null ? (
                    <View
                      pointerEvents="none"
                      testID={`${testID}-today-line`}
                      style={[
                        styles.todayLine,
                        {
                          left: todayLineOffset - 1,
                          backgroundColor: colors.brandPrimary,
                        },
                      ]}>
                      <View
                        style={[
                          styles.todayDot,
                          { backgroundColor: colors.brandPrimary },
                        ]}
                      />
                    </View>
                  ) : null}

                  {visibleBars.length === 0 ? (
                    <View style={styles.emptyTimelineArea} testID={`${testID}-empty-bars`}>
                      <AppText variant="bodySmall" tone="muted">
                        {locale === 'en'
                          ? 'No scheduled tasks in this date range.'
                          : 'Không có công việc nào trong khoảng thời gian này.'}
                      </AppText>
                    </View>
                  ) : (
                    visibleBars.map(({ task, layout, overdue }) => {
                      const palette = getStatusBarPalette(task.statusCategory, colors);
                      const member = task.assigneeId
                        ? memberById.get(task.assigneeId)
                        : undefined;
                      const barLeft = layout.left + (layout.clippedStart ? 0 : 2);
                      const barWidth = Math.max(
                        layout.width - (layout.clippedStart ? 0 : 2) - (layout.clippedEnd ? 0 : 2),
                        24,
                      );
                      const showLabelOutside = barWidth < 120;

                      return (
                        <View key={task.id} style={styles.barRow}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${task.taskKey} ${task.title}`}
                            onPress={() => handleTapTask(task.id)}
                            testID={`${testID}-bar-${task.id}`}
                            style={[
                              styles.ganttBar,
                              {
                                left: barLeft,
                                width: barWidth,
                                backgroundColor: palette.bg,
                                borderColor: overdue ? colors.dangerFg : palette.border,
                                borderLeftColor: overdue ? colors.dangerFg : palette.accent,
                                borderLeftWidth: layout.clippedStart ? 1 : 4,
                                borderTopLeftRadius: layout.clippedStart
                                  ? 0
                                  : layout.isMilestone
                                    ? RADIUS.full
                                    : RADIUS.sm,
                                borderBottomLeftRadius: layout.clippedStart
                                  ? 0
                                  : layout.isMilestone
                                    ? RADIUS.full
                                    : RADIUS.sm,
                                borderTopRightRadius: layout.clippedEnd
                                  ? 0
                                  : layout.isMilestone
                                    ? RADIUS.full
                                    : RADIUS.sm,
                                borderBottomRightRadius: layout.clippedEnd
                                  ? 0
                                  : layout.isMilestone
                                    ? RADIUS.full
                                    : RADIUS.sm,
                              },
                            ]}>
                            {layout.isMilestone ? (
                              <View
                                style={[
                                  styles.milestoneDiamond,
                                  {
                                    backgroundColor: overdue
                                      ? colors.dangerFg
                                      : palette.accent,
                                  },
                                ]}
                              />
                            ) : null}

                            {!showLabelOutside ? (
                              <View style={styles.barInnerContent}>
                                {overdue ? (
                                  <Icon
                                    name="AlertCircle"
                                    size={12}
                                    color={colors.dangerFg}
                                  />
                                ) : null}
                                <AppText
                                  variant="monoKey"
                                  color={overdue ? colors.dangerFg : colors.textPrimary}
                                  numberOfLines={1}>
                                  {task.taskKey}
                                </AppText>
                                <AppText
                                  variant="microCaption"
                                  color={colors.textSecondary}
                                  numberOfLines={1}
                                  ellipsizeMode="tail"
                                  style={styles.barTitle}>
                                  {task.title}
                                </AppText>
                                {member ? (
                                  <Avatar
                                    name={member.fullName}
                                    uri={member.avatarUrl}
                                    size="xs"
                                    tone={getAvatarToneForId(member.userId)}
                                  />
                                ) : null}
                              </View>
                            ) : null}
                          </Pressable>

                          {showLabelOutside ? (
                            <Pressable
                              onPress={() => handleTapTask(task.id)}
                              style={[
                                styles.outsideBarLabel,
                                {
                                  left:
                                    barLeft + barWidth + 140 <= timelineWidth
                                      ? barLeft + barWidth + 6
                                      : Math.max(4, barLeft - 140),
                                },
                              ]}>
                              {overdue ? (
                                <Icon name="AlertCircle" size={12} color={colors.dangerFg} />
                              ) : null}
                              <AppText
                                variant="monoKey"
                                color={overdue ? colors.dangerFg : colors.textPrimary}
                                numberOfLines={1}>
                                {task.taskKey}
                              </AppText>
                              <AppText
                                variant="microCaption"
                                color={colors.textSecondary}
                                numberOfLines={1}
                                ellipsizeMode="tail"
                                style={styles.outsideTitle}>
                                {task.title}
                              </AppText>
                              {member ? (
                                <Avatar
                                  name={member.fullName}
                                  uri={member.avatarUrl}
                                  size="xs"
                                  tone={getAvatarToneForId(member.userId)}
                                />
                              ) : null}
                            </Pressable>
                          ) : null}
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            </ScrollView>
          </View>

          <View style={styles.unscheduledSection} testID={`${testID}-unscheduled-section`}>
            <View style={styles.sectionHeader}>
              <AppText variant="headingSmall" tone="primary" style={styles.tabularText}>
                {t('board.timeline.unscheduled', { count: unscheduledServerTotal })}
              </AppText>
            </View>

            {unscheduled.length === 0 ? (
              <View
                style={[
                  styles.unscheduledEmptyCard,
                  {
                    backgroundColor: colors.bgSurface,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <AppText variant="bodySmall" tone="muted">
                  {unscheduledServerTotal > 0
                    ? locale === 'en'
                      ? `${unscheduledServerTotal} unscheduled tasks reported on this board.`
                      : `Có ${unscheduledServerTotal} thẻ chưa xếp lịch trên bảng này.`
                    : locale === 'en'
                      ? 'All visible tasks have schedule dates.'
                      : 'Tất cả thẻ hiện tại đã được xếp lịch.'}
                </AppText>
              </View>
            ) : (
              <View style={styles.unscheduledList}>
                {unscheduled.map((task) => {
                  const column = columnById.get(task.columnId);
                  const palette = getStatusBarPalette(task.statusCategory, colors);
                  const member = task.assigneeId ? memberById.get(task.assigneeId) : undefined;
                  return (
                    <Pressable
                      key={task.id}
                      accessibilityRole="button"
                      onPress={() => handleTapTask(task.id)}
                      testID={`${testID}-unscheduled-${task.id}`}
                      style={[
                        styles.unscheduledRow,
                        {
                          backgroundColor: colors.bgSurface,
                          borderColor: colors.borderSubtle,
                        },
                      ]}>
                      <View style={styles.unscheduledLeft}>
                        <View style={styles.unscheduledMeta}>
                          <AppText variant="monoKey" tone="brand">
                            {task.taskKey}
                          </AppText>
                          <Badge
                            label={column?.name ?? task.columnName}
                            tone={palette.badgeTone}
                            size="sm"
                          />
                        </View>
                        <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                          {task.title}
                        </AppText>
                      </View>
                      <View style={styles.unscheduledRight}>
                        {member ? (
                          <Avatar
                            name={member.fullName}
                            uri={member.avatarUrl}
                            size="sm"
                            tone={getAvatarToneForId(member.userId)}
                          />
                        ) : null}
                        <Icon name="ChevronRight" size={16} color={colors.textMuted} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  toolbarCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 10,
    borderCurve: 'continuous',
  },
  rangeNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconNavButton: {
    width: 34,
    height: 34,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  rangeLabel: {
    flex: 1,
    textAlign: 'center',
  },
  todayChip: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  zoomSwitcher: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: COMPONENT_RADIUS.switcher,
    gap: 4,
    borderCurve: 'continuous',
  },
  zoomPill: {
    flex: 1,
    minHeight: 32,
    borderRadius: COMPONENT_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  stateCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    padding: SPACING.xl,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  centerText: {
    textAlign: 'center',
  },
  flexText: {
    flex: 1,
  },
  ganttCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
  dateHeaderRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    height: 44,
  },
  dateHeaderCell: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: StyleSheet.hairlineWidth,
    gap: 1,
  },
  barsCanvas: {
    position: 'relative',
    paddingVertical: 8,
  },
  gridLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  todayLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    zIndex: 10,
    alignItems: 'center',
  },
  todayDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
    marginTop: -4,
  },
  emptyTimelineArea: {
    paddingVertical: SPACING['2xl'],
    paddingHorizontal: SPACING.lg,
  },
  barRow: {
    height: 52,
    justifyContent: 'center',
    position: 'relative',
  },
  ganttBar: {
    position: 'absolute',
    height: 36,
    borderWidth: 1,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
    borderCurve: 'continuous',
  },
  milestoneDiamond: {
    width: 10,
    height: 10,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
    marginRight: 4,
    flexShrink: 0,
  },
  barInnerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  barTitle: {
    flex: 1,
    minWidth: 0,
  },
  outsideBarLabel: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 150,
    zIndex: 6,
  },
  outsideTitle: {
    maxWidth: 74,
  },
  unscheduledSection: {
    gap: SPACING.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  unscheduledEmptyCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    borderCurve: 'continuous',
  },
  unscheduledList: {
    gap: SPACING.sm,
  },
  unscheduledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  unscheduledLeft: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  unscheduledMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unscheduledRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
});
