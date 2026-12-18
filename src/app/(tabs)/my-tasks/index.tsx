import { useRouter } from 'expo-router';

import { MyTasksShellScreen } from '@/components/shell';

export default function MyTasksTabRoute() {
  const router = useRouter();

  return (
    <MyTasksShellScreen
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
      onOpenNotifications={() => router.push('/(tabs)/inbox/notifications')}
    />
  );
}
