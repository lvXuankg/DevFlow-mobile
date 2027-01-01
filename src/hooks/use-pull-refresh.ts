import { useState } from 'react';

/**
 * Props for a `RefreshControl` whose spinner only answers the user's own pull. Binding it straight
 * to `isRefetching` makes the list jump whenever a query refreshes in the background.
 */
export function usePullRefresh(
  isFetching: boolean,
  refresh: () => unknown,
): { refreshing: boolean; onRefresh: () => void } {
  const [pulled, setPulled] = useState(false);
  const [wasFetching, setWasFetching] = useState(isFetching);

  if (wasFetching !== isFetching) {
    setWasFetching(isFetching);
    if (!isFetching) {
      setPulled(false);
    }
  }

  return {
    refreshing: pulled && isFetching,
    onRefresh: () => {
      setPulled(true);
      refresh();
    },
  };
}
