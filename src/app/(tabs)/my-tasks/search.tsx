import { useLocalSearchParams, useRouter } from 'expo-router';

import { GlobalSearchScreen } from '@/components/discovery';

export default function GlobalSearchRoute() {
  const router = useRouter();
  const { workspaceId } = useLocalSearchParams<{ workspaceId?: string }>();

  return (
    <GlobalSearchScreen
      initialWorkspaceId={typeof workspaceId === 'string' ? workspaceId : undefined}
      onBack={() => {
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
