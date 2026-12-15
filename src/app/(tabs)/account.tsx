import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { StatusBadge } from '@/components/status-badge';
import { ApiError } from '@/lib/problem-detail';
import { useAuthStore } from '@/stores/auth-store';

export default function AccountScreen() {
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const signIn = useAuthStore((state) => state.signIn);
  const signOut = useAuthStore((state) => state.signOut);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleSignIn = async () => {
    setErrorMessage(null);
    setFieldErrors({});

    if (!email.trim() || !password) {
      setErrorMessage('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
      setPassword('');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
        if (error.problem?.errors) {
          setFieldErrors(error.problem.errors);
        }
      } else {
        setErrorMessage('Đăng nhập thất bại. Vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isAuthenticated && user) {
    return (
      <ScrollView
        className="flex-1 bg-slate-50 dark:bg-slate-950"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerClassName="gap-4 p-4">
        <View className="gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <StatusBadge label="Đã đăng nhập" tone="success" />
          <View className="gap-1">
            <Text className="text-lg font-bold text-slate-900 dark:text-slate-50">
              {user.fullName}
            </Text>
            <Text selectable className="text-sm text-slate-600 dark:text-slate-300">
              {user.email}
            </Text>
          </View>
          <Pressable
            onPress={() => void signOut()}
            className="mt-2 items-center justify-center rounded-xl bg-rose-600 px-4 py-3 active:bg-rose-700">
            <Text className="text-sm font-semibold text-white">Đăng xuất</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      behavior={process.env.EXPO_OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        className="flex-1"
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="gap-4 p-4">
        <View className="gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <View className="gap-1">
            <Text className="text-xl font-bold text-slate-900 dark:text-slate-50">
              Đăng nhập DevFlow
            </Text>
            <Text className="text-sm text-slate-600 dark:text-slate-300">
              JWT được lưu an toàn bằng Expo SecureStore và tự động làm mới khi hết hạn.
            </Text>
          </View>

          <View className="gap-1.5">
            <Text className="text-sm font-medium text-slate-700 dark:text-slate-200">Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              placeholder="ban@example.com"
              placeholderTextColor="#94a3b8"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {fieldErrors.email ? (
              <Text className="text-xs text-rose-600 dark:text-rose-400">{fieldErrors.email}</Text>
            ) : null}
          </View>

          <View className="gap-1.5">
            <Text className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Mật khẩu
            </Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              textContentType="password"
              placeholder="Nhập mật khẩu"
              placeholderTextColor="#94a3b8"
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {fieldErrors.password ? (
              <Text className="text-xs text-rose-600 dark:text-rose-400">
                {fieldErrors.password}
              </Text>
            ) : null}
          </View>

          {errorMessage ? (
            <View className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 dark:border-rose-900 dark:bg-rose-950/60">
              <Text className="text-sm text-rose-700 dark:text-rose-300">{errorMessage}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void handleSignIn()}
            disabled={submitting}
            className="items-center justify-center rounded-xl bg-brand-500 px-4 py-3.5 active:bg-brand-600 disabled:opacity-60">
            {submitting ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <Text className="text-sm font-semibold text-white">Đăng nhập</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
