import { useLocalSearchParams, useRouter } from 'expo-router';

import { TaskDetailShell } from '@/components/task-detail/task-detail-shell';
import type { Phase3TaskDetailTabKey } from '@/types/phase3-contracts';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

const VALID_TABS: ReadonlySet<Phase3TaskDetailTabKey> = new Set<Phase3TaskDetailTabKey>([
  'overview',
  'progress',
  'comments',
  'git',
]);

function resolveInitialTab(rawTab: string | string[] | undefined): Phase3TaskDetailTabKey {
  const candidate = Array.isArray(rawTab) ? rawTab[0] : rawTab;
  if (typeof candidate === 'string') {
    const normalized = candidate.trim().toLowerCase() as Phase3TaskDetailTabKey;
    if (VALID_TABS.has(normalized)) {
      return normalized;
    }
  }
  return 'overview';
}

export default function TaskDetailModalRoute() {
  const router = useRouter();
  const { taskId, tab } = useLocalSearchParams<{
    taskId?: string | string[];
    tab?: string | string[];
  }>();

  const resolvedTaskId = Array.isArray(taskId) ? taskId[0] : taskId;
  const initialTab = resolveInitialTab(tab);

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/board');
    }
  };

  const handleOpenTask = (nextTaskId: string) => {
    router.push(`/tasks/${encodeURIComponent(nextTaskId)}`);
  };

  return (
    <TaskDetailShell
      taskId={typeof resolvedTaskId === 'string' ? resolvedTaskId : undefined}
      initialTab={initialTab}
      onClose={handleClose}
      onOpenTask={handleOpenTask}
    />
  );
}
