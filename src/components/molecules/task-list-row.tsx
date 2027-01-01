import { memo } from 'react';
import {
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  AppText,
  AvatarGroup,
  Badge,
  Icon,
  type AvatarGroupPerson,
  type BadgeTone,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useShellCopy } from '@/i18n/shell-copy';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

export interface TaskListRowProps {
  taskKey: string;
  title: string;
  statusLabel: string;
  statusTone?: BadgeTone;
  priorityLabel?: string;
  priorityTone?: BadgeTone;
  subtitle?: string;
  isOverdue?: boolean;
  assignees?: readonly AvatarGroupPerson[];
  showChevron?: boolean;
  /** Renders a leading selection checkbox for List bulk actions or My Tasks completion toggles. */
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (nextSelected: boolean) => void;
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export const TaskListRow = memo(function TaskListRow({
  taskKey,
  title,
  statusLabel,
  statusTone = 'info',
  priorityLabel,
  priorityTone = 'warning',
  subtitle,
  isOverdue = false,
  assignees = [],
  showChevron = true,
  selectable = false,
  selected = false,
  onToggleSelect,
  onPress,
  onLongPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  className,
  style,
}: TaskListRowProps) {
  const copy = useShellCopy();
  const { colors } = useDevFlowTheme();

  const hasRowAction = Boolean(onPress || onLongPress || (selectable && onToggleSelect));
  const isInteractive = hasRowAction && !disabled;

  const handleRowPress = (event: GestureResponderEvent) => {
    if (disabled) {
      return;
    }
    if (onPress) {
      onPress(event);
      return;
    }
    if (selectable && onToggleSelect) {
      onToggleSelect(!selected);
    }
  };

  const handleCheckboxPress = () => {
    if (disabled) {
      return;
    }
    onToggleSelect?.(!selected);
  };

  const composedAccessibilityLabel =
    accessibilityLabel ??
    [taskKey, title, statusLabel, priorityLabel, subtitle]
      .filter((part): part is string => Boolean(part))
      .join(', ');

  return (
    <Pressable
      accessible={!selectable || !onToggleSelect}
      accessibilityRole={hasRowAction ? 'button' : undefined}
      accessibilityLabel={composedAccessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={
        hasRowAction ? { disabled, selected } : undefined
      }
      disabled={!isInteractive}
      onPress={onPress || (selectable && onToggleSelect) ? handleRowPress : undefined}
      onLongPress={onLongPress}
      testID={testID}
      className={className}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor: colors.bgSurface,
          borderColor: selected
            ? colors.brandPrimary
            : pressed && isInteractive
              ? colors.borderStrong
              : colors.borderSubtle,
          opacity: disabled ? 0.6 : pressed && isInteractive ? 0.94 : 1,
        },
        style,
      ]}>
      {selectable ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={copy.task.select(taskKey)}
          accessibilityState={{ checked: selected, disabled }}
          disabled={disabled || !onToggleSelect}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          onPress={handleCheckboxPress}
          testID={testID ? `${testID}-checkbox` : undefined}
          style={[
            styles.checkbox,
            {
              backgroundColor: selected
                ? colors.brandPrimary
                : colors.bgSurfaceElevated,
              borderColor: selected ? colors.brandPrimary : colors.borderStrong,
            },
          ]}>
          {selected ? (
            <Icon name="Check" size={12} color={colors.textOnBrand} strokeWidth={2.2} />
          ) : null}
        </Pressable>
      ) : null}

      <View style={styles.leftStack}>
        <View style={styles.metaRow}>
          <AppText
            variant="monoKey"
            tone="brand"
            numberOfLines={1}
            maxFontSizeMultiplier={1.25}>
            {taskKey}
          </AppText>

          <Badge
            label={statusLabel}
            tone={statusTone}
            size="sm"
            testID={testID ? `${testID}-status-badge` : undefined}
          />

          {priorityLabel ? (
            <Badge
              label={priorityLabel}
              tone={priorityTone}
              size="sm"
              testID={testID ? `${testID}-priority-badge` : undefined}
            />
          ) : null}
        </View>

        <AppText
          variant="cardTitle"
          tone="primary"
          numberOfLines={2}
          ellipsizeMode="tail">
          {title}
        </AppText>

        {subtitle ? (
          <AppText
            variant="microCaption"
            tone={isOverdue ? 'danger' : 'muted'}
            numberOfLines={1}
            ellipsizeMode="tail">
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {assignees.length > 0 || showChevron ? (
        <View style={styles.rightStack}>
          <AvatarGroup
            people={assignees}
            size="sm"
            testID={testID ? `${testID}-assignees` : undefined}
          />

          {showChevron ? (
            <Icon
              name="ChevronRight"
              size={14}
              color={colors.textMuted}
            />
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  container: {
    minHeight: 80,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
    gap: 10,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: RADIUS.micro,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  leftStack: {
    flex: 1,
    gap: SPACING.xs,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  rightStack: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
    flexShrink: 0,
  },
});
