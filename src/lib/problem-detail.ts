import type { ProblemDetail } from '@/types/auth';

const DEFAULT_ERROR_MESSAGE = 'Yêu cầu không thành công.';

export type HeaderSource = Headers | Record<string, string | null | undefined>;

export class ApiError extends Error {
  readonly status: number;
  readonly problem?: ProblemDetail;

  constructor(message: string, status: number, problem?: ProblemDetail) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
  }

  get code(): string | undefined {
    return this.problem?.code;
  }

  get isPreconditionFailed(): boolean {
    return this.status === 412;
  }

  get isPreconditionRequired(): boolean {
    return this.status === 428;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }

  get retryAfterSeconds(): number | undefined {
    return this.problem?.retryAfterSeconds;
  }

  /** Backend trace id from RFC 7807 `correlationId` (safe to show; never a stack trace). */
  get correlationId(): string | undefined {
    return this.problem?.correlationId;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function createAbortError(message = 'The operation was aborted.'): Error {
  const error = new Error(message);
  error.name = 'AbortError';
  return error;
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof Error) {
    return error.name === 'AbortError';
  }
  if (typeof error === 'object' && error !== null && 'name' in error) {
    return (error as { name?: unknown }).name === 'AbortError';
  }
  return false;
}

function stringField(source: Record<string, unknown>, key: string): string | undefined {
  const value = source[key];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function fieldErrorsFrom(value: unknown): Record<string, string> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const result: Record<string, string> = {};
  for (const [field, message] of Object.entries(value)) {
    if (typeof message === 'string' && message.length > 0) {
      result[field] = message;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function readHeaderValue(
  headers: HeaderSource | null | undefined,
  headerName: string,
): string | null {
  if (!headers) {
    return null;
  }
  if (typeof (headers as Headers).get === 'function') {
    return (headers as Headers).get(headerName);
  }
  const target = headerName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target && typeof value === 'string') {
      return value;
    }
  }
  return null;
}

export function parseRetryAfterHeader(
  headerValue: string | null | undefined,
  nowMs: number = Date.now(),
): number | undefined {
  if (!headerValue) {
    return undefined;
  }
  const trimmed = headerValue.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  if (/^\d+$/.test(trimmed)) {
    const seconds = Number.parseInt(trimmed, 10);
    return Number.isFinite(seconds) ? Math.max(0, seconds) : undefined;
  }

  const parsedDateMs = Date.parse(trimmed);
  if (Number.isFinite(parsedDateMs)) {
    const deltaSeconds = Math.ceil((parsedDateMs - nowMs) / 1000);
    return Math.max(0, deltaSeconds);
  }

  return undefined;
}

export function parseProblemDetail(
  body: unknown,
  httpStatus: number,
  responseHeaders?: HeaderSource | null,
): ProblemDetail {
  const source =
    typeof body === 'object' && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const status =
    typeof source.status === 'number' && Number.isInteger(source.status)
      ? source.status
      : httpStatus;

  const jsonRetryAfter =
    typeof source.retryAfterSeconds === 'number' &&
    Number.isFinite(source.retryAfterSeconds) &&
    source.retryAfterSeconds >= 0
      ? source.retryAfterSeconds
      : undefined;

  const retryAfterSeconds =
    jsonRetryAfter ??
    parseRetryAfterHeader(readHeaderValue(responseHeaders, 'retry-after'));

  return {
    type: stringField(source, 'type'),
    title: stringField(source, 'title'),
    status,
    detail: stringField(source, 'detail'),
    instance: stringField(source, 'instance'),
    code: stringField(source, 'code'),
    correlationId: stringField(source, 'correlationId'),
    retryAfterSeconds,
    errors: fieldErrorsFrom(source.errors),
  };
}

export async function readJsonResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  let parsed: unknown;
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
  }

  if (!response.ok) {
    const problem = parseProblemDetail(parsed, response.status, response.headers);
    const message = problem.detail || problem.title || DEFAULT_ERROR_MESSAGE;
    throw new ApiError(message, response.status, problem);
  }

  return parsed as T;
}
