import { useQuery } from '@tanstack/react-query';
import { Tabs } from 'expo-router';

import { ExpoRouterBottomTabBar } from '@/components/shell';
import { useDefaultWorkspace } from '@/components/shell/use-default-workspace';
import { notificationApi } from '@/lib/notification-api';
import { queryKeys } from '@/lib/query-keys';
import { useAuthStore } from '@/stores/auth-store';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

export default function TabsLayout() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLocked = useAuthStore((state) => {
    const s = state as typeof state & { isLocked?: boolean; status?: string };
    return s.isLocked === true || s.status === 'locked';
  });

  useDefaultWorkspace();

  const { data: unreadData } = useQuery({
    queryKey: queryKeys.notifications.unreadCount(),
    queryFn: ({ signal }) => notificationApi.getUnreadCount(signal),
    enabled: isAuthenticated && !isLocked,
  });

  const unreadCount = unreadData?.count ?? 0;

  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'fade', freezeOnBlur: true }}
      tabBar={(props) => (
        <ExpoRouterBottomTabBar
          {...props}
          unreadCount={unreadCount}
        />
      )}>
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="board" />
      <Tabs.Screen name="my-tasks" />
      <Tabs.Screen name="workspace" />
    </Tabs>
  );
}
