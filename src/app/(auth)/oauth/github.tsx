import { useLocalSearchParams, useRouter } from 'expo-router';

import { OAuthGithubShellScreen } from '@/components/shell';

export default function OAuthGithubRoute() {
  const router = useRouter();
  const { codeKey, stateKey, error } = useLocalSearchParams<{
    codeKey?: string;
    stateKey?: string;
    error?: string;
  }>();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(auth)/login');
    }
  };

  return (
    <OAuthGithubShellScreen
      codeKey={typeof codeKey === 'string' ? codeKey : undefined}
      stateKey={typeof stateKey === 'string' ? stateKey : undefined}
      error={typeof error === 'string' ? error : undefined}
      onBack={handleBack}
      onBackToLogin={() => router.replace('/(auth)/login')}
    />
  );
}
