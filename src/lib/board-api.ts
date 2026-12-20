import { apiClient } from '@/lib/api-client';
import {
  downloadAndShareExport,
  EXPORT_TIMEOUT_MS,
  type ExportFileFormat,
  type SaveAndShareExportResult,
} from '@/lib/csv-export';
import {
  BOARD_LIMITS,
  DEFAULT_BOARD_COLUMNS,
  type ArchivedTaskPageResponse,
  type BoardActivityPageResponse,
  type BoardBulkActionRequest,
  type BoardBulkActionResponse,
  type BoardCustomFieldResponse,
  type BoardFilterPresetListResponse,
  type BoardFilterPresetResponse,
  type BoardLabelResponse,
  type BoardPageResponse,
  type BoardPresenceResponse,
  type BoardProgressResponse,
  type BoardResponse,
  type BoardScheduleResponse,
  type ColumnResponse,
  type CreateBoardCustomFieldRequest,
  type CreateBoardFilterPresetRequest,
  type CreateBoardLabelRequest,
  type CreateBoardRequest,
  type CreateColumnRequest,
  type CreateTaskTemplateRequest,
  type ReorderColumnRequest,
  type TaskPageResponse,
  type TaskTemplateResponse,
  type UpdateBoardCustomFieldRequest,
  type UpdateBoardLabelRequest,
  type UpdateBoardRequest,
  type UpdateColumnRequest,
  type UpdateTaskTemplateRequest,
} from '@/types/board';

const MAX_PAGE = 10_000;
const HEX_COLOR_RE = /^#[0-9A-F]{6}$/;

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function buildQuery(
  entries: readonly (readonly [string, string | number | boolean | null | undefined])[],
): string {
  const parts: string[] = [];
  for (const [key, value] of entries) {
    if (value === undefined || value === null) {
      continue;
    }
    const serialized = String(value);
    if (serialized.length === 0) {
      continue;
    }
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(serialized)}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

function normalizeLabelHex(color: string): string {
  const normalized = color.trim().toUpperCase();
  if (!HEX_COLOR_RE.test(normalized)) {
    throw new Error('Label color must be a 6-digit uppercase hex string (#RRGGBB).');
  }
  return normalized;
}

export interface ListWorkspaceBoardsParams {
  page?: number;
  size?: number;
  includeArchived?: boolean;
}

export function listWorkspaceBoards(
  workspaceId: string,
  params: ListWorkspaceBoardsParams = {},
  signal?: AbortSignal,
): Promise<BoardPageResponse> {
  const qs = buildQuery([
    ['page', clampInt(params.page ?? 0, 0, MAX_PAGE)],
    ['size', clampInt(params.size ?? 20, 1, 100)],
    ['includeArchived', params.includeArchived ?? false],
  ]);
  return apiClient.get<BoardPageResponse>(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/boards${qs}`,
    signal,
  );
}

export function getBoard(boardId: string, signal?: AbortSignal): Promise<BoardResponse> {
  return apiClient.get<BoardResponse>(`/api/v1/boards/${encodeURIComponent(boardId)}`, signal);
}

export function createBoard(
  request: CreateBoardRequest,
  signal?: AbortSignal,
): Promise<BoardResponse> {
  const payload: CreateBoardRequest = {
    workspaceId: request.workspaceId,
    name: request.name.trim(),
    ...(request.description !== undefined ? { description: request.description } : {}),
  };
  return apiClient.post<BoardResponse>('/api/v1/boards', payload, signal);
}

/**
 * Backend `POST /api/v1/boards` returns `columns: []` (does not auto-seed).
 * This helper optionally seeds the 4 standard DevFlow Dawn columns sequentially
 * to preserve deterministic column positions.
 */
export async function createBoardWithOptionalDefaults(
  request: CreateBoardRequest,
  seedDefaultColumns: boolean,
  signal?: AbortSignal,
): Promise<BoardResponse> {
  const board = await createBoard(request, signal);
  if (!seedDefaultColumns) {
    return board;
  }

  const columns: ColumnResponse[] = [];
  for (const template of DEFAULT_BOARD_COLUMNS) {
    const created = await createColumn(
      board.id,
      { name: template.name, statusCategory: template.statusCategory },
      signal,
    );
    columns.push(created);
  }

  return { ...board, columns };
}

export function updateBoard(
  boardId: string,
  request: UpdateBoardRequest,
  signal?: AbortSignal,
): Promise<BoardResponse> {
  return apiClient.patch<BoardResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}`,
    request,
    signal,
  );
}

export function deleteBoard(boardId: string, signal?: AbortSignal): Promise<void> {
  return apiClient.delete<void>(`/api/v1/boards/${encodeURIComponent(boardId)}`, signal);
}

export function listColumns(boardId: string, signal?: AbortSignal): Promise<ColumnResponse[]> {
  return apiClient.get<ColumnResponse[]>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/columns`,
    signal,
  );
}

export function getColumn(columnId: string, signal?: AbortSignal): Promise<ColumnResponse> {
  return apiClient.get<ColumnResponse>(
    `/api/v1/columns/${encodeURIComponent(columnId)}`,
    signal,
  );
}

export function createColumn(
  boardId: string,
  request: CreateColumnRequest,
  signal?: AbortSignal,
): Promise<ColumnResponse> {
  const payload: CreateColumnRequest = {
    name: request.name.trim(),
    statusCategory: request.statusCategory,
    ...(request.wipLimit !== undefined ? { wipLimit: request.wipLimit } : {}),
  };
  return apiClient.post<ColumnResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/columns`,
    payload,
    signal,
  );
}

/**
 * Seeds the 4 default columns (`Cần làm`, `Đang làm`, `Chờ duyệt`, `Hoàn thành`)
 * for an empty board (`SCR-16` variant `73-4944`).
 */
export async function seedDefaultBoardColumns(
  boardId: string,
  signal?: AbortSignal,
): Promise<ColumnResponse[]> {
  const created: ColumnResponse[] = [];
  for (const template of DEFAULT_BOARD_COLUMNS) {
    const column = await createColumn(
      boardId,
      { name: template.name, statusCategory: template.statusCategory },
      signal,
    );
    created.push(column);
  }
  return created;
}

export function updateColumn(
  columnId: string,
  request: UpdateColumnRequest,
  signal?: AbortSignal,
): Promise<ColumnResponse> {
  return apiClient.patch<ColumnResponse>(
    `/api/v1/columns/${encodeURIComponent(columnId)}`,
    request,
    signal,
  );
}

export function reorderColumn(
  columnId: string,
  request: ReorderColumnRequest,
  signal?: AbortSignal,
): Promise<ColumnResponse[]> {
  return apiClient.patch<ColumnResponse[]>(
    `/api/v1/columns/${encodeURIComponent(columnId)}/reorder`,
    { position: Math.max(0, Math.trunc(request.position)) },
    signal,
  );
}

export function deleteColumn(columnId: string, signal?: AbortSignal): Promise<void> {
  return apiClient.delete<void>(`/api/v1/columns/${encodeURIComponent(columnId)}`, signal);
}

export interface ListColumnTasksParams {
  page?: number;
  size?: number;
}

export function listColumnTasks(
  columnId: string,
  params: ListColumnTasksParams = {},
  signal?: AbortSignal,
): Promise<TaskPageResponse> {
  const qs = buildQuery([
    ['page', clampInt(params.page ?? 0, 0, MAX_PAGE)],
    ['size', clampInt(params.size ?? 20, 1, 100)],
  ]);
  return apiClient.get<TaskPageResponse>(
    `/api/v1/columns/${encodeURIComponent(columnId)}/tasks${qs}`,
    signal,
  );
}

export function listArchivedTasks(
  boardId: string,
  params: ListColumnTasksParams = {},
  signal?: AbortSignal,
): Promise<ArchivedTaskPageResponse> {
  const size = clampInt(params.size ?? 20, 1, 100);
  const maxPage = Math.max(0, Math.floor(10_000 / size));
  const qs = buildQuery([
    ['page', clampInt(params.page ?? 0, 0, maxPage)],
    ['size', size],
  ]);
  return apiClient.get<ArchivedTaskPageResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/tasks/archived${qs}`,
    signal,
  );
}

export function listTaskTemplates(
  boardId: string,
  signal?: AbortSignal,
): Promise<TaskTemplateResponse[]> {
  return apiClient.get<TaskTemplateResponse[]>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/task-templates`,
    signal,
  );
}

export function createTaskTemplate(
  boardId: string,
  request: CreateTaskTemplateRequest,
  signal?: AbortSignal,
): Promise<TaskTemplateResponse> {
  return apiClient.post<TaskTemplateResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/task-templates`,
    request,
    signal,
  );
}

export function updateTaskTemplate(
  boardId: string,
  templateId: string,
  request: UpdateTaskTemplateRequest,
  signal?: AbortSignal,
): Promise<TaskTemplateResponse> {
  return apiClient.patch<TaskTemplateResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/task-templates/${encodeURIComponent(templateId)}`,
    request,
    signal,
  );
}

export function deleteTaskTemplate(
  boardId: string,
  templateId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/task-templates/${encodeURIComponent(templateId)}`,
    signal,
  );
}

export function listFilterPresets(
  boardId: string,
  signal?: AbortSignal,
): Promise<BoardFilterPresetListResponse> {
  return apiClient.get<BoardFilterPresetListResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/filter-presets`,
    signal,
  );
}

/** Strict payload matching `StrictCreateFilterPresetRequestDeserializer` (no unknown keys). */
export function createFilterPreset(
  boardId: string,
  request: CreateBoardFilterPresetRequest,
  signal?: AbortSignal,
): Promise<BoardFilterPresetResponse> {
  const criteria: CreateBoardFilterPresetRequest['criteria'] = {};
  if (request.criteria.text !== undefined) {
    criteria.text = request.criteria.text;
  }
  if (request.criteria.assigneeId !== undefined) {
    criteria.assigneeId = request.criteria.assigneeId;
  }
  if (request.criteria.priority !== undefined) {
    criteria.priority = request.criteria.priority;
  }
  if (request.criteria.labelIds !== undefined) {
    criteria.labelIds = request.criteria.labelIds.slice(0, BOARD_LIMITS.MAX_FILTER_LABEL_IDS);
  }
  if (request.criteria.due !== undefined) {
    criteria.due = request.criteria.due;
  }
  if (request.criteria.issueType !== undefined) {
    criteria.issueType = request.criteria.issueType;
  }
  if (request.criteria.blockedOnly !== undefined) {
    criteria.blockedOnly = request.criteria.blockedOnly;
  }

  return apiClient.post<BoardFilterPresetResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/filter-presets`,
    {
      name: request.name.trim(),
      scope: request.scope,
      criteria,
    },
    signal,
  );
}

export function deleteFilterPreset(
  boardId: string,
  presetId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/filter-presets/${encodeURIComponent(presetId)}`,
    signal,
  );
}

export function getBoardPresence(
  boardId: string,
  signal?: AbortSignal,
): Promise<BoardPresenceResponse> {
  return apiClient.get<BoardPresenceResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/presence`,
    { signal, headers: { 'Cache-Control': 'no-store' } },
  );
}

/** Strict payload matching `StrictBoardBulkActionRequestDeserializer` (1..50 taskIds, no unknown fields). */
export function executeBulkAction(
  boardId: string,
  request: BoardBulkActionRequest,
  signal?: AbortSignal,
): Promise<BoardBulkActionResponse> {
  const dedupedIds = [...new Set(request.taskIds)].slice(0, BOARD_LIMITS.MAX_BULK_TASKS);
  const payload: BoardBulkActionRequest = {
    action: request.action,
    taskIds: dedupedIds,
  };

  if (request.action === 'MOVE' && request.destinationColumnId !== undefined) {
    payload.destinationColumnId = request.destinationColumnId;
  }
  if (request.action === 'ASSIGN' && request.assigneeId !== undefined) {
    payload.assigneeId = request.assigneeId;
  }
  if (request.action === 'PRIORITY' && request.priority !== undefined) {
    payload.priority = request.priority;
  }
  if (request.action === 'ARCHIVE' && request.archived !== undefined) {
    payload.archived = request.archived;
  }

  return apiClient.post<BoardBulkActionResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/bulk-actions`,
    payload,
    signal,
  );
}

export interface GetBoardScheduleParams {
  from?: string;
  to?: string;
}

export function getBoardSchedule(
  boardId: string,
  params: GetBoardScheduleParams = {},
  signal?: AbortSignal,
): Promise<BoardScheduleResponse> {
  const qs = buildQuery([
    ['from', params.from],
    ['to', params.to],
  ]);
  return apiClient.get<BoardScheduleResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/schedule${qs}`,
    signal,
  );
}

export function getBoardProgress(
  boardId: string,
  days = 14,
  signal?: AbortSignal,
): Promise<BoardProgressResponse> {
  const safeDays = clampInt(days, BOARD_LIMITS.MIN_PROGRESS_DAYS, BOARD_LIMITS.MAX_PROGRESS_DAYS);
  return apiClient.get<BoardProgressResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/progress?days=${safeDays}`,
    signal,
  );
}

export function getBoardActivity(
  boardId: string,
  params: ListColumnTasksParams = {},
  signal?: AbortSignal,
): Promise<BoardActivityPageResponse> {
  const qs = buildQuery([
    ['page', clampInt(params.page ?? 0, 0, MAX_PAGE)],
    ['size', clampInt(params.size ?? 20, 1, 50)],
  ]);
  return apiClient.get<BoardActivityPageResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/activity${qs}`,
    signal,
  );
}

export function listBoardLabels(
  boardId: string,
  signal?: AbortSignal,
): Promise<BoardLabelResponse[]> {
  return apiClient.get<BoardLabelResponse[]>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/labels`,
    signal,
  );
}

export function createBoardLabel(
  boardId: string,
  request: CreateBoardLabelRequest,
  signal?: AbortSignal,
): Promise<BoardLabelResponse> {
  return apiClient.post<BoardLabelResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/labels`,
    {
      name: request.name.trim(),
      color: normalizeLabelHex(request.color),
    },
    signal,
  );
}

export function updateBoardLabel(
  boardId: string,
  labelId: string,
  request: UpdateBoardLabelRequest,
  signal?: AbortSignal,
): Promise<BoardLabelResponse> {
  const payload: UpdateBoardLabelRequest = {};
  if (request.name !== undefined) {
    payload.name = request.name.trim();
  }
  if (request.color !== undefined) {
    payload.color = normalizeLabelHex(request.color);
  }
  return apiClient.patch<BoardLabelResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/labels/${encodeURIComponent(labelId)}`,
    payload,
    signal,
  );
}

export function deleteBoardLabel(
  boardId: string,
  labelId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/labels/${encodeURIComponent(labelId)}`,
    signal,
  );
}

export function listBoardCustomFields(
  boardId: string,
  signal?: AbortSignal,
): Promise<BoardCustomFieldResponse[]> {
  return apiClient.get<BoardCustomFieldResponse[]>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/custom-fields`,
    signal,
  );
}

/** Strict payload matching `StrictCreateBoardCustomFieldRequestDeserializer`. */
export function createBoardCustomField(
  boardId: string,
  request: CreateBoardCustomFieldRequest,
  signal?: AbortSignal,
): Promise<BoardCustomFieldResponse> {
  const payload: CreateBoardCustomFieldRequest = {
    name: request.name.trim(),
    fieldType: request.fieldType,
  };
  if (request.fieldType === 'SELECT' && request.options !== undefined) {
    payload.options = request.options;
  }
  if (request.required !== undefined) {
    payload.required = Boolean(request.required);
  }
  return apiClient.post<BoardCustomFieldResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/custom-fields`,
    payload,
    signal,
  );
}

/** Strict payload matching `StrictPatchBoardCustomFieldRequestDeserializer`. */
export function updateBoardCustomField(
  boardId: string,
  fieldId: string,
  request: UpdateBoardCustomFieldRequest,
  signal?: AbortSignal,
): Promise<BoardCustomFieldResponse> {
  const payload: UpdateBoardCustomFieldRequest = {};
  if (request.name !== undefined) {
    payload.name = request.name.trim();
  }
  if (request.fieldType !== undefined) {
    payload.fieldType = request.fieldType;
  }
  if (request.options !== undefined) {
    payload.options = request.options;
  }
  if (request.required !== undefined) {
    payload.required = Boolean(request.required);
  }
  if (request.position !== undefined) {
    payload.position = Math.trunc(request.position);
  }
  return apiClient.patch<BoardCustomFieldResponse>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/custom-fields/${encodeURIComponent(fieldId)}`,
    payload,
    signal,
  );
}

export function deleteBoardCustomField(
  boardId: string,
  fieldId: string,
  signal?: AbortSignal,
): Promise<void> {
  return apiClient.delete<void>(
    `/api/v1/boards/${encodeURIComponent(boardId)}/custom-fields/${encodeURIComponent(fieldId)}`,
    signal,
  );
}

export interface ExportBoardOptions {
  boardId: string;
  format: ExportFileFormat;
  days?: number;
  includeArchived?: boolean;
  dialogTitle?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export function exportBoard(
  options: ExportBoardOptions,
): Promise<SaveAndShareExportResult> {
  const {
    boardId,
    format,
    days = 14,
    includeArchived = false,
    dialogTitle,
    signal,
    timeoutMs = EXPORT_TIMEOUT_MS,
  } = options;
  const safeDays = clampInt(days, BOARD_LIMITS.MIN_PROGRESS_DAYS, BOARD_LIMITS.MAX_PROGRESS_DAYS);
  const qs = buildQuery([
    ['days', safeDays],
    ['includeArchived', includeArchived],
  ]);
  return downloadAndShareExport({
    path: `/api/v1/boards/${encodeURIComponent(boardId)}/export/${format}${qs}`,
    format,
    fallbackFilename: `board-${boardId.slice(0, 8)}.${format}`,
    dialogTitle,
    signal,
    timeoutMs,
  });
}

export const boardApi = {
  listWorkspaceBoards,
  getBoard,
  createBoard,
  createBoardWithOptionalDefaults,
  updateBoard,
  deleteBoard,
  listColumns,
  getColumn,
  createColumn,
  seedDefaultBoardColumns,
  updateColumn,
  reorderColumn,
  deleteColumn,
  listColumnTasks,
  listArchivedTasks,
  listTaskTemplates,
  createTaskTemplate,
  updateTaskTemplate,
  deleteTaskTemplate,
  listFilterPresets,
  createFilterPreset,
  deleteFilterPreset,
  getBoardPresence,
  executeBulkAction,
  getBoardSchedule,
  getBoardProgress,
  getBoardActivity,
  listBoardLabels,
  createBoardLabel,
  updateBoardLabel,
  deleteBoardLabel,
  listBoardCustomFields,
  createBoardCustomField,
  updateBoardCustomField,
  deleteBoardCustomField,
  exportBoard,
};
