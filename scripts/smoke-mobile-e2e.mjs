#!/usr/bin/env node
/**
 * M-020 mobile E2E smoke — exercises the exact REST contract the mobile app relies on
 * against a running DevFlow backend (default http://localhost:8080) + Mailpit (8025).
 *
 * Usage:  node scripts/smoke-mobile-e2e.mjs [--api http://localhost:8080] [--mailpit http://localhost:8025]
 *
 * A throwaway account is generated per run; its password is random and never printed.
 * No tokens, passwords or emails are written to stdout (only status codes and step ids).
 */
import { randomBytes, randomUUID } from 'node:crypto';

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) {
  args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
}
const API = (args.get('api') ?? process.env.SMOKE_API_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const MAILPIT = (args.get('mailpit') ?? process.env.SMOKE_MAILPIT_URL ?? 'http://localhost:8025').replace(/\/$/, '');

const results = [];
let failed = 0;

function record(id, name, ok, detail = '') {
  results.push({ id, name, ok, detail });
  if (!ok) failed += 1;
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${id.padEnd(7)} ${name}${detail ? `  (${detail})` : ''}\n`);
}

async function call(method, path, { token, body, headers = {} } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      Accept: 'application/json, application/problem+json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'X-DevFlow-Platform': 'android',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, headers: response.headers, json };
}

function isProblem(res, status) {
  const type = res.headers.get('content-type') ?? '';
  return res.status === status && type.includes('application/problem+json') && res.json?.status === status;
}

async function waitForVerificationToken(email) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const list = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    if (list.ok) {
      const data = await list.json();
      const message = data.messages?.[0];
      if (message) {
        const full = await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json();
        const haystack = `${full.Text ?? ''}\n${full.HTML ?? ''}`;
        const match = /verify-email\?token=([A-Za-z0-9._~-]+)/.exec(haystack);
        if (match) return decodeURIComponent(match[1]);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return null;
}

function strongPassword() {
  return `Df${randomBytes(9).toString('base64url')}9a`;
}

async function main() {
  process.stdout.write(`DevFlow mobile smoke → API ${API} · Mailpit ${MAILPIT}\n\n`);

  // ── G1 health ──────────────────────────────────────────────────────────
  const health = await call('GET', '/api/v1/auth/health').catch(() => ({ status: 0 }));
  record('S-01', 'GET /auth/health', health.status === 200, `HTTP ${health.status}`);
  if (health.status !== 200) {
    throw new Error('Backend not reachable — start it with `docker compose up -d` in the DevFlow repo.');
  }

  // ── G2 register → verify (sets password) → login ─────────────────────
  const email = `devflow.mobile.smoke.${Date.now()}.${randomBytes(3).toString('hex')}@gmail.com`;
  const registerPassword = strongPassword();
  const finalPassword = strongPassword();
  const register = await call('POST', '/api/v1/auth/register', {
    body: { email, password: registerPassword, fullName: 'Mobile Smoke' },
  });
  record('S-02', 'POST /auth/register', [200, 201, 202].includes(register.status), `HTTP ${register.status}`);

  const verifyToken = await waitForVerificationToken(email);
  record('S-03', 'Verification mail delivered (Mailpit)', Boolean(verifyToken));
  const verify = await call('POST', '/api/v1/auth/verify-email', {
    body: { token: verifyToken ?? 'missing', newPassword: finalPassword },
  });
  record('S-04', 'POST /auth/verify-email', verify.status === 200, `HTTP ${verify.status}`);

  const wrong = await call('POST', '/api/v1/auth/login', { body: { email, password: 'Wrong-pass-123' } });
  record('S-05', 'Wrong password → 401 ProblemDetail', isProblem(wrong, 401), `HTTP ${wrong.status}`);

  const login = await call('POST', '/api/v1/auth/login', { body: { email, password: finalPassword } });
  const loginOk = login.status === 200 && Boolean(login.json?.accessToken && login.json?.refreshToken);
  record('S-06', 'POST /auth/login → access + refresh tokens', loginOk, `HTTP ${login.status}`);
  if (!loginOk) throw new Error('Login failed; aborting authenticated steps.');
  let access = login.json.accessToken;
  let refresh = login.json.refreshToken;

  const me = await call('GET', '/api/v1/auth/me', { token: access });
  record('S-07', 'GET /auth/me', me.status === 200 && me.json?.email === email, `HTTP ${me.status}`);

  const garbage = await call('GET', '/api/v1/auth/me', { token: 'not-a-jwt' });
  record('S-08', 'Garbage token → 401 ProblemDetail (SCR-35 unauthorized)', isProblem(garbage, 401), `HTTP ${garbage.status}`);

  const refreshed = await call('POST', '/api/v1/auth/refresh', { body: { refreshToken: refresh } });
  const refreshOk = refreshed.status === 200 && Boolean(refreshed.json?.accessToken);
  record('S-09', 'POST /auth/refresh rotates tokens', refreshOk, `HTTP ${refreshed.status}`);
  if (refreshOk) {
    access = refreshed.json.accessToken;
    refresh = refreshed.json.refreshToken;
  }

  // ── Workspace / board / column / task (offline cache allowlist sources) ─
  const workspaces = await call('GET', '/api/v1/auth/workspaces', { token: access });
  let workspaceId = Array.isArray(workspaces.json) ? workspaces.json[0]?.id : undefined;
  if (!workspaceId) {
    const created = await call('POST', '/api/v1/auth/workspaces', { token: access, body: { name: 'Mobile Smoke WS' } });
    workspaceId = created.json?.id;
  }
  record('S-10', 'Workspace available', Boolean(workspaceId), `HTTP ${workspaces.status}`);

  const board = await call('POST', '/api/v1/boards', {
    token: access,
    body: { workspaceId, name: `Mobile smoke ${new Date().toISOString().slice(0, 16)}` },
  });
  const boardId = board.json?.id;
  record('S-11', 'POST /boards', [200, 201].includes(board.status) && Boolean(boardId), `HTTP ${board.status}`);

  const column = await call('POST', `/api/v1/boards/${boardId}/columns`, {
    token: access,
    body: { name: 'To Do', statusCategory: 'TODO' },
  });
  const columnId = column.json?.id;
  record('S-12', 'POST /boards/{id}/columns', [200, 201].includes(column.status) && Boolean(columnId), `HTTP ${column.status}`);

  const boards = await call('GET', `/api/v1/workspaces/${workspaceId}/boards`, { token: access });
  record('S-13', 'GET /workspaces/{id}/boards (persisted list)', boards.status === 200, `HTTP ${boards.status}`);

  const task = await call('POST', `/api/v1/columns/${columnId}/tasks`, {
    token: access,
    body: { title: 'Smoke task', priority: 'MEDIUM' },
  });
  const taskId = task.json?.id;
  record('S-14', 'POST /columns/{id}/tasks', [200, 201].includes(task.status) && Boolean(taskId), `HTTP ${task.status}`);

  // ── ETag / If-Match (MOD-44 conflict contract) ──────────────────────────
  const detail = await call('GET', `/api/v1/tasks/${taskId}`, { token: access });
  const etag = detail.headers.get('etag');
  record('S-15', 'GET /tasks/{id} returns ETag', detail.status === 200 && Boolean(etag), `HTTP ${detail.status}`);

  const update = await call('PUT', `/api/v1/tasks/${taskId}`, {
    token: access,
    headers: { 'If-Match': etag ?? '' },
    body: { title: 'Smoke task (edited)', priority: 'HIGH' },
  });
  const newEtag = update.headers.get('etag');
  record('S-16', 'PUT /tasks/{id} with fresh If-Match → 200 + new ETag', update.status === 200 && newEtag !== etag, `HTTP ${update.status}`);

  const stale = await call('PUT', `/api/v1/tasks/${taskId}`, {
    token: access,
    headers: { 'If-Match': etag ?? '' },
    body: { title: 'Offline replay with stale ETag', priority: 'LOW' },
  });
  record('S-17', 'PUT with stale If-Match → 412 ProblemDetail (outbox CONFLICT_412)', isProblem(stale, 412), `HTTP ${stale.status}`);

  const missing = await call('PUT', `/api/v1/tasks/${taskId}`, {
    token: access,
    body: { title: 'No precondition', priority: 'LOW' },
  });
  record('S-18', 'PUT without If-Match → 428 ProblemDetail', isProblem(missing, 428), `HTTP ${missing.status}`);

  const keepLocal = await call('PUT', `/api/v1/tasks/${taskId}`, {
    token: access,
    headers: { 'If-Match': newEtag ?? '' },
    body: { title: 'Offline replay with stale ETag', priority: 'LOW' },
  });
  record('S-19', 'Keep Local re-send with server ETag → 200', keepLocal.status === 200, `HTTP ${keepLocal.status}`);

  // ── Outbox-queueable POSTs ──────────────────────────────────────────────
  const comment = await call('POST', `/api/v1/tasks/${taskId}/comments`, {
    token: access,
    body: { content: 'Queued offline comment' },
  });
  record('S-20', 'POST /tasks/{id}/comments', [200, 201].includes(comment.status), `HTTP ${comment.status}`);

  const comments = await call('GET', `/api/v1/tasks/${taskId}/comments`, { token: access });
  const commentList = comments.json?.content ?? comments.json?.items ?? comments.json ?? [];
  const found = Array.isArray(commentList) && commentList.some((entry) => entry?.content === 'Queued offline comment');
  record('S-21', 'Uncertain-POST verification can find the comment', comments.status === 200 && found, `HTTP ${comments.status}`);

  const checklist = await call('POST', `/api/v1/tasks/${taskId}/checklist-items`, {
    token: access,
    body: { title: 'Queued checklist item' },
  });
  record('S-22', 'POST /tasks/{id}/checklist-items', [200, 201].includes(checklist.status), `HTTP ${checklist.status}`);

  const myTasks = await call('GET', '/api/v1/tasks/me', { token: access });
  record('S-23', 'GET /tasks/me (persisted my-tasks)', myTasks.status === 200, `HTTP ${myTasks.status}`);

  const notifications = await call('GET', '/api/v1/notifications', { token: access });
  record('S-24', 'GET /notifications', notifications.status === 200, `HTTP ${notifications.status}`);
  const readAll = await call('POST', '/api/v1/notifications/read-all', { token: access });
  record('S-25', 'POST /notifications/read-all (idempotent replay)', [200, 204].includes(readAll.status), `HTTP ${readAll.status}`);

  // ── IDOR-safe 404 (SCR-35 notFoundSafe) ─────────────────────────────────
  const ghost = await call('GET', `/api/v1/tasks/${randomUUID()}`, { token: access });
  const leaks = JSON.stringify(ghost.json ?? {}).match(/forbidden|belongs to|not a member/i);
  record('S-26', 'Unknown task → 404 ProblemDetail without existence leak', isProblem(ghost, 404) && !leaks, `HTTP ${ghost.status}`);

  // ── Cleanup + sign-out ──────────────────────────────────────────────────
  const removed = await call('DELETE', `/api/v1/boards/${boardId}`, { token: access });
  record('S-27', 'DELETE /boards/{id} (cleanup)', [200, 202, 204].includes(removed.status), `HTTP ${removed.status}`);

  const logout = await call('POST', '/api/v1/auth/logout', { body: { refreshToken: refresh } });
  record('S-28', 'POST /auth/logout', [200, 204].includes(logout.status), `HTTP ${logout.status}`);
  const afterLogout = await call('POST', '/api/v1/auth/refresh', { body: { refreshToken: refresh } });
  record('S-29', 'Refresh after logout → 401 (client wipes cache/outbox)', afterLogout.status === 401, `HTTP ${afterLogout.status}`);
}

main()
  .catch((error) => {
    failed += 1;
    process.stdout.write(`\nABORT  ${error instanceof Error ? error.message : String(error)}\n`);
  })
  .finally(() => {
    const passed = results.filter((entry) => entry.ok).length;
    process.stdout.write(`\n${passed}/${results.length} checks passed${failed ? ` · ${failed} failing` : ''}\n`);
    process.exitCode = failed ? 1 : 0;
  });
