import { useRouter } from 'expo-router';

import { InboxShellScreen } from '@/components/shell';

export default function InboxTabRoute() {
  const router = useRouter();

  return (
    <InboxShellScreen
      onOpenNotifications={() => router.push('/(tabs)/inbox/notifications')}
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
    />
  );
}
