import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
}

interface ChoiceChipsProps<T extends string> {
  label: string;
  options: readonly ChoiceOption<T>[];
  selected: readonly T[];
  onPress: (value: T) => void;
  /** `true` when several options can be on at once. */
  multiple?: boolean;
  errorText?: string;
  disabled?: boolean;
  testID: string;
}

/** Labelled, wrapping row of selectable chips. */
export function ChoiceChips<T extends string>({
  label,
  options,
  selected,
  onPress,
  multiple = false,
  errorText,
  disabled = false,
  testID,
}: ChoiceChipsProps<T>) {
  const { colors } = useDevFlowTheme();
  return (
    <View style={styles.block} testID={testID}>
      <AppText variant="labelSmall" tone="secondary">
        {label}
      </AppText>
      <View style={styles.row}>
        {options.map((option) => {
          const isOn = selected.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: isOn, disabled }}
              accessibilityLabel={option.label}
              disabled={disabled}
              hitSlop={4}
              onPress={() => onPress(option.value)}
              testID={`${testID}-${option.value || 'all'}`}
              style={[
                styles.chip,
                {
                  backgroundColor: isOn ? colors.brandPrimarySubtle : colors.bgSurface,
                  borderColor: isOn ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}>
              <AppText
                variant="labelSmall"
                color={isOn ? colors.brandPrimary : colors.textSecondary}>
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {errorText ? (
        <AppText variant="bodySmall" tone="danger" testID={`${testID}-error`}>
          {errorText}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    justifyContent: 'center',
  },
});
