import type { ComponentProps } from 'react';
import {
  Pressable as NativePressable,
  StyleSheet,
  type Insets,
  type ViewStyle,
} from 'react-native';

const MIN_TOUCH_SIZE = 44;
/** Chips usually sit 6 to 8px apart; a larger slop would steal taps from the one next to them. */
const MAX_VERTICAL_SLOP = 6;
const MAX_HORIZONTAL_SLOP = 3;
const PRESSED_STYLE: ViewStyle = { opacity: 0.65 };
/** `hovered` only exists in the types Expo generates, which CI does not have; a constant fits both. */
const RESTING_STATE = { pressed: false, hovered: false };

function missingSlop(size: unknown, limit: number): number {
  return typeof size === 'number' && size < MIN_TOUCH_SIZE
    ? Math.min(Math.ceil((MIN_TOUCH_SIZE - size) / 2), limit)
    : 0;
}

/** Extra touch area for a control drawn smaller than 44px, or `undefined` when none is needed. */
export function resolveTouchSlop(style: ViewStyle | null | undefined): Insets | undefined {
  const vertical = missingSlop(style?.height ?? style?.minHeight, MAX_VERTICAL_SLOP);
  const horizontal = missingSlop(style?.width, MAX_HORIZONTAL_SLOP);
  if (vertical === 0 && horizontal === 0) {
    return undefined;
  }
  return { top: vertical, bottom: vertical, left: horizontal, right: horizontal };
}

export type PressableProps = ComponentProps<typeof NativePressable>;

/**
 * React Native's `Pressable` with the two things every control needs: it dims while pressed unless
 * its `style` function already handles that, and small controls get a larger touch area. Absolutely
 * positioned ones (backdrops, scrims) never dim.
 */
export function Pressable({ style, hitSlop, ...props }: PressableProps) {
  const restingStyle = StyleSheet.flatten(
    typeof style === 'function' ? style(RESTING_STATE) : style,
  );
  const dims = typeof style !== 'function' && restingStyle?.position !== 'absolute';

  return (
    <NativePressable
      {...props}
      hitSlop={hitSlop ?? resolveTouchSlop(restingStyle)}
      style={
        dims && typeof style !== 'function'
          ? ({ pressed }) => [style, pressed ? PRESSED_STYLE : null]
          : style
      }
    />
  );
}
