import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  changeAppLanguage,
  en,
  formatBytes,
  formatNumber,
  formatElapsedTime,
  formatRelativeTime,
  formatDateTime,
  formatShortDate,
  getCurrentLocale,
  i18n,
  translate,
  vi,
} from '@/i18n';
import { LOCALE_STORAGE_KEY, useLocaleStore } from '@/stores/locale-store';

function collectLeafEntries(
  source: Record<string, unknown>,
  prefix = '',
): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(source)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      entries.set(fullKey, value);
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      for (const [nestedKey, nestedValue] of collectLeafEntries(
        value as Record<string, unknown>,
        fullKey,
      )) {
        entries.set(nestedKey, nestedValue);
      }
    }
  }
  return entries;
}

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{\{[^}]+\}\}/g) ?? [];
  return [...matches].sort();
}

describe('i18n dictionaries, formatters & locale-store', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    await changeAppLanguage('vi');
    useLocaleStore.setState({ locale: 'vi', isHydrated: false });
  });

  afterAll(async () => {
    await changeAppLanguage('vi');
  });

  it('defaults to Vietnamese matching exact Figma copy for tabs, sub-nav, and board views', () => {
    expect(getCurrentLocale()).toBe('vi');
    expect(i18n.language).toBe('vi');

    // 4 bottom tabs
    expect(translate('nav.tabs.inbox')).toBe('Hộp thư');
    expect(translate('nav.tabs.board')).toBe('Bảng việc');
    expect(translate('nav.tabs.myTasks')).toBe('Việc của tôi');
    expect(translate('nav.tabs.workspace')).toBe('Không gian');

    // Unified top BoardSubNav
    expect(translate('nav.boardSubNav.board')).toBe('Bảng');
    expect(translate('nav.boardSubNav.plan')).toBe('Kế hoạch');
    expect(translate('nav.boardSubNav.reports')).toBe('Báo cáo');
    expect(translate('nav.boardSubNav.automation')).toBe('Tự động hóa');

    // Board 4 views
    expect(translate('nav.boardViews.kanban')).toBe('Kanban');
    expect(translate('nav.boardViews.list')).toBe('Danh sách');
    expect(translate('nav.boardViews.timeline')).toBe('Tiến độ');
    expect(translate('nav.boardViews.calendar')).toBe('Lịch');

    // Sync & Figma copy
    expect(translate('sync.online')).toBe('Đã đồng bộ');
    expect(translate('sync.undoCountdown', { seconds: 5 })).toBe('Hoàn tác (5s)');
    expect(translate('inbox.title')).toBe('Cho bạn');
  });

  it('maintains 100% recursive deep key and placeholder parity between vi and en', () => {
    const viEntries = collectLeafEntries(vi as unknown as Record<string, unknown>);
    const enEntries = collectLeafEntries(en as unknown as Record<string, unknown>);

    const viKeys = [...viEntries.keys()].sort();
    const enKeys = [...enEntries.keys()].sort();

    const missingInEn = viKeys.filter((key) => !enEntries.has(key));
    const extraInEn = enKeys.filter((key) => !viEntries.has(key));

    expect(missingInEn).toEqual([]);
    expect(extraInEn).toEqual([]);
    expect(viKeys.length).toBeGreaterThan(80);

    for (const key of viKeys) {
      const viValue = viEntries.get(key) ?? '';
      const enValue = enEntries.get(key) ?? '';

      expect(viValue.trim().length).toBeGreaterThan(0);
      expect(enValue.trim().length).toBeGreaterThan(0);
      expect(extractPlaceholders(enValue)).toEqual(extractPlaceholders(viValue));
    }
  });

  it('switches vi <-> en via useLocaleStore, persists to AsyncStorage, and updates i18n.t', async () => {
    await useLocaleStore.getState().hydrate();
    expect(useLocaleStore.getState().locale).toBe('vi');
    expect(useLocaleStore.getState().isHydrated).toBe(true);

    await useLocaleStore.getState().setLocale('en');
    expect(useLocaleStore.getState().locale).toBe('en');
    expect(i18n.language).toBe('en');
    expect(i18n.t('nav.tabs.inbox')).toBe('Inbox');
    expect(i18n.t('nav.tabs.board')).toBe('Board');
    expect(i18n.t('nav.tabs.myTasks')).toBe('My Tasks');
    expect(i18n.t('nav.tabs.workspace')).toBe('Workspace');
    expect(i18n.t('nav.boardSubNav.automation')).toBe('Automation');
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(LOCALE_STORAGE_KEY, 'en');

    await useLocaleStore.getState().setLocale('vi');
    expect(useLocaleStore.getState().locale).toBe('vi');
    expect(i18n.t('nav.tabs.myTasks')).toBe('Việc của tôi');
    expect(await AsyncStorage.getItem(LOCALE_STORAGE_KEY)).toBe('vi');
  });

  it('hydrates stored locale and gracefully falls back to vi on invalid value or storage error', async () => {
    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'en');
    await useLocaleStore.getState().hydrate();
    expect(useLocaleStore.getState().locale).toBe('en');
    expect(i18n.language).toBe('en');

    await AsyncStorage.setItem(LOCALE_STORAGE_KEY, 'fr-INVALID');
    useLocaleStore.setState({ locale: 'en', isHydrated: false });
    await useLocaleStore.getState().hydrate();
    expect(useLocaleStore.getState().locale).toBe('vi');
    expect(i18n.language).toBe('vi');

    jest
      .mocked(AsyncStorage.getItem)
      .mockRejectedValueOnce(new Error('Storage unavailable'));
    useLocaleStore.setState({ locale: 'en', isHydrated: false });
    await useLocaleStore.getState().hydrate();
    expect(useLocaleStore.getState().locale).toBe('vi');
    expect(useLocaleStore.getState().isHydrated).toBe(true);
  });

  it('keeps in-memory locale if AsyncStorage.setItem fails', async () => {
    jest
      .mocked(AsyncStorage.setItem)
      .mockRejectedValueOnce(new Error('Disk full'));

    await expect(useLocaleStore.getState().setLocale('en')).resolves.toBeUndefined();
    expect(useLocaleStore.getState().locale).toBe('en');
    expect(i18n.language).toBe('en');
  });

  it('formats relative times, short dates, bytes, and numbers for both vi and en', () => {
    const now = new Date(2026, 11, 18, 12, 0, 0);

    expect(formatRelativeTime(new Date(now.getTime() - 10_000), 'vi', now)).toBe('Vừa xong');
    expect(formatRelativeTime(new Date(now.getTime() - 10_000), 'en', now)).toBe('Just now');

    expect(formatRelativeTime(new Date(now.getTime() - 4 * 60_000), 'vi', now)).toBe(
      '4 phút trước',
    );
    expect(formatRelativeTime(new Date(now.getTime() - 4 * 60_000), 'en', now)).toBe('4m ago');

    expect(formatRelativeTime(new Date(now.getTime() - 3 * 3_600_000), 'vi', now)).toBe(
      '3 giờ trước',
    );
    expect(formatRelativeTime(new Date(now.getTime() - 3 * 3_600_000), 'en', now)).toBe('3h ago');

    expect(formatRelativeTime(new Date(now.getTime() + 2 * 86_400_000), 'vi', now)).toBe(
      'sau 2 ngày',
    );
    expect(formatRelativeTime(new Date(now.getTime() + 2 * 86_400_000), 'en', now)).toBe('in 2d');

    expect(formatRelativeTime('invalid-date', 'vi', now)).toBe('');

    // Things that already happened never read as future, even if the server clock is ahead.
    const ahead = new Date(now.getTime() + 2 * 60_000);
    expect(formatElapsedTime(ahead, 'vi', now)).toBe('Vừa xong');
    expect(formatElapsedTime(ahead, 'en', now)).toBe('Just now');
    expect(formatElapsedTime(new Date(now.getTime() - 4 * 60_000), 'vi', now)).toBe('4 phút trước');
    expect(formatElapsedTime('invalid-date', 'vi', now)).toBe('');

    const dec18 = new Date(2026, 11, 18, 9, 30, 0);
    expect(formatShortDate(dec18, 'vi')).toBe('18/12');
    expect(formatShortDate(dec18, 'vi', { includeYear: true })).toBe('18/12/2026');
    expect(formatShortDate(dec18, 'en')).toBe('Dec 18');
    expect(formatShortDate(dec18, 'en', { includeYear: true })).toBe('Dec 18, 2026');
    expect(formatShortDate('not-a-date', 'en')).toBe('');
    expect(formatDateTime(dec18, 'vi')).toBe('18/12/2026 09:30');
    expect(formatDateTime(dec18, 'en')).toBe('Dec 18, 2026 09:30');
    expect(formatDateTime('not-a-date', 'vi')).toBe('');

    expect(formatBytes(0, 'vi')).toBe('0 B');
    expect(formatBytes(-5, 'en')).toBe('0 B');
    expect(formatBytes(512, 'vi')).toBe('512 B');
    expect(formatBytes(1_572_864, 'vi')).toBe('1,5 MB');
    expect(formatBytes(1_572_864, 'en')).toBe('1.5 MB');

    expect(formatNumber(12345.6, 'vi')).toContain('12');
    expect(formatNumber(12345.6, 'en')).toContain('12,345');
    expect(formatNumber(Number.NaN, 'en')).toBe('0');
  });

  it('uses singular nouns for English counts of one', async () => {
    await useLocaleStore.getState().setLocale('en');
    expect(i18n.t('board.switcher.taskCount', { count: 1 })).toBe('1 card');
    expect(i18n.t('board.switcher.taskCount', { count: 2 })).toBe('2 cards');
    expect(i18n.t('inbox.triage.unreadA11y', { count: 1 })).toBe('1 unread notification');
  });
});
