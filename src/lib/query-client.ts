import NetInfo from '@react-native-community/netinfo';
import { QueryClient, focusManager, onlineManager } from '@tanstack/react-query';
import { AppState, type AppStateStatus } from 'react-native';

import { ApiError, isAbortError } from '@/lib/problem-detail';

if (process.env.EXPO_OS !== 'web') {
  onlineManager.setEventListener((setOnline) =>
    NetInfo.addEventListener((state) => {
      const isOnline =
        state.isConnected !== false && state.isInternetReachable !== false;
      setOnline(isOnline);
    }),
  );

  focusManager.setEventListener((setFocused) => {
    const subscription = AppState.addEventListener('change', (status: AppStateStatus) => {
      setFocused(status === 'active');
    });

    return () => {
      subscription.remove();
    };
  });
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      // M-019: must be >= persisted cache maxAge (24h) so restored queries are not GC'd.
      gcTime: 24 * 60 * 60_000,
      retry: (failureCount, error) => {
        if (isAbortError(error)) {
          return false;
        }
        if (
          error instanceof ApiError &&
          error.status >= 400 &&
          error.status < 500 &&
          error.status !== 408
        ) {
          return false;
        }
        return failureCount < 2;
      },
    },
  },
});
