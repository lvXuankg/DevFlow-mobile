import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type Insets,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { AppText } from '@/components/ui/text';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, type TypographyVariant } from '@/theme/tokens';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps
  extends Omit<PressableProps, 'style' | 'children' | 'disabled'> {
  label?: string;
  children?: ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  leftIcon?: IconName;
  rightIcon?: IconName;
  fullWidth?: boolean;
  haptic?: boolean;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const BUTTON_SIZE_SPECS: Record<
  ButtonSize,
  {
    minHeight: number;
    paddingHorizontal: number;
    borderRadius: number;
    iconSize: number;
    textVariant: TypographyVariant;
    hitSlop?: Insets;
  }
> = {
  sm: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    iconSize: 16,
    textVariant: 'labelSmall',
    hitSlop: { top: 5, bottom: 5, left: 4, right: 4 },
  },
  md: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: RADIUS.lg,
    iconSize: 18,
    textVariant: 'bodySmall',
    hitSlop: { top: 1, bottom: 1, left: 0, right: 0 },
  },
  lg: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: RADIUS.lg,
    iconSize: 18,
    textVariant: 'cardTitle',
  },
};

export function Button({
  label,
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  haptic = true,
  onPress,
  accessibilityLabel,
  hitSlop,
  className,
  style,
  ...rest
}: ButtonProps) {
  const { colors } = useDevFlowTheme();
  const sizeSpec = BUTTON_SIZE_SPECS[size];
  const isDisabled = Boolean(disabled || loading);

  const variantPalette = (() => {
    switch (variant) {
      case 'primary':
        return {
          backgroundColor: colors.brandPrimary,
          pressedBackgroundColor: colors.brandPrimaryHover,
          borderColor: 'transparent',
          borderWidth: 0,
          foregroundColor: colors.textOnBrand,
        };
      case 'secondary':
        return {
          backgroundColor: colors.bgSurfaceElevated,
          pressedBackgroundColor: colors.bgSurfaceInteractive,
          borderColor: colors.borderStrong,
          borderWidth: 1,
          foregroundColor: colors.textPrimary,
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          pressedBackgroundColor: colors.bgSurfaceInteractive,
          borderColor: 'transparent',
          borderWidth: 0,
          foregroundColor: colors.textSecondary,
        };
      case 'danger':
        return {
          backgroundColor: colors.dangerBg,
          pressedBackgroundColor: colors.dangerBg,
          borderColor: colors.dangerFg,
          borderWidth: 1,
          foregroundColor: colors.dangerFg,
        };
    }
  })();

  const handlePress = (event: GestureResponderEvent) => {
    if (isDisabled) {
      return;
    }

    if (haptic && process.env.EXPO_OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }

    onPress?.(event);
  };

  const resolvedText =
    label ?? (typeof children === 'string' || typeof children === 'number' ? String(children) : undefined);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? resolvedText}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      hitSlop={hitSlop ?? sizeSpec.hitSlop}
      onPress={handlePress}
      className={className}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: sizeSpec.minHeight,
          paddingHorizontal: sizeSpec.paddingHorizontal,
          borderRadius: sizeSpec.borderRadius,
          backgroundColor: pressed
            ? variantPalette.pressedBackgroundColor
            : variantPalette.backgroundColor,
          borderColor: variantPalette.borderColor,
          borderWidth: variantPalette.borderWidth,
          opacity: disabled && !loading ? 0.5 : pressed && variant === 'danger' ? 0.8 : 1,
        },
        fullWidth ? styles.fullWidth : styles.autoWidth,
        style,
      ]}
      {...rest}>
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variantPalette.foregroundColor}
          testID={rest.testID ? `${rest.testID}-spinner` : undefined}
        />
      ) : leftIcon ? (
        <Icon
          name={leftIcon}
          size={sizeSpec.iconSize}
          color={variantPalette.foregroundColor}
        />
      ) : null}

      {resolvedText !== undefined ? (
        <AppText
          variant={sizeSpec.textVariant}
          color={variantPalette.foregroundColor}
          align="center"
          numberOfLines={1}
          ellipsizeMode="tail"
          maxFontSizeMultiplier={1.3}
          style={process.env.EXPO_OS === 'android' ? styles.androidLabel : undefined}>
          {resolvedText}
        </AppText>
      ) : (
        children
      )}

      {!loading && rightIcon ? (
        <Icon
          name={rightIcon}
          size={sizeSpec.iconSize}
          color={variantPalette.foregroundColor}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fullWidth: {
    width: '100%',
  },
  autoWidth: {
    alignSelf: 'flex-start',
  },
  androidLabel: {
    // Room for glyph overhang at the edges. Keep it small: it is taken from the label.
    paddingHorizontal: 4,
  },
});
