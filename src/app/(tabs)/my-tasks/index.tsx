import { useRouter, type Href } from 'expo-router';

import { MyTasksScreen } from '@/components/discovery';

export default function MyTasksTabRoute() {
  const router = useRouter();

  return (
    <MyTasksScreen
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
      onOpenSearch={() => router.push('/(tabs)/my-tasks/search' as Href)}
      onOpenAiChat={() => router.push('/ai-chat' as Href)}
    />
  );
}
