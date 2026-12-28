import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardExportScreen } from '@/components/board/board-export-screen';
import { useBoardAdminCopy } from '@/i18n/board-admin-copy';

export default function BoardExportRoute() {
  const copy = useBoardAdminCopy();
  const router = useRouter();
  const { boardId } = useLocalSearchParams<{ boardId?: string }>();
  const resolvedBoardId = typeof boardId === 'string' ? boardId : '';

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/board');
    }
  };

  return (
    <>
      <Stack.Screen options={{ title: copy.menu.export, headerShown: false }} />
      <BoardExportScreen boardId={resolvedBoardId} onBack={handleBack} />
    </>
  );
}
