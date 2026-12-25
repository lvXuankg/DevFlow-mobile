import type { Href } from 'expo-router';

import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function isSafeInternalRedirect(value: string | null): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !CONTROL_CHAR_REGEX.test(value)
  );
}

/**
 * Where to go after any successful sign-in (password, GitHub, MFA): the requested deep link first,
 * then a pending workspace invitation, then the inbox. Consumes the stored redirect.
 */
export function consumePostLoginHref(): Href {
  const pendingStore = usePendingAuthFlowStore.getState();
  const redirect = pendingStore.postLoginRedirect;
  if (isSafeInternalRedirect(redirect)) {
    pendingStore.setPostLoginRedirect(null);
    return redirect as Href;
  }
  return pendingStore.peekPendingInviteToken() ? '/(auth)/invite' : '/(tabs)/inbox';
}
