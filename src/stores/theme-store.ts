import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ColorSchemeName } from 'react-native';
import { create } from 'zustand';

import type { ResolvedColorScheme, ThemePreference } from '@/theme/tokens';

export const THEME_STORAGE_KEY = 'devflow.theme.preference';

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

export function resolveColorScheme(
  preference: ThemePreference,
  systemScheme: ColorSchemeName | null | undefined,
): ResolvedColorScheme {
  if (preference === 'light' || preference === 'dark') {
    return preference;
  }
  return systemScheme === 'light' ? 'light' : 'dark';
}

export interface ThemeStoreState {
  preference: ThemePreference;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setPreference: (preference: ThemePreference) => Promise<void>;
}

export const useThemeStore = create<ThemeStoreState>((set) => ({
  preference: 'system',
  isHydrated: false,

  hydrate: async () => {
    try {
      const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
      if (isThemePreference(stored)) {
        set({ preference: stored, isHydrated: true });
        return;
      }
      set({ preference: 'system', isHydrated: true });
    } catch {
      // Gracefully fall back to system preference when AsyncStorage is unavailable.
      set({ preference: 'system', isHydrated: true });
    }
  },

  setPreference: async (preference) => {
    if (!isThemePreference(preference)) {
      return;
    }

    set({ preference });

    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // Keep the in-memory preference even if storage write fails.
    }
  },
}));
