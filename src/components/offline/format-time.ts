import { getIntlLocale, type AppLocale } from '@/i18n';

/** Formats an ISO timestamp as `HH:mm` (24h) for SyncBanner / SCR-34 / MOD-44. */
export function formatClockTime(
  isoOrMs: string | number | null | undefined,
  locale: AppLocale,
): string | undefined {
  if (isoOrMs === null || isoOrMs === undefined || isoOrMs === '') {
    return undefined;
  }
  const parsed = new Date(isoOrMs);
  if (Number.isNaN(parsed.getTime())) {
    return typeof isoOrMs === 'string' ? isoOrMs : undefined;
  }
  try {
    return new Intl.DateTimeFormat(getIntlLocale(locale), {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(parsed);
  } catch {
    const hours = String(parsed.getHours()).padStart(2, '0');
    const minutes = String(parsed.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }
}
