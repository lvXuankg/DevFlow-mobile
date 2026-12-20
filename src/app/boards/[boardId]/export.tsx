import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardExportScreen } from '@/components/board/board-export-screen';

export default function BoardExportRoute() {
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
      <Stack.Screen options={{ title: 'Xuất dữ liệu', headerShown: false }} />
      <BoardExportScreen boardId={resolvedBoardId} onBack={handleBack} />
    </>
  );
}
