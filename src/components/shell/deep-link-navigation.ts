import type { Href } from 'expo-router';

import type { ParsedDeepLink } from '@/lib/deep-links';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

export interface AuthGuardInput {
  isAuthenticated: boolean;
  isLocked?: boolean;
  segments: readonly string[];
  isDev?: boolean;
}

const AUTH_ROUTES_ALLOWED_WHEN_AUTHENTICATED: ReadonlySet<string> = new Set([
  'invite',
  'verify-email',
  'reset-password',
]);

const AUTH_ROUTES_ALLOWED_WHEN_LOCKED: ReadonlySet<string> = new Set([
  'biometric-lock',
]);

/**
 * Determines whether the current route segment sequence requires an auth redirect.
 * Returns `null` when the user is allowed to stay on the current route.
 */
export function resolveAuthGuardRedirect({
  isAuthenticated,
  isLocked,
  segments,
  isDev = __DEV__,
}: AuthGuardInput): Href | null {
  if (segments.length === 0) {
    return null;
  }

  const rootSegment = segments[0];
  const childSegment = segments[1];

  const authState = useAuthStore.getState() as {
    isLocked?: boolean;
    status?: string;
  };
  const effectiveLocked =
    isLocked ?? (authState.isLocked === true || authState.status === 'locked');

  if (effectiveLocked) {
    if (
      rootSegment === '(auth)' &&
      childSegment &&
      AUTH_ROUTES_ALLOWED_WHEN_LOCKED.has(childSegment)
    ) {
      return null;
    }
    return '/(auth)/biometric-lock';
  }

  if (!isAuthenticated) {
    if (rootSegment === '(auth)') {
      // Nothing to unlock without a session; the screen would only show the last user's name.
      return childSegment === 'biometric-lock' ? '/(auth)/login' : null;
    }
    if (isDev && rootSegment === 'dev-kit') {
      return null;
    }
    return '/(auth)/login';
  }

  if (rootSegment === '(auth)') {
    if (childSegment && AUTH_ROUTES_ALLOWED_WHEN_AUTHENTICATED.has(childSegment)) {
      return null;
    }
    return '/(tabs)/inbox';
  }

  return null;
}

export interface DeepLinkRouterAdapter {
  push: (href: Href) => void;
  replace: (href: Href) => void;
  canDismiss?: () => boolean;
  dismissAll?: () => void;
}

/**
 * Converts an allowlisted `ParsedDeepLink` into a route path string for Expo Router's
 * `+native-intent` hook. Sensitive tokens stay strictly in RAM behind opaque `*Key` params.
 */
export function parsedDeepLinkToPath(parsed: ParsedDeepLink): string {
  switch (parsed.kind) {
    case 'verify-email':
      return parsed.tokenKey
        ? `/(auth)/verify-email?tokenKey=${encodeURIComponent(parsed.tokenKey)}`
        : '/(auth)/verify-email';
    case 'reset-password':
      return parsed.tokenKey
        ? `/(auth)/reset-password?tokenKey=${encodeURIComponent(parsed.tokenKey)}`
        : '/(auth)/reset-password';
    case 'oauth-github': {
      const qs = new URLSearchParams();
      if (parsed.codeKey) qs.set('codeKey', parsed.codeKey);
      if (parsed.stateKey) qs.set('stateKey', parsed.stateKey);
      if (parsed.error) qs.set('error', parsed.error);
      const query = qs.toString();
      return query ? `/(auth)/oauth/github?${query}` : '/(auth)/oauth/github';
    }
    case 'invite':
      return parsed.tokenKey
        ? `/(auth)/invite?tokenKey=${encodeURIComponent(parsed.tokenKey)}`
        : '/(auth)/invite';
    case 'task-detail':
      return `/tasks/${encodeURIComponent(parsed.taskId)}`;
    case 'board':
      return `/(tabs)/board?boardId=${encodeURIComponent(parsed.boardId)}`;
    case 'notifications':
      return '/(tabs)/inbox/notifications';
  }
}

/**
 * Maps an allowlisted `ParsedDeepLink` to a typed Expo Router `Href`.
 * Sensitive tokens are already replaced by opaque in-memory keys in `parseDeepLink`.
 */
export function deepLinkToHref(parsed: ParsedDeepLink): Href {
  switch (parsed.kind) {
    case 'verify-email':
      return {
        pathname: '/(auth)/verify-email',
        params: parsed.tokenKey ? { tokenKey: parsed.tokenKey } : {},
      };
    case 'reset-password':
      return {
        pathname: '/(auth)/reset-password',
        params: parsed.tokenKey ? { tokenKey: parsed.tokenKey } : {},
      };
    case 'oauth-github':
      return {
        pathname: '/(auth)/oauth/github',
        params: {
          ...(parsed.codeKey ? { codeKey: parsed.codeKey } : {}),
          ...(parsed.stateKey ? { stateKey: parsed.stateKey } : {}),
          ...(parsed.error ? { error: parsed.error } : {}),
        },
      };
    case 'invite':
      return {
        pathname: '/(auth)/invite',
        params: parsed.tokenKey ? { tokenKey: parsed.tokenKey } : {},
      };
    case 'task-detail':
      return {
        pathname: '/tasks/[taskId]',
        params: { taskId: parsed.taskId },
      };
    case 'board':
      return {
        pathname: '/(tabs)/board',
        params: { boardId: parsed.boardId },
      };
    case 'notifications':
      return '/(tabs)/inbox/notifications';
  }
}

function dismissOpenModalsIfAny(router: DeepLinkRouterAdapter): void {
  if (router.canDismiss?.()) {
    router.dismissAll?.();
  }
}

/**
 * Navigates to a validated `ParsedDeepLink` and synchronizes workspace state when applicable.
 * Never logs raw URLs or tokens.
 */
export function navigateToParsedDeepLink(
  parsed: ParsedDeepLink,
  router: DeepLinkRouterAdapter,
  options: { inAuthGroup?: boolean } = {},
): void {
  if (parsed.kind === 'board') {
    dismissOpenModalsIfAny(router);
    useWorkspaceStore.getState().setActiveBoard(parsed.boardId);
    router.replace(deepLinkToHref(parsed));
    return;
  }

  if (parsed.kind === 'notifications') {
    dismissOpenModalsIfAny(router);
    if (options.inAuthGroup) {
      router.replace(deepLinkToHref(parsed));
    } else {
      router.push(deepLinkToHref(parsed));
    }
    return;
  }

  if (parsed.kind === 'task-detail') {
    const targetHref = deepLinkToHref(parsed);
    if (options.inAuthGroup) {
      router.replace('/(tabs)/inbox');
      requestAnimationFrame(() => {
        router.push(targetHref);
      });
      return;
    }
    router.push(targetHref);
    return;
  }

  if (parsed.kind === 'oauth-github') {
    dismissOpenModalsIfAny(router);
    const targetHref = deepLinkToHref(parsed);
    if (options.inAuthGroup) {
      router.replace(targetHref);
    } else {
      router.push(targetHref);
    }
    return;
  }

  dismissOpenModalsIfAny(router);
  router.push(deepLinkToHref(parsed));
}
