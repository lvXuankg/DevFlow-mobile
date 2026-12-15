import { useQuery } from '@tanstack/react-query';
import { Link } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';

import { StatusBadge } from '@/components/status-badge';
import { authApi } from '@/lib/api-client';
import { API_BASE_URL } from '@/lib/env';
import { useAuthStore } from '@/stores/auth-store';

export default function HomeScreen() {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const healthQuery = useQuery({
    queryKey: ['backend-health'],
    queryFn: ({ signal }) => authApi.checkHealth(signal),
  });

  const providersQuery = useQuery({
    queryKey: ['auth-providers'],
    queryFn: ({ signal }) => authApi.getProviders(signal),
  });

  const workspacesQuery = useQuery({
    queryKey: ['workspaces'],
    queryFn: ({ signal }) => authApi.getWorkspaces(signal),
    enabled: isAuthenticated,
  });

  const isChecking = healthQuery.isFetching || providersQuery.isFetching;

  const handleRefresh = () => {
    void healthQuery.refetch();
    void providersQuery.refetch();
    if (isAuthenticated) {
      void workspacesQuery.refetch();
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      contentInsetAdjustmentBehavior="automatic"
      contentContainerClassName="gap-4 p-4 pb-10">
      <View className="gap-2 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-xl font-bold text-slate-900 dark:text-slate-50">
            DevFlow Mobile
          </Text>
          {healthQuery.isPending ? (
            <StatusBadge label="Đang kiểm tra..." tone="warning" />
          ) : healthQuery.isSuccess ? (
            <StatusBadge label={`API ${healthQuery.data.status}`} tone="success" />
          ) : (
            <StatusBadge label="Mất kết nối API" tone="danger" />
          )}
        </View>

        <Text className="text-sm leading-5 text-slate-600 dark:text-slate-300">
          Expo Router + NativeWind v5 (Tailwind CSS v4) + Zustand + TanStack Query.
        </Text>

        <View className="mt-2 gap-1.5 rounded-xl bg-slate-100 p-3 dark:bg-slate-800/80">
          <Text className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            Backend Endpoint
          </Text>
          <Text selectable className="font-mono text-sm text-slate-900 dark:text-slate-100">
            {API_BASE_URL}
          </Text>
          <Text className="text-xs text-slate-500 dark:text-slate-400">
            GitHub OAuth:{' '}
            {providersQuery.isSuccess
              ? providersQuery.data.github.enabled
                ? 'Đã bật'
                : 'Đang tắt'
              : providersQuery.isPending
                ? 'Đang kiểm tra...'
                : 'Không rõ'}
          </Text>
        </View>

        {healthQuery.isError ? (
          <Text className="text-xs leading-5 text-rose-600 dark:text-rose-400">
            {healthQuery.error.message}
          </Text>
        ) : null}

        <Pressable
          onPress={handleRefresh}
          disabled={isChecking}
          className="mt-2 items-center justify-center rounded-xl bg-brand-500 px-4 py-3 active:bg-brand-600 disabled:opacity-60">
          {isChecking ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Text className="text-sm font-semibold text-white">Kiểm tra lại kết nối</Text>
          )}
        </Pressable>
      </View>

      <View className="gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <Text className="text-base font-semibold text-slate-900 dark:text-slate-50">
          Workspaces
        </Text>

        {!isAuthenticated ? (
          <View className="gap-3">
            <Text className="text-sm leading-5 text-slate-600 dark:text-slate-300">
              Đăng nhập tài khoản DevFlow để xem danh sách workspace và board của bạn.
            </Text>
            <Link href="/account" asChild>
              <Pressable className="items-center justify-center rounded-xl border border-slate-300 px-4 py-2.5 active:bg-slate-100 dark:border-slate-700 dark:active:bg-slate-800">
                <Text className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Mở trang Đăng nhập
                </Text>
              </Pressable>
            </Link>
          </View>
        ) : workspacesQuery.isPending ? (
          <ActivityIndicator />
        ) : workspacesQuery.isError ? (
          <Text className="text-sm text-rose-600 dark:text-rose-400">
            {workspacesQuery.error.message}
          </Text>
        ) : workspacesQuery.data.length === 0 ? (
          <Text className="text-sm text-slate-600 dark:text-slate-300">
            Xin chào {user?.fullName || user?.email} — bạn chưa có workspace nào.
          </Text>
        ) : (
          <View className="gap-2">
            {workspacesQuery.data.map((workspace) => (
              <View
                key={workspace.id}
                className="flex-row items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 dark:border-slate-800">
                <Text className="font-medium text-slate-900 dark:text-slate-100">
                  {workspace.name}
                </Text>
                <StatusBadge label={workspace.role} tone="neutral" />
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}
