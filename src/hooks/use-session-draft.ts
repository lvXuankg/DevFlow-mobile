import { useEffect, useState } from 'react';

import { useAuthStore } from '@/stores/auth-store';
import { dropSavedDraft, peekSavedDraft } from '@/stores/session-draft-store';

/** Draft this user had in the same editor when their session expired, or `null`. */
export function useRestoredDraft<T>(key: string): T | null {
  const [restored] = useState(() => peekSavedDraft<T>(useAuthStore.getState().user?.id, key));

  useEffect(() => {
    dropSavedDraft(key);
  }, [key]);

  return restored;
}
