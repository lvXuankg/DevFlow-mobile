import { type Href, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardWorkspaceScreen } from '@/components/board/board-workspace-screen';

export default function BoardTabRoute() {
  const router = useRouter();
  const { boardId } = useLocalSearchParams<{ boardId?: string }>();

  return (
    <BoardWorkspaceScreen
      boardId={typeof boardId === 'string' ? boardId : undefined}
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
      onNavigateBoardSection={(targetBoardId, section) => {
        const qs = targetBoardId
          ? `?boardId=${encodeURIComponent(targetBoardId)}`
          : '';
        const pathname =
          section === 'plan'
            ? '/(tabs)/board/planning'
            : section === 'reports'
              ? '/(tabs)/board/reports'
              : '/(tabs)/board/automation';
        router.push(`${pathname}${qs}` as Href);
      }}
      onNavigateBoardAdmin={(targetBoardId, destination) => {
        switch (destination) {
          case 'insights':
            router.push({
              pathname: '/boards/[boardId]/insights',
              params: { boardId: targetBoardId },
            });
            break;
          case 'archived':
            router.push({
              pathname: '/boards/[boardId]/archived',
              params: { boardId: targetBoardId },
            });
            break;
          case 'labels':
            router.push({
              pathname: '/boards/[boardId]/labels',
              params: { boardId: targetBoardId },
            });
            break;
          case 'custom-fields':
            router.push({
              pathname: '/boards/[boardId]/custom-fields',
              params: { boardId: targetBoardId },
            });
            break;
          case 'export':
            router.push({
              pathname: '/boards/[boardId]/export',
              params: { boardId: targetBoardId },
            });
            break;
          case 'settings':
            router.push({
              pathname: '/boards/[boardId]/settings',
              params: { boardId: targetBoardId },
            });
            break;
        }
      }}
      onSwitchWorkspace={() => router.push('/(tabs)/workspace')}
    />
  );
}
