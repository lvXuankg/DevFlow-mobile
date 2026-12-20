import { apiClient } from '@/lib/api-client';
import {
  DISCOVERY_LIMITS,
  MY_TASKS_BLOCKED_ONLY_SERVER_SUPPORTED,
  TASK_KEY_EXACT_REGEX,
  type HighlightSegment,
  type MyTaskItem,
  type MyTaskPageResponse,
  type MyTaskSortDirection,
  type MyTaskSortKey,
  type MyTasksFilters,
  type MyTasksQueryParams,
  type SearchValidationResult,
  type WorkspaceTaskSearchPageResponse,
} from '@/types/discovery';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const VALID_SORT_KEYS: ReadonlySet<MyTaskSortKey> = new Set([
  'dueDate',
  'priority',
  'status',
]);

const VALID_DIRECTIONS: ReadonlySet<MyTaskSortDirection> = new Set(['asc', 'desc']);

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

/** Counts Unicode code points (matches Java `String.codePointCount`). */
export function countUnicodeCodePoints(input: string): number {
  return Array.from(input).length;
}

/** Returns normalized `T-XXX` / `T-XXXX` key when input matches `^[Tt]-(\d{3,4})$`. */
export function extractExactTaskKey(rawQuery: string): string | null {
  const trimmed = rawQuery.trim();
  const match = TASK_KEY_EXACT_REGEX.exec(trimmed);
  if (!match) {
    return null;
  }
  return `T-${match[1]}`;
}

/**
 * Validates search query per `TaskDiscoveryService.normalizeQuery`:
 * trimmed length must be 3..120 Unicode code points (exact key `T-104` is 5..6 code points).
 */
export function validateSearchQuery(rawQuery: string): SearchValidationResult {
  const trimmed = rawQuery.trim();
  const codePointCount = countUnicodeCodePoints(trimmed);
  const exactKeyNormalized = extractExactTaskKey(trimmed);
  const isExactKey = exactKeyNormalized !== null;

  if (codePointCount === 0) {
    return {
      valid: false,
      trimmed,
      codePointCount,
      isExactKey: false,
      exactKeyNormalized: null,
      reason: 'empty',
    };
  }

  if (codePointCount < DISCOVERY_LIMITS.MIN_QUERY_CODE_POINTS && !isExactKey) {
    return {
      valid: false,
      trimmed,
      codePointCount,
      isExactKey: false,
      exactKeyNormalized: null,
      reason: 'too_short',
    };
  }

  if (codePointCount > DISCOVERY_LIMITS.MAX_QUERY_CODE_POINTS) {
    return {
      valid: false,
      trimmed,
      codePointCount,
      isExactKey: false,
      exactKeyNormalized: null,
      reason: 'too_long',
    };
  }

  return {
    valid: true,
    trimmed,
    codePointCount,
    isExactKey,
    exactKeyNormalized,
    reason: null,
  };
}

export function isValidIsoDateString(value: string): boolean {
  const trimmed = value.trim();
  if (!ISO_DATE_REGEX.test(trimmed)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = trimmed.split('-');
  const year = Number.parseInt(yearStr, 10);
  const month = Number.parseInt(monthStr, 10);
  const day = Number.parseInt(dayStr, 10);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function formatLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysIsoDate(base: Date, days: number): string {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
  return formatLocalIsoDate(next);
}

export function sanitizeDiscoveryPageSize(size?: number): number {
  return clampInt(
    size ?? DISCOVERY_LIMITS.DEFAULT_PAGE_SIZE,
    1,
    DISCOVERY_LIMITS.MAX_PAGE_SIZE,
  );
}

export function sanitizeDiscoveryPage(page: number | undefined, size: number): number {
  const maxPage = Math.floor(DISCOVERY_LIMITS.MAX_OFFSET / Math.max(1, size));
  return clampInt(page ?? 0, 0, maxPage);
}

export function buildMyTasksQueryString(params: MyTasksQueryParams = {}): string {
  const size = sanitizeDiscoveryPageSize(params.size);
  const page = sanitizeDiscoveryPage(params.page, size);
  const sort: MyTaskSortKey =
    params.sort && VALID_SORT_KEYS.has(params.sort) ? params.sort : 'dueDate';
  const direction: MyTaskSortDirection =
    params.direction && VALID_DIRECTIONS.has(params.direction)
      ? params.direction
      : 'asc';

  return buildQuery([
    ['workspaceId', params.workspaceId?.trim() || undefined],
    ['priority', params.priority || undefined],
    ['status', params.status || undefined],
    ['dueFrom', params.dueFrom?.trim() || undefined],
    ['dueTo', params.dueTo?.trim() || undefined],
    ['sort', sort],
    ['direction', direction],
    ['page', page],
    ['size', size],
  ]);
}

export function countActiveMyTaskFilters(filters: MyTasksFilters): number {
  let count = 0;
  if (filters.workspaceId) count += 1;
  if (filters.status) count += 1;
  if (filters.priority) count += 1;
  if (filters.dueFrom || filters.dueTo) count += 1;
  if (filters.blockedOnly) count += 1;
  return count;
}

export function isTaskOverdue(
  dueDate: string | null | undefined,
  status?: MyTaskItem['status'],
  now: Date = new Date(),
): boolean {
  if (!dueDate || status === 'DONE') {
    return false;
  }
  const dueMs = Date.parse(dueDate);
  if (!Number.isFinite(dueMs)) {
    return false;
  }
  const todayStartMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  return dueMs < todayStartMs;
}

export function isTaskDueSoon(
  dueDate: string | null | undefined,
  status?: MyTaskItem['status'],
  days = DISCOVERY_LIMITS.DUE_SOON_DAYS,
  now: Date = new Date(),
): boolean {
  if (!dueDate || status === 'DONE') {
    return false;
  }
  const dueMs = Date.parse(dueDate);
  if (!Number.isFinite(dueMs)) {
    return false;
  }
  const todayStartMs = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();
  const windowEndMs = todayStartMs + (days + 1) * 86_400_000;
  return dueMs >= todayStartMs && dueMs < windowEndMs;
}

/**
 * Splits `text` into literal matched/unmatched segments for safe inline highlighting.
 * Avoids regex construction so special user characters cannot throw or ReDoS.
 */
export function highlightSearchMatches(
  text: string,
  rawQuery: string,
): HighlightSegment[] {
  const needle = rawQuery.trim();
  if (text.length === 0 || needle.length === 0) {
    return [{ text, matched: false }];
  }

  const lowerText = text.toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  if (lowerNeedle.length === 0) {
    return [{ text, matched: false }];
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const matchIdx = lowerText.indexOf(lowerNeedle, cursor);
    if (matchIdx === -1) {
      segments.push({ text: text.slice(cursor), matched: false });
      break;
    }
    if (matchIdx > cursor) {
      segments.push({ text: text.slice(cursor, matchIdx), matched: false });
    }
    const endIdx = matchIdx + lowerNeedle.length;
    segments.push({ text: text.slice(matchIdx, endIdx), matched: true });
    cursor = endIdx;
  }

  return segments.length > 0 ? segments : [{ text, matched: false }];
}

/**
 * Fetches the caller's tasks across authorized workspaces via `GET /api/v1/tasks/me`.
 * Respects `Cache-Control: private, no-store`.
 */
export function getMyTasks(
  params: MyTasksQueryParams = {},
  signal?: AbortSignal,
): Promise<MyTaskPageResponse> {
  const qs = buildMyTasksQueryString(params);
  return apiClient.get<MyTaskPageResponse>(`/api/v1/tasks/me${qs}`, {
    signal,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/**
 * Workspace task search via `GET /api/v1/workspaces/{workspaceId}/tasks/search`.
 * Validates 3..120 Unicode code points (or exact key `T-XXX`), sends `no-store`,
 * and NEVER logs query text.
 */
export function searchWorkspaceTasksDiscovery(
  workspaceId: string,
  rawQuery: string,
  params: { page?: number; size?: number } = {},
  signal?: AbortSignal,
): Promise<WorkspaceTaskSearchPageResponse> {
  const validation = validateSearchQuery(rawQuery);
  if (!validation.valid) {
    return Promise.reject(
      new Error('Search query must contain between 3 and 120 Unicode characters.'),
    );
  }

  const size = sanitizeDiscoveryPageSize(params.size);
  const page = sanitizeDiscoveryPage(params.page, size);
  const qs = buildQuery([
    ['q', validation.trimmed],
    ['page', page],
    ['size', size],
  ]);

  return apiClient.get<WorkspaceTaskSearchPageResponse>(
    `/api/v1/workspaces/${encodeURIComponent(workspaceId)}/tasks/search${qs}`,
    {
      signal,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}

export const discoveryApi = {
  blockedOnlyServerSupported: MY_TASKS_BLOCKED_ONLY_SERVER_SUPPORTED,
  getMyTasks,
  searchWorkspaceTasksDiscovery,
  validateSearchQuery,
  countUnicodeCodePoints,
  extractExactTaskKey,
  buildMyTasksQueryString,
  countActiveMyTaskFilters,
  highlightSearchMatches,
  isTaskOverdue,
  isTaskDueSoon,
  isValidIsoDateString,
};
