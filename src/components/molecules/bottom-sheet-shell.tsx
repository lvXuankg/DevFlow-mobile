import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { useDockedBottomPadding, useKeyboardTop } from '@/hooks/use-keyboard-bottom-inset';
import { useStableCallback } from '@/hooks/use-stable-callback';
import { useShellCopy } from '@/i18n/shell-copy';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';

export type BottomSheetSurfaceVariant = 'elevated' | 'surface';

export interface BottomSheetShellProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children?: ReactNode;
  /** Optional sticky footer anchored below the scroll area with safe-area bottom inset. */
  footer?: ReactNode;
  /** Sheet surface color token: `'elevated'` (`bgSurfaceElevated`) or `'surface'` (`bgSurface`). */
  surfaceVariant?: BottomSheetSurfaceVariant;
  /** Wrap body children inside the Figma `17:831` bordered surface card slot. Defaults to `false`. */
  framedContent?: boolean;
  /** Dismiss sheet when tapping the scrim or dragging the sheet down. Defaults to `true`. */
  dismissOnBackdropPress?: boolean;
  /** Render children inside a vertical `ScrollView`. Defaults to `true`. */
  scrollable?: boolean;
  /** Show the 40x4 drag handle bar above the header. Defaults to `true`. */
  showDragHandle?: boolean;
  closeAccessibilityLabel?: string;
  testID?: string;
  contentContainerStyle?: StyleProp<ViewStyle>;
  sheetStyle?: StyleProp<ViewStyle>;
}

const ENTER_TIMING = { duration: 260, easing: Easing.out(Easing.cubic) };
const EXIT_TIMING = { duration: 190, easing: Easing.in(Easing.cubic) };
const DRAG_ACTIVATION = 10;
const DISMISS_DISTANCE = 110;
const DISMISS_VELOCITY = 900;

/** Whether a released downward drag is long or fast enough to close a sheet of `sheetHeight`. */
export function shouldDismissSheet(
  translationY: number,
  velocityY: number,
  sheetHeight: number,
): boolean {
  'worklet';
  const distance = sheetHeight > 0 ? Math.min(DISMISS_DISTANCE, sheetHeight * 0.35) : DISMISS_DISTANCE;
  return translationY > distance || (translationY > 0 && velocityY > DISMISS_VELOCITY);
}

/**
 * Keeps a RN `Modal` mounted on Android until the sheet has slid out. iOS hides the modal at once,
 * because it cannot present the next sheet while this one is still on screen.
 */
export function BottomSheetShell(props: BottomSheetShellProps) {
  const { visible, onClose } = props;
  const isAndroid = process.env.EXPO_OS === 'android';
  const [mounted, setMounted] = useState(visible);

  if (visible && !mounted) {
    setMounted(true);
  }

  return (
    <Modal
      visible={isAndroid ? visible || mounted : visible}
      transparent
      animationType={isAndroid ? 'none' : 'fade'}
      statusBarTranslucent
      onRequestClose={onClose}>
      <GestureHandlerRootView style={styles.root}>
        <SheetStage {...props} onExited={() => setMounted(false)} />
      </GestureHandlerRootView>
    </Modal>
  );
}

function SheetStage({ onExited, ...props }: BottomSheetShellProps & { onExited: () => void }) {
  const {
    visible,
    onClose,
    footer,
    surfaceVariant = 'elevated',
    dismissOnBackdropPress = true,
    testID,
    sheetStyle,
  } = props;
  const { colors, shadows } = useDevFlowTheme();
  const copy = useShellCopy();
  const closeAccessibilityLabel = props.closeAccessibilityLabel ?? copy.common.close;
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboardTop = useKeyboardTop();
  const bottomInsetPadding = useDockedBottomPadding(SPACING['2xl']);

  const defaultMaxHeight = Math.round(height * 0.88);
  const maxSheetHeight =
    keyboardTop === null
      ? defaultMaxHeight
      : Math.min(defaultMaxHeight, Math.round(keyboardTop - insets.top));

  // The sheet waits below the screen until its height is known, then slides exactly that far.
  const translateY = useSharedValue(height);
  const sheetHeight = useSharedValue(0);
  const scrollOffset = useSharedValue(0);
  const canDrag = useSharedValue(false);
  const hasOpened = useRef(false);
  const [releaseCount, setReleaseCount] = useState(0);
  const notifyExited = useStableCallback(onExited);

  const handleSheetLayout = (event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.height;
    sheetHeight.set(measured);
    if (!hasOpened.current && visible) {
      hasOpened.current = true;
      translateY.set(measured);
      translateY.set(withTiming(0, ENTER_TIMING));
    }
  };

  useEffect(() => {
    if (!visible) {
      const exit = withTiming(sheetHeight.get() || height, EXIT_TIMING, (finished) => {
        if (finished) {
          runOnJS(notifyExited)();
        }
      });
      translateY.set(exit);
      return;
    }
    // Reopened while closing, or the owner kept the sheet open after a dismissing drag.
    if (hasOpened.current) {
      translateY.set(withTiming(0, ENTER_TIMING));
    }
  }, [height, notifyExited, releaseCount, sheetHeight, translateY, visible]);

  const handleDragDismiss = useStableCallback(() => {
    onClose();
    setReleaseCount((count) => count + 1);
  });

  const scrollGesture = Gesture.Native();
  const dragGesture = Gesture.Pan()
    .enabled(dismissOnBackdropPress && visible && process.env.EXPO_OS !== 'web')
    .activeOffsetY(DRAG_ACTIVATION)
    .failOffsetY(-DRAG_ACTIVATION)
    .failOffsetX([-20, 20])
    .simultaneousWithExternalGesture(scrollGesture)
    .onStart(() => {
      'worklet';
      // Content scrolled away from the top has to scroll back first.
      canDrag.set(scrollOffset.get() <= 1);
    })
    .onUpdate((event) => {
      'worklet';
      if (canDrag.get()) {
        translateY.set(Math.max(0, event.translationY - DRAG_ACTIVATION));
      }
    })
    .onEnd((event) => {
      'worklet';
      if (!canDrag.get()) {
        return;
      }
      if (shouldDismissSheet(event.translationY, event.velocityY, sheetHeight.get())) {
        runOnJS(handleDragDismiss)();
      } else {
        translateY.set(withTiming(0, ENTER_TIMING));
      }
    });

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));
  const scrimAnimatedStyle = useAnimatedStyle(() => {
    const distance = sheetHeight.get() || height;
    return { opacity: Math.min(1, Math.max(0, 1 - translateY.get() / distance)) };
  });

  const sheetBackground =
    surfaceVariant === 'surface' ? colors.bgSurface : colors.bgSurfaceElevated;

  return (
    <View pointerEvents={visible ? 'auto' : 'none'} style={styles.root}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgScrim }, scrimAnimatedStyle]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeAccessibilityLabel}
          disabled={!dismissOnBackdropPress}
          onPress={dismissOnBackdropPress ? onClose : undefined}
          testID={testID ? `${testID}-backdrop` : 'bottom-sheet-backdrop'}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      <KeyboardAvoidingView
        // The sheet is docked to the bottom edge, so shrinking it ('height') would not lift it.
        behavior="padding"
        pointerEvents="box-none"
        style={styles.keyboardContainer}>
        <GestureDetector gesture={dragGesture}>
          <Animated.View
            accessibilityViewIsModal
            collapsable={false}
            onLayout={handleSheetLayout}
            testID={testID ?? 'bottom-sheet-shell'}
            style={[
              styles.sheet,
              shadows.sheet,
              {
                maxHeight: maxSheetHeight,
                backgroundColor: sheetBackground,
                borderColor: colors.borderSubtle,
                paddingBottom: footer ? 0 : bottomInsetPadding,
              },
              sheetStyle,
              sheetAnimatedStyle,
            ]}>
            <SheetContents
              {...props}
              closeAccessibilityLabel={closeAccessibilityLabel}
              sheetBackground={sheetBackground}
              scrollGesture={scrollGesture}
              onScrollOffsetChange={(offset) => {
                scrollOffset.set(offset);
              }}
            />
          </Animated.View>
        </GestureDetector>
      </KeyboardAvoidingView>
    </View>
  );
}

interface SheetContentsProps extends BottomSheetShellProps {
  closeAccessibilityLabel: string;
  sheetBackground: string;
  scrollGesture: ReturnType<typeof Gesture.Native>;
  onScrollOffsetChange: (offset: number) => void;
}

/**
 * Owners usually clear the sheet's target when they close it. Skipping renders while hidden keeps
 * the last contents on screen until the sheet has slid away.
 */
const SheetContents = memo(
  function SheetContents({
    onClose,
    title,
    subtitle,
    children,
    footer,
    framedContent = false,
    scrollable = true,
    showDragHandle = true,
    closeAccessibilityLabel,
    testID,
    contentContainerStyle,
    sheetBackground,
    scrollGesture,
    onScrollOffsetChange,
  }: SheetContentsProps) {
    const { colors } = useDevFlowTheme();
    const footerPaddingBottom = useDockedBottomPadding(SPACING.lg);

    const bodyNode = framedContent ? (
      <View
        style={[
          styles.framedSlot,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        {children}
      </View>
    ) : (
      children
    );

    return (
      <>
        {showDragHandle ? (
          <View
            testID={testID ? `${testID}-handle` : 'bottom-sheet-handle'}
            style={[styles.dragHandle, { backgroundColor: colors.borderStrong }]}
          />
        ) : null}

        <View style={styles.header}>
          <View style={styles.headerTitleGroup}>
            <AppText variant="displayMedium" tone="primary" numberOfLines={2}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="bodySmall" tone="muted" numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={closeAccessibilityLabel}
            onPress={onClose}
            testID={testID ? `${testID}-close` : 'bottom-sheet-close'}
            style={({ pressed }) => [
              styles.closeButton,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <Icon name="X" size={20} color={colors.textMuted} />
          </Pressable>
        </View>

        {scrollable ? (
          <GestureDetector gesture={scrollGesture}>
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) =>
                onScrollOffsetChange(event.nativeEvent.contentOffset.y)
              }
              scrollEventThrottle={16}
              showsVerticalScrollIndicator={false}
              style={styles.scrollView}
              contentContainerStyle={[styles.bodyContent, contentContainerStyle]}>
              {bodyNode}
            </ScrollView>
          </GestureDetector>
        ) : (
          <View style={[styles.bodyContent, contentContainerStyle]}>{bodyNode}</View>
        )}

        {footer ? (
          <View
            testID={testID ? `${testID}-footer` : 'bottom-sheet-footer'}
            style={[
              styles.footer,
              {
                backgroundColor: sheetBackground,
                borderTopColor: colors.borderSubtle,
                paddingBottom: footerPaddingBottom,
              },
            ]}>
            {footer}
          </View>
        ) : null}
      </>
    );
  },
  (_previous, next) => !next.visible,
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  keyboardContainer: {
    width: '100%',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingTop: 10,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: 14,
    gap: SPACING.md,
  },
  headerTitleGroup: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: SPACING.lg,
    gap: 14,
  },
  framedSlot: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.lg,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    marginTop: 14,
  },
});
