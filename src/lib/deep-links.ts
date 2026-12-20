import { useEffect, useRef, useState } from 'react';

export const DEEP_LINK_SCHEME = 'devflow' as const;

export type DeepLinkKind =
  | 'verify-email'
  | 'reset-password'
  | 'oauth-github'
  | 'invite'
  | 'task-detail'
  | 'board'
  | 'notifications';

export interface DeepLinkAllowlistEntry {
  readonly kind: DeepLinkKind;
  readonly pattern: string;
  readonly route: string;
  readonly requiresAuth: boolean;
  readonly allowedQueryParams: readonly string[];
}

export const DEEP_LINK_ALLOWLIST: readonly DeepLinkAllowlistEntry[] = [
  {
    kind: 'verify-email',
    pattern: 'devflow://verify-email',
    route: '/(auth)/verify-email',
    requiresAuth: false,
    allowedQueryParams: ['token'],
  },
  {
    kind: 'reset-password',
    pattern: 'devflow://reset-password',
    route: '/(auth)/reset-password',
    requiresAuth: false,
    allowedQueryParams: ['token'],
  },
  {
    kind: 'oauth-github',
    pattern: 'devflow://oauth/github/callback',
    route: '/(auth)/oauth/github',
    requiresAuth: false,
    allowedQueryParams: ['code', 'state', 'error'],
  },
  {
    kind: 'invite',
    pattern: 'devflow://invite',
    route: '/(auth)/invite',
    requiresAuth: false,
    allowedQueryParams: ['token'],
  },
  {
    kind: 'task-detail',
    pattern: 'devflow://tasks/:taskId',
    route: '/tasks/:taskId',
    requiresAuth: true,
    allowedQueryParams: [],
  },
  {
    kind: 'board',
    pattern: 'devflow://boards/:boardId',
    route: '/(tabs)/board',
    requiresAuth: true,
    allowedQueryParams: [],
  },
  {
    kind: 'notifications',
    pattern: 'devflow://notifications',
    route: '/(tabs)/inbox/notifications',
    requiresAuth: true,
    allowedQueryParams: [],
  },
] as const;

export interface VerifyEmailDeepLink {
  readonly kind: 'verify-email';
  readonly route: '/(auth)/verify-email';
  readonly requiresAuth: false;
  readonly tokenKey?: string;
  readonly params: Readonly<{ tokenKey?: string }>;
}

export interface ResetPasswordDeepLink {
  readonly kind: 'reset-password';
  readonly route: '/(auth)/reset-password';
  readonly requiresAuth: false;
  readonly tokenKey?: string;
  readonly params: Readonly<{ tokenKey?: string }>;
}

export interface OAuthGithubDeepLink {
  readonly kind: 'oauth-github';
  readonly route: '/(auth)/oauth/github';
  readonly requiresAuth: false;
  readonly codeKey?: string;
  readonly stateKey?: string;
  readonly error?: string;
  readonly params: Readonly<{ codeKey?: string; stateKey?: string; error?: string }>;
}

export interface InviteDeepLink {
  readonly kind: 'invite';
  readonly route: '/(auth)/invite';
  readonly requiresAuth: false;
  readonly tokenKey?: string;
  readonly params: Readonly<{ tokenKey?: string }>;
}

export interface TaskDetailDeepLink {
  readonly kind: 'task-detail';
  readonly route: `/tasks/${string}`;
  readonly requiresAuth: true;
  readonly taskId: string;
  readonly params: Readonly<{ taskId: string }>;
}

export interface BoardDeepLink {
  readonly kind: 'board';
  readonly route: '/(tabs)/board';
  readonly requiresAuth: true;
  readonly boardId: string;
  readonly params: Readonly<{ boardId: string }>;
}

export interface NotificationsDeepLink {
  readonly kind: 'notifications';
  readonly route: '/(tabs)/inbox/notifications';
  readonly requiresAuth: true;
  readonly params: Readonly<Record<string, never>>;
}

export type ParsedDeepLink =
  | VerifyEmailDeepLink
  | ResetPasswordDeepLink
  | OAuthGithubDeepLink
  | InviteDeepLink
  | TaskDetailDeepLink
  | BoardDeepLink
  | NotificationsDeepLink;

const SCHEME_PREFIX_REGEX = /^devflow:\/\//i;
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const UNSAFE_PATH_SEQUENCE_REGEX = /[@\\]|\.\.|%2e|%2f|%5c|%00/i;
const SAFE_RESOURCE_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const SAFE_OAUTH_ERROR_REGEX = /^[A-Za-z0-9_.-]{1,128}$/;

const MAX_URL_LENGTH = 8_192;
const MAX_SECRET_LENGTH = 4_096;
const MAX_VOLATILE_SECRETS = 64;

/**
 * Volatile in-memory secret store for sensitive deep-link tokens
 * (`verify-email`, `reset-password`, `invite`, GitHub OAuth `code`/`state`).
 * Never persisted to AsyncStorage or logged to console.
 */
const volatileSecrets = new Map<string, string>();
let secretSequence = 0;

function generateSecretKey(prefix: string): string {
  secretSequence += 1;
  const randomChunk = Math.random().toString(36).slice(2, 10);
  return `dl_${prefix}_${secretSequence}_${randomChunk}`;
}

export function stashDeepLinkSecret(secret: string, prefix = 'token'): string {
  const key = generateSecretKey(prefix);
  if (volatileSecrets.size >= MAX_VOLATILE_SECRETS) {
    const oldestKey = volatileSecrets.keys().next().value;
    if (typeof oldestKey === 'string') {
      volatileSecrets.delete(oldestKey);
    }
  }
  volatileSecrets.set(key, secret);
  return key;
}

export function consumeDeepLinkSecret(key: string | null | undefined): string | null {
  if (typeof key !== 'string' || key.length === 0) {
    return null;
  }
  const value = volatileSecrets.get(key);
  if (value === undefined) {
    return null;
  }
  volatileSecrets.delete(key);
  return value;
}

export function clearDeepLinkSecrets(): void {
  volatileSecrets.clear();
}

/**
 * React 19 StrictMode-safe hook that consumes a volatile deep-link secret at most
 * once per `secretKey` for the mounted screen instance. Caching the consumed value
 * in a component ref prevents StrictMode's simulated double-effect invocation from
 * losing the secret on the second pass, while keeping storage strictly in-memory
 * (never persisted to AsyncStorage or SecureStore).
 */
export function useConsumedDeepLinkSecret(secretKey?: string): string | null {
  const consumedRef = useRef<{ key: string; value: string | null } | null>(null);
  const [secret, setSecret] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    if (!secretKey) {
      consumedRef.current = null;
      queueMicrotask(() => {
        if (active) {
          setSecret(null);
        }
      });
      return () => {
        active = false;
      };
    }

    if (consumedRef.current?.key !== secretKey) {
      const consumed = consumeDeepLinkSecret(secretKey);
      consumedRef.current = { key: secretKey, value: consumed };
    }

    const resolvedValue = consumedRef.current.value;
    queueMicrotask(() => {
      if (active) {
        setSecret(resolvedValue);
      }
    });

    return () => {
      active = false;
    };
  }, [secretKey]);

  return secret;
}

function safeDecodeQueryComponent(raw: string): string | null {
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return null;
  }
}

function extractAllowlistedQueryParams(
  rawQuery: string,
  allowlist: readonly string[],
): Record<string, string> | null {
  if (rawQuery.length === 0 || allowlist.length === 0) {
    return {};
  }

  const allowedSet = new Set(allowlist);
  const result: Record<string, string> = {};
  const pairs = rawQuery.split('&');

  for (const pair of pairs) {
    if (pair.length === 0) {
      continue;
    }

    const eqIndex = pair.indexOf('=');
    const rawKey = eqIndex === -1 ? pair : pair.slice(0, eqIndex);
    const rawValue = eqIndex === -1 ? '' : pair.slice(eqIndex + 1);

    const decodedKey = safeDecodeQueryComponent(rawKey);
    if (decodedKey === null || !allowedSet.has(decodedKey)) {
      continue;
    }

    const decodedValue = safeDecodeQueryComponent(rawValue);
    if (decodedValue === null) {
      return null;
    }

    if (
      decodedValue.length > 0 &&
      decodedValue.length <= MAX_SECRET_LENGTH &&
      !CONTROL_CHAR_REGEX.test(decodedValue) &&
      !Object.prototype.hasOwnProperty.call(result, decodedKey)
    ) {
      result[decodedKey] = decodedValue;
    }
  }

  return result;
}

export function isValidDeepLinkResourceId(value: string): boolean {
  return SAFE_RESOURCE_ID_REGEX.test(value);
}

/**
 * Strictly parses an incoming `devflow://` deep link against the explicit allowlist.
 * Returns `null` for non-`devflow://` schemes, unknown paths, path traversal attempts,
 * invalid resource identifiers, or malformed encodings.
 */
export function parseDeepLink(url: string): ParsedDeepLink | null {
  if (typeof url !== 'string' || url.length === 0 || url.length > MAX_URL_LENGTH) {
    return null;
  }

  const trimmed = url.trim();
  if (
    trimmed.length === 0 ||
    CONTROL_CHAR_REGEX.test(trimmed) ||
    !SCHEME_PREFIX_REGEX.test(trimmed)
  ) {
    return null;
  }

  const withoutScheme = trimmed.slice(`${DEEP_LINK_SCHEME}://`.length);
  const hashIndex = withoutScheme.indexOf('#');
  const withoutFragment = hashIndex === -1 ? withoutScheme : withoutScheme.slice(0, hashIndex);

  const queryIndex = withoutFragment.indexOf('?');
  const rawPath = queryIndex === -1 ? withoutFragment : withoutFragment.slice(0, queryIndex);
  const rawQuery = queryIndex === -1 ? '' : withoutFragment.slice(queryIndex + 1);

  if (
    rawPath.length === 0 ||
    rawPath.startsWith('/') ||
    UNSAFE_PATH_SEQUENCE_REGEX.test(rawPath)
  ) {
    return null;
  }

  // Allow at most a single trailing slash while rejecting empty internal segments (`//`).
  const normalizedPath = rawPath.endsWith('/') ? rawPath.slice(0, -1) : rawPath;
  if (normalizedPath.length === 0) {
    return null;
  }

  const segments = normalizedPath.split('/');
  if (segments.some((segment) => segment.length === 0 || segment === '.' || segment === '..')) {
    return null;
  }

  const head = segments[0].toLowerCase();

  if (segments.length === 1 && head === 'verify-email') {
    const query = extractAllowlistedQueryParams(rawQuery, ['token']);
    if (query === null) {
      return null;
    }
    const tokenKey = query.token ? stashDeepLinkSecret(query.token, 'verify-email') : undefined;
    return {
      kind: 'verify-email',
      route: '/(auth)/verify-email',
      requiresAuth: false,
      ...(tokenKey ? { tokenKey } : {}),
      params: tokenKey ? { tokenKey } : {},
    };
  }

  if (segments.length === 1 && head === 'reset-password') {
    const query = extractAllowlistedQueryParams(rawQuery, ['token']);
    if (query === null) {
      return null;
    }
    const tokenKey = query.token ? stashDeepLinkSecret(query.token, 'reset-password') : undefined;
    return {
      kind: 'reset-password',
      route: '/(auth)/reset-password',
      requiresAuth: false,
      ...(tokenKey ? { tokenKey } : {}),
      params: tokenKey ? { tokenKey } : {},
    };
  }

  if (
    segments.length === 3 &&
    head === 'oauth' &&
    segments[1].toLowerCase() === 'github' &&
    segments[2].toLowerCase() === 'callback'
  ) {
    const query = extractAllowlistedQueryParams(rawQuery, ['code', 'state', 'error']);
    if (query === null) {
      return null;
    }
    const codeKey = query.code ? stashDeepLinkSecret(query.code, 'oauth-code') : undefined;
    const stateKey = query.state ? stashDeepLinkSecret(query.state, 'oauth-state') : undefined;
    const oauthError =
      query.error && SAFE_OAUTH_ERROR_REGEX.test(query.error) ? query.error : undefined;

    return {
      kind: 'oauth-github',
      route: '/(auth)/oauth/github',
      requiresAuth: false,
      ...(codeKey ? { codeKey } : {}),
      ...(stateKey ? { stateKey } : {}),
      ...(oauthError ? { error: oauthError } : {}),
      params: {
        ...(codeKey ? { codeKey } : {}),
        ...(stateKey ? { stateKey } : {}),
        ...(oauthError ? { error: oauthError } : {}),
      },
    };
  }

  if (segments.length === 1 && head === 'invite') {
    const query = extractAllowlistedQueryParams(rawQuery, ['token']);
    if (query === null) {
      return null;
    }
    const tokenKey = query.token ? stashDeepLinkSecret(query.token, 'invite') : undefined;
    return {
      kind: 'invite',
      route: '/(auth)/invite',
      requiresAuth: false,
      ...(tokenKey ? { tokenKey } : {}),
      params: tokenKey ? { tokenKey } : {},
    };
  }

  if (segments.length === 2 && head === 'tasks') {
    const taskId = segments[1];
    if (!isValidDeepLinkResourceId(taskId)) {
      return null;
    }
    return {
      kind: 'task-detail',
      route: `/tasks/${taskId}`,
      requiresAuth: true,
      taskId,
      params: { taskId },
    };
  }

  if (segments.length === 2 && head === 'boards') {
    const boardId = segments[1];
    if (!isValidDeepLinkResourceId(boardId)) {
      return null;
    }
    return {
      kind: 'board',
      route: '/(tabs)/board',
      requiresAuth: true,
      boardId,
      params: { boardId },
    };
  }

  if (segments.length === 1 && head === 'notifications') {
    return {
      kind: 'notifications',
      route: '/(tabs)/inbox/notifications',
      requiresAuth: true,
      params: {},
    };
  }

  return null;
}
