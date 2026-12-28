import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardLabelsScreen } from '@/components/board/board-labels-screen';
import { useBoardAdminCopy } from '@/i18n/board-admin-copy';

export default function BoardLabelsRoute() {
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
      <Stack.Screen options={{ title: copy.menu.labels, headerShown: false }} />
      <BoardLabelsScreen boardId={resolvedBoardId} onBack={handleBack} />
    </>
  );
}
