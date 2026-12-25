import { useQuery } from '@tanstack/react-query';

import { workspaceOpsApi, workspaceOpsKeys } from '@/lib/workspace-ops-api';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { isWorkspaceManager } from '@/types/workspace-ops';

/** The selected workspace (or the first one) plus whether the user manages it. */
export function useActiveWorkspace() {
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const workspacesQuery = useQuery({
    queryKey: workspaceOpsKeys.workspaces,
    queryFn: ({ signal }) => workspaceOpsApi.listWorkspaces(signal),
    retry: false,
  });
  const workspace =
    workspacesQuery.data?.find((item) => item.id === activeWorkspaceId) ??
    workspacesQuery.data?.[0] ??
    null;
  return {
    workspacesQuery,
    workspaceId: workspace?.id ?? '',
    isManager: isWorkspaceManager(workspace?.role),
  };
}
