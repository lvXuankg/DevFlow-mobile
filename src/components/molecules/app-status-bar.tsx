import { StatusBar, type StatusBarStyle } from 'expo-status-bar';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDevFlowTheme } from '@/theme/theme-provider';
import { DAWN_ARTWORK_PALETTE } from '@/theme/tokens';

export interface AppStatusBarProps {
  /** Force light status-bar icons over dark Dawn hero surfaces (e.g. Login hero in Daylight Light mode). */
  forceDarkHero?: boolean;
  /** Optional background color override for the top safe-area inset spacer. */
  backgroundColor?: string;
  /** Render a top safe-area spacer sized to `useSafeAreaInsets().top`. Defaults to `false`. */
  includeTopInset?: boolean;
  /** Animate status bar style/visibility transitions. Defaults to `true`. */
  animated?: boolean;
  /** Hide the system status bar. Defaults to `false`. */
  hidden?: boolean;
  testID?: string;
  spacerStyle?: StyleProp<ViewStyle>;
}

export function resolveAppStatusBarStyle(
  isDark: boolean,
  forceDarkHero = false,
): Extract<StatusBarStyle, 'light' | 'dark'> {
  return forceDarkHero || isDark ? 'light' : 'dark';
}

export function AppStatusBar({
  forceDarkHero = false,
  backgroundColor,
  includeTopInset = false,
  animated = true,
  hidden = false,
  testID,
  spacerStyle,
}: AppStatusBarProps) {
  const { isDark, colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();

  const statusBarStyle = resolveAppStatusBarStyle(isDark, forceDarkHero);
  const resolvedBackgroundColor =
    backgroundColor ??
    (forceDarkHero ? DAWN_ARTWORK_PALETTE.nightSky : colors.bgCanvas);

  return (
    <>
      <StatusBar style={statusBarStyle} animated={animated} hidden={hidden} />
      {includeTopInset ? (
        <View
          testID={testID ?? 'app-status-bar-inset'}
          style={[
            {
              height: insets.top,
              backgroundColor: resolvedBackgroundColor,
            },
            spacerStyle,
          ]}
        />
      ) : null}
    </>
  );
}
