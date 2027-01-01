import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardSettingsScreen } from '@/components/board/board-settings-screen';
import { useBoardAdminCopy } from '@/i18n/board-admin-copy';

export default function BoardSettingsRoute() {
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

  const handleDeleted = () => {
    router.dismissTo('/(tabs)/board');
  };

  return (
    <>
      <Stack.Screen options={{ title: copy.menu.settings, headerShown: false }} />
      <BoardSettingsScreen
        boardId={resolvedBoardId}
        onBack={handleBack}
        onDeleted={handleDeleted}
      />
    </>
  );
}
