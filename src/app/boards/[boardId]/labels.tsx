import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardLabelsScreen } from '@/components/board/board-labels-screen';

export default function BoardLabelsRoute() {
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
      <Stack.Screen options={{ title: 'Nhãn', headerShown: false }} />
      <BoardLabelsScreen boardId={resolvedBoardId} onBack={handleBack} />
    </>
  );
}
