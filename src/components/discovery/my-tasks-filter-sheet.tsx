import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon, InputField, ToggleSwitch } from '@/components/ui';
import { useDiscoveryAiCopy } from '@/i18n/discovery-ai-copy';
import { isValidIsoDateString } from '@/lib/discovery-api';
import { createDefaultMyTasksFilters } from '@/stores/discovery-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { WorkspaceSummary } from '@/types/auth';
import {
  COLUMN_STATUS_CATEGORIES,
  TASK_PRIORITIES,
  type ColumnStatusCategory,
  type TaskPriority,
} from '@/types/board';
import type {
  MyTaskSortDirection,
  MyTaskSortKey,
  MyTasksFilters,
} from '@/types/discovery';

export interface MyTasksFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  filters: MyTasksFilters;
  workspaces: readonly WorkspaceSummary[];
  onApply: (next: MyTasksFilters) => void;
  onReset: () => void;
  testID?: string;
}

const SORT_OPTIONS: readonly MyTaskSortKey[] = ['dueDate', 'priority', 'status'];

export function MyTasksFilterSheet(props: MyTasksFilterSheetProps) {
  if (!props.visible) {
    return null;
  }
  return <MyTasksFilterSheetContent {...props} />;
}

function MyTasksFilterSheetContent({
  visible,
  onClose,
  filters,
  workspaces,
  onApply,
  onReset,
  testID = 'my-tasks-filter-sheet',
}: MyTasksFilterSheetProps) {
  const { colors } = useDevFlowTheme();
  const copy = useDiscoveryAiCopy();

  const [draft, setDraft] = useState<MyTasksFilters>(() => ({ ...filters }));
  const [dueFromInput, setDueFromInput] = useState(filters.dueFrom ?? '');
  const [dueToInput, setDueToInput] = useState(filters.dueTo ?? '');
  const [dateError, setDateError] = useState<string | null>(null);

  const handleToggleStatus = (status: ColumnStatusCategory) => {
    setDraft((prev) => ({
      ...prev,
      status: prev.status === status ? null : status,
    }));
  };

  const handleTogglePriority = (priority: TaskPriority) => {
    setDraft((prev) => ({
      ...prev,
      priority: prev.priority === priority ? null : priority,
    }));
  };

  const handleReset = () => {
    const defaults = createDefaultMyTasksFilters();
    setDraft(defaults);
    setDueFromInput('');
    setDueToInput('');
    setDateError(null);
    onReset();
    onClose();
  };

  const handleApply = () => {
    const trimmedFrom = dueFromInput.trim();
    const trimmedTo = dueToInput.trim();

    if (trimmedFrom.length > 0 && !isValidIsoDateString(trimmedFrom)) {
      setDateError(copy.filterSheet.dateFormatError);
      return;
    }
    if (trimmedTo.length > 0 && !isValidIsoDateString(trimmedTo)) {
      setDateError(copy.filterSheet.dateFormatError);
      return;
    }
    if (trimmedFrom.length > 0 && trimmedTo.length > 0 && trimmedFrom > trimmedTo) {
      setDateError(copy.filterSheet.dueRangeError);
      return;
    }

    setDateError(null);
    onApply({
      ...draft,
      dueFrom: trimmedFrom.length > 0 ? trimmedFrom : null,
      dueTo: trimmedTo.length > 0 ? trimmedTo : null,
    });
    onClose();
  };

  const sortLabelMap: Record<MyTaskSortKey, string> = {
    dueDate: copy.filterSheet.sortDueDate,
    priority: copy.filterSheet.sortPriority,
    status: copy.filterSheet.sortStatus,
  };

  const directionOptions: readonly { key: MyTaskSortDirection; label: string }[] = [
    { key: 'asc', label: copy.filterSheet.directionAsc },
    { key: 'desc', label: copy.filterSheet.directionDesc },
  ];

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.filterSheet.title}
      subtitle={copy.filterSheet.subtitle}
      closeAccessibilityLabel={copy.aiChat.closeA11y}
      testID={testID}
      footer={
        <View style={styles.footerRow}>
          <Button
            label={copy.filterSheet.reset}
            variant="secondary"
            size="md"
            onPress={handleReset}
            testID={`${testID}-reset`}
            style={styles.footerButton}
          />
          <Button
            label={copy.filterSheet.apply}
            variant="primary"
            size="md"
            onPress={handleApply}
            testID={`${testID}-apply`}
            style={styles.footerButton}
          />
        </View>
      }>
      {/* Workspace picker */}
      <View style={styles.section}>
        <AppText variant="labelSmall" tone="muted">
          {copy.filterSheet.workspaceSection}
        </AppText>
        <View style={styles.chipWrap}>
          <FilterOptionChip
            label={copy.myTasks.allWorkspaces}
            selected={draft.workspaceId === null}
            onPress={() => setDraft((prev) => ({ ...prev, workspaceId: null }))}
            testID={`${testID}-workspace-all`}
          />
          {workspaces.map((ws) => (
            <FilterOptionChip
              key={ws.id}
              label={ws.name}
              selected={draft.workspaceId === ws.id}
              onPress={() => setDraft((prev) => ({ ...prev, workspaceId: ws.id }))}
              testID={`${testID}-workspace-${ws.id}`}
            />
          ))}
        </View>
      </View>

      {/* Status chips */}
      <View style={styles.section}>
        <AppText variant="labelSmall" tone="muted">
          {copy.filterSheet.statusSection}
        </AppText>
        <View style={styles.chipWrap}>
          {COLUMN_STATUS_CATEGORIES.map((status) => (
            <FilterOptionChip
              key={status}
              label={copy.myTasks.statuses[status]}
              selected={draft.status === status}
              onPress={() => handleToggleStatus(status)}
              testID={`${testID}-status-${status}`}
            />
          ))}
        </View>
      </View>

      {/* Priority chips */}
      <View style={styles.section}>
        <AppText variant="labelSmall" tone="muted">
          {copy.filterSheet.prioritySection}
        </AppText>
        <View style={styles.chipWrap}>
          {TASK_PRIORITIES.map((priority) => (
            <FilterOptionChip
              key={priority}
              label={copy.myTasks.priorities[priority]}
              selected={draft.priority === priority}
              onPress={() => handleTogglePriority(priority)}
              testID={`${testID}-priority-${priority}`}
            />
          ))}
        </View>
      </View>

      {/* Blocked toggle (local fallback notice) */}
      <View
        style={[
          styles.toggleCard,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.toggleMeta}>
          <AppText variant="cardTitle" tone="primary">
            {copy.filterSheet.blockedToggleLabel}
          </AppText>
          <AppText variant="microCaption" tone="muted">
            {copy.filterSheet.blockedToggleHint}
          </AppText>
        </View>
        <ToggleSwitch
          value={draft.blockedOnly}
          onValueChange={(next) => setDraft((prev) => ({ ...prev, blockedOnly: next }))}
          accessibilityLabel={copy.filterSheet.blockedToggleLabel}
          testID={`${testID}-blocked-toggle`}
        />
      </View>

      {/* Due date range */}
      <View style={styles.section}>
        <AppText variant="labelSmall" tone="muted">
          {copy.filterSheet.dueRangeSection}
        </AppText>
        <View style={styles.dateRow}>
          <View style={styles.dateField}>
            <InputField
              label={copy.filterSheet.dueFromLabel}
              value={dueFromInput}
              onChangeText={(value) => {
                setDueFromInput(value);
                if (dateError) setDateError(null);
              }}
              placeholder={copy.filterSheet.duePlaceholder}
              autoCapitalize="none"
              autoCorrect={false}
              surfaceVariant="surface"
              testID={`${testID}-due-from`}
            />
          </View>
          <View style={styles.dateField}>
            <InputField
              label={copy.filterSheet.dueToLabel}
              value={dueToInput}
              onChangeText={(value) => {
                setDueToInput(value);
                if (dateError) setDateError(null);
              }}
              placeholder={copy.filterSheet.duePlaceholder}
              autoCapitalize="none"
              autoCorrect={false}
              surfaceVariant="surface"
              testID={`${testID}-due-to`}
            />
          </View>
        </View>
        {dateError ? (
          <View style={styles.errorRow}>
            <Icon name="AlertCircle" size={14} color={colors.dangerFg} />
            <AppText variant="microCaption" tone="danger" testID={`${testID}-date-error`}>
              {dateError}
            </AppText>
          </View>
        ) : null}
      </View>

      {/* Sort & Direction */}
      <View style={styles.section}>
        <AppText variant="labelSmall" tone="muted">
          {copy.filterSheet.sortSection}
        </AppText>
        <View style={styles.chipWrap}>
          {SORT_OPTIONS.map((option) => (
            <FilterOptionChip
              key={option}
              label={sortLabelMap[option]}
              selected={draft.sort === option}
              onPress={() => setDraft((prev) => ({ ...prev, sort: option }))}
              testID={`${testID}-sort-${option}`}
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="labelSmall" tone="muted">
          {copy.filterSheet.directionSection}
        </AppText>
        <View style={styles.chipWrap}>
          {directionOptions.map((option) => (
            <FilterOptionChip
              key={option.key}
              label={option.label}
              selected={draft.direction === option.key}
              onPress={() => setDraft((prev) => ({ ...prev, direction: option.key }))}
              testID={`${testID}-direction-${option.key}`}
            />
          ))}
        </View>
      </View>
    </BottomSheetShell>
  );
}

function FilterOptionChip({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useDevFlowTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected
            ? colors.brandPrimarySubtle
            : pressed
              ? colors.bgSurfaceInteractive
              : colors.bgSurface,
          borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
        },
      ]}>
      <AppText
        variant="labelSmall"
        color={selected ? colors.brandPrimary : colors.textSecondary}
        numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  toggleMeta: {
    flex: 1,
    gap: 2,
  },
  dateRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  dateField: {
    flex: 1,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  footerButton: {
    flex: 1,
  },
});
