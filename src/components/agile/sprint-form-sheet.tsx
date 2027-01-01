import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useAgileCopy } from '@/i18n/agile-copy';
import { useDevFlowTheme } from '@/theme';
import { FONT_FAMILIES, RADIUS, SPACING } from '@/theme/tokens';
import {
  AGILE_LIMITS,
  type BacklogTaskItem,
  type SprintResponse,
} from '@/types/agile';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function addDaysIso(baseDate: string, days: number): string {
  const [y, m, d] = baseDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface SprintFormSubmitPayload {
  sprintId: string | null;
  name: string;
  goal: string | null;
  startDate: string | null;
  endDate: string | null;
  selectedBacklogTaskIds: string[];
}

export interface SprintFormSheetProps {
  visible: boolean;
  onClose: () => void;
  sprint: SprintResponse | null;
  backlogItems: readonly BacklogTaskItem[];
  submitting?: boolean;
  serverError?: string | null;
  onSubmit: (payload: SprintFormSubmitPayload) => void;
  testID?: string;
}

/** `MOD-29` Create / Edit Sprint Sheet. */
export function SprintFormSheet(props: SprintFormSheetProps) {
  if (!props.visible) {
    return null;
  }
  const sessionKey = props.sprint ? `edit-${props.sprint.id}-${props.sprint.updatedAt}` : 'create';
  return <SprintFormSheetContent key={sessionKey} {...props} />;
}

function SprintFormSheetContent({
  visible,
  onClose,
  sprint,
  backlogItems,
  submitting = false,
  serverError = null,
  onSubmit,
  testID = 'sprint-form-sheet',
}: SprintFormSheetProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();

  const defaultStart = sprint?.startDate ?? todayIso();
  const defaultEnd =
    sprint?.endDate ??
    (sprint ? '' : addDaysIso(defaultStart, AGILE_LIMITS.DEFAULT_SPRINT_DAYS - 1));

  const [name, setName] = useState(sprint?.name ?? '');
  const [goal, setGoal] = useState(sprint?.goal ?? '');
  const [startDate, setStartDate] = useState(sprint ? sprint.startDate ?? '' : defaultStart);
  const [endDate, setEndDate] = useState(sprint ? sprint.endDate ?? '' : defaultEnd);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedSummary = useMemo(() => {
    const idSet = new Set(selectedIds);
    let points = 0;
    for (const item of backlogItems) {
      if (idSet.has(item.id)) {
        points += item.storyPoints ?? 0;
      }
    }
    return { count: selectedIds.length, points };
  }, [backlogItems, selectedIds]);

  const toggleTask = (taskId: string) => {
    setSelectedIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId],
    );
  };

  const applyDurationPreset = (days: number) => {
    const base = isValidIsoDate(startDate.trim()) ? startDate.trim() : todayIso();
    setStartDate(base);
    setEndDate(addDaysIso(base, days - 1));
    setValidationError(null);
  };

  const handleSave = () => {
    const trimmedName = name.trim();
    const trimmedGoal = goal.trim();
    const trimmedStart = startDate.trim();
    const trimmedEnd = endDate.trim();

    if (trimmedName.length === 0) {
      setValidationError(copy.planning.validationNameRequired);
      return;
    }
    if (Array.from(trimmedName).length > AGILE_LIMITS.MAX_SPRINT_NAME_LENGTH) {
      setValidationError(copy.planning.validationNameTooLong);
      return;
    }
    if (Array.from(trimmedGoal).length > AGILE_LIMITS.MAX_SPRINT_GOAL_LENGTH) {
      setValidationError(copy.planning.validationGoalTooLong);
      return;
    }
    if (trimmedStart.length > 0 && !isValidIsoDate(trimmedStart)) {
      setValidationError(copy.planning.validationDateFormat);
      return;
    }
    if (trimmedEnd.length > 0 && !isValidIsoDate(trimmedEnd)) {
      setValidationError(copy.planning.validationDateFormat);
      return;
    }
    if (trimmedStart.length > 0 && trimmedEnd.length > 0 && trimmedEnd < trimmedStart) {
      setValidationError(copy.planning.validationDateOrder);
      return;
    }

    setValidationError(null);
    onSubmit({
      sprintId: sprint?.id ?? null,
      name: trimmedName,
      goal: trimmedGoal.length > 0 ? trimmedGoal : null,
      startDate: trimmedStart.length > 0 ? trimmedStart : null,
      endDate: trimmedEnd.length > 0 ? trimmedEnd : null,
      selectedBacklogTaskIds: selectedIds,
    });
  };

  const errorBanner = validationError ?? serverError;

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={
        sprint ? copy.planning.editSprintModalTitle : copy.planning.createSprintModalTitle
      }
      testID={testID}
      footer={
        <View style={styles.footerRow}>
          <Button
            variant="secondary"
            label={copy.common.cancel}
            onPress={onClose}
            disabled={submitting}
            style={styles.footerBtn}
            testID={`${testID}-cancel`}
          />
          <Button
            variant="primary"
            label={copy.planning.saveSprint}
            onPress={handleSave}
            loading={submitting}
            style={styles.footerBtn}
            testID={`${testID}-save`}
          />
        </View>
      }>
      {errorBanner ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[
            styles.errorBox,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="labelSmall" color={colors.dangerFg} style={styles.flexOne}>
            {errorBanner}
          </AppText>
        </View>
      ) : null}

      <InputField
        label={copy.planning.sprintNameLabel}
        placeholder={copy.planning.sprintNamePlaceholder}
        value={name}
        onChangeText={(text) => {
          setName(text);
          if (validationError) setValidationError(null);
        }}
        maxLength={AGILE_LIMITS.MAX_SPRINT_NAME_LENGTH}
        surfaceVariant="surface"
        testID={`${testID}-name-input`}
      />

      <InputField
        label={copy.planning.sprintGoalLabel}
        placeholder={copy.planning.sprintGoalPlaceholder}
        value={goal}
        onChangeText={setGoal}
        multiline
        numberOfLines={3}
        maxLength={AGILE_LIMITS.MAX_SPRINT_GOAL_LENGTH}
        surfaceVariant="surface"
        inputStyle={styles.goalInput}
        testID={`${testID}-goal-input`}
      />

      <View style={styles.dateSection}>
        <View style={styles.presetRow}>
          {[7, 14, 21].map((days) => (
            <Pressable
              key={days}
              accessibilityRole="button"
              onPress={() => applyDurationPreset(days)}
              testID={`${testID}-preset-${days}d`}
              style={[
                styles.presetChip,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <AppText variant="microCaption" tone="secondary">
                {copy.reports.windowDays(days)}
              </AppText>
            </Pressable>
          ))}
        </View>

        <View style={styles.dateRow}>
          <View style={styles.flexOne}>
            <InputField
              label={copy.planning.startDateLabel}
              placeholder={copy.planning.datePlaceholder}
              value={startDate}
              onChangeText={setStartDate}
              autoCapitalize="none"
              autoCorrect={false}
              surfaceVariant="surface"
              testID={`${testID}-start-date`}
            />
          </View>
          <View style={styles.flexOne}>
            <InputField
              label={copy.planning.endDateLabel}
              placeholder={copy.planning.datePlaceholder}
              value={endDate}
              onChangeText={setEndDate}
              autoCapitalize="none"
              autoCorrect={false}
              surfaceVariant="surface"
              testID={`${testID}-end-date`}
            />
          </View>
        </View>
      </View>

      {backlogItems.length > 0 ? (
        <View style={styles.backlogSection}>
          <View style={styles.backlogHeader}>
            <AppText variant="labelSmall" tone="secondary">
              {copy.planning.selectBacklogTasks}
            </AppText>
            <Badge
              label={copy.planning.selectedSummary(
                selectedSummary.count,
                selectedSummary.points,
              )}
              tone={selectedSummary.count > 0 ? 'brand' : 'neutral'}
              size="sm"
              testID={`${testID}-selected-summary`}
            />
          </View>

          <View
            style={[
              styles.backlogList,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            {backlogItems.map((item, idx) => {
              const checked = selectedIds.includes(item.id);
              const isLast = idx === backlogItems.length - 1;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  onPress={() => toggleTask(item.id)}
                  testID={`${testID}-backlog-item-${item.id}`}
                  style={[
                    styles.backlogRow,
                    !isLast
                      ? {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.borderSubtle,
                        }
                      : null,
                    checked ? { backgroundColor: colors.brandPrimarySubtle } : null,
                  ]}>
                  <View
                    style={[
                      styles.checkbox,
                      {
                        borderColor: checked ? colors.brandPrimary : colors.borderStrong,
                        backgroundColor: checked ? colors.brandPrimary : 'transparent',
                      },
                    ]}>
                    {checked ? (
                      <Icon name="Check" size={12} color={colors.textOnBrand} strokeWidth={2.5} />
                    ) : null}
                  </View>
                  <View style={styles.flexOne}>
                    <AppText variant="bodySmall" tone="primary" numberOfLines={1}>
                      {item.title}
                    </AppText>
                    <View style={styles.backlogMeta}>
                      <AppText variant="monoKey" tone="muted">
                        {item.taskKey}
                      </AppText>
                      <AppText variant="microCaption" tone="muted">
                        {item.storyPoints ?? 0} {copy.common.pointsShort}
                      </AppText>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  footerBtn: {
    flex: 1,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  goalInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  dateSection: {
    gap: SPACING.sm,
  },
  presetRow: {
    flexDirection: 'row',
    gap: SPACING.xs,
  },
  presetChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  backlogSection: {
    gap: SPACING.sm,
  },
  backlogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  backlogList: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  backlogRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backlogMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
    fontFamily: FONT_FAMILIES.monoRegular,
  },
});
