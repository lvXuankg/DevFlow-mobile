import { useRouter, type Href } from 'expo-router';

import { NotificationCenterScreen } from '@/components/inbox/notification-center-screen';

export default function NotificationsRoute() {
  const router = useRouter();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/inbox');
    }
  };

  return (
    <NotificationCenterScreen
      onBack={handleBack}
      onOpenPreferences={() => router.push('/(tabs)/inbox/preferences' as Href)}
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
    />
  );
}
