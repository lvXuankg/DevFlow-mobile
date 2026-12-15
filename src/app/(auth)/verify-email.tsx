import { useLocalSearchParams, useRouter } from 'expo-router';

import { VerifyEmailShellScreen } from '@/components/shell';

export default function VerifyEmailRoute() {
  const router = useRouter();
  const { tokenKey } = useLocalSearchParams<{ tokenKey?: string }>();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  return (
    <VerifyEmailShellScreen
      tokenKey={typeof tokenKey === 'string' ? tokenKey : undefined}
      onBack={handleBack}
      onBackToLogin={() => router.replace('/(auth)/login')}
    />
  );
}
