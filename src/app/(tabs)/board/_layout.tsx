import { Stack } from 'expo-router';

import { SECTION_STACK_OPTIONS, SwipeBackLayout } from '@/components/shell';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

export default function BoardLayout() {
  return (
    <Stack
      screenOptions={SECTION_STACK_OPTIONS}
      screenLayout={(props) => <SwipeBackLayout {...props} />}>
      <Stack.Screen name="index" />
      <Stack.Screen name="planning" />
      <Stack.Screen name="reports" />
      <Stack.Screen name="automation" />
    </Stack>
  );
}
