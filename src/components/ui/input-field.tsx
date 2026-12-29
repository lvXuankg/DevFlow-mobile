import { useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type FocusEvent,
  type BlurEvent,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { AppText } from '@/components/ui/text';
import { useShellCopy } from '@/i18n/shell-copy';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, TYPOGRAPHY } from '@/theme/tokens';

export type InputFieldVisualState = 'default' | 'focused' | 'error' | 'disabled';

export interface InputFieldProps
  extends Omit<TextInputProps, 'style' | 'editable'> {
  label?: string;
  helperText?: string;
  errorText?: string;
  disabled?: boolean;
  leftIcon?: IconName;
  rightAccessory?: ReactNode;
  surfaceVariant?: 'elevated' | 'surface';
  className?: string;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
}

export function InputField({
  label,
  helperText,
  errorText,
  disabled = false,
  secureTextEntry = false,
  leftIcon,
  rightAccessory,
  surfaceVariant = 'elevated',
  onFocus,
  onBlur,
  accessibilityLabel,
  placeholderTextColor,
  testID,
  className,
  containerStyle,
  inputStyle,
  ...rest
}: InputFieldProps) {
  const copy = useShellCopy();
  const { colors } = useDevFlowTheme();
  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);

  const hasError = Boolean(errorText);
  const visualState: InputFieldVisualState = disabled
    ? 'disabled'
    : hasError
      ? 'error'
      : isFocused
        ? 'focused'
        : 'default';

  const stateTokens = (() => {
    switch (visualState) {
      case 'disabled':
        return {
          borderColor: colors.borderSubtle,
          borderWidth: 1,
          valueColor: colors.textDisabled,
          helperColor: colors.textDisabled,
          iconColor: colors.textDisabled,
        };
      case 'error':
        return {
          borderColor: colors.dangerFg,
          borderWidth: 1.5,
          valueColor: colors.textPrimary,
          helperColor: colors.dangerFg,
          iconColor: colors.dangerFg,
        };
      case 'focused':
        return {
          borderColor: colors.brandPrimary,
          borderWidth: 1.5,
          valueColor: colors.textPrimary,
          helperColor: colors.brandPrimary,
          iconColor: colors.brandPrimary,
        };
      case 'default':
        return {
          borderColor: colors.borderStrong,
          borderWidth: 1,
          valueColor: colors.textPrimary,
          helperColor: colors.textMuted,
          iconColor: colors.textMuted,
        };
    }
  })();

  const handleFocus = (event: FocusEvent) => {
    setIsFocused(true);
    onFocus?.(event);
  };

  const handleBlur = (event: BlurEvent) => {
    setIsFocused(false);
    onBlur?.(event);
  };

  const footerMessage = errorText ?? helperText;
  const inputBackgroundColor =
    surfaceVariant === 'surface' ? colors.bgSurface : colors.bgSurfaceElevated;

  return (
    <View
      testID={testID ? `${testID}-container` : undefined}
      className={className}
      style={[styles.container, disabled ? styles.disabledContainer : undefined, containerStyle]}>
      {label ? (
        <AppText
          variant="labelSmall"
          tone={disabled ? 'disabled' : 'secondary'}
          numberOfLines={1}
          ellipsizeMode="tail">
          {label}
        </AppText>
      ) : null}

      <View
        testID={testID ? `${testID}-box` : undefined}
        style={[
          styles.inputBox,
          {
            backgroundColor: inputBackgroundColor,
            borderColor: stateTokens.borderColor,
            borderWidth: stateTokens.borderWidth,
            paddingRight: secureTextEntry ? 2 : 12,
          },
        ]}>
        {leftIcon ? (
          <Icon name={leftIcon} size={18} color={stateTokens.iconColor} />
        ) : null}

        <TextInput
          testID={testID}
          editable={!disabled}
          secureTextEntry={Boolean(secureTextEntry && !isPasswordVisible)}
          onFocus={handleFocus}
          onBlur={handleBlur}
          accessibilityLabel={accessibilityLabel ?? label}
          accessibilityState={{ disabled }}
          placeholderTextColor={
            placeholderTextColor ?? (disabled ? colors.textDisabled : colors.textMuted)
          }
          selectionColor={colors.brandPrimary}
          style={[
            TYPOGRAPHY.bodyMedium,
            styles.input,
            { color: stateTokens.valueColor },
            inputStyle,
          ]}
          {...rest}
        />

        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isPasswordVisible ? copy.input.hidePassword : copy.input.showPassword}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => setIsPasswordVisible((prev) => !prev)}
            testID={testID ? `${testID}-password-toggle` : 'password-visibility-toggle'}
            style={styles.toggleButton}>
            <Icon
              name={isPasswordVisible ? 'EyeOff' : 'Eye'}
              size={18}
              color={disabled ? colors.textDisabled : colors.textMuted}
            />
          </Pressable>
        ) : (
          rightAccessory ?? null
        )}
      </View>

      {footerMessage ? (
        <AppText
          variant="microCaption"
          color={stateTokens.helperColor}
          accessibilityLiveRegion={hasError ? 'polite' : 'none'}
          testID={testID ? `${testID}-helper` : undefined}>
          {footerMessage}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 4,
  },
  disabledContainer: {
    opacity: 0.6,
  },
  inputBox: {
    minHeight: 46,
    borderRadius: RADIUS.md,
    paddingLeft: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
  },
  toggleButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
