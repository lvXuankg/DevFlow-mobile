import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Screen Y of the keyboard's top edge, or `null` while it is hidden. */
export function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(null);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) =>
      setTop(event.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return top;
}

/**
 * Bottom padding for a bar docked to the bottom edge. While the keyboard is up the bar sits on
 * top of it, so the system inset (which some hosts report as the full keyboard height) must not
 * be added again.
 */
export function useDockedBottomPadding(minimum: number): number {
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardTop() !== null;
  return keyboardVisible ? minimum : Math.max(insets.bottom, minimum);
}
