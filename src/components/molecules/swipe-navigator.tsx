import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useStableCallback } from '@/hooks/use-stable-callback';

export interface SwipeNavigatorProps {
  /** Position of the content on screen. Changing it plays the enter motion, swiped or tapped. */
  index: number;
  /** Number of positions. Use `Infinity` for an open-ended range such as calendar months. */
  count: number;
  onIndexChange: (nextIndex: number) => void;
  enabled?: boolean;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Wider than the native scroll slop, so nested horizontal scrollers and swipe rows win. */
const ACTIVATION_DISTANCE = 18;
const VERTICAL_TOLERANCE = 14;
const COMMIT_DISTANCE = 56;
const COMMIT_VELOCITY = 500;
const FOLLOW_RATIO = 0.35;
const ENTER_OFFSET = 36;

/** Direction a released drag should move in: `1` next, `-1` previous, `0` stay. */
export function resolveSwipeStep(
  translationX: number,
  velocityX: number,
  canGoPrevious: boolean,
  canGoNext: boolean,
): -1 | 0 | 1 {
  'worklet';
  const isFlick = Math.abs(velocityX) > COMMIT_VELOCITY && translationX * velocityX > 0;
  if (!isFlick && Math.abs(translationX) < COMMIT_DISTANCE) {
    return 0;
  }
  if (translationX < 0) {
    return canGoNext ? 1 : 0;
  }
  return canGoPrevious ? -1 : 0;
}

/**
 * Lets the user swipe left or right anywhere on the content to reach the neighbouring tab, view or
 * period. Vertical scrolling, taps and nested horizontal scrollers keep working as before.
 */
export function SwipeNavigator({
  index,
  count,
  onIndexChange,
  enabled = true,
  children,
  style,
  testID,
}: SwipeNavigatorProps) {
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const previousIndex = useRef(index);
  const goTo = useStableCallback((step: number) => onIndexChange(index + step));

  const canGoPrevious = index > 0;
  const canGoNext = index < count - 1;

  useLayoutEffect(() => {
    if (previousIndex.current === index) {
      return;
    }
    const direction = index > previousIndex.current ? 1 : -1;
    previousIndex.current = index;
    const config = { duration: 200, easing: Easing.out(Easing.cubic) };
    translateX.set(direction * ENTER_OFFSET);
    translateX.set(withTiming(0, config));
    opacity.set(0.4);
    opacity.set(withTiming(1, config));
  }, [index, opacity, translateX]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: translateX.get() }],
  }));

  // On web the detector disables text selection and touch scrolling; the tabs stay clickable.
  if (process.env.EXPO_OS === 'web') {
    return (
      <View testID={testID} style={[styles.fill, style]}>
        {children}
      </View>
    );
  }

  let pan = Gesture.Pan()
    .enabled(enabled && (canGoPrevious || canGoNext))
    .failOffsetY([-VERTICAL_TOLERANCE, VERTICAL_TOLERANCE]);

  // At either end the blocked direction fails, which leaves it free for an outer swipe-back.
  if (canGoPrevious && canGoNext) {
    pan = pan.activeOffsetX([-ACTIVATION_DISTANCE, ACTIVATION_DISTANCE]);
  } else if (canGoNext) {
    pan = pan.activeOffsetX(-ACTIVATION_DISTANCE).failOffsetX(ACTIVATION_DISTANCE);
  } else {
    pan = pan.activeOffsetX(ACTIVATION_DISTANCE).failOffsetX(-ACTIVATION_DISTANCE);
  }

  pan = pan
    .onUpdate((event) => {
      'worklet';
      translateX.set(event.translationX * FOLLOW_RATIO);
    })
    .onEnd((event) => {
      'worklet';
      const step = resolveSwipeStep(
        event.translationX,
        event.velocityX,
        canGoPrevious,
        canGoNext,
      );
      if (step !== 0) {
        runOnJS(goTo)(step);
      }
    })
    .onFinalize(() => {
      'worklet';
      translateX.set(withSpring(0, { damping: 24, stiffness: 260, overshootClamping: true }));
    });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View collapsable={false} testID={testID} style={[styles.fill, style, animatedStyle]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  // Spelled out so a caller inside a ScrollView can switch `flexBasis` to `auto`.
  fill: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
  },
});
