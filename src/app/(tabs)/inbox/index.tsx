import { useRouter } from 'expo-router';

import { TriageInboxScreen } from '@/components/inbox/triage-inbox-screen';

export default function InboxTabRoute() {
  const router = useRouter();

  return (
    <TriageInboxScreen
      onOpenNotifications={() => router.push('/(tabs)/inbox/notifications')}
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
    />
  );
}
