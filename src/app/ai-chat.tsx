import { useLocalSearchParams, useRouter } from 'expo-router';

import { AiChatScreen } from '@/components/ai-chat';

export default function AiChatModalRoute() {
  const router = useRouter();
  const { workspaceId, boardId } = useLocalSearchParams<{
    workspaceId?: string;
    boardId?: string;
  }>();

  return (
    <AiChatScreen
      initialWorkspaceId={typeof workspaceId === 'string' ? workspaceId : undefined}
      initialBoardId={typeof boardId === 'string' ? boardId : undefined}
      onClose={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)/my-tasks');
        }
      }}
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
    />
  );
}
