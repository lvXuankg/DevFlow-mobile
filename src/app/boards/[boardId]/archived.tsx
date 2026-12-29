import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { ArchivedCardsScreen } from '@/components/board/archived-cards-screen';
import { useBoardAdminCopy } from '@/i18n/board-admin-copy';

export default function ArchivedCardsRoute() {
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
      <Stack.Screen options={{ title: copy.menu.archived, headerShown: false }} />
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
