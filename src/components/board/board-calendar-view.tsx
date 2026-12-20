import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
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
  buildCalendarMonthGrid,
  buildCalendarWeekGrid,
  CALENDAR_WEEKDAY_LABELS_EN,
  CALENDAR_WEEKDAY_LABELS_VI,
  formatAgendaDayLabel,
  formatDateRangeLabel,
  formatLocalDateKey,
  formatMonthYearLabel,
  groupTasksByLocalDayKey,
  isSameLocalDay,
  scheduleTaskToTaskListItem,
  shiftCalendarAnchor,
  toLocalDayStart,
  type CalendarMode,
} from '@/components/board/board-schedule-math';
import { TaskListRow, type TaskListRowAssignee } from '@/components/molecules/task-list-row';
import { AppText, Badge, Button, Icon, type AvatarTone, type BadgeTone } from '@/components/ui';
import { formatShortDate, getCurrentLocale } from '@/i18n';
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
  TaskPriority,
} from '@/types/board';
import type { WorkspaceMemberSummary } from '@/types/task';

export interface BoardCalendarViewProps {
  boardId: string;
  columns: readonly ColumnResponse[];
  members: readonly WorkspaceMemberSummary[];
  filters: ActiveBoardFilters;
  readOnly?: boolean;
  offline?: boolean;
  onOpenTask: (taskId: string) => void;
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

function getTaskDotColor(
  task: BoardScheduleTaskItem,
  colors: ReturnType<typeof useDevFlowTheme>['colors'],
): string {
  if (
    isTaskOverdue({ dueDate: task.dueDate, statusCategory: task.statusCategory }) ||
    task.priority === 'URGENT'
  ) {
    return colors.dangerFg;
  }
  switch (task.statusCategory) {
    case 'DONE':
      return colors.statusDone;
    case 'IN_REVIEW':
      return colors.statusInReview;
    case 'IN_PROGRESS':
      return colors.statusInProgress;
    case 'TODO':
      return colors.statusTodo;
  }
}

export function BoardCalendarView({
  boardId,
  columns,
  members,
  filters,
  onOpenTask,
  testID = 'board-calendar-view',
}: BoardCalendarViewProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = getCurrentLocale();
  const insets = useSafeAreaInsets();

  const today = useMemo(() => toLocalDayStart(new Date()), []);
  const [mode, setMode] = useState<CalendarMode>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(today);
  const [selectedDate, setSelectedDate] = useState<Date>(today);

  const grid = useMemo(
    () =>
      mode === 'month'
        ? buildCalendarMonthGrid(anchorDate, today)
        : buildCalendarWeekGrid(anchorDate, today),
    [anchorDate, mode, today],
  );

  const allGridDays = useMemo(() => grid.weeks.flat(), [grid.weeks]);
  const scheduleQuery = useQuery({
    queryKey: queryKeys.boards.schedule(boardId, grid.fromIso, grid.toIso),
    queryFn: ({ signal }) =>
      boardApi.getBoardSchedule(
        boardId,
        { from: grid.fromIso, to: grid.toIso },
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
    const byId = new Map<string, BoardScheduleTaskItem>();
    const listItems = rawTasks.map((task) => {
      byId.set(task.id, task);
      return scheduleTaskToTaskListItem(task);
    });
    const matched = filterBoardTasks(listItems, filters);
    const out: BoardScheduleTaskItem[] = [];
    for (const item of matched) {
      const original = byId.get(item.id);
      if (original) {
        out.push(original);
      }
    }
    return out;
  }, [filters, scheduleQuery.data?.tasks]);

  const tasksByDayKey = useMemo(
    () =>
      groupTasksByLocalDayKey(
        filteredTasks,
        allGridDays.map((cell) => cell.date),
      ),
    [allGridDays, filteredTasks],
  );

  const selectedDayKey = formatLocalDateKey(selectedDate);
  const selectedDayTasks = useMemo(() => {
    const inGrid = tasksByDayKey.get(selectedDayKey);
    if (inGrid) {
      return inGrid;
    }
    // Fallback if selected day is outside currently navigated range.
    const out = groupTasksByLocalDayKey(filteredTasks, [selectedDate]);
    return out.get(selectedDayKey) ?? [];
  }, [filteredTasks, selectedDate, selectedDayKey, tasksByDayKey]);

  const weekdayLabels =
    locale === 'en' ? CALENDAR_WEEKDAY_LABELS_EN : CALENDAR_WEEKDAY_LABELS_VI;

  const headerLabel =
    mode === 'month'
      ? formatMonthYearLabel(anchorDate, locale)
      : formatDateRangeLabel(grid.fromDate, grid.toDate, locale);

  const handleShift = (direction: -1 | 1) => {
    setAnchorDate((current) => shiftCalendarAnchor(current, mode, direction));
  };

  const handleToday = () => {
    const nowDay = toLocalDayStart(new Date());
    setAnchorDate(nowDay);
    setSelectedDate(nowDay);
  };

  const priorityLabel = (priority: TaskPriority): string => {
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
  };

  const errorMessage =
    scheduleQuery.error instanceof ApiError
      ? scheduleQuery.error.message
      : scheduleQuery.error instanceof Error
        ? scheduleQuery.error.message
        : t('errors.unknown');

  return (
    <ScrollView
      testID={testID}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.container,
        { paddingBottom: 32 + Math.max(insets.bottom, SPACING.md) },
      ]}>
      <View style={styles.toolbarRow}>
        <View
          style={[
            styles.modeToggle,
            { backgroundColor: colors.bgSurfaceInteractive },
          ]}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: mode === 'month' }}
            onPress={() => setMode('month')}
            testID={`${testID}-mode-month`}
            style={[
              styles.modePill,
              mode === 'month' ? { backgroundColor: colors.brandPrimary } : null,
            ]}>
            <AppText
              variant="labelSmall"
              color={mode === 'month' ? colors.textOnBrand : colors.textSecondary}>
              {t('board.calendar.modeMonth')}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: mode === 'week' }}
            onPress={() => setMode('week')}
            testID={`${testID}-mode-week`}
            style={[
              styles.modePill,
              mode === 'week' ? { backgroundColor: colors.brandPrimary } : null,
            ]}>
            <AppText
              variant="labelSmall"
              color={mode === 'week' ? colors.textOnBrand : colors.textSecondary}>
              {t('board.calendar.modeWeek')}
            </AppText>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={handleToday}
          testID={`${testID}-today-btn`}
          style={[
            styles.todayChip,
            {
              backgroundColor: colors.brandPrimarySubtle,
              borderColor: colors.brandPrimary,
            },
          ]}>
          <AppText variant="labelSmall" color={colors.brandPrimary}>
            {t('board.calendar.today')}
          </AppText>
        </Pressable>
      </View>

      <View
        style={[
          styles.calendarCard,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.monthHeaderRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={locale === 'en' ? 'Previous period' : 'Kỳ trước'}
            onPress={() => handleShift(-1)}
            testID={`${testID}-prev`}
            style={[
              styles.navButton,
              {
                backgroundColor: colors.bgSurfaceElevated,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="ChevronLeft" size={18} color={colors.textPrimary} />
          </Pressable>

          <AppText
            variant="headingSmall"
            tone="primary"
            numberOfLines={1}
            style={styles.tabularText}
            testID={`${testID}-period-label`}>
            {headerLabel}
          </AppText>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={locale === 'en' ? 'Next period' : 'Kỳ sau'}
            onPress={() => handleShift(1)}
            testID={`${testID}-next`}
            style={[
              styles.navButton,
              {
                backgroundColor: colors.bgSurfaceElevated,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="ChevronRight" size={18} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.weekdayRow} testID={`${testID}-weekdays`}>
          {weekdayLabels.map((label, idx) => (
            <View key={label} style={styles.weekdayCell}>
              <AppText
                variant="microCaption"
                color={idx >= 5 ? colors.textDisabled : colors.textMuted}
                testID={`${testID}-weekday-${idx}`}>
                {label}
              </AppText>
            </View>
          ))}
        </View>

        <View style={styles.weeksStack}>
          {grid.weeks.map((week, weekIdx) => (
            <View
              key={`week-${weekIdx}-${week[0]?.key ?? weekIdx}`}
              testID={`${testID}-week-row-${weekIdx}`}
              style={styles.weekRow}>
              {week.map((cell) => {
                const isSelected = isSameLocalDay(cell.date, selectedDate);
                const dayTasks = tasksByDayKey.get(cell.key) ?? [];
                const visibleDots = dayTasks.slice(0, 3);
                const overflowCount = Math.max(0, dayTasks.length - 3);

                return (
                  <Pressable
                    key={cell.key}
                    accessibilityRole="button"
                    accessibilityLabel={`${cell.key}, ${dayTasks.length}`}
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setSelectedDate(cell.date)}
                    testID={`${testID}-day-${cell.key}`}
                    style={[
                      styles.dayCell,
                      {
                        backgroundColor: isSelected
                          ? colors.brandPrimarySubtle
                          : 'transparent',
                        borderColor: isSelected
                          ? colors.brandPrimary
                          : cell.isToday
                            ? colors.borderStrong
                            : 'transparent',
                        opacity: mode === 'month' && !cell.inCurrentMonth ? 0.42 : 1,
                      },
                    ]}>
                    <View
                      style={[
                        styles.dayNumberCircle,
                        cell.isToday && !isSelected
                          ? {
                              backgroundColor: colors.bgSurfaceInteractive,
                              borderColor: colors.brandPrimary,
                              borderWidth: 1,
                            }
                          : isSelected
                            ? { backgroundColor: colors.brandPrimary }
                            : null,
                      ]}>
                      <AppText
                        variant="labelSmall"
                        color={
                          isSelected
                            ? colors.textOnBrand
                            : cell.isToday
                              ? colors.brandPrimary
                              : cell.isWeekend
                                ? colors.textMuted
                                : colors.textPrimary
                        }
                        style={styles.tabularText}>
                        {cell.dayOfMonth}
                      </AppText>
                    </View>

                    <View style={styles.dotsRow}>
                      {visibleDots.map((task) => (
                        <View
                          key={`${cell.key}-${task.id}`}
                          testID={`${testID}-dot-${cell.key}-${task.id}`}
                          style={[
                            styles.dot,
                            { backgroundColor: getTaskDotColor(task, colors) },
                          ]}
                        />
                      ))}
                      {overflowCount > 0 ? (
                        <AppText
                          variant="eyebrow"
                          color={colors.textMuted}
                          style={styles.overflowText}
                          testID={`${testID}-overflow-${cell.key}`}>
                          +{overflowCount}
                        </AppText>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      </View>

      {scheduleQuery.isLoading ? (
        <View style={styles.inlineStatus} testID={`${testID}-loading`}>
          <ActivityIndicator size="small" color={colors.brandPrimary} />
          <AppText variant="bodySmall" tone="muted">
            {t('common.loading')}
          </AppText>
        </View>
      ) : null}

      {scheduleQuery.isError ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
          <AppText variant="bodySmall" color={colors.dangerFg} style={styles.flexText}>
            {errorMessage}
          </AppText>
          <Button
            variant="secondary"
            size="sm"
            label={t('common.retry')}
            onPress={() => {
              void scheduleQuery.refetch();
            }}
          />
        </View>
      ) : null}

      <View style={styles.agendaSection} testID={`${testID}-agenda`}>
        <View style={styles.agendaHeader}>
          <AppText
            variant="headingSmall"
            tone="primary"
            testID={`${testID}-agenda-title`}>
            {formatAgendaDayLabel(selectedDate, locale)}
          </AppText>
          <Badge
            label={t('board.switcher.taskCount', { count: selectedDayTasks.length })}
            tone={selectedDayTasks.length > 0 ? 'brand' : 'neutral'}
            size="sm"
            testID={`${testID}-agenda-count`}
          />
        </View>

        {selectedDayTasks.length === 0 ? (
          <View
            testID={`${testID}-agenda-empty`}
            style={[
              styles.emptyAgendaCard,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="Calendar" size={24} color={colors.textMuted} />
            <AppText variant="bodySmall" tone="muted" style={styles.centerText}>
              {t('board.calendar.emptyDay')}
            </AppText>
          </View>
        ) : (
          <View style={styles.agendaList}>
            {selectedDayTasks.map((task) => {
              const column = columnById.get(task.columnId);
              const member = task.assigneeId ? memberById.get(task.assigneeId) : undefined;
              const assignee: TaskListRowAssignee | undefined = member
                ? {
                    name: member.fullName,
                    uri: member.avatarUrl,
                    tone: getAvatarToneForId(member.userId),
                  }
                : undefined;
              const overdue = isTaskOverdue({
                dueDate: task.dueDate,
                statusCategory: task.statusCategory,
              });
              const dueLabel = task.dueDate ? formatShortDate(task.dueDate, locale) : '';
              const subtitle = dueLabel
                ? overdue
                  ? `${dueLabel} · ${t('taskDetail.overdueTag')}`
                  : t('taskDetail.dueDate', { date: dueLabel })
                : undefined;

              return (
                <TaskListRow
                  key={task.id}
                  taskKey={task.taskKey}
                  title={task.title}
                  statusLabel={column?.name ?? task.columnName}
                  statusTone={getStatusBadgeTone(task.statusCategory)}
                  priorityLabel={priorityLabel(task.priority)}
                  priorityTone={getPriorityBadgeTone(task.priority)}
                  subtitle={subtitle}
                  isOverdue={overdue}
                  assignee={assignee}
                  onPress={() => onOpenTask(task.id)}
                  testID={`${testID}-agenda-row-${task.id}`}
                />
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  toolbarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  modeToggle: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: COMPONENT_RADIUS.switcher,
    gap: 4,
    borderCurve: 'continuous',
  },
  modePill: {
    minHeight: 32,
    minWidth: 72,
    paddingHorizontal: 14,
    borderRadius: COMPONENT_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  todayChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  calendarCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 10,
    borderCurve: 'continuous',
  },
  monthHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  navButton: {
    width: 34,
    height: 34,
    borderRadius: COMPONENT_RADIUS.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  weeksStack: {
    gap: 4,
  },
  weekRow: {
    flexDirection: 'row',
    gap: 2,
  },
  dayCell: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 4,
    paddingBottom: 4,
    gap: 3,
    borderCurve: 'continuous',
  },
  dayNumberCircle: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 10,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: RADIUS.full,
  },
  overflowText: {
    fontSize: 9,
    lineHeight: 10,
    letterSpacing: 0,
    textTransform: 'none',
  },
  inlineStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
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
  agendaSection: {
    gap: SPACING.sm,
  },
  agendaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  agendaList: {
    gap: SPACING.sm,
  },
  emptyAgendaCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderCurve: 'continuous',
  },
  centerText: {
    textAlign: 'center',
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
});
