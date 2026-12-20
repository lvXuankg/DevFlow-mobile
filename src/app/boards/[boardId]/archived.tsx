import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { ArchivedCardsScreen } from '@/components/board/archived-cards-screen';

export default function ArchivedCardsRoute() {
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
      <Stack.Screen options={{ title: 'Thẻ đã lưu trữ', headerShown: false }} />
      <ArchivedCardsScreen
        boardId={resolvedBoardId}
        onBack={handleBack}
        onOpenTask={(taskId) =>
          router.push({ pathname: '/tasks/[taskId]', params: { taskId } })
        }
      />
    </>
  );
}
