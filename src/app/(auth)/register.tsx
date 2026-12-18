import { useRouter } from 'expo-router';

import { RegisterShellScreen } from '@/components/shell';

export default function RegisterRoute() {
  const router = useRouter();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  return (
    <RegisterShellScreen
      onBack={handleBack}
      onOpenLogin={() => router.replace('/(auth)/login')}
    />
  );
}
