import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import {
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS } from '@/theme/tokens';

const TRACK_WIDTH = 46;
const TRACK_HEIGHT = 26;
const THUMB_SIZE = 20;
const THUMB_TRAVEL = TRACK_WIDTH - 2 - 4 - THUMB_SIZE; // 20px exact travel inside 1px border + 2px inner padding

export interface ToggleSwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function ToggleSwitch({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
}: ToggleSwitchProps) {
  const { colors } = useDevFlowTheme();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    progress.value = withTiming(value ? 1 : 0, { duration: 180 });
  }, [progress, value]);

  const thumbAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * THUMB_TRAVEL }],
  }));

  const handlePress = () => {
    if (disabled) {
      return;
    }

    if (process.env.EXPO_OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }

    onValueChange(!value);
  };

  const trackBackgroundColor = value
    ? colors.brandPrimary
    : colors.bgSurfaceInteractive;
  const trackBorderColor = value ? colors.brandPrimary : colors.borderStrong;
  const thumbBackgroundColor = value ? colors.textOnBrand : '#FFFFFF';

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: value, disabled }}
      aria-checked={value}
      aria-disabled={disabled}
      disabled={disabled}
      hitSlop={{ top: 9, bottom: 9, left: 0, right: 0 }}
      onPress={handlePress}
      testID={testID}
      style={[
        styles.track,
        {
          backgroundColor: trackBackgroundColor,
          borderColor: trackBorderColor,
          opacity: disabled ? 0.5 : 1,
        },
        style,
      ]}>
      <Animated.View
        testID={testID ? `${testID}-thumb` : undefined}
        style={[
          styles.thumb,
          { backgroundColor: thumbBackgroundColor },
          thumbAnimatedStyle,
        ]}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: 2,
    justifyContent: 'center',
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: RADIUS.full,
  },
});
