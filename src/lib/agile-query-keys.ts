import { queryKeys } from '@/lib/query-keys';

export type AgileReportType =
  | 'burndown'
  | 'cfd'
  | 'cycle-time'
  | 'lead-time'
  | 'workload';

/**
 * Reuses existing Phase 1/3 `queryKeys` where they already match and extends
 * them with M-013/M-014 report, automation, execution, and recurring keys
 * without modifying `src/lib/query-keys.ts`.
 */
export const agileQueryKeys = {
  backlog: (boardId: string) => queryKeys.sprints.backlog(boardId),
  sprints: (boardId: string) => queryKeys.sprints.byBoard(boardId),
  taskTemplates: (boardId: string) => queryKeys.boards.taskTemplates(boardId),

  reports: {
    boardRoot: (boardId: string) => ['boards', boardId, 'reports'] as const,
    burndown: (boardId: string, sprintId?: string | null) =>
      ['boards', boardId, 'reports', 'burndown', { sprintId: sprintId ?? null }] as const,
    cfd: (boardId: string, days: number, sprintId?: string | null) =>
      ['boards', boardId, 'reports', 'cfd', { days, sprintId: sprintId ?? null }] as const,
    cycleTime: (boardId: string, days: number, sprintId?: string | null) =>
      ['boards', boardId, 'reports', 'cycle-time', { days, sprintId: sprintId ?? null }] as const,
    leadTime: (boardId: string, days: number, sprintId?: string | null) =>
      ['boards', boardId, 'reports', 'lead-time', { days, sprintId: sprintId ?? null }] as const,
    workload: (
      boardId: string,
      maxTasks: number,
      maxPoints: number,
      sprintId?: string | null,
    ) =>
      [
        'boards',
        boardId,
        'reports',
        'workload',
        { sprintId: sprintId ?? null, maxTasks, maxPoints },
      ] as const,
  },

  automation: {
    rules: (boardId: string) => ['boards', boardId, 'automation-rules'] as const,
    executions: (boardId: string) => ['boards', boardId, 'automation-executions'] as const,
    templates: (boardId: string) => queryKeys.boards.taskTemplates(boardId),
    recurring: (boardId: string) => ['boards', boardId, 'recurring-tasks'] as const,
  },
} as const;
