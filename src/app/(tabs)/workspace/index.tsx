import { useRouter } from 'expo-router';

import { WorkspaceShellScreen } from '@/components/shell';

export default function WorkspaceTabRoute() {
  const router = useRouter();

  return (
    <WorkspaceShellScreen
      onOpenDevKit={__DEV__ ? () => router.push('/dev-kit') : undefined}
    />
  );
}
