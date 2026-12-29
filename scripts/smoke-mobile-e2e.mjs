#!/usr/bin/env node
/**
 * Mobile E2E smoke (M-020, extended by M-022) — exercises the exact REST and STOMP contract the
 * mobile app relies on against a running DevFlow backend (default http://localhost:8080) + Mailpit.
 *
 * Usage:  node scripts/smoke-mobile-e2e.mjs [--api http://localhost:8080] [--mailpit http://localhost:8025]
 *           [--push-port 18099]
 *   --push-port  listens on this port as the Expo push service. Start the backend with
 *                NOTIFICATION_PUSH_ENABLED=true and EXPO_PUSH_API_URL=http://localhost:<port>/push.
 *
 * Use a disposable database. S-01..S-29 use one throwaway account; T-01.. add a second one that is
 * invited to the same workspace. Passwords are random and never printed.
 * No tokens, passwords or emails are written to stdout (only status codes and step ids).
 */
import { Buffer } from 'node:buffer';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

import { Client } from '@stomp/stompjs';

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) {
  args.set(process.argv[i].replace(/^--/, ''), process.argv[i + 1]);
}
const API = (args.get('api') ?? process.env.SMOKE_API_URL ?? 'http://localhost:8080').replace(/\/$/, '');
const MAILPIT = (args.get('mailpit') ?? process.env.SMOKE_MAILPIT_URL ?? 'http://localhost:8025').replace(/\/$/, '');

const PUSH_PORT = args.get('push-port') ? Number(args.get('push-port')) : null;

const results = [];
let failed = 0;

function record(id, name, ok, detail = '') {
  results.push({ id, name, ok, detail });
  if (!ok) failed += 1;
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${id.padEnd(7)} ${name}${detail ? `  (${detail})` : ''}\n`);
}

async function call(method, path, { token, body, headers = {}, retries = 1 } = {}) {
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
  // Sign-in allows 5 tries a minute per IP and this run makes more than that, so wait like a real client.
  const wait = Number(response.headers.get('retry-after'));
  if (path === '/api/v1/auth/login' && response.status === 429 && wait > 0 && wait <= 90 && retries > 0) {
    console.log(`WAIT  login rate limit, retrying in ${wait}s`);
    await new Promise((resolve) => setTimeout(resolve, (wait + 1) * 1000));
    return call(method, path, { token, body, headers, retries: retries - 1 });
  }
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, headers: response.headers, json, text };
}

function isProblem(res, status) {
  const type = res.headers.get('content-type') ?? '';
  return res.status === status && type.includes('application/problem+json') && res.json?.status === status;
}

async function waitForMailToken(email, pattern) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const list = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    if (list.ok) {
      const data = await list.json();
      const message = data.messages?.[0];
      if (message) {
        const full = await (await fetch(`${MAILPIT}/api/v1/message/${message.ID}`)).json();
        const haystack = `${full.Text ?? ''}\n${full.HTML ?? ''}`;
        const match = pattern.exec(haystack);
        if (match) return decodeURIComponent(match[1]);
      }
    }
    await sleep(1000);
  }
  return null;
}

const VERIFY_LINK = /verify-email\?token=([A-Za-z0-9._~-]+)/;
const INVITE_LINK = /invitations\/accept\?token=([A-Za-z0-9._~-]+)/;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(read, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value || Date.now() > deadline) return value;
    await sleep(100);
  }
}

function strongPassword() {
  return `Df${randomBytes(9).toString('base64url')}9a`;
}

function newEmail() {
  return `devflow.mobile.smoke.${Date.now()}.${randomBytes(3).toString('hex')}@gmail.com`;
}

/** Registers, verifies and signs in a throwaway account. */
async function signUp(fullName) {
  const email = newEmail();
  const password = strongPassword();
  await call('POST', '/api/v1/auth/register', { body: { email, password, fullName } });
  const token = await waitForMailToken(email, VERIFY_LINK);
  await call('POST', '/api/v1/auth/verify-email', { body: { token, newPassword: password } });
  const login = await call('POST', '/api/v1/auth/login', { body: { email, password } });
  const me = await call('GET', '/api/v1/auth/me', { token: login.json?.accessToken });
  return { email, password, token: login.json?.accessToken, id: me.json?.id };
}

/** RFC 6238 code, as an authenticator app computes it. `step` 1 is the next 30s window. */
function totp(base32Key, step = 0) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...base32Key.replace(/[\s=-]/g, '').toUpperCase()]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + step));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Signs in to STOMP like `src/lib/stomp-client.ts`; every received frame is kept in `messages`. */
async function connectStomp(token, destinations) {
  const messages = [];
  const errors = [];
  const client = new Client({
    brokerURL: `${API.replace(/^http/, 'ws')}/ws`,
    connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 0,
    onStompError: (frame) => errors.push(frame.headers.message ?? 'error'),
  });
  const connected = new Promise((resolve) => {
    client.onConnect = () => {
      for (const destination of destinations) {
        client.subscribe(destination, (frame) =>
          messages.push({ destination, body: JSON.parse(frame.body) }),
        );
      }
      resolve(true);
    };
    client.onWebSocketClose = () => resolve(false);
  });
  client.activate();
  const ok = await Promise.race([connected, sleep(10_000).then(() => false)]);
  // SUBSCRIBE has no receipt here; give the broker a moment to register it.
  await sleep(500);
  return { client, messages, errors, ok };
}

function startPushStub(port) {
  const received = [];
  const server = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      const messages = JSON.parse(body);
      received.push(...messages);
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ data: messages.map(() => ({ status: 'ok', id: randomUUID() })) }));
    });
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, () => resolve({ received, close: () => server.close() }));
  });
}

/** Everything that needs a second person, plus the M-022 features. */
async function runTwoAccountChecks({ owner, workspaceId, boardId, columnId, taskId }) {
  const asOwner = (method, path, body, headers) => call(method, path, { token: owner.token, body, headers });
  const check = (id, name, res, statuses, extra = true) =>
    record(
      id,
      name,
      [statuses].flat().includes(res.status) && Boolean(extra),
      `HTTP ${res.status}${res.json?.code ? ` ${res.json.code}` : ''}`,
    );

  // ── Isolation before the invitation ─────────────────────────────────────
  const member = await signUp('Smoke Member');
  const asMember = (method, path, body, headers) => call(method, path, { token: member.token, body, headers });
  record('T-01', 'Second account signs up', Boolean(member.token && member.id));

  const outsiderPaths = [
    `/api/v1/boards/${boardId}`,
    `/api/v1/tasks/${taskId}`,
    `/api/v1/tasks/${taskId}/comments`,
    `/api/v1/workspaces/${workspaceId}/boards`,
    `/api/v1/audit-logs?workspaceId=${workspaceId}`,
    `/api/v1/workspaces/${workspaceId}/webhooks`,
    `/api/v1/gitci/workspaces/${workspaceId}/repositories`,
  ];
  const outsider = await Promise.all(outsiderPaths.map((path) => asMember('GET', path)));
  record(
    'T-02',
    'Outsider reads of another workspace are refused',
    outsider.every((res) => [403, 404].includes(res.status)),
    outsider.map((res) => res.status).join(' '),
  );
  const outsiderAi = await asMember('POST', `/api/v1/ai/tasks/${taskId}/summary`);
  check('T-03', 'Outsider cannot summarise the task with AI', outsiderAi, [403, 404]);

  // ── Invitation ──────────────────────────────────────────────────────────
  const invite = await asOwner('POST', `/api/v1/auth/workspaces/${workspaceId}/invitations`, {
    email: member.email,
    role: 'MEMBER',
  });
  check('T-04', 'Owner invites the second account', invite, [200, 201]);
  const inviteToken = await waitForMailToken(member.email, INVITE_LINK);
  const preview = await call('GET', `/api/v1/auth/invitations/preview?token=${encodeURIComponent(inviteToken ?? '')}`);
  check('T-05', 'Invitation preview from the mailed link', preview, 200);
  const accept = await asMember('POST', '/api/v1/auth/invitations/accept', { token: inviteToken });
  check('T-06', 'Second account accepts', accept, [200, 204]);
  const members = await asOwner('GET', `/api/v1/auth/workspaces/${workspaceId}/members?page=0&size=50`);
  check('T-07', 'Member list has both people', members, 200, members.json?.items?.length === 2 || members.json?.content?.length === 2 || members.json?.totalElements === 2);

  // ── Realtime, notifications and push ────────────────────────────────────
  const push = PUSH_PORT ? await startPushStub(PUSH_PORT) : null;
  const pushToken = `ExponentPushToken[${randomBytes(11).toString('hex')}]`;
  const device = await asMember('POST', '/api/v1/notifications/devices', {
    token: pushToken,
    platform: 'ANDROID',
    deviceName: 'Smoke phone',
  });
  check('T-08', 'Member registers a push device', device, [200, 201]);
  const prefs = await asMember('GET', '/api/v1/notifications/preferences');
  const channels = Object.fromEntries(
    ['ASSIGNMENT', 'COMMENT', 'MENTION', 'CI_FAILURE', 'DEADLINE_RISK'].map((name) => [
      name,
      { inApp: true, email: 'OFF' },
    ]),
  );
  const savePrefs = await asMember('PUT', '/api/v1/notifications/preferences', {
    version: prefs.json?.version,
    zoneId: 'Asia/Ho_Chi_Minh',
    digestTime: '08:00',
    channels,
    pushEnabled: true,
    quietHoursEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    criticalBypassEnabled: false,
    snoozeUntil: null,
    clearSnooze: true,
  });
  check('T-09', 'Member saves notification preferences', savePrefs, 200, savePrefs.json?.pushEnabled !== false);

  const badSocket = await connectStomp('not-a-jwt', []);
  record('T-10', 'STOMP refuses a bad token', !badSocket.ok);
  await badSocket.client.deactivate();
  const boardTopic = `/topic/boards/${boardId}`;
  const socket = await connectStomp(member.token, [
    boardTopic,
    `${boardTopic}/presence`,
    '/user/queue/notifications',
    '/user/queue/chat',
  ]);
  record('T-11', 'Member connects to STOMP', socket.ok);
  const boardEvent = (type) =>
    waitFor(() => socket.messages.find((m) => m.destination === boardTopic && m.body.type === type));

  const created = await asOwner('POST', `/api/v1/columns/${columnId}/tasks`, {
    title: 'Realtime task',
    priority: 'HIGH',
    assigneeIds: [member.id],
  });
  const sharedTask = created.json?.id;
  const cardCreated = await boardEvent('CARD_CREATED');
  record('T-12', "Owner's new card reaches the member live", cardCreated?.body.data?.taskId === sharedTask);
  const assigned = await waitFor(() =>
    socket.messages.find((m) => m.destination === '/user/queue/notifications' && m.body.referenceId === sharedTask),
  );
  record('T-13', 'Assignment notification arrives over STOMP', Boolean(assigned), assigned?.body.type ?? 'none');
  const inbox = await asMember('GET', '/api/v1/notifications?page=0&size=20');
  check('T-14', 'The same notification is in the inbox', inbox, 200, inbox.text.includes(sharedTask));
  if (push) {
    const pushed = await waitFor(() => push.received.find((m) => m.to === pushToken));
    record('T-15', 'Push is sent with routing data', pushed?.data?.referenceId === sharedTask);
  }
  const presence = await asMember('GET', `/api/v1/boards/${boardId}/presence`);
  check('T-16', 'Presence lists the connected member', presence, 200, presence.text.includes(member.id));

  // ── 412 between two people (MOD-44) ─────────────────────────────────────
  const taskPath = `/api/v1/tasks/${sharedTask}`;
  const etagSeenByBoth = (await asMember('GET', taskPath)).headers.get('etag');
  const first = await asOwner('PUT', taskPath, { title: 'Edited by the owner', priority: 'HIGH', assigneeIds: [member.id] }, { 'If-Match': etagSeenByBoth });
  check('T-17', 'Owner edits the shared task', first, 200);
  const second = await asMember('PUT', taskPath, { title: 'Offline edit', priority: 'HIGH', assigneeIds: [member.id] }, { 'If-Match': etagSeenByBoth });
  record('T-18', "Member's queued edit gets 412", isProblem(second, 412), `HTTP ${second.status}`);
  const server = await asMember('GET', taskPath);
  const etagNow = server.headers.get('etag');
  check('T-19', "Nothing of the owner's edit was lost", server, 200, server.json?.title === 'Edited by the owner');
  const keepLocal = await asMember('PUT', taskPath, { title: 'Offline edit', priority: 'HIGH', assigneeIds: [member.id] }, { 'If-Match': etagNow });
  check('T-20', 'Keep Local re-sends with the server ETag', keepLocal, 200, keepLocal.json?.title === 'Offline edit');

  // ── PATCH bodies the app sends ──────────────────────────────────────────
  const etagOf = async () => (await asOwner('GET', taskPath)).headers.get('etag');
  const estimation = await asOwner('PATCH', taskPath, { issueType: 'BUG', storyPoints: 5 }, { 'If-Match': await etagOf() });
  check('T-21', 'PATCH estimation', estimation, 200, estimation.json?.storyPoints === 5 && estimation.json?.issueType === 'BUG');
  const schedule = await asOwner(
    'PATCH',
    `${taskPath}/schedule`,
    { startDate: '2030-01-01T00:00:00.000Z', dueDate: '2030-01-05T18:00:00.000Z' },
    { 'If-Match': await etagOf() },
  );
  check('T-22', 'PATCH schedule', schedule, 200, schedule.text.includes('2030-01-05'));
  const clearPoints = await asOwner('PATCH', taskPath, { storyPoints: null }, { 'If-Match': await etagOf() });
  check('T-23', 'PATCH null clears a field, the rest stays', clearPoints, 200, clearPoints.json?.storyPoints == null && clearPoints.json?.issueType === 'BUG');
  const column = await asOwner('PATCH', `/api/v1/columns/${columnId}`, { name: 'Doing', wipLimit: 5 });
  check('T-24', 'PATCH column', column, 200, column.json?.wipLimit === 5 && column.json?.name === 'Doing');
  const recategorised = await asOwner('PATCH', `/api/v1/columns/${columnId}`, { statusCategory: 'DONE' });
  record('T-24b', 'A column with tasks keeps its category', isProblem(recategorised, 409), `HTTP ${recategorised.status}`);
  const board = await asOwner('PATCH', `/api/v1/boards/${boardId}`, { name: 'Renamed board', description: null });
  check('T-25', 'PATCH board', board, 200, board.json?.name === 'Renamed board');
  const field = await asOwner('POST', `/api/v1/boards/${boardId}/custom-fields`, {
    name: 'Environment',
    fieldType: 'SELECT',
    options: ['dev', 'prod'],
    required: false,
  });
  const values = await asOwner('PUT', `${taskPath}/custom-fields`, {
    values: [{ fieldId: field.json?.id, value: 'prod' }],
  });
  check('T-26', 'PUT custom field values', values, 200, values.text.includes('prod'));

  // ── Blocked filter (BE-3) ───────────────────────────────────────────────
  const link = await asOwner('POST', `${taskPath}/links`, { direction: 'BLOCKED_BY', targetTaskId: taskId });
  check('T-27', 'Link the task as blocked', link, [200, 201]);
  const blocked = await asMember('GET', '/api/v1/tasks/me?blocked=true');
  const unblocked = await asMember('GET', '/api/v1/tasks/me?blocked=false');
  check('T-28', 'My Tasks filters by blocked', blocked, 200, blocked.text.includes(sharedTask) && !unblocked.text.includes(sharedTask));

  const dueRange = await asMember('GET', '/api/v1/tasks/me?dueFrom=2030-01-04&dueTo=2030-01-06');
  check('T-28c', 'My Tasks filters by due date', dueRange, 200, dueRange.text.includes(sharedTask));
  const agenda = await asMember(
    'GET',
    `/api/v1/boards/${boardId}/schedule?from=2030-01-01&to=2030-01-31`,
  );
  check('T-28d', 'Calendar and timeline range', agenda, 200, agenda.text.includes(sharedTask));
  const nothingToSummarise = await asOwner('POST', `/api/v1/ai/tasks/${sharedTask}/summary`);
  record('T-28b', 'AI summary refuses a task without activity', nothingToSummarise.json?.code === 'AI_SUMMARY_NO_INPUT', `HTTP ${nothingToSummarise.status}`);

  // ── Mentions and reactions ──────────────────────────────────────────────
  const mention = await asOwner('POST', `${taskPath}/comments`, {
    content: '@smoke.member please check',
    mentions: [{ userId: member.id, start: 0, end: 13 }],
  });
  check('T-29', 'Comment with a mention', mention, [200, 201]);
  const mentioned = await waitFor(() =>
    socket.messages.find((m) => m.destination === '/user/queue/notifications' && m.body.type === 'task.comment_mentioned'),
  );
  record('T-30', 'Mention notification arrives over STOMP', Boolean(mentioned));
  const reaction = await asMember('POST', `${taskPath}/comments/${mention.json?.id}/reactions`, { emoji: 'THUMBS_UP' });
  check('T-31', 'Member reacts to the comment', reaction, [200, 201, 204]);

  // ── Files: presign → upload to storage → confirm → download ─────────────
  const content = `smoke file ${randomUUID()}`;
  const file = { filename: 'smoke.txt', contentType: 'text/plain', byteSize: Buffer.byteLength(content) };
  const presign = await asMember('POST', `/api/v1/tasks/${sharedTask}/attachments/presign`, file);
  check('T-56', 'Member gets an upload URL', presign, [200, 201], presign.json?.uploadUrl);
  if (presign.json?.uploadUrl) {
    const stored = await fetch(presign.json.uploadUrl, {
      method: 'PUT',
      headers: presign.json.requiredHeaders ?? {},
      body: content,
    });
    record('T-57', 'File goes straight to storage', stored.ok, `HTTP ${stored.status}`);
    const attachment = await asMember('POST', `/api/v1/tasks/${sharedTask}/attachments`, {
      attachmentId: presign.json.attachmentId,
    });
    check('T-58', 'Upload is confirmed', attachment, [200, 201], attachment.json?.id);
    const link = await asOwner('GET', `/api/v1/attachments/${attachment.json?.id}/download?disposition=attachment`);
    const downloaded = link.json?.downloadUrl ? await (await fetch(link.json.downloadUrl)).text() : null;
    check('T-59', 'Owner downloads the same bytes', link, 200, downloaded === content);
    const deleted = await asMember('DELETE', `/api/v1/attachments/${attachment.json?.id}`);
    check('T-60', 'Member deletes the file', deleted, [200, 204]);
  }

  // ── AI tools ────────────────────────────────────────────────────────────
  const summary = await asOwner('POST', `/api/v1/ai/tasks/${sharedTask}/summary`);
  check('T-32', 'AI task summary', summary, 200, summary.json?.overview);
  const proposal = await asOwner('POST', `/api/v1/ai/tasks/${sharedTask}/checklist`);
  const stored = await asOwner('GET', `${taskPath}/checklist-items`);
  check('T-33', 'AI checklist is only a proposal', proposal, 200, proposal.json?.items?.length > 0 && stored.json?.length === 0);
  const draft = await asOwner('POST', '/api/v1/ai/board-drafts', { workspaceId, description: 'A mobile banking app' });
  check('T-34', 'AI board draft', draft, 200, draft.json?.columns?.length > 0);
  const draftBody = { name: draft.json?.boardName, columns: draft.json?.columns, tasks: draft.json?.tasks };
  const key = { 'Idempotency-Key': randomUUID() };
  const draftPath = `/api/v1/workspaces/${workspaceId}/boards/from-draft`;
  const saved = await asOwner('POST', draftPath, draftBody, key);
  const replayed = await asOwner('POST', draftPath, draftBody, key);
  check('T-35', 'Creating from the draft twice makes one board', saved, [200, 201], saved.json?.id && saved.json.id === replayed.json?.id);
  if (saved.json?.id) await asOwner('DELETE', `/api/v1/boards/${saved.json.id}`);
  const conversationId = randomUUID();
  socket.client.publish({
    destination: '/app/chat',
    body: JSON.stringify({ conversationId, workspaceId, message: 'Break down a login page' }),
  });
  const chatEnd = await waitFor(
    () => socket.messages.find((m) => m.destination === '/user/queue/chat' && ['END', 'ERROR'].includes(m.body.type)),
    20_000,
  );
  record('T-36', 'AI chat streams to its end', chatEnd?.body.type === 'END', chatEnd?.body.type ?? 'none');

  // ── Workspace administration (owner only) ───────────────────────────────
  const audit = await asOwner('GET', `/api/v1/audit-logs?workspaceId=${workspaceId}&page=0`);
  check('T-37', 'Audit log', audit, 200, audit.json?.items?.length > 0 && audit.json?.cutoff);
  const filtered = await asOwner('GET', `/api/v1/audit-logs?workspaceId=${workspaceId}&source=AUTH&actor=${owner.id}&page=0`);
  check('T-38', 'Audit log filters', filtered, 200, filtered.json?.items?.every((item) => item.source === 'AUTH'));
  const csv = await asOwner('GET', `/api/v1/audit-logs/export?workspaceId=${workspaceId}&format=csv`, undefined, { Accept: 'text/csv, application/problem+json' });
  check('T-39', 'Audit log CSV export', csv, 200, csv.text.includes('\n'));
  const webhookBody = { label: 'Team', platform: 'SLACK', url: 'https://hooks.slack.com/services/T0/B0/smoke-secret', events: ['CI_FAILURE'], enabled: false };
  const webhooks = `/api/v1/workspaces/${workspaceId}/webhooks`;
  const webhook = await asOwner('POST', webhooks, webhookBody);
  check('T-40', 'Chat webhook is saved without echoing its URL', webhook, [200, 201], !webhook.text.includes('smoke-secret'));
  const { url: _url, ...withoutUrl } = webhookBody;
  const edited = await asOwner('PUT', `${webhooks}/${webhook.json?.id}`, { ...withoutUrl, label: 'Renamed' });
  check('T-41', 'Editing a webhook keeps the stored URL', edited, 200, edited.json?.label === 'Renamed');
  const removedWebhook = await asOwner('DELETE', `${webhooks}/${webhook.json?.id}`);
  check('T-42', 'Delete the webhook', removedWebhook, [200, 204]);
  const repositories = `/api/v1/gitci/workspaces/${workspaceId}/repositories`;
  const repository = await asOwner('POST', repositories, { repository: `devflow-smoke/${randomBytes(4).toString('hex')}`, boardId });
  const repositoryId = repository.json?.repository?.id;
  check('T-43', 'Connect a repository', repository, [200, 201], repositoryId);
  const tested = await asOwner('POST', `${repositories}/${repositoryId}/test`);
  check('T-44', 'Check the connection (BE-2)', tested, 200, tested.json?.result === 'WAITING_FOR_PING' || tested.json?.result === 'RECEIVER_DISABLED' || tested.json?.result === 'CALLBACK_URL_MISSING');
  const memberCalls = await Promise.all([
    asMember('POST', `${repositories}/${repositoryId}/test`),
    asMember('DELETE', `${repositories}/${repositoryId}`),
    asMember('GET', webhooks),
    asMember('GET', `/api/v1/audit-logs?workspaceId=${workspaceId}`),
  ]);
  record('T-45', 'A plain member cannot use owner screens', memberCalls.every((res) => [403, 404].includes(res.status)), memberCalls.map((res) => res.status).join(' '));
  const disconnected = await asOwner('DELETE', `${repositories}/${repositoryId}`);
  const left = await asOwner('GET', repositories);
  check('T-46', 'Disconnect the repository (BE-2)', disconnected, 204, !left.text.includes(repositoryId));

  // ── Removing the member closes every door ───────────────────────────────
  const removed = await asOwner('DELETE', `/api/v1/auth/workspaces/${workspaceId}/members/${member.id}`);
  check('T-53', 'Owner removes the member', removed, [200, 204]);
  const after = await asMember('GET', taskPath);
  check('T-54', 'Removed member can no longer read the task', after, [401, 403, 404]);
  const seen = socket.messages.length;
  await asOwner('POST', `/api/v1/columns/${columnId}/tasks`, { title: 'After removal', priority: 'LOW' });
  await sleep(2000);
  const leaked = socket.messages.slice(seen).filter((m) => m.destination === boardTopic);
  record('T-55', 'Removed member gets no more live board events', leaked.length === 0, `${leaked.length} received`);

  // ── Password change signs every other session out ────────────────────────
  const oldPassword = member.password;
  const oldToken = member.token;
  const newPassword = strongPassword();
  const changed = await asMember('POST', '/api/v1/auth/change-password', { currentPassword: oldPassword, newPassword });
  check('T-61', 'Change the password', changed, 200, changed.json?.accessToken && changed.json?.refreshToken);
  if (changed.json?.accessToken) {
    member.token = changed.json.accessToken;
    member.password = newPassword;
  }
  const [oldSession, newSession, oldLogin] = await Promise.all([
    call('GET', '/api/v1/auth/me', { token: oldToken }),
    asMember('GET', '/api/v1/auth/me'),
    call('POST', '/api/v1/auth/login', { body: { email: member.email, password: oldPassword } }),
  ]);
  record(
    'T-62',
    'Old session and old password stop working, this device stays signed in',
    oldSession.status === 401 && newSession.status === 200 && oldLogin.status === 401,
    `HTTP ${oldSession.status} ${newSession.status} ${oldLogin.status}`,
  );

  // ── Second factor (member) and GitHub account flow (BE-1) ───────────────
  const enrollment = await asMember('POST', '/api/v1/auth/me/mfa/enrollment', { password: member.password });
  check('T-47', 'Start MFA enrolment', enrollment, [200, 201], enrollment.json?.manualKey);
  const manualKey = enrollment.json?.manualKey ?? 'AAAAAAAA';
  const confirmed = await asMember('POST', '/api/v1/auth/me/mfa/enrollment/confirm', {
    enrollmentId: enrollment.json?.enrollmentId,
    code: totp(manualKey),
  });
  check('T-48', 'Confirm with an authenticator code', confirmed, 200, confirmed.json?.recoveryCodes?.length > 0);
  const challenge = async () =>
    (await call('POST', '/api/v1/auth/login', { body: { email: member.email, password: member.password } })).json;
  const asked = await challenge();
  record('T-49', 'Login now asks for a second factor', asked?.code === 'MFA_REQUIRED' && !asked.accessToken);
  const byCode = await call('POST', '/api/v1/auth/mfa/challenge/verify', {
    body: { challenge: asked?.challenge, factor: 'TOTP', code: totp(manualKey, 1) },
  });
  check('T-50', 'Sign in with an authenticator code', byCode, 200, byCode.json?.accessToken);
  const byRecovery = await call('POST', '/api/v1/auth/mfa/challenge/verify', {
    body: { challenge: (await challenge())?.challenge, factor: 'RECOVERY_CODE', code: confirmed.json?.recoveryCodes?.[0] },
  });
  check('T-51', 'Sign in with a recovery code', byRecovery, 200, byRecovery.json?.accessToken);
  const authorize = await asOwner('POST', '/api/v1/auth/oauth/mobile/authorize', {
    codeChallenge: createHash('sha256').update(randomBytes(32)).digest('base64url'),
    codeChallengeMethod: 'S256',
    redirectUri: 'devflow://oauth/github/callback',
    state: randomBytes(32).toString('base64url'),
    intent: 'LINK',
  });
  check('T-52', 'Start linking GitHub from the app (BE-1)', authorize, 200, authorize.text.includes('github.com/login/oauth/authorize'));

  await socket.client.deactivate();
  push?.close();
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
  const email = newEmail();
  const registerPassword = strongPassword();
  const finalPassword = strongPassword();
  const register = await call('POST', '/api/v1/auth/register', {
    body: { email, password: registerPassword, fullName: 'Mobile Smoke' },
  });
  record('S-02', 'POST /auth/register', [200, 201, 202].includes(register.status), `HTTP ${register.status}`);

  const verifyToken = await waitForMailToken(email, VERIFY_LINK);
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

  await runTwoAccountChecks({
    owner: { token: access, id: me.json?.id },
    workspaceId,
    boardId,
    columnId,
    taskId,
  });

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
