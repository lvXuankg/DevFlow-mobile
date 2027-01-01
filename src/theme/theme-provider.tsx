import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono/400Regular';
import { JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono/700Bold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { DarkTheme, DefaultTheme, ThemeProvider, type Theme } from 'expo-router';
import * as SystemUI from 'expo-system-ui';
import { VariableContextProvider } from 'nativewind';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { resolveColorScheme, useThemeStore } from '@/stores/theme-store';
import {
  getShadows,
  getThemeCssVariables,
  THEME_COLORS,
  type DevFlowColors,
  type DevFlowShadows,
  type ResolvedColorScheme,
  type ThemePreference,
} from '@/theme/tokens';

/** Font resource map for `useFonts(DEVFLOW_FONTS)` in root `_layout.tsx`. */
export const DEVFLOW_FONTS = {
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  JetBrainsMono_400Regular,
  JetBrainsMono_700Bold,
} as const;

export function createNavigationTheme(scheme: ResolvedColorScheme): Theme {
  const baseTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const colors = THEME_COLORS[scheme];

  return {
    ...baseTheme,
    dark: scheme === 'dark',
    colors: {
      ...baseTheme.colors,
      primary: colors.brandPrimary,
      background: colors.bgCanvas,
      card: colors.bgSurface,
      text: colors.textPrimary,
      border: colors.borderSubtle,
      notification: colors.dangerFg,
    },
  };
}

export interface DevFlowThemeContextValue {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => Promise<void>;
  resolvedScheme: ResolvedColorScheme;
  isDark: boolean;
  colors: DevFlowColors;
  shadows: DevFlowShadows;
  navigationTheme: Theme;
}

const DevFlowThemeContext = createContext<DevFlowThemeContextValue | null>(null);

export interface DevFlowThemeProviderProps {
  children?: ReactNode;
  /** Optional override for side-by-side Dark/Light previews or isolated tests without mutating global appearance. */
  forcedScheme?: ResolvedColorScheme;
}

export function DevFlowThemeProvider({
  children,
  forcedScheme,
}: DevFlowThemeProviderProps) {
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);
  const systemScheme = useColorScheme();

  const resolvedScheme: ResolvedColorScheme =
    forcedScheme ?? resolveColorScheme(preference, systemScheme);
  const isDark = resolvedScheme === 'dark';
  const colors = THEME_COLORS[resolvedScheme];

  const shadows = useMemo(() => getShadows(resolvedScheme), [resolvedScheme]);
  const navigationTheme = useMemo(
    () => createNavigationTheme(resolvedScheme),
    [resolvedScheme],
  );
  const cssVariables = useMemo(
    () => getThemeCssVariables(resolvedScheme),
    [resolvedScheme],
  );

  useEffect(() => {
    if (forcedScheme) {
      return;
    }

    if (process.env.EXPO_OS === 'web') {
      if (typeof document !== 'undefined') {
        const root = document.documentElement;
        root.classList.toggle('dark', isDark);
        root.classList.toggle('light', !isDark);
        root.style.colorScheme = resolvedScheme;
        root.style.backgroundColor = colors.bgCanvas;
      }
      return;
    }

    try {
      Appearance.setColorScheme?.(preference === 'system' ? 'auto' : preference);
    } catch {
      // Ignore if host runtime does not support imperative Appearance overrides.
    }

    void SystemUI.setBackgroundColorAsync(colors.bgCanvas).catch(() => {});
  }, [colors.bgCanvas, forcedScheme, isDark, preference, resolvedScheme]);

  const contextValue = useMemo<DevFlowThemeContextValue>(
    () => ({
      preference,
      setPreference,
      resolvedScheme,
      isDark,
      colors,
      shadows,
      navigationTheme,
    }),
    [colors, isDark, navigationTheme, preference, resolvedScheme, setPreference, shadows],
  );

  return (
    <DevFlowThemeContext.Provider value={contextValue}>
      <VariableContextProvider value={cssVariables}>
        <ThemeProvider value={navigationTheme}>{children}</ThemeProvider>
      </VariableContextProvider>
    </DevFlowThemeContext.Provider>
  );
}

/** Theme read straight from the stores, for components rendered without the provider. */
function useStandaloneTheme(): DevFlowThemeContextValue {
  const preference = useThemeStore((state) => state.preference);
  const setPreference = useThemeStore((state) => state.setPreference);
  const systemScheme = useColorScheme();

  const fallbackScheme = resolveColorScheme(preference, systemScheme);
  const fallbackValue = useMemo<DevFlowThemeContextValue>(() => {
    const isDark = fallbackScheme === 'dark';
    return {
      preference,
      setPreference,
      resolvedScheme: fallbackScheme,
      isDark,
      colors: THEME_COLORS[fallbackScheme],
      shadows: getShadows(fallbackScheme),
      navigationTheme: createNavigationTheme(fallbackScheme),
    };
  }, [fallbackScheme, preference, setPreference]);

  return fallbackValue;
}

export function useDevFlowTheme(): DevFlowThemeContextValue {
  const context = useContext(DevFlowThemeContext);
  if (context) {
    return context;
  }
  // A component never gains or loses its provider while mounted, so the hook order is stable.
  // Returning early spares every text and icon three store subscriptions.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  return useStandaloneTheme();
}
