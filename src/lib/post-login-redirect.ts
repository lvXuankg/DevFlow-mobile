import type { Href } from 'expo-router';

import { useAuthStore } from '@/stores/auth-store';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { getSavedDraftHref } from '@/stores/session-draft-store';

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
 * then a pending workspace invitation, then the editor whose draft survived an expired session, then
 * the inbox. Consumes the stored redirect.
 */
export function consumePostLoginHref(): Href {
  const pendingStore = usePendingAuthFlowStore.getState();
  const redirect = pendingStore.postLoginRedirect;
  if (isSafeInternalRedirect(redirect)) {
    pendingStore.setPostLoginRedirect(null);
    return redirect as Href;
  }
  if (pendingStore.peekPendingInviteToken()) {
    return '/(auth)/invite';
  }
  const draftHref = getSavedDraftHref(useAuthStore.getState().user?.id);
  return (draftHref as Href | null) ?? '/(tabs)/inbox';
}
