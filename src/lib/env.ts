const DEFAULT_API_URL =
  process.env.EXPO_OS === 'android' ? 'http://10.0.2.2:8080' : 'http://localhost:8080';

function trimTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function deriveWsBaseUrl(apiBaseUrl: string): string {
  const normalized = trimTrailingSlash(apiBaseUrl);
  if (/^https:\/\//i.test(normalized)) {
    return `wss://${normalized.slice('https://'.length)}`;
  }
  if (/^http:\/\//i.test(normalized)) {
    return `ws://${normalized.slice('http://'.length)}`;
  }
  return normalized;
}

function normalizeOptionalEnv(value: string | undefined): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export const API_BASE_URL = trimTrailingSlash(
  process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL,
);

export const WS_BASE_URL = deriveWsBaseUrl(API_BASE_URL);

export const STOMP_WS_URL = `${WS_BASE_URL}/ws`;

/** Public Cloudflare Turnstile site key (safe for client exposure; never a secret). */
export const TURNSTILE_SITE_KEY = normalizeOptionalEnv(process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY);

const rawTurnstileBaseUrl = normalizeOptionalEnv(process.env.EXPO_PUBLIC_TURNSTILE_BASE_URL);
export const TURNSTILE_BASE_URL = rawTurnstileBaseUrl
  ? trimTrailingSlash(rawTurnstileBaseUrl)
  : null;
