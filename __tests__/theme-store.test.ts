import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen } from '@testing-library/react-native';
import * as SystemUI from 'expo-system-ui';
import { createElement } from 'react';
import { Appearance, Text } from 'react-native';

import {
  resolveColorScheme,
  THEME_STORAGE_KEY,
  useThemeStore,
} from '@/stores/theme-store';
import {
  DARK_COLORS,
  DevFlowThemeProvider,
  getThemeCssVariables,
  LIGHT_COLORS,
  useDevFlowTheme,
} from '@/theme';

function ThemeProbe() {
  const { preference, resolvedScheme, isDark, colors } = useDevFlowTheme();
  return createElement(
    Text,
    { testID: 'theme-probe' },
    `${preference}|${resolvedScheme}|${String(isDark)}|${colors.bgCanvas}|${colors.bgSurface}|${colors.brandPrimary}`,
  );
}

describe('theme-store & DevFlowThemeProvider', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    useThemeStore.setState({ preference: 'system', isHydrated: false });
  });

  it('hydrates stored theme preference from AsyncStorage', async () => {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, 'dark');

    await useThemeStore.getState().hydrate();

    expect(useThemeStore.getState().preference).toBe('dark');
    expect(useThemeStore.getState().isHydrated).toBe(true);
  });

  it('falls back to system preference when storage is empty or corrupted', async () => {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, 'invalid-mode');

    await useThemeStore.getState().hydrate();

    expect(useThemeStore.getState().preference).toBe('system');
    expect(useThemeStore.getState().isHydrated).toBe(true);
  });

  it('falls back gracefully to system when AsyncStorage.getItem throws', async () => {
    jest
      .mocked(AsyncStorage.getItem)
      .mockRejectedValueOnce(new Error('Storage unavailable'));

    await useThemeStore.getState().hydrate();

    expect(useThemeStore.getState().preference).toBe('system');
    expect(useThemeStore.getState().isHydrated).toBe(true);
  });

  it('transitions system -> light -> dark and persists each preference', async () => {
    await useThemeStore.getState().hydrate();
    expect(useThemeStore.getState().preference).toBe('system');

    await useThemeStore.getState().setPreference('light');
    expect(useThemeStore.getState().preference).toBe('light');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'light');

    await useThemeStore.getState().setPreference('dark');
    expect(useThemeStore.getState().preference).toBe('dark');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, 'dark');
    expect(await AsyncStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('keeps in-memory preference if AsyncStorage.setItem fails', async () => {
    jest
      .mocked(AsyncStorage.setItem)
      .mockRejectedValueOnce(new Error('Disk full'));

    await expect(useThemeStore.getState().setPreference('dark')).resolves.toBeUndefined();
    expect(useThemeStore.getState().preference).toBe('dark');
  });

  it('resolves color schemes accurately with Dark-first fallback for unspecified system scheme', () => {
    expect(resolveColorScheme('system', 'light')).toBe('light');
    expect(resolveColorScheme('system', 'dark')).toBe('dark');
    expect(resolveColorScheme('system', null)).toBe('dark');
    expect(resolveColorScheme('system', undefined)).toBe('dark');
    expect(resolveColorScheme('light', 'dark')).toBe('light');
    expect(resolveColorScheme('dark', 'light')).toBe('dark');
  });

  it('exports all 34 CSS variables for both Dark and Daylight Light palettes', () => {
    const darkVars = getThemeCssVariables('dark');
    const lightVars = getThemeCssVariables('light');

    expect(Object.keys(darkVars)).toHaveLength(34);
    expect(Object.keys(lightVars)).toHaveLength(34);
    expect(darkVars['--df-bg-canvas']).toBe('#161A20');
    expect(darkVars['--df-bg-surface']).toBe('#222831');
    expect(darkVars['--df-brand-primary']).toBe('#FFD369');
    expect(lightVars['--df-bg-canvas']).toBe('#F6F7F8');
    expect(lightVars['--df-bg-surface']).toBe('#FFFFFF');
    expect(lightVars['--df-brand-primary']).toBe('#775200');
  });

  it('syncs Appearance and SystemUI when preference switches between dark and light', async () => {
    const appearanceSpy = jest
      .spyOn(Appearance, 'setColorScheme')
      .mockImplementation(() => {});

    useThemeStore.setState({ preference: 'dark', isHydrated: true });

    const { rerender } = await render(
      createElement(DevFlowThemeProvider, null, createElement(ThemeProbe)),
    );

    expect(screen.getByTestId('theme-probe').props.children).toBe(
      `dark|dark|true|${DARK_COLORS.bgCanvas}|${DARK_COLORS.bgSurface}|${DARK_COLORS.brandPrimary}`,
    );
    expect(appearanceSpy).toHaveBeenCalledWith('dark');
    expect(SystemUI.setBackgroundColorAsync).toHaveBeenCalledWith('#161A20');

    await act(async () => {
      await useThemeStore.getState().setPreference('light');
    });
    await rerender(
      createElement(DevFlowThemeProvider, null, createElement(ThemeProbe)),
    );

    expect(screen.getByTestId('theme-probe').props.children).toBe(
      `light|light|false|${LIGHT_COLORS.bgCanvas}|${LIGHT_COLORS.bgSurface}|${LIGHT_COLORS.brandPrimary}`,
    );
    expect(appearanceSpy).toHaveBeenCalledWith('light');
    expect(SystemUI.setBackgroundColorAsync).toHaveBeenCalledWith('#F6F7F8');

    appearanceSpy.mockRestore();
  });

  it('supports forcedScheme previews without mutating global SystemUI', async () => {
    await render(
      createElement(
        DevFlowThemeProvider,
        { forcedScheme: 'light' },
        createElement(ThemeProbe),
      ),
    );

    expect(screen.getByTestId('theme-probe').props.children).toBe(
      `system|light|false|${LIGHT_COLORS.bgCanvas}|${LIGHT_COLORS.bgSurface}|${LIGHT_COLORS.brandPrimary}`,
    );
    expect(SystemUI.setBackgroundColorAsync).not.toHaveBeenCalled();
  });
});
