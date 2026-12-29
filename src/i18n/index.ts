import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import { en } from './en';
import {
  vi,
  type AppLocale,
  type TranslationDictionary,
  type TranslationKey,
} from './vi';

export const DEFAULT_LOCALE: AppLocale = 'vi';
export const SUPPORTED_LOCALES: readonly AppLocale[] = ['vi', 'en'] as const;
export const DEFAULT_NAMESPACE = 'translation' as const;

export const I18N_RESOURCES: Record<AppLocale, { translation: TranslationDictionary }> = {
  vi: { translation: vi },
  en: { translation: en },
};

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    returnNull: false;
    resources: {
      translation: TranslationDictionary;
    };
  }
}

export function isAppLocale(value: unknown): value is AppLocale {
  return value === 'vi' || value === 'en';
}

export const i18n = i18next;

/**
 * Singular forms for English counts. i18next resolves `key_one` when `count`
 * is 1, so these stay out of the typed dictionaries (Vietnamese has no plural).
 */
const EN_SINGULAR = {
  inbox: {
    triage: { unreadA11y_one: '{{count}} unread notification' },
    preferences: { digestPreviewCount_one: '{{count}} item scheduled for {{time}}' },
    ciModal: { clusterMeta_one: '{{count}} occurrence · Method: {{method}}' },
  },
  board: {
    switcher: { taskCount_one: '{{count}} card' },
    columnEdit: { statusTaskCount_one: '{{status}} · {{count}} card' },
    bulk: { modalTitle_one: 'Update {{count}} card' },
    timeline: { unscheduledTotal_one: '{{count}} unscheduled task reported on this board.' },
  },
  gitci: { commitCount_one: '{{count}} commit' },
  taskDetail: { storyPoints_one: '{{count}} pt' },
};

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    lng: DEFAULT_LOCALE,
    fallbackLng: DEFAULT_LOCALE,
    supportedLngs: SUPPORTED_LOCALES,
    defaultNS: DEFAULT_NAMESPACE,
    ns: [DEFAULT_NAMESPACE],
    resources: {
      ...I18N_RESOURCES,
      // Copied because `addResourceBundle` below merges into the object it is given.
      en: { translation: JSON.parse(JSON.stringify(en)) as TranslationDictionary },
    },
    initAsync: false,
    returnNull: false,
    interpolation: {
      escapeValue: false,
    },
    react: {
      useSuspense: false,
    },
  });
  i18n.addResourceBundle('en', DEFAULT_NAMESPACE, EN_SINGULAR, true);
}

export type TranslateParams = Record<string, string | number | boolean | null | undefined>;

export function getCurrentLocale(): AppLocale {
  const active = i18n.resolvedLanguage ?? i18n.language;
  if (typeof active === 'string' && active.toLowerCase().startsWith('en')) {
    return 'en';
  }
  return DEFAULT_LOCALE;
}

export async function changeAppLanguage(locale: AppLocale): Promise<AppLocale> {
  const nextLocale: AppLocale = isAppLocale(locale) ? locale : DEFAULT_LOCALE;
  if (i18n.language !== nextLocale) {
    await i18n.changeLanguage(nextLocale);
  }
  return nextLocale;
}

export function translate(
  key: TranslationKey,
  options?: TranslateParams & { lng?: AppLocale },
): string {
  return i18n.t(key, options as Record<string, unknown>);
}

export { en } from './en';
export {
  formatBytes,
  formatNumber,
  formatElapsedTime,
  formatRelativeTime,
  formatDateTime,
  formatShortDate,
  getIntlLocale,
  type DateInput,
  type FormatShortDateOptions,
} from './formatters';
export { vi, type AppLocale, type TranslationDictionary, type TranslationKey } from './vi';
