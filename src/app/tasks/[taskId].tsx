import { useLocalSearchParams, useRouter } from 'expo-router';

import { TaskDetailShellScreen } from '@/components/shell';

export default function TaskDetailModalRoute() {
  const router = useRouter();
  const { taskId } = useLocalSearchParams<{ taskId?: string }>();

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/board');
    }
  };

  return (
    <TaskDetailShellScreen
      taskId={typeof taskId === 'string' ? taskId : undefined}
      onClose={handleClose}
    />
  );
}
