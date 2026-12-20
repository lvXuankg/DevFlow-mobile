import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon } from '@/components/ui';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useLocaleStore } from '@/stores/locale-store';
import { FONT_FAMILIES, RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  STORY_POINT_OPTIONS,
  TASK_ISSUE_TYPES,
  type TaskIssueType,
} from '@/types/board';
import type { TaskScheduleEstimationSheetProps } from '@/types/phase3-contracts';

type ActiveDateField = 'start' | 'due';

const WEEKDAY_LABELS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;
const WEEKDAY_LABELS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Formats a UTC calendar date as a strict ISO-8601 timestamp with UTC offset (`Z`),
 * matching backend Jackson offset-timestamp requirements.
 */
function toUtcOffsetIso(year: number, monthIndex: number, day: number, hour = 0): string {
  const date = new Date(Date.UTC(year, monthIndex, day, hour, 0, 0));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}:00:00Z`;
}

function getTodayUtcOffsetIso(offsetDays: number, hour = 18): string {
  const now = new Date();
  return toUtcOffsetIso(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays, hour);
}

function extractUtcDateKey(iso: string | null): string | null {
  if (!iso) {
    return null;
  }
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  const date = new Date(parsed);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

function formatDisplayDate(iso: string | null, includeTime: boolean): string {
  if (!iso) {
    return '—';
  }
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) {
    return '—';
  }
  const date = new Date(parsed);
  const base = `${pad2(date.getUTCDate())}/${pad2(date.getUTCMonth() + 1)}/${date.getUTCFullYear()}`;
  if (!includeTime) {
    return base;
  }
  return `${base} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

function buildMonthGrid(year: number, monthIndex: number): (number | null)[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1));
  const jsWeekday = firstDay.getUTCDay();
  const mondayFirstOffset = jsWeekday === 0 ? 6 : jsWeekday - 1;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

  const cells: (number | null)[] = [];
  for (let i = 0; i < mondayFirstOffset; i += 1) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(day);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

function getInitialMonthCursor(startDate: string | null, dueDate: string | null): {
  year: number;
  monthIndex: number;
} {
  const seed = dueDate ?? startDate;
  const parsed = seed ? Date.parse(seed) : Number.NaN;
  const date = Number.isFinite(parsed) ? new Date(parsed) : new Date();
  return {
    year: date.getUTCFullYear(),
    monthIndex: date.getUTCMonth(),
  };
}

/**
 * `MOD-23` Schedule & Estimation bottom sheet.
 * Validates `startDate <= dueDate`, serializes ISO-8601 UTC (`Z`),
 * supports Fibonacci story points (`1|2|3|5|8|13|21`), and chains
 * the updated `ETag` from `PATCH /tasks/{id}/schedule` into `PATCH /tasks/{id}`.
 */
export function ScheduleEstimationSheet(props: TaskScheduleEstimationSheetProps) {
  if (!props.visible) {
    return null;
  }
  return <ScheduleEstimationSheetOpen {...props} />;
}

function ScheduleEstimationSheetOpen({
  visible,
  onClose,
  taskId,
  taskKey,
  etag,
  startDate,
  dueDate,
  issueType,
  storyPoints,
  readOnly = false,
  onSaved,
  onConflict,
  testID = 'schedule-estimation-sheet',
}: TaskScheduleEstimationSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const queryClient = useQueryClient();

  const [activeField, setActiveField] = useState<ActiveDateField>('due');
  const [draftStartDate, setDraftStartDate] = useState<string | null>(startDate);
  const [draftDueDate, setDraftDueDate] = useState<string | null>(dueDate);
  const [draftIssueType, setDraftIssueType] = useState<TaskIssueType>(issueType);
  const [draftStoryPoints, setDraftStoryPoints] = useState<number | null>(storyPoints);
  const [monthCursor, setMonthCursor] = useState(() =>
    getInitialMonthCursor(startDate, dueDate),
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const lastKnownEtagRef = useRef<string | null>(etag);

  useEffect(() => {
    lastKnownEtagRef.current = etag;
  }, [etag]);

  const isRangeInvalid = useMemo(() => {
    if (!draftStartDate || !draftDueDate) {
      return false;
    }
    const startMs = Date.parse(draftStartDate);
    const dueMs = Date.parse(draftDueDate);
    if (!Number.isFinite(startMs) || !Number.isFinite(dueMs)) {
      return false;
    }
    return startMs > dueMs;
  }, [draftStartDate, draftDueDate]);

  const monthCells = useMemo(
    () => buildMonthGrid(monthCursor.year, monthCursor.monthIndex),
    [monthCursor.year, monthCursor.monthIndex],
  );

  const activeDateKey = extractUtcDateKey(
    activeField === 'start' ? draftStartDate : draftDueDate,
  );
  const startKey = extractUtcDateKey(draftStartDate);
  const dueKey = extractUtcDateKey(draftDueDate);
  const todayKey = extractUtcDateKey(new Date().toISOString());

  const weekdayLabels = locale === 'en' ? WEEKDAY_LABELS_EN : WEEKDAY_LABELS_VI;
  const monthLabel =
    locale === 'en'
      ? `${monthCursor.year}-${pad2(monthCursor.monthIndex + 1)}`
      : `Tháng ${monthCursor.monthIndex + 1}/${monthCursor.year}`;

  const shiftMonth = (delta: number) => {
    setMonthCursor((prev) => {
      const next = new Date(Date.UTC(prev.year, prev.monthIndex + delta, 1));
      return {
        year: next.getUTCFullYear(),
        monthIndex: next.getUTCMonth(),
      };
    });
  };

  const handleSelectDay = (day: number) => {
    if (readOnly || saving) {
      return;
    }
    setSaveError(null);
    const hour = activeField === 'start' ? 0 : 18;
    const iso = toUtcOffsetIso(monthCursor.year, monthCursor.monthIndex, day, hour);
    if (activeField === 'start') {
      setDraftStartDate(iso);
    } else {
      setDraftDueDate(iso);
    }
  };

  const handleQuickDueChip = (offsetDays: number | null) => {
    if (readOnly || saving) {
      return;
    }
    setSaveError(null);
    if (offsetDays === null) {
      setDraftDueDate(null);
      return;
    }
    const nextIso = getTodayUtcOffsetIso(offsetDays, 18);
    setDraftDueDate(nextIso);
    setActiveField('due');
    setMonthCursor(getInitialMonthCursor(draftStartDate, nextIso));
  };

  const handleClearStartDate = () => {
    if (readOnly || saving) {
      return;
    }
    setSaveError(null);
    setDraftStartDate(null);
  };

  const handleToggleStoryPoints = (points: number) => {
    if (readOnly || saving) {
      return;
    }
    setSaveError(null);
    setDraftStoryPoints((prev) => (prev === points ? null : points));
  };

  const handleSave = async () => {
    if (readOnly || saving || isRangeInvalid) {
      return;
    }

    const scheduleChanged = draftStartDate !== startDate || draftDueDate !== dueDate;
    const estimationChanged =
      draftIssueType !== issueType || draftStoryPoints !== storyPoints;

    if (!scheduleChanged && !estimationChanged) {
      onClose();
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      let currentEtag = lastKnownEtagRef.current;
      if (!currentEtag) {
        const fetched = await taskApi.getTaskWithEtag(taskId);
        currentEtag = fetched.etag;
        lastKnownEtagRef.current = currentEtag;
      }

      if (scheduleChanged) {
        const scheduleRes = await taskApi.patchTaskSchedule(
          taskId,
          {
            ...(draftStartDate !== startDate ? { startDate: draftStartDate } : {}),
            ...(draftDueDate !== dueDate ? { dueDate: draftDueDate } : {}),
          },
          currentEtag,
        );
        // Always chain the fresh response ETag into any subsequent mutation.
        currentEtag = scheduleRes.etag;
        lastKnownEtagRef.current = currentEtag;
      }

      if (estimationChanged) {
        const estimationRes = await taskApi.patchTaskEstimation(
          taskId,
          {
            ...(draftIssueType !== issueType ? { issueType: draftIssueType } : {}),
            ...(draftStoryPoints !== storyPoints ? { storyPoints: draftStoryPoints } : {}),
          },
          currentEtag,
        );
        currentEtag = estimationRes.etag;
        lastKnownEtagRef.current = currentEtag;
      }

      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
      onSaved?.({
        startDate: draftStartDate,
        dueDate: draftDueDate,
        issueType: draftIssueType,
        storyPoints: draftStoryPoints,
        nextEtag: currentEtag,
      });
      onClose();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.isPreconditionFailed || error.isPreconditionRequired)
      ) {
        onConflict?.();
        return;
      }
      setSaveError(
        error instanceof Error && error.message
          ? error.message
          : locale === 'en'
            ? 'Unable to save schedule and estimation.'
            : 'Không thể lưu lịch và ước lượng.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={t('taskDetail.schedulePicker.title')}
      subtitle={taskKey}
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      testID={testID}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          loading={saving}
          disabled={readOnly || isRangeInvalid}
          label={t('common.save')}
          onPress={() => void handleSave()}
          testID={`${testID}-save`}
        />
      }>
      <View style={styles.dateFieldsRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: activeField === 'start' }}
          onPress={() => {
            setActiveField('start');
            if (draftStartDate) {
              setMonthCursor(getInitialMonthCursor(draftStartDate, null));
            }
          }}
          testID={`${testID}-start-field`}
          style={[
            styles.dateCard,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor:
                activeField === 'start'
                  ? colors.brandPrimary
                  : isRangeInvalid
                    ? colors.dangerFg
                    : colors.borderSubtle,
              borderWidth: activeField === 'start' || isRangeInvalid ? 1.5 : 1,
            },
          ]}>
          <View style={styles.dateCardHeader}>
            <AppText variant="microCaption" tone="muted">
              {t('taskDetail.schedulePicker.startDate')}
            </AppText>
            {draftStartDate && !readOnly ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.clear')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onPress={handleClearStartDate}
                testID={`${testID}-clear-start`}>
                <Icon name="X" size={14} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
          <AppText variant="cardTitle" tone="primary" style={styles.tabular}>
            {formatDisplayDate(draftStartDate, false)}
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: activeField === 'due' }}
          onPress={() => {
            setActiveField('due');
            if (draftDueDate) {
              setMonthCursor(getInitialMonthCursor(null, draftDueDate));
            }
          }}
          testID={`${testID}-due-field`}
          style={[
            styles.dateCard,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor:
                activeField === 'due'
                  ? colors.brandPrimary
                  : isRangeInvalid
                    ? colors.dangerFg
                    : colors.borderSubtle,
              borderWidth: activeField === 'due' || isRangeInvalid ? 1.5 : 1,
            },
          ]}>
          <AppText variant="microCaption" tone="muted">
            {t('taskDetail.schedulePicker.dueDate')}
          </AppText>
          <AppText variant="cardTitle" tone="primary" style={styles.tabular}>
            {formatDisplayDate(draftDueDate, true)}
          </AppText>
        </Pressable>
      </View>

      <View style={styles.quickChipsRow}>
        <Pressable
          accessibilityRole="button"
          disabled={readOnly || saving}
          onPress={() => handleQuickDueChip(0)}
          testID={`${testID}-chip-today`}
          style={[
            styles.chip,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <AppText variant="labelSmall" tone="primary">
            {t('taskDetail.schedulePicker.today')}
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={readOnly || saving}
          onPress={() => handleQuickDueChip(1)}
          testID={`${testID}-chip-tomorrow`}
          style={[
            styles.chip,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <AppText variant="labelSmall" tone="primary">
            {t('taskDetail.schedulePicker.tomorrow')}
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={readOnly || saving}
          onPress={() => handleQuickDueChip(7)}
          testID={`${testID}-chip-next-week`}
          style={[
            styles.chip,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <AppText variant="labelSmall" tone="primary">
            {t('taskDetail.schedulePicker.nextWeek')}
          </AppText>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          disabled={readOnly || saving || draftDueDate === null}
          onPress={() => handleQuickDueChip(null)}
          testID={`${testID}-chip-clear-due`}
          style={[
            styles.chip,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.borderSubtle,
              opacity: draftDueDate === null ? 0.5 : 1,
            },
          ]}>
          <AppText variant="labelSmall" tone="danger">
            {t('taskDetail.schedulePicker.clearDue')}
          </AppText>
        </Pressable>
      </View>

      {isRangeInvalid ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-range-error`}
          style={[styles.errorBox, { backgroundColor: colors.dangerBg }]}>
          <Icon name="AlertTriangle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {t('taskDetail.schedulePicker.invalidRange')}
          </AppText>
        </View>
      ) : null}

      <View
        style={[
          styles.calendarCard,
          {
            backgroundColor: colors.bgSurfaceElevated,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.calendarHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={locale === 'en' ? 'Previous month' : 'Tháng trước'}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            onPress={() => shiftMonth(-1)}
            testID={`${testID}-prev-month`}
            style={styles.monthNavButton}>
            <Icon name="ChevronLeft" size={18} color={colors.textSecondary} />
          </Pressable>

          <AppText variant="cardTitle" tone="primary" style={styles.tabular}>
            {monthLabel}
          </AppText>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={locale === 'en' ? 'Next month' : 'Tháng sau'}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            onPress={() => shiftMonth(1)}
            testID={`${testID}-next-month`}
            style={styles.monthNavButton}>
            <Icon name="ChevronRight" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.weekdayRow}>
          {weekdayLabels.map((label) => (
            <View key={label} style={styles.calendarCell}>
              <AppText variant="eyebrow" tone="muted">
                {label}
              </AppText>
            </View>
          ))}
        </View>

        <View style={styles.daysGrid}>
          {monthCells.map((day, idx) => {
            if (day === null) {
              return <View key={`empty-${idx}`} style={styles.calendarCell} />;
            }
            const cellKey = `${monthCursor.year}-${pad2(monthCursor.monthIndex + 1)}-${pad2(day)}`;
            const isSelected = cellKey === activeDateKey;
            const isOtherEndpoint =
              (activeField === 'start' && cellKey === dueKey) ||
              (activeField === 'due' && cellKey === startKey);
            const isInRange =
              startKey !== null && dueKey !== null && cellKey > startKey && cellKey < dueKey;
            const isToday = cellKey === todayKey;

            return (
              <Pressable
                key={cellKey}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                disabled={readOnly || saving}
                onPress={() => handleSelectDay(day)}
                testID={`${testID}-day-${cellKey}`}
                style={[
                  styles.calendarCell,
                  styles.dayCell,
                  isInRange ? { backgroundColor: colors.brandPrimarySubtle } : null,
                  isOtherEndpoint
                    ? {
                        borderWidth: 1,
                        borderColor: colors.brandViolet,
                      }
                    : null,
                  isSelected ? { backgroundColor: colors.brandPrimary } : null,
                ]}>
                <AppText
                  variant="labelSmall"
                  color={
                    isSelected
                      ? colors.textOnBrand
                      : isToday
                        ? colors.brandPrimary
                        : colors.textPrimary
                  }
                  style={styles.tabular}>
                  {String(day)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('taskDetail.schedulePicker.issueTypeHeading')}
        </AppText>
        <View style={styles.chipsWrap}>
          {TASK_ISSUE_TYPES.map((typeOption) => {
            const isSelected = draftIssueType === typeOption;
            return (
              <Pressable
                key={typeOption}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected, disabled: readOnly || saving }}
                disabled={readOnly || saving}
                onPress={() => {
                  setSaveError(null);
                  setDraftIssueType(typeOption);
                }}
                testID={`${testID}-type-${typeOption}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurfaceElevated,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={isSelected ? colors.brandPrimary : colors.textPrimary}>
                  {t(`taskDetail.issueType.${typeOption}`)}
                </AppText>
                {isSelected ? (
                  <Icon name="Check" size={14} color={colors.brandPrimary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('taskDetail.schedulePicker.storyPointsHeading')}
        </AppText>
        <View style={styles.chipsWrap}>
          {STORY_POINT_OPTIONS.map((points) => {
            const isSelected = draftStoryPoints === points;
            return (
              <Pressable
                key={points}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected, disabled: readOnly || saving }}
                disabled={readOnly || saving}
                onPress={() => handleToggleStoryPoints(points)}
                testID={`${testID}-points-${points}`}
                style={[
                  styles.pointChip,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimary
                      : colors.bgSurfaceElevated,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={isSelected ? colors.textOnBrand : colors.textPrimary}
                  style={styles.tabular}>
                  {String(points)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {saveError ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-save-error`}
          style={[styles.errorBox, { backgroundColor: colors.dangerBg }]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {saveError}
          </AppText>
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  dateFieldsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  dateCard: {
    flex: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    gap: 4,
  },
  dateCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: 11,
    borderWidth: 1,
  },
  pointChip: {
    minWidth: 42,
    minHeight: 38,
    paddingHorizontal: SPACING.sm,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calendarCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm,
    gap: SPACING.xs,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xs,
  },
  monthNavButton: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekdayRow: {
    flexDirection: 'row',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calendarCell: {
    width: '14.2857%',
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCell: {
    borderRadius: RADIUS.sm,
  },
  section: {
    gap: SPACING.sm,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
    fontFamily: FONT_FAMILIES.sansSemiBold,
  },
  flexOne: {
    flex: 1,
  },
});
