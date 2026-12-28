import type { AppLocale } from './vi';

export type DateInput = Date | number | string;

export interface FormatShortDateOptions {
  includeYear?: boolean;
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
const EN_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export function getIntlLocale(locale: AppLocale): 'vi-VN' | 'en-US' {
  return locale === 'en' ? 'en-US' : 'vi-VN';
}

function toDate(value: DateInput): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatNumber(
  value: number,
  locale: AppLocale = 'vi',
  options?: Intl.NumberFormatOptions,
): string {
  if (!Number.isFinite(value)) {
    return '0';
  }
  try {
    return new Intl.NumberFormat(getIntlLocale(locale), options).format(value);
  } catch {
    return String(value);
  }
}

export function formatShortDate(
  date: DateInput,
  locale: AppLocale = 'vi',
  options?: FormatShortDateOptions,
): string {
  const parsed = toDate(date);
  if (!parsed) {
    return '';
  }

  const includeYear = Boolean(options?.includeYear);

  if (locale === 'vi') {
    const day = pad2(parsed.getDate());
    const month = pad2(parsed.getMonth() + 1);
    return includeYear ? `${day}/${month}/${parsed.getFullYear()}` : `${day}/${month}`;
  }

  try {
    return new Intl.DateTimeFormat(getIntlLocale(locale), {
      month: 'short',
      day: 'numeric',
      ...(includeYear ? { year: 'numeric' } : {}),
    }).format(parsed);
  } catch {
    const day = parsed.getDate();
    const monthIndex = parsed.getMonth();
    const year = parsed.getFullYear();
    const base = `${EN_SHORT_MONTHS[monthIndex]} ${day}`;
    return includeYear ? `${base}, ${year}` : base;
  }
}

/** Date and minute, for logs and "last used" lines: `25/12/2026 12:55` or `Dec 25, 2026 12:55`. */
export function formatDateTime(date: DateInput, locale: AppLocale = 'vi'): string {
  const parsed = toDate(date);
  if (!parsed) {
    return '';
  }
  const time = `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
  return `${formatShortDate(parsed, locale, { includeYear: true })} ${time}`;
}

/**
 * Relative time for something that already happened. A server clock slightly ahead of
 * the phone must read "Just now", never "in 2m".
 */
export function formatElapsedTime(
  date: DateInput,
  locale: AppLocale = 'vi',
  now: DateInput = Date.now(),
): string {
  const target = toDate(date);
  const reference = toDate(now);
  if (!target || !reference) {
    return '';
  }
  return formatRelativeTime(target, locale, Math.max(target.getTime(), reference.getTime()));
}

export function formatRelativeTime(
  date: DateInput,
  locale: AppLocale = 'vi',
  now: DateInput = Date.now(),
): string {
  const target = toDate(date);
  const reference = toDate(now);
  if (!target || !reference) {
    return '';
  }

  const diffMs = target.getTime() - reference.getTime();
  const absMs = Math.abs(diffMs);
  const isFuture = diffMs > 0;

  if (absMs < 45 * SECOND_MS) {
    return locale === 'en' ? 'Just now' : 'Vừa xong';
  }

  if (absMs < HOUR_MS) {
    const minutes = Math.max(1, Math.round(absMs / MINUTE_MS));
    if (locale === 'en') {
      return isFuture ? `in ${minutes}m` : `${minutes}m ago`;
    }
    return isFuture ? `sau ${minutes} phút` : `${minutes} phút trước`;
  }

  if (absMs < DAY_MS) {
    const hours = Math.max(1, Math.round(absMs / HOUR_MS));
    if (locale === 'en') {
      return isFuture ? `in ${hours}h` : `${hours}h ago`;
    }
    return isFuture ? `sau ${hours} giờ` : `${hours} giờ trước`;
  }

  if (absMs < 7 * DAY_MS) {
    const days = Math.max(1, Math.round(absMs / DAY_MS));
    if (locale === 'en') {
      return isFuture ? `in ${days}d` : `${days}d ago`;
    }
    return isFuture ? `sau ${days} ngày` : `${days} ngày trước`;
  }

  return formatShortDate(target, locale, {
    includeYear: target.getFullYear() !== reference.getFullYear(),
  });
}

export function formatBytes(bytes: number, locale: AppLocale = 'vi'): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }

  let unitIndex = 0;
  let value = bytes;

  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }

  if (unitIndex === 0) {
    return `${formatNumber(Math.round(value), locale)} B`;
  }

  const formatted = formatNumber(value, locale, {
    maximumFractionDigits: value >= 100 ? 0 : 1,
    minimumFractionDigits: 0,
  });

  return `${formatted} ${BYTE_UNITS[unitIndex]}`;
}
