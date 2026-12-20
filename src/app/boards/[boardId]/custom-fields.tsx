import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardCustomFieldsScreen } from '@/components/board/board-custom-fields-screen';

export default function BoardCustomFieldsRoute() {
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
      <Stack.Screen options={{ title: 'Trường tùy chỉnh', headerShown: false }} />
      <BoardCustomFieldsScreen boardId={resolvedBoardId} onBack={handleBack} />
    </>
  );
}
