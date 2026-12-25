import { Linking } from 'react-native';

const MAX_URL_LENGTH = 2_048;
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const ENCODED_CRLF_REGEX = /%0[ad]/i;
const AUTHORITY_PREFIX_REGEX = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i;

/**
 * Strictly validates that a URL targets `https://github.com` with no credentials,
 * non-default ports, subdomain tricks, or non-HTTPS schemes.
 */
export function isAllowedGitHubActionsUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') {
    return false;
  }

  const trimmed = rawUrl.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_URL_LENGTH ||
    CONTROL_CHAR_REGEX.test(trimmed)
  ) {
    return false;
  }

  // Defense-in-depth against RN URL parsers that omit `username`/`password`
  const authorityMatch = AUTHORITY_PREFIX_REGEX.exec(trimmed);
  if (!authorityMatch || authorityMatch[1].includes('@')) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return false;
  }

  if (parsed.port !== '') {
    return false;
  }

  return parsed.hostname.toLowerCase() === 'github.com';
}

const GITHUB_AUTHORIZE_PATH = '/login/oauth/authorize';

/**
 * Validates a backend-issued GitHub OAuth authorize URL before it is opened:
 * same strict `https://github.com` rules plus the `/login/oauth/authorize` path,
 * so a tampered response cannot redirect the user to a phishing host.
 */
export function isAllowedGitHubAuthorizeUrl(rawUrl: string): boolean {
  if (!isAllowedGitHubActionsUrl(rawUrl)) {
    return false;
  }
  try {
    return new URL(rawUrl.trim()).pathname.replace(/\/+$/, '') === GITHUB_AUTHORIZE_PATH;
  } catch {
    return false;
  }
}

/**
 * Opens a GitHub URL only if it passes `isAllowedGitHubActionsUrl`.
 * Returns `false` if rejected or if the OS cannot open the link.
 */
export async function openSafeGitHubUrl(rawUrl: string): Promise<boolean> {
  if (!isAllowedGitHubActionsUrl(rawUrl)) {
    return false;
  }

  try {
    await Linking.openURL(rawUrl.trim());
    return true;
  } catch {
    return false;
  }
}

/**
 * Validates a `mailto:` URL against empty input, control chars, and CRLF header injection.
 */
export function isValidMailtoUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') {
    return false;
  }

  const trimmed = rawUrl.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_URL_LENGTH ||
    CONTROL_CHAR_REGEX.test(trimmed) ||
    ENCODED_CRLF_REGEX.test(trimmed)
  ) {
    return false;
  }

  return /^mailto:/i.test(trimmed);
}

/**
 * Attempts to open the device's default mail client.
 * Returns `false` when unavailable or rejected by the OS.
 */
export async function openMailApp(targetUrl = 'mailto:'): Promise<boolean> {
  if (!isValidMailtoUrl(targetUrl)) {
    return false;
  }

  try {
    await Linking.openURL(targetUrl.trim());
    return true;
  } catch {
    return false;
  }
}
