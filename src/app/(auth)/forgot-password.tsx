import { useRouter } from 'expo-router';

import { ForgotPasswordShellScreen } from '@/components/shell';

export default function ForgotPasswordRoute() {
  const router = useRouter();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  return (
    <ForgotPasswordShellScreen
      onBack={handleBack}
      onBackToLogin={() => router.replace('/(auth)/login')}
    />
  );
}
