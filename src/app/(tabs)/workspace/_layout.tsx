import { Stack } from 'expo-router';

import { PUSHED_STACK_OPTIONS, SwipeBackLayout } from '@/components/shell';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

export default function WorkspaceLayout() {
  return (
    <Stack
      screenOptions={PUSHED_STACK_OPTIONS}
      screenLayout={(props) => <SwipeBackLayout {...props} />}>
      <Stack.Screen name="index" />
      <Stack.Screen name="members" />
      <Stack.Screen name="github-connections" />
      <Stack.Screen name="git-outbox" />
      <Stack.Screen name="audit-log" />
      <Stack.Screen name="chat-webhooks" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="pat-mcp" />
      <Stack.Screen name="security" />
    </Stack>
  );
}
