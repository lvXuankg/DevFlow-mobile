import { useEffect, useRef } from 'react';
import type { AppStateStatus } from 'react-native';
import { AppState } from 'react-native';

import { useSecurityStore } from '@/stores/security-store';

/**
 * Headless observer for `src/app/_layout.tsx` that tracks foreground/background
 * transitions and locks the app via `useAuthStore.getState().lockApp()` when the
 * user stays away longer than the configured auto-lock timeout.
 */
export function BiometricAppLockObserver() {
  const appStateRef = useRef<AppStateStatus>(
    (AppState.currentState as AppStateStatus | null) ?? 'active',
  );
  const hydrate = useSecurityStore((state) => state.hydrate);
  const isHydrated = useSecurityStore((state) => state.isHydrated);

  useEffect(() => {
    if (!isHydrated) {
      void hydrate();
    }
  }, [hydrate, isHydrated]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if (prevState === 'active' && (nextState === 'background' || nextState === 'inactive')) {
        useSecurityStore.getState().recordBackgrounded(Date.now());
        return;
      }

      if (prevState !== 'active' && nextState === 'active') {
        useSecurityStore.getState().evaluateForegroundLock(Date.now());
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  return null;
}
