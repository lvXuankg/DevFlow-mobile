import { useRouter } from 'expo-router';

import { NotificationsShellScreen } from '@/components/shell';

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
    <NotificationsShellScreen
      onBack={handleBack}
      onOpenTask={(taskId) =>
        router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
      }
    />
  );
}
