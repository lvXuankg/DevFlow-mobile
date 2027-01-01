import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useAgileCopy } from '@/i18n/agile-copy';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import {
  AGILE_LIMITS,
  REPORT_WINDOW_OPTIONS,
  type ReportWindowOption,
  type ReportsFilterState,
  type SprintResponse,
} from '@/types/agile';

export interface ReportsFilterSheetProps {
  visible: boolean;
  filters: ReportsFilterState;
  sprints: readonly SprintResponse[];
  onClose: () => void;
  onApply: (next: ReportsFilterState) => void;
  testID?: string;
}

/** `MOD-31` Reports Filter & Overload Threshold Sheet. */
export function ReportsFilterSheet(props: ReportsFilterSheetProps) {
  if (!props.visible) {
    return null;
  }
  const sessionKey = `${props.filters.sprintId ?? 'all'}-${props.filters.windowDays}-${props.filters.maxTasks}-${props.filters.maxPoints}`;
  return <ReportsFilterSheetContent key={sessionKey} {...props} />;
}

function ReportsFilterSheetContent({
  visible,
  filters,
  sprints,
  onClose,
  onApply,
  testID = 'reports-filter-sheet',
}: ReportsFilterSheetProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();

  const [windowDays, setWindowDays] = useState<ReportWindowOption>(filters.windowDays);
  const [sprintId, setSprintId] = useState<string | null>(filters.sprintId);
  const [maxTasksText, setMaxTasksText] = useState(String(filters.maxTasks));
  const [maxPointsText, setMaxPointsText] = useState(String(filters.maxPoints));
  const [error, setError] = useState<string | null>(null);

  const handleReset = () => {
    setWindowDays(AGILE_LIMITS.DEFAULT_CFD_WINDOW_DAYS);
    setSprintId(null);
    setMaxTasksText(String(AGILE_LIMITS.DEFAULT_MAX_TASKS_THRESHOLD));
    setMaxPointsText(String(AGILE_LIMITS.DEFAULT_MAX_POINTS_THRESHOLD));
    setError(null);
  };

  const handleApply = () => {
    const parsedTasks = Number.parseInt(maxTasksText.trim(), 10);
    const parsedPoints = Number.parseInt(maxPointsText.trim(), 10);

    if (
      !Number.isFinite(parsedTasks) ||
      parsedTasks < 1 ||
      parsedTasks > AGILE_LIMITS.MAX_THRESHOLD_TASKS ||
      !Number.isFinite(parsedPoints) ||
      parsedPoints < 1 ||
      parsedPoints > AGILE_LIMITS.MAX_THRESHOLD_POINTS
    ) {
      setError(copy.reports.thresholdValidationError);
      return;
    }

    setError(null);
    onApply({
      windowDays,
      sprintId,
      maxTasks: parsedTasks,
      maxPoints: parsedPoints,
    });
    onClose();
  };

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.reports.filterModalTitle}
      testID={testID}
      footer={
        <View style={styles.footerRow}>
          <Button
            variant="secondary"
            label={copy.common.reset}
            onPress={handleReset}
            style={styles.flexOne}
            testID={`${testID}-reset`}
          />
          <Button
            variant="primary"
            label={copy.common.apply}
            onPress={handleApply}
            style={styles.flexOne}
            testID={`${testID}-apply`}
          />
        </View>
      }>
      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.reports.filterWindowLabel}
        </AppText>
        <View style={styles.chipRow}>
          {REPORT_WINDOW_OPTIONS.map((days) => {
            const active = windowDays === days;
            return (
              <Pressable
                key={days}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setWindowDays(days)}
                testID={`${testID}-window-${days}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: active
                      ? colors.brandPrimary
                      : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {copy.reports.windowDays(days)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.reports.filterSprintLabel}
        </AppText>
        <View style={styles.chipRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: sprintId === null }}
            onPress={() => setSprintId(null)}
            testID={`${testID}-sprint-all`}
            style={[
              styles.chip,
              {
                backgroundColor:
                  sprintId === null ? colors.brandPrimarySubtle : colors.bgSurface,
                borderColor:
                  sprintId === null ? colors.brandPrimary : colors.borderSubtle,
              },
            ]}>
            <AppText
              variant="labelSmall"
              color={sprintId === null ? colors.brandPrimary : colors.textSecondary}>
              {copy.common.allSprints}
            </AppText>
          </Pressable>
          {sprints.map((sprint) => {
            const active = sprintId === sprint.id;
            return (
              <Pressable
                key={sprint.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setSprintId(sprint.id)}
                testID={`${testID}-sprint-${sprint.id}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: active
                      ? colors.brandPrimary
                      : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={active ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {sprint.name}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.reports.filterThresholdsLabel}
        </AppText>
        <View style={styles.inputRow}>
          <View style={styles.flexOne}>
            <InputField
              label={copy.reports.maxTasksLabel}
              value={maxTasksText}
              onChangeText={(text) => {
                setMaxTasksText(text.replace(/[^0-9]/g, ''));
                if (error) setError(null);
              }}
              keyboardType="number-pad"
              surfaceVariant="surface"
              testID={`${testID}-max-tasks`}
            />
          </View>
          <View style={styles.flexOne}>
            <InputField
              label={copy.reports.maxPointsLabel}
              value={maxPointsText}
              onChangeText={(text) => {
                setMaxPointsText(text.replace(/[^0-9]/g, ''));
                if (error) setError(null);
              }}
              keyboardType="number-pad"
              surfaceVariant="surface"
              testID={`${testID}-max-points`}
            />
          </View>
        </View>
        {error ? (
          <AppText variant="microCaption" tone="danger" testID={`${testID}-error`}>
            {error}
          </AppText>
        ) : null}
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
  group: {
    gap: SPACING.sm,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  inputRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
