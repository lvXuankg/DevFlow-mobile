import { useLocalSearchParams, useRouter } from 'expo-router';

import { InviteShellScreen } from '@/components/shell';
import { useAuthStore } from '@/stores/auth-store';

export default function InviteRoute() {
  const router = useRouter();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const { tokenKey } = useLocalSearchParams<{ tokenKey?: string }>();

  const handleExit = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(isAuthenticated ? '/(tabs)/inbox' : '/(auth)/login');
    }
  };

  return (
    <InviteShellScreen
      tokenKey={typeof tokenKey === 'string' ? tokenKey : undefined}
      onBack={handleExit}
      onDecline={handleExit}
    />
  );
}
