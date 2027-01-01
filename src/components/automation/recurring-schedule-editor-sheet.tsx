import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  inferCadencePreset,
  resolveBackendRecurrence,
} from '@/components/automation/automation-helpers';
import { BottomSheetShell } from '@/components/molecules';
import {
  AppText,
  Button,
  Icon,
  InputField,
  ToggleSwitch,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useAgileCopy } from '@/i18n/agile-copy';
import { useEnumLabels } from '@/i18n/enum-labels';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import {
  AUTOMATION_LIMITS,
  type RecurringCadence,
  type RecurringCadencePreset,
  type RecurringTaskResponse,
  type TaskTemplateResponse,
} from '@/types/automation';
import {
  STORY_POINT_OPTIONS,
  TASK_ISSUE_TYPES,
  TASK_PRIORITIES,
  type ColumnResponse,
  type TaskIssueType,
  type TaskPriority,
} from '@/types/board';
import type { WorkspaceMemberSummary } from '@/types/task';

export interface RecurringSubmitPayload {
  recurringTaskId: string | null;
  columnId: string;
  templateId: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  issueType: TaskIssueType;
  storyPoints: number | null;
  assigneeId: string | null;
  cadence: RecurringCadence;
  intervalValue: number;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  nextRunAt: string | null;
  enabled: boolean;
}

export interface RecurringScheduleEditorSheetProps {
  visible: boolean;
  schedule: RecurringTaskResponse | null;
  columns: readonly ColumnResponse[];
  templates: readonly TaskTemplateResponse[];
  members: readonly WorkspaceMemberSummary[];
  submitting?: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (payload: RecurringSubmitPayload) => void;
  testID?: string;
}

const CADENCE_PRESETS: readonly RecurringCadencePreset[] = [
  'DAILY',
  'WEEKLY',
  'BIWEEKLY',
  'MONTHLY',
] as const;

/** `MOD-35` Recurring Task Schedule Editor Sheet. */
export function RecurringScheduleEditorSheet(props: RecurringScheduleEditorSheetProps) {
  if (!props.visible) {
    return null;
  }
  const sessionKey = props.schedule
    ? `edit-${props.schedule.id}-${props.schedule.updatedAt}`
    : 'create';
  return <RecurringScheduleEditorSheetContent key={sessionKey} {...props} />;
}

function RecurringScheduleEditorSheetContent({
  visible,
  schedule,
  columns,
  templates,
  members,
  submitting = false,
  serverError = null,
  onClose,
  onSubmit,
  testID = 'recurring-editor-sheet',
}: RecurringScheduleEditorSheetProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();
  const enumLabels = useEnumLabels();

  const [title, setTitle] = useState(schedule?.title ?? '');
  const [description, setDescription] = useState(schedule?.description ?? '');
  const [columnId, setColumnId] = useState<string>(
    schedule?.columnId ?? columns[0]?.id ?? '',
  );
  const [templateId, setTemplateId] = useState<string | null>(schedule?.templateId ?? null);
  const [assigneeId, setAssigneeId] = useState<string | null>(schedule?.assigneeId ?? null);
  const [issueType, setIssueType] = useState<TaskIssueType>(schedule?.issueType ?? 'TASK');
  const [priority, setPriority] = useState<TaskPriority>(schedule?.priority ?? 'MEDIUM');
  const [storyPoints, setStoryPoints] = useState<number | null>(schedule?.storyPoints ?? null);
  const [preset, setPreset] = useState<RecurringCadencePreset>(
    schedule ? inferCadencePreset(schedule.cadence, schedule.intervalValue) : 'WEEKLY',
  );
  const [dailyIntervalText, setDailyIntervalText] = useState(
    schedule?.cadence === 'DAILY' ? String(schedule.intervalValue) : '1',
  );
  const [dayOfWeek, setDayOfWeek] = useState(schedule?.dayOfWeek ?? 1);
  const [dayOfMonthText, setDayOfMonthText] = useState(String(schedule?.dayOfMonth ?? 1));
  const [nextRunAtText, setNextRunAtText] = useState(schedule?.nextRunAt ?? '');
  const [enabled, setEnabled] = useState(schedule?.enabled ?? true);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSave = () => {
    const trimmedTitle = title.trim();
    if (trimmedTitle.length === 0) {
      setValidationError(copy.automation.validationRecurringTitleRequired);
      return;
    }
    if (!columnId) {
      setValidationError(copy.automation.validationColumnRequired);
      return;
    }

    const parsedDaily = Number.parseInt(dailyIntervalText.trim(), 10);
    if (
      preset === 'DAILY' &&
      (!Number.isFinite(parsedDaily) ||
        parsedDaily < 1 ||
        parsedDaily > AUTOMATION_LIMITS.MAX_DAILY_INTERVAL)
    ) {
      setValidationError(
        copy.automation.validationIntervalRange(1, AUTOMATION_LIMITS.MAX_DAILY_INTERVAL),
      );
      return;
    }

    const parsedDom = Number.parseInt(dayOfMonthText.trim(), 10);
    if (
      preset === 'MONTHLY' &&
      (!Number.isFinite(parsedDom) ||
        parsedDom < AUTOMATION_LIMITS.MIN_DAY_OF_MONTH ||
        parsedDom > AUTOMATION_LIMITS.MAX_DAY_OF_MONTH)
    ) {
      setValidationError(copy.automation.validationDayOfMonth);
      return;
    }

    const trimmedNextRun = nextRunAtText.trim();
    let normalizedNextRun: string | null = null;
    if (trimmedNextRun.length > 0) {
      const parsedDate = new Date(trimmedNextRun);
      if (Number.isNaN(parsedDate.getTime())) {
        setValidationError(copy.automation.validationNextRunAt);
        return;
      }
      normalizedNextRun = parsedDate.toISOString();
    }

    const recurrence = resolveBackendRecurrence({
      preset,
      dailyInterval: Number.isFinite(parsedDaily) ? parsedDaily : 1,
      dayOfWeek,
      dayOfMonth: Number.isFinite(parsedDom) ? parsedDom : 1,
    });

    setValidationError(null);
    onSubmit({
      recurringTaskId: schedule?.id ?? null,
      columnId,
      templateId,
      title: trimmedTitle,
      description: description.trim().length > 0 ? description.trim() : null,
      priority,
      issueType,
      storyPoints,
      assigneeId,
      cadence: recurrence.cadence,
      intervalValue: recurrence.intervalValue,
      dayOfWeek: recurrence.dayOfWeek,
      dayOfMonth: recurrence.dayOfMonth,
      nextRunAt: normalizedNextRun,
      enabled,
    });
  };

  const cadenceLabel = (item: RecurringCadencePreset): string => {
    switch (item) {
      case 'DAILY':
        return copy.automation.cadenceDaily;
      case 'WEEKLY':
        return copy.automation.cadenceWeekly;
      case 'BIWEEKLY':
        return copy.automation.cadenceBiweekly;
      case 'MONTHLY':
        return copy.automation.cadenceMonthly;
    }
  };

  const errorText = validationError ?? serverError;

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={
        schedule
          ? copy.automation.recurringEditTitle
          : copy.automation.recurringCreateTitle
      }
      testID={testID}
      footer={
        <View style={styles.footerRow}>
          <Button
            variant="secondary"
            label={copy.common.cancel}
            onPress={onClose}
            disabled={submitting}
            style={styles.flexOne}
            testID={`${testID}-cancel`}
          />
          <Button
            variant="primary"
            label={copy.automation.saveRecurring}
            onPress={handleSave}
            loading={submitting}
            style={styles.flexOne}
            testID={`${testID}-save`}
          />
        </View>
      }>
      {errorText ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[
            styles.errorBox,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="labelSmall" color={colors.dangerFg} style={styles.flexOne}>
            {errorText}
          </AppText>
        </View>
      ) : null}

      <InputField
        label={copy.automation.recurringTitleLabel}
        placeholder={copy.automation.recurringTitlePlaceholder}
        value={title}
        onChangeText={setTitle}
        maxLength={AUTOMATION_LIMITS.MAX_RECURRING_TITLE_LENGTH}
        surfaceVariant="surface"
        testID={`${testID}-title-input`}
      />

      <InputField
        label={copy.automation.recurringDescLabel}
        placeholder={copy.automation.recurringDescPlaceholder}
        value={description}
        onChangeText={setDescription}
        multiline
        numberOfLines={3}
        surfaceVariant="surface"
        inputStyle={styles.descInput}
        testID={`${testID}-desc-input`}
      />

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.selectColumnLabel}
        </AppText>
        <View style={styles.chipRow}>
          {columns.map((col) => {
            const active = columnId === col.id;
            return (
              <Pressable
                key={col.id}
                accessibilityRole="button"
                onPress={() => setColumnId(col.id)}
                testID={`${testID}-col-${col.id}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {col.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {templates.length > 0 ? (
        <View style={styles.group}>
          <AppText variant="labelSmall" tone="secondary">
            {copy.automation.optionalTemplateLabel}
          </AppText>
          <View style={styles.chipRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setTemplateId(null)}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    templateId === null ? colors.brandPrimarySubtle : colors.bgSurface,
                  borderColor:
                    templateId === null ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}>
              <AppText
                variant="microCaption"
                color={templateId === null ? colors.brandPrimary : colors.textSecondary}>
                {copy.common.none}
              </AppText>
            </Pressable>
            {templates.map((tpl) => {
              const active = templateId === tpl.id;
              return (
                <Pressable
                  key={tpl.id}
                  accessibilityRole="button"
                  onPress={() => setTemplateId(tpl.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                      borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                    },
                  ]}>
                  <AppText
                    variant="microCaption"
                    color={active ? colors.brandPrimary : colors.textSecondary}>
                    {tpl.name}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.selectAssigneeLabel}
        </AppText>
        <View style={styles.chipRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setAssigneeId(null)}
            style={[
              styles.chip,
              {
                backgroundColor:
                  assigneeId === null ? colors.brandPrimarySubtle : colors.bgSurface,
                borderColor:
                  assigneeId === null ? colors.brandPrimary : colors.borderSubtle,
              },
            ]}>
            <AppText
              variant="microCaption"
              color={assigneeId === null ? colors.brandPrimary : colors.textSecondary}>
              {copy.common.unassigned}
            </AppText>
          </Pressable>
          {members.map((m) => {
            const active = assigneeId === m.userId;
            return (
              <Pressable
                key={m.userId}
                accessibilityRole="button"
                onPress={() => setAssigneeId(m.userId)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {m.fullName}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.issueTypeLabel}
        </AppText>
        <View style={styles.chipRow}>
          {TASK_ISSUE_TYPES.map((t) => {
            const active = issueType === t;
            return (
              <Pressable
                key={t}
                accessibilityRole="button"
                onPress={() => setIssueType(t)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {enumLabels.issueType(t)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.priorityLabel}
        </AppText>
        <View style={styles.chipRow}>
          {TASK_PRIORITIES.map((p) => {
            const active = priority === p;
            return (
              <Pressable
                key={p}
                accessibilityRole="button"
                onPress={() => setPriority(p)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {enumLabels.priority(p)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.storyPointsLabel}
        </AppText>
        <View style={styles.chipRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setStoryPoints(null)}
            style={[
              styles.chip,
              {
                backgroundColor:
                  storyPoints === null ? colors.brandPrimarySubtle : colors.bgSurface,
                borderColor:
                  storyPoints === null ? colors.brandPrimary : colors.borderSubtle,
              },
            ]}>
            <AppText
              variant="microCaption"
              color={storyPoints === null ? colors.brandPrimary : colors.textSecondary}>
              {copy.common.none}
            </AppText>
          </Pressable>
          {STORY_POINT_OPTIONS.map((pt) => {
            const active = storyPoints === pt;
            return (
              <Pressable
                key={pt}
                accessibilityRole="button"
                onPress={() => setStoryPoints(pt)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {pt}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Cadence */}
      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.cadenceLabel}
        </AppText>
        <View style={styles.chipRow}>
          {CADENCE_PRESETS.map((item) => {
            const active = preset === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  setPreset(item);
                  setValidationError(null);
                }}
                testID={`${testID}-cadence-${item}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {cadenceLabel(item)}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {preset === 'DAILY' ? (
          <InputField
            label={copy.automation.intervalDaysLabel}
            value={dailyIntervalText}
            onChangeText={(t) => setDailyIntervalText(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            surfaceVariant="surface"
            testID={`${testID}-daily-interval`}
          />
        ) : null}

        {preset === 'WEEKLY' || preset === 'BIWEEKLY' ? (
          <View style={styles.group}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.dayOfWeekLabel}
            </AppText>
            <View style={styles.chipRow}>
              {copy.automation.weekdays.map((label, idx) => {
                const isoDay = idx + 1;
                const active = dayOfWeek === isoDay;
                return (
                  <Pressable
                    key={isoDay}
                    accessibilityRole="button"
                    onPress={() => setDayOfWeek(isoDay)}
                    testID={`${testID}-dow-${isoDay}`}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.infoBg : colors.bgSurface,
                        borderColor: active ? colors.infoFg : colors.borderSubtle,
                      },
                    ]}>
                    <AppText
                      variant="microCaption"
                      color={active ? colors.infoFg : colors.textSecondary}>
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {preset === 'MONTHLY' ? (
          <InputField
            label={copy.automation.dayOfMonthLabel}
            value={dayOfMonthText}
            onChangeText={(t) => setDayOfMonthText(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            surfaceVariant="surface"
            testID={`${testID}-dom`}
          />
        ) : null}
      </View>

      <InputField
        label={copy.automation.nextRunAtLabel}
        helperText={copy.automation.nextRunAtHelper}
        placeholder="2026-12-28T09:00:00Z"
        value={nextRunAtText}
        onChangeText={setNextRunAtText}
        autoCapitalize="none"
        autoCorrect={false}
        surfaceVariant="surface"
        testID={`${testID}-next-run`}
      />

      <View style={styles.toggleRow}>
        <AppText variant="bodySmall" tone="primary">
          {copy.automation.autoCreateToggle}
        </AppText>
        <ToggleSwitch
          value={enabled}
          onValueChange={setEnabled}
          accessibilityLabel={copy.automation.autoCreateToggle}
          testID={`${testID}-enabled-toggle`}
        />
      </View>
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
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  group: {
    gap: SPACING.xs,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  descInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
  },
});
