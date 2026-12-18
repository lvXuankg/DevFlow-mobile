import { useRouter } from 'expo-router';

import { LoginShellScreen } from '@/components/shell';

export default function LoginRoute() {
  const router = useRouter();

  return (
    <LoginShellScreen
      onOpenRegister={() => router.push('/(auth)/register')}
      onOpenForgotPassword={() => router.push('/(auth)/forgot-password')}
      onOpenGithubOAuth={() => router.push('/(auth)/oauth/github')}
      onOpenDevKit={__DEV__ ? () => router.push('/dev-kit') : undefined}
    />
  );
}
