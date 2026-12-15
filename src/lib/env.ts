const DEFAULT_API_URL =
  process.env.EXPO_OS === 'android' ? 'http://10.0.2.2:8080' : 'http://localhost:8080';

function trimTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export const API_BASE_URL = trimTrailingSlash(
  process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL,
);
