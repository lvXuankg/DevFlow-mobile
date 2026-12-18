import { useLocalSearchParams, useRouter } from 'expo-router';

import { BoardShellScreen } from '@/components/shell';

export default function BoardTabRoute() {
  const router = useRouter();
  const { boardId } = useLocalSearchParams<{ boardId?: string }>();

  return (
    <BoardShellScreen
      boardId={typeof boardId === 'string' ? boardId : undefined}
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
    />
  );
}
