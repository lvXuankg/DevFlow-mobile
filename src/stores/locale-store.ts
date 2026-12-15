import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

import {
  changeAppLanguage,
  DEFAULT_LOCALE,
  isAppLocale,
  type AppLocale,
} from '@/i18n';

export const LOCALE_STORAGE_KEY = 'devflow.locale.preference';

export interface LocaleStoreState {
  locale: AppLocale;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setLocale: (next: AppLocale) => Promise<void>;
}

export const useLocaleStore = create<LocaleStoreState>((set) => ({
  locale: DEFAULT_LOCALE,
  isHydrated: false,

  hydrate: async () => {
    let resolved: AppLocale = DEFAULT_LOCALE;

    try {
      const stored = await AsyncStorage.getItem(LOCALE_STORAGE_KEY);
      if (isAppLocale(stored)) {
        resolved = stored;
      }
    } catch {
      // Gracefully fall back to Vietnamese when AsyncStorage is unavailable.
      resolved = DEFAULT_LOCALE;
    }

    try {
      await changeAppLanguage(resolved);
    } catch {
      // Keep resolved locale state even if i18next language switch throws.
    }

    set({ locale: resolved, isHydrated: true });
  },

  setLocale: async (next) => {
    if (!isAppLocale(next)) {
      return;
    }

    set({ locale: next });

    try {
      await changeAppLanguage(next);
    } catch {
      // Preserve selected locale in store state.
    }

    try {
      await AsyncStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // Keep the in-memory preference even if storage write fails.
    }
  },
}));
