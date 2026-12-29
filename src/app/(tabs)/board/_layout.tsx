import { Stack } from 'expo-router';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

export default function BoardLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="planning" />
      <Stack.Screen name="reports" />
      <Stack.Screen name="automation" />
    </Stack>
  );
}
