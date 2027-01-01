import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useAgileCopy } from '@/i18n/agile-copy';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import type {
  SprintResponse,
  SprintUnfinishedAction,
} from '@/types/agile';

export type SprintLifecycleMode = 'start' | 'complete';

export interface SprintLifecycleModalProps {
  visible: boolean;
  mode: SprintLifecycleMode;
  sprint: SprintResponse | null;
  activeSprint: SprintResponse | null;
  plannedSprints: readonly SprintResponse[];
  submitting?: boolean;
  serverError?: string | null;
  onClose: () => void;
  onConfirmStart: (payload: {
    sprintId: string;
    startDate: string | null;
    endDate: string | null;
    goal: string | null;
  }) => void;
  onConfirmComplete: (payload: {
    sprintId: string;
    unfinishedAction: SprintUnfinishedAction;
    targetSprintId: string | null;
  }) => void;
  testID?: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * `MOD-30` Sprint Lifecycle Modal.
 * - `start`: Enforces single-active-sprint guard before submitting and shows 409 conflict banner.
 * - `complete`: Displays done/unfinished summary and carryover destination picker.
 */
export function SprintLifecycleModal(props: SprintLifecycleModalProps) {
  if (!props.visible || !props.sprint) {
    return null;
  }
  const sessionKey = `${props.mode}-${props.sprint.id}`;
  return <SprintLifecycleModalContent key={sessionKey} {...props} />;
}

function SprintLifecycleModalContent({
  visible,
  mode,
  sprint,
  activeSprint,
  plannedSprints,
  submitting = false,
  serverError = null,
  onClose,
  onConfirmStart,
  onConfirmComplete,
  testID = 'sprint-lifecycle-modal',
}: SprintLifecycleModalProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();

  const otherPlannedSprints = useMemo(
    () => plannedSprints.filter((item) => item.id !== sprint?.id),
    [plannedSprints, sprint?.id],
  );

  const [startDate, setStartDate] = useState(
    () => sprint?.startDate ?? new Date().toISOString().slice(0, 10),
  );
  const [endDate, setEndDate] = useState(
    () =>
      sprint?.endDate ??
      new Date(Date.now() + 13 * 86_400_000).toISOString().slice(0, 10),
  );
  const [goal, setGoal] = useState(sprint?.goal ?? '');
  const [unfinishedAction, setUnfinishedAction] =
    useState<SprintUnfinishedAction>('MOVE_TO_BACKLOG');
  const [targetSprintId, setTargetSprintId] = useState<string | null>(
    otherPlannedSprints[0]?.id ?? null,
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const hasConflictingActiveSprint =
    mode === 'start' &&
    Boolean(activeSprint && sprint && activeSprint.id !== sprint.id);

  const unfinishedTasks = sprint
    ? Math.max(0, sprint.totalTaskCount - sprint.doneTaskCount)
    : 0;
  const unfinishedPoints = sprint
    ? Math.max(0, sprint.totalStoryPoints - sprint.doneStoryPoints)
    : 0;

  const handleStart = () => {
    if (!sprint || hasConflictingActiveSprint) {
      return;
    }
    const s = startDate.trim();
    const e = endDate.trim();
    if ((s.length > 0 && !ISO_DATE_RE.test(s)) || (e.length > 0 && !ISO_DATE_RE.test(e))) {
      setLocalError(copy.planning.validationDateFormat);
      return;
    }
    if (s.length > 0 && e.length > 0 && e < s) {
      setLocalError(copy.planning.validationDateOrder);
      return;
    }
    setLocalError(null);
    onConfirmStart({
      sprintId: sprint.id,
      startDate: s.length > 0 ? s : null,
      endDate: e.length > 0 ? e : null,
      goal: goal.trim().length > 0 ? goal.trim() : null,
    });
  };

  const handleComplete = () => {
    if (!sprint) {
      return;
    }
    if (unfinishedAction === 'MOVE_TO_NEXT_SPRINT' && !targetSprintId) {
      setLocalError(copy.planning.validationTargetSprintRequired);
      return;
    }
    setLocalError(null);
    onConfirmComplete({
      sprintId: sprint.id,
      unfinishedAction,
      targetSprintId:
        unfinishedAction === 'MOVE_TO_NEXT_SPRINT' ? targetSprintId : null,
    });
  };

  const displayError = localError ?? serverError;

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={
        mode === 'start'
          ? copy.planning.startModalTitle
          : copy.planning.completeModalTitle
      }
      subtitle={sprint?.name}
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
          {mode === 'start' ? (
            <Button
              variant="primary"
              label={copy.planning.startConfirm}
              disabled={hasConflictingActiveSprint}
              loading={submitting}
              onPress={handleStart}
              style={styles.flexOne}
              testID={`${testID}-start-confirm`}
            />
          ) : (
            <Button
              variant="primary"
              label={copy.planning.completeConfirm}
              loading={submitting}
              disabled={
                unfinishedAction === 'MOVE_TO_NEXT_SPRINT' && !targetSprintId
              }
              onPress={handleComplete}
              style={styles.flexOne}
              testID={`${testID}-complete-confirm`}
            />
          )}
        </View>
      }>
      {hasConflictingActiveSprint ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-active-guard-banner`}
          style={[
            styles.alertBox,
            { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
          ]}>
          <Icon name="AlertTriangle" size={18} color={colors.warningFg} />
          <View style={styles.flexOne}>
            <AppText variant="labelSmall" color={colors.warningFg}>
              {copy.planning.startGuardWarning}
            </AppText>
            {activeSprint ? (
              <AppText variant="microCaption" tone="secondary">
                {activeSprint.name}
              </AppText>
            ) : null}
          </View>
        </View>
      ) : null}

      {displayError ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[
            styles.alertBox,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="labelSmall" color={colors.dangerFg} style={styles.flexOne}>
            {displayError}
          </AppText>
        </View>
      ) : null}

      {mode === 'start' ? (
        <View style={styles.section}>
          <AppText variant="bodySmall" tone="muted">
            {copy.planning.startModalSubtitle}
          </AppText>
          <View style={styles.dateRow}>
            <View style={styles.flexOne}>
              <InputField
                label={copy.planning.startDateLabel}
                placeholder={copy.planning.datePlaceholder}
                value={startDate}
                onChangeText={setStartDate}
                disabled={hasConflictingActiveSprint}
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
                disabled={hasConflictingActiveSprint}
                surfaceVariant="surface"
                testID={`${testID}-end-date`}
              />
            </View>
          </View>
          <InputField
            label={copy.planning.sprintGoalLabel}
            placeholder={copy.planning.sprintGoalPlaceholder}
            value={goal}
            onChangeText={setGoal}
            multiline
            numberOfLines={3}
            disabled={hasConflictingActiveSprint}
            surfaceVariant="surface"
            inputStyle={styles.goalInput}
            testID={`${testID}-goal`}
          />
        </View>
      ) : (
        <View style={styles.section}>
          <AppText variant="bodySmall" tone="muted">
            {copy.planning.completeModalSubtitle}
          </AppText>

          <View style={styles.statsRow}>
            <Badge
              label={copy.planning.completedStat(
                sprint?.doneTaskCount ?? 0,
                sprint?.doneStoryPoints ?? 0,
              )}
              tone="success"
              size="md"
              icon="CheckCircle"
              testID={`${testID}-done-stat`}
            />
            <Badge
              label={copy.planning.unfinishedStat(unfinishedTasks, unfinishedPoints)}
              tone={unfinishedTasks > 0 ? 'warning' : 'neutral'}
              size="md"
              icon="Clock"
              testID={`${testID}-unfinished-stat`}
            />
          </View>

          <AppText variant="labelSmall" tone="secondary">
            {copy.planning.unfinishedDestinationLabel}
          </AppText>

          <View style={styles.radioGroup}>
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected: unfinishedAction === 'MOVE_TO_BACKLOG' }}
              onPress={() => {
                setUnfinishedAction('MOVE_TO_BACKLOG');
                setLocalError(null);
              }}
              testID={`${testID}-radio-backlog`}
              style={[
                styles.radioCard,
                {
                  backgroundColor:
                    unfinishedAction === 'MOVE_TO_BACKLOG'
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                  borderColor:
                    unfinishedAction === 'MOVE_TO_BACKLOG'
                      ? colors.brandPrimary
                      : colors.borderSubtle,
                },
              ]}>
              <Icon
                name={unfinishedAction === 'MOVE_TO_BACKLOG' ? 'CheckCircle' : 'List'}
                size={18}
                color={
                  unfinishedAction === 'MOVE_TO_BACKLOG'
                    ? colors.brandPrimary
                    : colors.textMuted
                }
              />
              <AppText variant="bodySmall" tone="primary" style={styles.flexOne}>
                {copy.planning.moveToBacklog}
              </AppText>
            </Pressable>

            <Pressable
              accessibilityRole="radio"
              accessibilityState={{
                selected: unfinishedAction === 'MOVE_TO_NEXT_SPRINT',
              }}
              onPress={() => {
                setUnfinishedAction('MOVE_TO_NEXT_SPRINT');
                setLocalError(null);
              }}
              testID={`${testID}-radio-next-sprint`}
              style={[
                styles.radioCard,
                {
                  backgroundColor:
                    unfinishedAction === 'MOVE_TO_NEXT_SPRINT'
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                  borderColor:
                    unfinishedAction === 'MOVE_TO_NEXT_SPRINT'
                      ? colors.brandPrimary
                      : colors.borderSubtle,
                },
              ]}>
              <Icon
                name={
                  unfinishedAction === 'MOVE_TO_NEXT_SPRINT'
                    ? 'CheckCircle'
                    : 'ArrowRight'
                }
                size={18}
                color={
                  unfinishedAction === 'MOVE_TO_NEXT_SPRINT'
                    ? colors.brandPrimary
                    : colors.textMuted
                }
              />
              <AppText variant="bodySmall" tone="primary" style={styles.flexOne}>
                {copy.planning.moveToNextSprint}
              </AppText>
            </Pressable>
          </View>

          {unfinishedAction === 'MOVE_TO_NEXT_SPRINT' ? (
            otherPlannedSprints.length === 0 ? (
              <AppText variant="microCaption" tone="warning" testID={`${testID}-no-planned`}>
                {copy.planning.noPlannedSprintTarget}
              </AppText>
            ) : (
              <View style={styles.targetList}>
                <AppText variant="microCaption" tone="muted">
                  {copy.planning.selectTargetSprint}
                </AppText>
                {otherPlannedSprints.map((item) => {
                  const selected = targetSprintId === item.id;
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setTargetSprintId(item.id)}
                      testID={`${testID}-target-${item.id}`}
                      style={[
                        styles.targetChip,
                        {
                          backgroundColor: selected
                            ? colors.infoBg
                            : colors.bgSurface,
                          borderColor: selected
                            ? colors.infoFg
                            : colors.borderSubtle,
                        },
                      ]}>
                      <AppText
                        variant="labelSmall"
                        color={selected ? colors.infoFg : colors.textPrimary}>
                        {item.name}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            )
          ) : null}
        </View>
      )}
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
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  section: {
    gap: SPACING.md,
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  goalInput: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  radioGroup: {
    gap: SPACING.sm,
  },
  radioCard: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
  },
  targetList: {
    gap: SPACING.xs,
  },
  targetChip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
});
