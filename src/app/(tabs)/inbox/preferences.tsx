import { useRouter } from 'expo-router';

import { NotificationPreferencesScreen } from '@/components/inbox/notification-preferences-screen';
import { useWorkspaceStore } from '@/stores/workspace-store';

export default function NotificationPreferencesRoute() {
  const router = useRouter();
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/inbox/notifications');
    }
  };

  return (
    <NotificationPreferencesScreen
      onBack={handleBack}
      workspaceId={activeWorkspaceId}
    />
  );
}
