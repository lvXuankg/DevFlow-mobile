import type { OutboxMethod, OutboxMutationKind } from '@/stores/offline-outbox-store';

/**
 * Offline queue whitelist (M-019). Anything not matched here is ONLINE-ONLY:
 * auth, PAT / webhook secrets, GDPR deletion, S3 uploads, bulk actions, sprint lifecycle…
 */
interface OutboxRoutePolicy {
  kind: OutboxMutationKind;
  method: OutboxMethod;
  pattern: RegExp;
  /** Builds the FIFO lane key from the regex captures. */
  entityKey: (match: RegExpMatchArray) => string;
  /** `true` when replaying a possibly-applied request cannot create duplicates. */
  idempotent: boolean;
}

const SEGMENT = '([^/?#]+)';

const OUTBOX_ROUTE_POLICIES: readonly OutboxRoutePolicy[] = [
  {
    kind: 'task.update',
    method: 'PUT',
    pattern: new RegExp(`^/api/v1/tasks/${SEGMENT}$`),
    entityKey: (m) => `task:${m[1]}`,
    idempotent: true,
  },
  {
    kind: 'task.estimation',
    method: 'PATCH',
    pattern: new RegExp(`^/api/v1/tasks/${SEGMENT}$`),
    entityKey: (m) => `task:${m[1]}`,
    idempotent: true,
  },
  {
    kind: 'task.schedule',
    method: 'PATCH',
    pattern: new RegExp(`^/api/v1/tasks/${SEGMENT}/schedule$`),
    entityKey: (m) => `task:${m[1]}`,
    idempotent: true,
  },
  {
    kind: 'comment.create',
    method: 'POST',
    pattern: new RegExp(`^/api/v1/tasks/${SEGMENT}/comments$`),
    entityKey: (m) => `task:${m[1]}:comments`,
    idempotent: false,
  },
  {
    kind: 'comment.update',
    method: 'PATCH',
    pattern: new RegExp(`^/api/v1/tasks/${SEGMENT}/comments/${SEGMENT}$`),
    entityKey: (m) => `task:${m[1]}:comments`,
    idempotent: true,
  },
  {
    kind: 'checklist.create',
    method: 'POST',
    pattern: new RegExp(`^/api/v1/tasks/${SEGMENT}/checklist-items$`),
    entityKey: (m) => `task:${m[1]}:checklist`,
    idempotent: false,
  },
  {
    kind: 'checklist.update',
    method: 'PATCH',
    pattern: new RegExp(`^/api/v1/tasks/${SEGMENT}/checklist-items/${SEGMENT}$`),
    entityKey: (m) => `task:${m[1]}:checklist`,
    idempotent: true,
  },
  {
    kind: 'notification.read',
    method: 'PATCH',
    pattern: new RegExp(`^/api/v1/notifications/${SEGMENT}/read$`),
    entityKey: () => 'notifications',
    idempotent: true,
  },
  {
    kind: 'notification.readAll',
    method: 'POST',
    pattern: /^\/api\/v1\/notifications\/read-all$/,
    entityKey: () => 'notifications',
    idempotent: true,
  },
];

export interface ResolvedOutboxRoute {
  kind: OutboxMutationKind;
  entityKey: string;
  idempotent: boolean;
  /** First path parameter (task id or notification id). */
  primaryId: string | null;
  /** Second path parameter (comment / checklist item id). */
  secondaryId: string | null;
}

function stripQuery(path: string): string {
  const index = path.search(/[?#]/);
  return index === -1 ? path : path.slice(0, index);
}

/**
 * Resolves a mutation against the offline whitelist. Returns `null` for online-only mutations.
 * `kind` disambiguates routes sharing a method + path (e.g. estimation PATCH on `/tasks/{id}`).
 */
export function resolveOutboxRoute(
  method: string,
  path: string,
  kind?: OutboxMutationKind,
): ResolvedOutboxRoute | null {
  const normalizedMethod = method.toUpperCase();
  const normalizedPath = stripQuery(path);
  for (const policy of OUTBOX_ROUTE_POLICIES) {
    if (policy.method !== normalizedMethod) {
      continue;
    }
    if (kind !== undefined && policy.kind !== kind) {
      continue;
    }
    const match = normalizedPath.match(policy.pattern);
    if (!match) {
      continue;
    }
    return {
      kind: policy.kind,
      entityKey: policy.entityKey(match),
      idempotent: policy.idempotent,
      primaryId: match[1] ? decodeURIComponent(match[1]) : null,
      secondaryId: match[2] ? decodeURIComponent(match[2]) : null,
    };
  }
  return null;
}

export function isOfflineQueueable(method: string, path: string): boolean {
  return resolveOutboxRoute(method, path) !== null;
}

export function isIdempotentOutboxKind(kind: OutboxMutationKind): boolean {
  return OUTBOX_ROUTE_POLICIES.some((policy) => policy.kind === kind && policy.idempotent);
}
