import { useQuery } from '@tanstack/react-query';

import { boardApi } from '@/lib/board-api';
import { queryKeys } from '@/lib/query-keys';

/**
 * Scheduled tasks for one date range. While another range of the same board loads, the previous
 * range stays on screen (`isPlaceholderData`) instead of flashing a loading state.
 */
export function useBoardScheduleQuery(boardId: string, fromIso: string, toIso: string) {
  return useQuery({
    queryKey: queryKeys.boards.schedule(boardId, fromIso, toIso),
    queryFn: ({ signal }) =>
      boardApi.getBoardSchedule(boardId, { from: fromIso, to: toIso }, signal),
    enabled: Boolean(boardId),
    staleTime: 30_000,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === boardId ? previousData : undefined,
  });
}
