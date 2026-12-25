import { readAssigneeIds } from '@/lib/assignees';
import type { BoardScheduleTaskItem, TaskListItem } from '@/types/board';

export type TimelineZoom = 'week' | 'twoWeeks' | 'month';
export type CalendarMode = 'month' | 'week';

export const DAY_MS = 86_400_000;

export const CALENDAR_WEEKDAY_LABELS_VI = [
  'T2',
  'T3',
  'T4',
  'T5',
  'T6',
  'T7',
  'CN',
] as const;

export const CALENDAR_WEEKDAY_LABELS_EN = [
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
  'Sun',
] as const;

const VI_WEEKDAY_NAMES = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
] as const;

const EN_SHORT_WEEKDAY_NAMES = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
] as const;

const EN_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const EN_SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const PLAIN_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function toLocalDayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function toLocalDayEnd(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
}

export function addLocalDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 0, 0, 0, 0);
}

export function formatLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * The schedule endpoint takes `YYYY-MM-DD` bounds and reads them as whole UTC days, so a local day is
 * covered by the UTC days its first and last instant fall on. The views drop tasks outside their window.
 */
function scheduleQueryBounds(fromDate: Date, toDate: Date): { fromIso: string; toIso: string } {
  return {
    fromIso: toLocalDayStart(fromDate).toISOString().slice(0, 10),
    toIso: toLocalDayEnd(toDate).toISOString().slice(0, 10),
  };
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Computes whole local calendar days from `from` to `to` using UTC midnight
 * timestamps so DST transitions cannot cause off-by-one shifts.
 */
export function diffLocalCalendarDays(from: Date, to: Date): number {
  const fromUtc = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const toUtc = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((toUtc - fromUtc) / DAY_MS);
}

/**
 * Parses either a plain `YYYY-MM-DD` date or an ISO-8601 offset timestamp into
 * local midnight for calendar/Gantt placement.
 */
export function parseScheduleDateToLocalDay(
  value: string | null | undefined,
): Date | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const plainMatch = PLAIN_DATE_RE.exec(trimmed);
  if (plainMatch) {
    const year = Number(plainMatch[1]);
    const month = Number(plainMatch[2]);
    const day = Number(plainMatch[3]);
    const localDate = new Date(year, month - 1, day, 0, 0, 0, 0);
    if (
      localDate.getFullYear() !== year ||
      localDate.getMonth() !== month - 1 ||
      localDate.getDate() !== day
    ) {
      return null;
    }
    return localDate;
  }

  const parsed = new Date(trimmed);
  if (!Number.isFinite(parsed.getTime())) {
    return null;
  }
  return toLocalDayStart(parsed);
}

/** Returns Monday (`00:00:00.000` local time) of the week containing `date`. */
export function getMondayOfWeek(date: Date): Date {
  const localDay = toLocalDayStart(date);
  const jsDay = localDay.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const offset = jsDay === 0 ? -6 : 1 - jsDay;
  return addLocalDays(localDay, offset);
}

export function getWeekdayShortLabel(
  date: Date,
  locale: 'vi' | 'en' = 'vi',
): string {
  const jsDay = date.getDay();
  const mondayFirstIndex = jsDay === 0 ? 6 : jsDay - 1;
  return locale === 'en'
    ? CALENDAR_WEEKDAY_LABELS_EN[mondayFirstIndex]
    : CALENDAR_WEEKDAY_LABELS_VI[mondayFirstIndex];
}

export function getDayColumnWidth(zoom: TimelineZoom): number {
  switch (zoom) {
    case 'week':
      return 68;
    case 'twoWeeks':
      return 48;
    case 'month':
      return 36;
  }
}

export interface TimelineWindow {
  fromDate: Date;
  toDate: Date;
  days: Date[];
  totalDays: number;
  fromIso: string;
  toIso: string;
}

export function getTimelineWindow(
  anchorDate: Date,
  zoom: TimelineZoom,
): TimelineWindow {
  let fromDate: Date;
  let totalDays: number;

  if (zoom === 'week') {
    fromDate = getMondayOfWeek(anchorDate);
    totalDays = 7;
  } else if (zoom === 'twoWeeks') {
    fromDate = getMondayOfWeek(anchorDate);
    totalDays = 14;
  } else {
    fromDate = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1, 0, 0, 0, 0);
    const lastDayOfMonth = new Date(
      anchorDate.getFullYear(),
      anchorDate.getMonth() + 1,
      0,
      0,
      0,
      0,
      0,
    );
    totalDays = lastDayOfMonth.getDate();
  }

  const days: Date[] = [];
  for (let i = 0; i < totalDays; i += 1) {
    days.push(addLocalDays(fromDate, i));
  }
  const toDate = days[days.length - 1] ?? fromDate;

  return {
    fromDate,
    toDate,
    days,
    totalDays,
    ...scheduleQueryBounds(fromDate, toDate),
  };
}

export function shiftTimelineAnchor(
  anchorDate: Date,
  zoom: TimelineZoom,
  direction: -1 | 1,
): Date {
  if (zoom === 'week') {
    return addLocalDays(anchorDate, direction * 7);
  }
  if (zoom === 'twoWeeks') {
    return addLocalDays(anchorDate, direction * 14);
  }
  return new Date(anchorDate.getFullYear(), anchorDate.getMonth() + direction, 1, 0, 0, 0, 0);
}

export function formatDayMonth(date: Date): string {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`;
}

export function formatDateRangeLabel(
  fromDate: Date,
  toDate: Date,
  locale: 'vi' | 'en' = 'vi',
): string {
  const sameYear = fromDate.getFullYear() === toDate.getFullYear();

  if (locale === 'en') {
    const startStr = `${EN_SHORT_MONTH_NAMES[fromDate.getMonth()]} ${fromDate.getDate()}`;
    const endStr = `${EN_SHORT_MONTH_NAMES[toDate.getMonth()]} ${toDate.getDate()}`;
    return sameYear
      ? `${startStr} – ${endStr}, ${toDate.getFullYear()}`
      : `${startStr}, ${fromDate.getFullYear()} – ${endStr}, ${toDate.getFullYear()}`;
  }

  return sameYear
    ? `${formatDayMonth(fromDate)} – ${formatDayMonth(toDate)}/${toDate.getFullYear()}`
    : `${formatDayMonth(fromDate)}/${fromDate.getFullYear()} – ${formatDayMonth(toDate)}/${toDate.getFullYear()}`;
}

export interface SchedulableTaskDates {
  startDate: string | null;
  dueDate: string | null;
}

export interface ResolvedTaskDateRange {
  startDay: Date;
  endDay: Date;
  isMilestone: boolean;
}

export function resolveTaskDateRange(
  task: SchedulableTaskDates,
): ResolvedTaskDateRange | null {
  const startDay = parseScheduleDateToLocalDay(task.startDate);
  const dueDay = parseScheduleDateToLocalDay(task.dueDate);

  if (!startDay && !dueDay) {
    return null;
  }
  if (!startDay && dueDay) {
    return { startDay: dueDay, endDay: dueDay, isMilestone: true };
  }
  if (startDay && !dueDay) {
    return { startDay, endDay: startDay, isMilestone: true };
  }
  // Both are present; guard inverted ranges by collapsing end to start.
  const validStart = startDay as Date;
  const validDue = dueDay as Date;
  const endDay = diffLocalCalendarDays(validStart, validDue) < 0 ? validStart : validDue;
  return {
    startDay: validStart,
    endDay,
    isMilestone: false,
  };
}

export interface GanttBarLayout {
  left: number;
  width: number;
  startDayIndex: number;
  spanDays: number;
  clippedStart: boolean;
  clippedEnd: boolean;
  isMilestone: boolean;
}

/**
 * Projects a task's local start/due dates onto pixel coordinates in a timeline window.
 * Returns `null` when the task has no dates or lies strictly outside `[windowStart, windowStart + windowDays - 1]`.
 */
export function computeGanttBarLayout(
  task: SchedulableTaskDates,
  windowStart: Date,
  windowDays: number,
  dayWidth: number,
): GanttBarLayout | null {
  if (windowDays <= 0 || dayWidth <= 0) {
    return null;
  }
  const range = resolveTaskDateRange(task);
  if (!range) {
    return null;
  }

  const normalizedStart = toLocalDayStart(windowStart);
  const rawStartIndex = diffLocalCalendarDays(normalizedStart, range.startDay);
  const rawEndIndex = diffLocalCalendarDays(normalizedStart, range.endDay);

  if (rawEndIndex < 0 || rawStartIndex >= windowDays) {
    return null;
  }

  const clippedStart = rawStartIndex < 0;
  const clippedEnd = rawEndIndex >= windowDays;
  const visibleStartIndex = Math.max(0, rawStartIndex);
  const visibleEndIndex = Math.min(windowDays - 1, rawEndIndex);
  const spanDays = visibleEndIndex - visibleStartIndex + 1;

  return {
    left: visibleStartIndex * dayWidth,
    width: spanDays * dayWidth,
    startDayIndex: visibleStartIndex,
    spanDays,
    clippedStart,
    clippedEnd,
    isMilestone: range.isMilestone,
  };
}

export function computeTodayLineOffset(
  windowStart: Date,
  windowDays: number,
  dayWidth: number,
  now: Date = new Date(),
): number | null {
  const index = diffLocalCalendarDays(toLocalDayStart(windowStart), toLocalDayStart(now));
  if (index < 0 || index >= windowDays) {
    return null;
  }
  return index * dayWidth + dayWidth / 2;
}

export function partitionScheduledTasks<T extends SchedulableTaskDates>(
  tasks: readonly T[],
): { scheduled: T[]; unscheduled: T[] } {
  const scheduled: T[] = [];
  const unscheduled: T[] = [];

  for (const task of tasks) {
    if (resolveTaskDateRange(task)) {
      scheduled.push(task);
    } else {
      unscheduled.push(task);
    }
  }

  return { scheduled, unscheduled };
}

export interface CalendarDayCell {
  date: Date;
  key: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export interface CalendarGrid {
  weeks: CalendarDayCell[][];
  fromDate: Date;
  toDate: Date;
  fromIso: string;
  toIso: string;
}

function buildDayCell(date: Date, monthIndex: number, today: Date): CalendarDayCell {
  const jsDay = date.getDay();
  return {
    date,
    key: formatLocalDateKey(date),
    dayOfMonth: date.getDate(),
    inCurrentMonth: date.getMonth() === monthIndex,
    isToday: isSameLocalDay(date, today),
    isWeekend: jsDay === 0 || jsDay === 6,
  };
}

/**
 * Builds a 5–6 week Monday-first (`T2..CN`) calendar grid in the local timezone.
 * `fromIso` and `toIso` are the UTC dates to query, see `scheduleQueryBounds`.
 */
export function buildCalendarMonthGrid(
  anchorDate: Date,
  today: Date = new Date(),
): CalendarGrid {
  const targetYear = anchorDate.getFullYear();
  const targetMonth = anchorDate.getMonth();
  const firstOfMonth = new Date(targetYear, targetMonth, 1, 0, 0, 0, 0);
  const lastOfMonth = new Date(targetYear, targetMonth + 1, 0, 0, 0, 0, 0);

  const gridStart = getMondayOfWeek(firstOfMonth);
  const lastWeekMonday = getMondayOfWeek(lastOfMonth);
  let gridEnd = addLocalDays(lastWeekMonday, 6);

  // Guarantee 5–6 rows even for February starting on Monday in a non-leap year.
  const totalDays = diffLocalCalendarDays(gridStart, gridEnd) + 1;
  if (totalDays < 35) {
    gridEnd = addLocalDays(gridEnd, 7);
  }

  const weeks: CalendarDayCell[][] = [];
  let cursor = gridStart;
  while (diffLocalCalendarDays(cursor, gridEnd) >= 0) {
    const week: CalendarDayCell[] = [];
    for (let i = 0; i < 7; i += 1) {
      week.push(buildDayCell(cursor, targetMonth, today));
      cursor = addLocalDays(cursor, 1);
    }
    weeks.push(week);
  }

  return {
    weeks,
    fromDate: gridStart,
    toDate: gridEnd,
    ...scheduleQueryBounds(gridStart, gridEnd),
  };
}

export function buildCalendarWeekGrid(
  anchorDate: Date,
  today: Date = new Date(),
): CalendarGrid {
  const weekStart = getMondayOfWeek(anchorDate);
  const weekEnd = addLocalDays(weekStart, 6);
  const week: CalendarDayCell[] = [];
  let cursor = weekStart;

  for (let i = 0; i < 7; i += 1) {
    week.push(buildDayCell(cursor, anchorDate.getMonth(), today));
    cursor = addLocalDays(cursor, 1);
  }

  return {
    weeks: [week],
    fromDate: weekStart,
    toDate: weekEnd,
    ...scheduleQueryBounds(weekStart, weekEnd),
  };
}

export function shiftCalendarAnchor(
  anchorDate: Date,
  mode: CalendarMode,
  direction: -1 | 1,
): Date {
  if (mode === 'week') {
    return addLocalDays(anchorDate, direction * 7);
  }
  return new Date(anchorDate.getFullYear(), anchorDate.getMonth() + direction, 1, 0, 0, 0, 0);
}

export function doesTaskCoverLocalDay(
  task: SchedulableTaskDates,
  day: Date,
): boolean {
  const range = resolveTaskDateRange(task);
  if (!range) {
    return false;
  }
  const target = toLocalDayStart(day);
  return (
    diffLocalCalendarDays(range.startDay, target) >= 0 &&
    diffLocalCalendarDays(target, range.endDay) >= 0
  );
}

export function getTasksForLocalDay<T extends SchedulableTaskDates>(
  tasks: readonly T[],
  day: Date,
): T[] {
  return tasks.filter((task) => doesTaskCoverLocalDay(task, day));
}

export function groupTasksByLocalDayKey<T extends SchedulableTaskDates>(
  tasks: readonly T[],
  days: readonly Date[],
): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  if (days.length === 0) {
    return grouped;
  }

  const firstDay = toLocalDayStart(days[0]);
  const lastDay = toLocalDayStart(days[days.length - 1]);
  const validKeys = new Set(days.map(formatLocalDateKey));

  for (const key of validKeys) {
    grouped.set(key, []);
  }

  for (const task of tasks) {
    const range = resolveTaskDateRange(task);
    if (!range) {
      continue;
    }
    const clampedStart =
      diffLocalCalendarDays(firstDay, range.startDay) < 0 ? firstDay : range.startDay;
    const clampedEnd =
      diffLocalCalendarDays(range.endDay, lastDay) < 0 ? lastDay : range.endDay;

    if (diffLocalCalendarDays(clampedStart, clampedEnd) < 0) {
      continue;
    }

    let cursor = clampedStart;
    while (diffLocalCalendarDays(cursor, clampedEnd) >= 0) {
      const key = formatLocalDateKey(cursor);
      const bucket = grouped.get(key);
      if (bucket) {
        bucket.push(task);
      }
      cursor = addLocalDays(cursor, 1);
    }
  }

  return grouped;
}

export function formatMonthYearLabel(
  date: Date,
  locale: 'vi' | 'en' = 'vi',
): string {
  if (locale === 'en') {
    return `${EN_MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
  }
  return `Tháng ${pad2(date.getMonth() + 1)}, ${date.getFullYear()}`;
}

export function formatAgendaDayLabel(
  date: Date,
  locale: 'vi' | 'en' = 'vi',
): string {
  if (locale === 'en') {
    return `${EN_SHORT_WEEKDAY_NAMES[date.getDay()]}, ${EN_SHORT_MONTH_NAMES[date.getMonth()]} ${date.getDate()}`;
  }
  return `${VI_WEEKDAY_NAMES[date.getDay()]}, ${formatDayMonth(date)}`;
}

export function scheduleTaskToTaskListItem(
  task: BoardScheduleTaskItem,
): TaskListItem {
  return {
    id: task.id,
    taskKey: task.taskKey,
    columnId: task.columnId,
    title: task.title,
    priority: task.priority,
    assigneeId: task.assigneeId,
    assigneeIds: readAssigneeIds(task),
    dueDate: task.dueDate,
    position: task.position,
    statusCategory: task.statusCategory,
    updatedAt: task.updatedAt,
    labels: task.labels,
    issueType: task.issueType,
    storyPoints: task.storyPoints,
    blockedByCount: task.blockedByCount,
    blocked: task.blocked,
    checklistCompleted: 0,
    checklistTotal: 0,
    attachmentCount: 0,
    sprintId: null,
    backlogRank: null,
    startDate: task.startDate,
  };
}
