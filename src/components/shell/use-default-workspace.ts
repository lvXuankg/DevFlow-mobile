import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { authApi } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';

/**
 * Selects the first workspace when none is active. The choice is not persisted, so without this every
 * launch opened the inbox with nothing selected until the user visited the Board tab.
 * Returns true while the choice is still being made.
 */
export function useDefaultWorkspace(): boolean {
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((state) => state.setActiveWorkspace);
  const canLoad = useAuthStore((state) => state.isAuthenticated && !state.isLocked);

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.workspaces.list(),
    queryFn: ({ signal }) => authApi.getWorkspaces(signal),
    enabled: canLoad && !activeWorkspaceId,
    staleTime: 60_000,
  });

  const firstWorkspaceId = data?.[0]?.id;
  useEffect(() => {
    if (canLoad && !activeWorkspaceId && firstWorkspaceId) {
      setActiveWorkspace(firstWorkspaceId);
    }
  }, [activeWorkspaceId, canLoad, firstWorkspaceId, setActiveWorkspace]);

  return !activeWorkspaceId && (isLoading || Boolean(canLoad && firstWorkspaceId));
}
