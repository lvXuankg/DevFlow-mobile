import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardSettingsScreen } from '@/components/board/board-settings-screen';

export default function BoardSettingsRoute() {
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

  const handleDeleted = () => {
    router.replace('/(tabs)/board');
  };

  return (
    <>
      <Stack.Screen options={{ title: 'Cài đặt bảng', headerShown: false }} />
      <BoardSettingsScreen
        boardId={resolvedBoardId}
        onBack={handleBack}
        onDeleted={handleDeleted}
      />
    </>
  );
}
