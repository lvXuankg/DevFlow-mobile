import { Stack } from 'expo-router';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

export default function InboxLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="preferences" options={{ headerShown: false }} />
    </Stack>
  );
}
