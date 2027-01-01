import { useLayoutEffect, useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

/** The part of expo-router's `screenLayout` argument this layout needs. */
export interface SwipeBackLayoutProps {
  children: ReactNode;
  route: { key: string };
  navigation: {
    getState: () => { routes: readonly { key: string }[] };
    goBack: () => void;
  };
}

const ACTIVATION_DISTANCE = 18;
const VERTICAL_TOLERANCE = 14;
const COMMIT_DISTANCE = 72;
const COMMIT_VELOCITY = 600;
const FOLLOW_RATIO = 0.5;
/** Longer than the pop transition; only reached when a screen refuses to close. */
const REFUSED_RESET_DELAY = 450;

/** Whether a released rightward drag is long or fast enough to leave the screen. */
export function shouldSwipeBack(translationX: number, velocityX: number): boolean {
  'worklet';
  return translationX > COMMIT_DISTANCE || (translationX > 0 && velocityX > COMMIT_VELOCITY);
}

function SwipeBackSurface({ children, navigation, route }: SwipeBackLayoutProps) {
  const [isPushed, setIsPushed] = useState(false);
  const translateX = useSharedValue(0);
  const goBack = () => navigation.goBack();

  // Navigation state may be stale during render. A screen keeps its place in the stack for life.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- re-renders only this wrapper, once.
    setIsPushed(navigation.getState().routes[0]?.key !== route.key);
  }, [navigation, route.key]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  const pan = Gesture.Pan()
    .enabled(isPushed)
    .activeOffsetX(ACTIVATION_DISTANCE)
    .failOffsetX(-10)
    .failOffsetY([-VERTICAL_TOLERANCE, VERTICAL_TOLERANCE])
    .onUpdate((event) => {
      'worklet';
      translateX.set(Math.max(0, event.translationX) * FOLLOW_RATIO);
    })
    .onEnd((event) => {
      'worklet';
      if (shouldSwipeBack(event.translationX, event.velocityX)) {
        runOnJS(goBack)();
      }
    })
    .onFinalize((event, success) => {
      'worklet';
      const reset = withSpring(0, { damping: 24, stiffness: 260, overshootClamping: true });
      const isLeaving = success && shouldSwipeBack(event.translationX, event.velocityX);
      translateX.set(isLeaving ? withDelay(REFUSED_RESET_DELAY, reset) : reset);
    });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View collapsable={false} style={[styles.fill, animatedStyle]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Stack `screenLayout` that lets a pushed screen close with a right swipe started anywhere on it,
 * not only at the system edge. The first screen of a stack is left alone.
 */
export function SwipeBackLayout(props: SwipeBackLayoutProps) {
  if (process.env.EXPO_OS === 'web') {
    return <>{props.children}</>;
  }
  return <SwipeBackSurface {...props} />;
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
