import { apiClient, apiRequest } from '@/lib/api-client';
import {
  AGILE_LIMITS,
  type AssignSprintTasksRequest,
  type BacklogResponse,
  type BurndownReportResponse,
  type CfdReportResponse,
  type CompleteSprintRequest,
  type CompleteSprintResponse,
  type CreateSprintRequest,
  type DurationReportResponse,
  type PatchSprintRequest,
  type ReorderBacklogTaskRequest,
  type ReorderBacklogTaskResponse,
  type SprintResponse,
  type StartSprintRequest,
  type WorkloadReportResponse,
} from '@/types/agile';

function buildQuery(
  entries: readonly (readonly [string, string | number | boolean | null | undefined])[],
): string {
  const parts: string[] = [];
  for (const [key, value] of entries) {
    if (value === undefined || value === null) {
      continue;
    }
    const serialized = String(value).trim();
    if (serialized.length === 0) {
      continue;
    }
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(serialized)}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

export function getBacklog(
  boardId: string,
  signal?: AbortSignal,
): Promise<BacklogResponse> {
  return apiClient.get<BacklogResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/backlog`,
    signal,
  );
}

export function reorderBacklogTask(
  boardId: string,
  request: ReorderBacklogTaskRequest,
  signal?: AbortSignal,
): Promise<ReorderBacklogTaskResponse> {
  const payload: ReorderBacklogTaskRequest = {
    taskId: request.taskId,
    previousTaskId: request.previousTaskId ?? null,
    nextTaskId: request.nextTaskId ?? null,
  };
  return apiClient.patch<ReorderBacklogTaskResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/backlog/rank`,
    payload,
    signal,
  );
}

export function listSprints(
  boardId: string,
  signal?: AbortSignal,
): Promise<SprintResponse[]> {
  return apiClient.get<SprintResponse[]>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/sprints`,
    signal,
  );
}

export function createSprint(
  boardId: string,
  request: CreateSprintRequest,
  signal?: AbortSignal,
): Promise<SprintResponse> {
  const payload: CreateSprintRequest = {
    name: request.name.trim(),
    ...(request.goal !== undefined ? { goal: request.goal?.trim() || null } : {}),
    ...(request.startDate !== undefined ? { startDate: request.startDate || null } : {}),
    ...(request.endDate !== undefined ? { endDate: request.endDate || null } : {}),
  };
  return apiClient.post<SprintResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/sprints`,
    payload,
    signal,
  );
}

/**
 * Strictly includes only known `PatchSprintRequest` fields because backend
 * `SprintService.updateSprint` rejects unknown JSON fields (`UNKNOWN_FIELDS`).
 */
export function updateSprint(
  sprintId: string,
  request: PatchSprintRequest,
  signal?: AbortSignal,
): Promise<SprintResponse> {
  const payload: PatchSprintRequest = {};
  if (request.name !== undefined) {
    payload.name = request.name.trim();
  }
  if (request.goal !== undefined) {
    payload.goal = request.goal === null ? null : request.goal.trim() || null;
  }
  if (request.startDate !== undefined) {
    payload.startDate = request.startDate || null;
  }
  if (request.endDate !== undefined) {
    payload.endDate = request.endDate || null;
  }
  return apiClient.patch<SprintResponse>(
    `/api/v1/sprints/${encodeURIComponent(sprintId)}`,
    payload,
    signal,
  );
}

export function assignSprintTasks(
  sprintId: string,
  taskIds: readonly string[],
  signal?: AbortSignal,
): Promise<SprintResponse> {
  const payload: AssignSprintTasksRequest = {
    taskIds: [...taskIds].slice(0, AGILE_LIMITS.MAX_SPRINT_ASSIGN_BATCH),
  };
  return apiClient.post<SprintResponse>(
    `/api/v1/sprints/${encodeURIComponent(sprintId)}/tasks`,
    payload,
    signal,
  );
}

export function removeSprintTasks(
  sprintId: string,
  taskIds: readonly string[],
  signal?: AbortSignal,
): Promise<SprintResponse> {
  const payload: AssignSprintTasksRequest = {
    taskIds: [...taskIds].slice(0, AGILE_LIMITS.MAX_SPRINT_ASSIGN_BATCH),
  };
  return apiRequest<SprintResponse>(
    `/api/v1/sprints/${encodeURIComponent(sprintId)}/tasks`,
    {
      method: 'DELETE',
      body: payload,
      signal,
    },
  );
}

export function removeSprintTask(
  sprintId: string,
  taskId: string,
  signal?: AbortSignal,
): Promise<SprintResponse> {
  return apiClient.delete<SprintResponse>(
    `/api/v1/sprints/${encodeURIComponent(sprintId)}/tasks/${encodeURIComponent(taskId)}`,
    signal,
  );
}

export function startSprint(
  sprintId: string,
  request?: StartSprintRequest,
  signal?: AbortSignal,
): Promise<SprintResponse> {
  const payload: StartSprintRequest | undefined = request
    ? {
        ...(request.startDate !== undefined ? { startDate: request.startDate || null } : {}),
        ...(request.endDate !== undefined ? { endDate: request.endDate || null } : {}),
        ...(request.goal !== undefined ? { goal: request.goal?.trim() || null } : {}),
      }
    : undefined;
  return apiClient.post<SprintResponse>(
    `/api/v1/sprints/${encodeURIComponent(sprintId)}/start`,
    payload,
    signal,
  );
}

export function completeSprint(
  sprintId: string,
  request: CompleteSprintRequest,
  signal?: AbortSignal,
): Promise<CompleteSprintResponse> {
  const payload: CompleteSprintRequest =
    request.unfinishedAction === 'MOVE_TO_BACKLOG'
      ? { unfinishedAction: 'MOVE_TO_BACKLOG' }
      : {
          unfinishedAction: 'MOVE_TO_NEXT_SPRINT',
          targetSprintId: request.targetSprintId ?? null,
        };
  return apiClient.post<CompleteSprintResponse>(
    `/api/v1/sprints/${encodeURIComponent(sprintId)}/complete`,
    payload,
    signal,
  );
}

export function getBurndownReport(
  boardId: string,
  sprintId?: string | null,
  signal?: AbortSignal,
): Promise<BurndownReportResponse> {
  const qs = buildQuery([['sprintId', sprintId]]);
  return apiClient.get<BurndownReportResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/reports/burndown${qs}`,
    signal,
  );
}

export function getCfdReport(
  boardId: string,
  days: number = AGILE_LIMITS.DEFAULT_CFD_WINDOW_DAYS,
  sprintId?: string | null,
  signal?: AbortSignal,
): Promise<CfdReportResponse> {
  const safeDays = clampInt(
    days,
    AGILE_LIMITS.MIN_REPORT_WINDOW_DAYS,
    AGILE_LIMITS.MAX_REPORT_WINDOW_DAYS,
  );
  const qs = buildQuery([
    ['days', safeDays],
    ['sprintId', sprintId],
  ]);
  return apiClient.get<CfdReportResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/reports/cfd${qs}`,
    signal,
  );
}

export function getCycleTimeReport(
  boardId: string,
  days: number = AGILE_LIMITS.DEFAULT_DURATION_WINDOW_DAYS,
  sprintId?: string | null,
  signal?: AbortSignal,
): Promise<DurationReportResponse> {
  const safeDays = clampInt(
    days,
    AGILE_LIMITS.MIN_REPORT_WINDOW_DAYS,
    AGILE_LIMITS.MAX_REPORT_WINDOW_DAYS,
  );
  const qs = buildQuery([
    ['days', safeDays],
    ['sprintId', sprintId],
  ]);
  return apiClient.get<DurationReportResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/reports/cycle-time${qs}`,
    signal,
  );
}

export function getLeadTimeReport(
  boardId: string,
  days: number = AGILE_LIMITS.DEFAULT_DURATION_WINDOW_DAYS,
  sprintId?: string | null,
  signal?: AbortSignal,
): Promise<DurationReportResponse> {
  const safeDays = clampInt(
    days,
    AGILE_LIMITS.MIN_REPORT_WINDOW_DAYS,
    AGILE_LIMITS.MAX_REPORT_WINDOW_DAYS,
  );
  const qs = buildQuery([
    ['days', safeDays],
    ['sprintId', sprintId],
  ]);
  return apiClient.get<DurationReportResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/reports/lead-time${qs}`,
    signal,
  );
}

export function getWorkloadReport(
  boardId: string,
  options: {
    sprintId?: string | null;
    maxTasks?: number;
    maxPoints?: number;
  } = {},
  signal?: AbortSignal,
): Promise<WorkloadReportResponse> {
  const maxTasks = clampInt(
    options.maxTasks ?? AGILE_LIMITS.DEFAULT_MAX_TASKS_THRESHOLD,
    1,
    AGILE_LIMITS.MAX_THRESHOLD_TASKS,
  );
  const maxPoints = clampInt(
    options.maxPoints ?? AGILE_LIMITS.DEFAULT_MAX_POINTS_THRESHOLD,
    1,
    AGILE_LIMITS.MAX_THRESHOLD_POINTS,
  );
  const qs = buildQuery([
    ['sprintId', options.sprintId],
    ['maxTasks', maxTasks],
    ['maxPoints', maxPoints],
  ]);
  return apiClient.get<WorkloadReportResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/reports/workload${qs}`,
    signal,
  );
}

export const agileApi = {
  getBacklog,
  reorderBacklogTask,
  listSprints,
  createSprint,
  updateSprint,
  assignSprintTasks,
  removeSprintTasks,
  removeSprintTask,
  startSprint,
  completeSprint,
  getBurndownReport,
  getCfdReport,
  getCycleTimeReport,
  getLeadTimeReport,
  getWorkloadReport,
};
