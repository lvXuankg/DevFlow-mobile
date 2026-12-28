import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { BoardCustomFieldsScreen } from '@/components/board/board-custom-fields-screen';
import { useBoardAdminCopy } from '@/i18n/board-admin-copy';

export default function BoardCustomFieldsRoute() {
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
      <Stack.Screen options={{ title: copy.menu.customFields, headerShown: false }} />
      <BoardCustomFieldsScreen boardId={resolvedBoardId} onBack={handleBack} />
    </>
  );
}
