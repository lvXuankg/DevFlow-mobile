import { Tabs } from 'expo-router';

import { ExpoRouterBottomTabBar } from '@/components/shell';

const PLACEHOLDER_UNREAD_COUNT = 2;

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => (
        <ExpoRouterBottomTabBar
          {...props}
          unreadCount={PLACEHOLDER_UNREAD_COUNT}
        />
      )}>
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="board" />
      <Tabs.Screen name="my-tasks" />
      <Tabs.Screen name="workspace" />
    </Tabs>
  );
}
