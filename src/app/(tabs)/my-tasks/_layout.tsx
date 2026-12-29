import { Stack } from 'expo-router';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

export default function MyTasksLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="search" />
    </Stack>
  );
}
