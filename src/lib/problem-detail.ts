import type { ProblemDetail } from '@/types/auth';

const DEFAULT_ERROR_MESSAGE = 'Yêu cầu không thành công.';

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

export function parseProblemDetail(body: unknown, httpStatus: number): ProblemDetail {
  const source =
    typeof body === 'object' && body !== null && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : {};
  const status =
    typeof source.status === 'number' && Number.isInteger(source.status)
      ? source.status
      : httpStatus;

  return {
    type: stringField(source, 'type'),
    title: stringField(source, 'title'),
    status,
    detail: stringField(source, 'detail'),
    instance: stringField(source, 'instance'),
    code: stringField(source, 'code'),
    correlationId: stringField(source, 'correlationId'),
    retryAfterSeconds:
      typeof source.retryAfterSeconds === 'number' ? source.retryAfterSeconds : undefined,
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
    const problem = parseProblemDetail(parsed, response.status);
    const message = problem.detail || problem.title || DEFAULT_ERROR_MESSAGE;
    throw new ApiError(message, response.status, problem);
  }

  return parsed as T;
}
