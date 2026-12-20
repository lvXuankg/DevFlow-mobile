import { useRouter } from 'expo-router';

import { WorkspaceHubScreen } from '@/components/workspace';

export default function WorkspaceTabRoute() {
  const router = useRouter();

  return (
    <WorkspaceHubScreen
      onOpenDevKit={__DEV__ ? () => router.push('/dev-kit') : undefined}
    />
  );
}
