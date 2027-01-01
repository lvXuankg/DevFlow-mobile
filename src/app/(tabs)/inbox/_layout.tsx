import { Stack } from 'expo-router';

import { PUSHED_STACK_OPTIONS, SwipeBackLayout } from '@/components/shell';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

export default function InboxLayout() {
  return (
    <Stack
      screenOptions={PUSHED_STACK_OPTIONS}
      screenLayout={(props) => <SwipeBackLayout {...props} />}>
      <Stack.Screen name="index" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="preferences" options={{ headerShown: false }} />
    </Stack>
  );
}
