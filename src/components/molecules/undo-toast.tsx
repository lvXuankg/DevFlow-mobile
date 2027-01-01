import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AppText } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useShellCopy } from '@/i18n/shell-copy';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

export interface UndoToastProps {
  visible: boolean;
  message: string;
  actionLabel?: string;
  durationMs?: number;
  onUndo: () => void;
  onDismiss?: () => void;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

interface UndoToastContentProps extends Omit<UndoToastProps, 'visible'> {
  actionLabel: string;
  durationMs: number;
}

function UndoToastContent({
  message,
  actionLabel,
  durationMs,
  onUndo,
  onDismiss,
  testID,
  className,
  style,
}: UndoToastContentProps) {
  const { colors, shadows } = useDevFlowTheme();
  const hasCountdown = durationMs > 0;
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    hasCountdown ? Math.ceil(durationMs / 1000) : 0,
  );

  const progress = useSharedValue(1);
  const dismissTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const settledRef = useRef(false);
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  const clearTimers = useCallback(() => {
    if (dismissTimeoutRef.current !== null) {
      clearTimeout(dismissTimeoutRef.current);
      dismissTimeoutRef.current = null;
    }
    if (tickIntervalRef.current !== null) {
      clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    settledRef.current = false;

    if (!hasCountdown) {
      progress.value = 1;
      return () => {
        clearTimers();
        cancelAnimation(progress);
      };
    }

    progress.value = 1;
    progress.value = withTiming(0, {
      duration: durationMs,
      easing: Easing.linear,
    });

    const startedAt = Date.now();

    tickIntervalRef.current = setInterval(() => {
      const elapsedMs = Date.now() - startedAt;
      const nextSeconds = Math.max(0, Math.ceil((durationMs - elapsedMs) / 1000));
      setRemainingSeconds(nextSeconds);
    }, 1000);

    dismissTimeoutRef.current = setTimeout(() => {
      clearTimers();
      if (!settledRef.current) {
        settledRef.current = true;
        onDismissRef.current?.();
      }
    }, durationMs);

    return () => {
      clearTimers();
      cancelAnimation(progress);
    };
  }, [clearTimers, durationMs, hasCountdown, progress]);

  const progressBarAnimatedStyle = useAnimatedStyle(() => {
    const percent = Math.max(0, Math.min(100, progress.value * 100));
    return {
      width: `${percent}%`,
    };
  });

  const handleUndoPress = () => {
    if (settledRef.current) {
      return;
    }
    settledRef.current = true;
    clearTimers();
    cancelAnimation(progress);

    if (process.env.EXPO_OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }

    onUndo();
  };

  const buttonLabel = hasCountdown
    ? `${actionLabel} (${remainingSeconds}s)`
    : actionLabel;

  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={testID}
      className={className}
      style={[
        styles.shell,
        shadows.floating,
        {
          backgroundColor: colors.bgSurfaceElevated,
          borderColor: colors.borderStrong,
        },
        style,
      ]}>
      <View style={styles.topRow}>
        <AppText
          variant="bodySmall"
          tone="primary"
          numberOfLines={2}
          ellipsizeMode="tail"
          style={styles.message}>
          {message}
        </AppText>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={buttonLabel}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={handleUndoPress}
          testID={testID ? `${testID}-undo` : undefined}
          style={({ pressed }) => [
            styles.undoButton,
            { opacity: pressed ? 0.72 : 1 },
          ]}>
          <AppText
            variant="labelSmall"
            tone="brand"
            numberOfLines={1}>
            {buttonLabel}
          </AppText>
        </Pressable>
      </View>

      <View
        testID={testID ? `${testID}-progress-track` : undefined}
        style={[
          styles.progressTrack,
          { backgroundColor: colors.bgSurfaceInteractive },
        ]}>
        <Animated.View
          testID={testID ? `${testID}-progress-bar` : undefined}
          style={[
            styles.progressBar,
            { backgroundColor: colors.brandPrimary },
            progressBarAnimatedStyle,
          ]}
        />
      </View>
    </View>
  );
}

export function UndoToast({
  visible,
  message,
  actionLabel,
  durationMs = 5000,
  onUndo,
  onDismiss,
  testID,
  className,
  style,
}: UndoToastProps) {
  const copy = useShellCopy();
  if (!visible) {
    return null;
  }

  return (
    <UndoToastContent
      key={`${durationMs}:${message}`}
      message={message}
      actionLabel={actionLabel ?? copy.common.undo}
      durationMs={durationMs}
      onUndo={onUndo}
      onDismiss={onDismiss}
      testID={testID}
      className={className}
      style={style}
    />
  );
}

const styles = StyleSheet.create({
  shell: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  topRow: {
    minHeight: 46,
    paddingLeft: 14,
    paddingRight: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  message: {
    flex: 1,
  },
  undoButton: {
    minHeight: 30,
    justifyContent: 'center',
    flexShrink: 0,
  },
  progressTrack: {
    height: 3,
    width: '100%',
    overflow: 'hidden',
  },
  progressBar: {
    height: 3,
  },
});
