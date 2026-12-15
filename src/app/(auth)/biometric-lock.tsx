import { useRouter } from 'expo-router';

import { BiometricLockShellScreen } from '@/components/shell';

export default function BiometricLockRoute() {
  const router = useRouter();

  return (
    <BiometricLockShellScreen
      onUsePassword={() => router.replace('/(auth)/login')}
    />
  );
}
