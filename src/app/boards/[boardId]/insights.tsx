import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardInsightsScreen } from '@/components/board/board-insights-screen';
import { useBoardAdminCopy } from '@/i18n/board-admin-copy';

export default function BoardInsightsRoute() {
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
      <Stack.Screen options={{ title: copy.menu.insights, headerShown: false }} />
      <BoardInsightsScreen boardId={resolvedBoardId} onBack={handleBack} />
    </>
  );
}
