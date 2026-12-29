import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  Keyboard,
  StyleSheet,
  View,
  type KeyboardEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

export interface KeyboardAvoidingContentProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const IS_IOS = process.env.EXPO_OS === 'ios';

/**
 * Keeps content docked at the bottom above the keyboard.
 *
 * Not React Native's `KeyboardAvoidingView`: it keeps the height from its first layout and ignores
 * later offset changes, so when the offline banner pushes the screen down, the docked bar ends up
 * behind the keyboard by the height of the banner. Here the inset is derived from the current
 * position on every layout.
 */
export function KeyboardAvoidingContent({ children, style, testID }: KeyboardAvoidingContentProps) {
  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const [containerBottom, setContainerBottom] = useState(0);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(null);

  const measureContainer = () => {
    // Not `measureInWindow`: without edge-to-edge it subtracts the status bar, while the keyboard
    // coordinates do not.
    containerRef.current?.measure((_x, _y, _width, height, _pageX, pageY) => {
      if (Number.isFinite(pageY + height)) setContainerBottom(pageY + height);
    });
  };

  useEffect(() => {
    const onShow = (event: KeyboardEvent) => {
      Keyboard.scheduleLayoutAnimation(event);
      // iOS reports 0 here when "Prefer Cross-Fade Transitions" is on.
      const { screenY } = event.endCoordinates;
      setKeyboardTop(screenY > 0 ? screenY : null);
    };
    const onHide = (event: KeyboardEvent) => {
      if (event) Keyboard.scheduleLayoutAnimation(event);
      setKeyboardTop(null);
    };
    const subscriptions = [
      Keyboard.addListener(IS_IOS ? 'keyboardWillShow' : 'keyboardDidShow', onShow),
      Keyboard.addListener(IS_IOS ? 'keyboardWillHide' : 'keyboardDidHide', onHide),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  const keyboardInset = keyboardTop === null ? 0 : Math.max(containerBottom - keyboardTop, 0);

  return (
    <View
      ref={containerRef}
      style={[styles.container, { paddingBottom: keyboardInset }]}
      onLayout={measureContainer}>
      <View testID={testID} style={style}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
