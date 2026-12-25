import { QueryClient } from '@tanstack/react-query';

import { apiClient } from '@/lib/api-client';
import {
  countActiveBoardFilters,
  createEmptyBoardFilters,
  filterAndSortBoardTasks,
  filterBoardTasks,
  sortBoardTasks,
  toServerFilterCriteria,
} from '@/lib/board-filters';
import {
  applyBoardMutationToCache,
  applyBoardPresenceToCache,
  clearBoardRealtimeSeenCache,
} from '@/lib/board-realtime';
import {
  buildSafeCsvContent,
  containsUnescapedCsvFormula,
  downloadAndShareExport,
  ensureUtf8Bom,
  ensureUtf8BomBytes,
  escapeCsvCell,
  EXPORT_TIMEOUT_MS,
  extractContentDispositionFilename,
  hasUtf8BomBytes,
  isFormulaInjectionRisk,
  sanitizeExportFilename,
  UTF8_BOM,
} from '@/lib/csv-export';
import { chunkTaskIds, getTaskGitSummariesBatched } from '@/lib/gitci-api';
import {
  isSafeGitHubUrl,
  openSafeGitHubBrowserUrl,
  scopedGitHubCheckLink,
} from '@/lib/gitci-url-guard';
import { queryKeys } from '@/lib/query-keys';
import {
  ensureStrongIfMatch,
  formatCommentEtag,
  formatTaskEtag,
  isValidCommentReactionEmoji,
  addCommentReaction,
  updateTaskCustomFields,
} from '@/lib/task-api';
import { useBoardStore } from '@/stores/board-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import type { TaskListItem } from '@/types/board';
import type { BoardMutationMessage } from '@/types/realtime';
import { COMMENT_REACTION_EMOJIS } from '@/types/task';

const mockFileCreate = jest.fn();
const mockFileWrite = jest.fn(async () => undefined);
const mockFileDelete = jest.fn();
let mockFileExists = true;

jest.mock('expo-file-system', () => ({
  Paths: {
    cache: { uri: 'file:///cache/' },
  },
  File: jest.fn().mockImplementation((_dir: unknown, name: string) => ({
    uri: `file:///cache/${name}`,
    get exists() {
      return mockFileExists;
    },
    create: mockFileCreate,
    write: mockFileWrite,
    delete: mockFileDelete,
  })),
}));

const mockIsAvailableAsync = jest.fn<Promise<boolean>, []>(async () => true);
const mockShareAsync = jest.fn<Promise<void>, [string, unknown?]>(async () => undefined);

jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsAvailableAsync(),
  shareAsync: (uri: string, opts?: unknown) => mockShareAsync(uri, opts),
}));

const mockOpenBrowserAsync = jest.fn<Promise<{ type: string }>, [string]>(async () => ({
  type: 'opened',
}));

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: (url: string) => mockOpenBrowserAsync(url),
}));

function makeTask(overrides: Partial<TaskListItem> = {}): TaskListItem {
  return {
    id: overrides.id ?? '11111111-1111-1111-1111-111111111111',
    taskKey: overrides.taskKey ?? 'T-101',
    columnId: overrides.columnId ?? 'col-todo',
    title: overrides.title ?? 'Implement OAuth PKCE',
    priority: overrides.priority ?? 'MEDIUM',
    assigneeId: overrides.assigneeId ?? null,
    assigneeIds: overrides.assigneeIds ?? (overrides.assigneeId ? [overrides.assigneeId] : []),
    dueDate: overrides.dueDate ?? null,
    position: overrides.position ?? 0,
    statusCategory: overrides.statusCategory ?? 'TODO',
    updatedAt: overrides.updatedAt ?? '2026-12-10T10:00:00Z',
    labels: overrides.labels ?? [],
    issueType: overrides.issueType ?? 'TASK',
    storyPoints: overrides.storyPoints ?? null,
    blockedByCount: overrides.blockedByCount ?? 0,
    blocked: overrides.blocked ?? false,
    checklistCompleted: overrides.checklistCompleted ?? 0,
    checklistTotal: overrides.checklistTotal ?? 0,
    attachmentCount: overrides.attachmentCount ?? 0,
    sprintId: overrides.sprintId ?? null,
    backlogRank: overrides.backlogRank ?? null,
    startDate: overrides.startDate ?? null,
  };
}

describe('gitci-url-guard (SEC-10)', () => {
  beforeEach(() => {
    mockOpenBrowserAsync.mockClear();
  });

  it('accepts strictly valid github.com commit, PR, and Actions run-attempt URLs', () => {
    const sha40 = 'a'.repeat(40);
    const sha64 = 'b'.repeat(64);
    expect(isSafeGitHubUrl(`https://github.com/devflow/app/commit/${sha40}`)).toBe(true);
    expect(isSafeGitHubUrl(`https://github.com/devflow/app/commit/${sha64}`)).toBe(true);
    expect(isSafeGitHubUrl('https://github.com/devflow/app/pull/48')).toBe(true);
    expect(isSafeGitHubUrl('https://github.com/devflow/app/actions/runs/1234/attempts/2')).toBe(true);
  });

  it('rejects non-HTTPS, lookalike hosts, credentials, ports, query, hash, whitespace, and traversal', () => {
    const vectors = [
      'http://github.com/devflow/app/pull/48',
      'javascript:alert(1)',
      'https://github.com.evil.com/devflow/app/pull/48',
      'https://user:pass@github.com/devflow/app/pull/48',
      'https://github.com:443/devflow/app/pull/48',
      'https://github.com/devflow/app/pull/48?redirect=evil',
      'https://github.com/devflow/app/pull/48#frag',
      ' https://github.com/devflow/app/pull/48',
      'https://github.com/devflow/app/pull/48 ',
      'https://github.com/../app/pull/48',
      'https://github.com/devflow/../pull/48',
      'https://github.com/devflow/app/tree/main',
      null,
      undefined,
      '',
    ];
    for (const url of vectors) {
      expect({ url, safe: isSafeGitHubUrl(url) }).toEqual({ url, safe: false });
    }
  });

  it('validates scopedGitHubCheckLink against parent PR owner/repo and checkId', () => {
    const pr = {
      url: 'https://github.com/DevFlow/mobile/pull/48',
      prNumber: 48,
    };

    expect(
      scopedGitHubCheckLink('https://github.com/devflow/mobile/runs/987654', pr, '987654', 'check'),
    ).toBe('https://github.com/devflow/mobile/runs/987654');

    expect(
      scopedGitHubCheckLink(
        'https://github.com/devflow/mobile/actions/runs/111/job/987654',
        pr,
        '987654',
        'job',
      ),
    ).toBe('https://github.com/devflow/mobile/actions/runs/111/job/987654');

    expect(
      scopedGitHubCheckLink(
        'https://github.com/devflow/mobile/runs/111/jobs/987654',
        pr,
        '987654',
        'job',
      ),
    ).toBe('https://github.com/devflow/mobile/runs/111/jobs/987654');

    // Wrong repo
    expect(
      scopedGitHubCheckLink('https://github.com/evil/mobile/runs/987654', pr, '987654', 'check'),
    ).toBeNull();
    // Wrong checkId
    expect(
      scopedGitHubCheckLink('https://github.com/devflow/mobile/runs/999999', pr, '987654', 'check'),
    ).toBeNull();
    // Query param or traversal or wrong PR number
    expect(
      scopedGitHubCheckLink(
        'https://github.com/devflow/mobile/runs/987654?x=1',
        pr,
        '987654',
        'check',
      ),
    ).toBeNull();
    expect(
      scopedGitHubCheckLink('https://github.com/devflow/mobile/runs/987654', { ...pr, prNumber: 49 }, '987654', 'check'),
    ).toBeNull();
  });

  it('opens only validated URLs via expo-web-browser', async () => {
    expect(await openSafeGitHubBrowserUrl('https://github.com.evil.com/a/b/pull/1')).toBe(false);
    expect(mockOpenBrowserAsync).not.toHaveBeenCalled();

    expect(await openSafeGitHubBrowserUrl('https://github.com/devflow/app/pull/48')).toBe(true);
    expect(mockOpenBrowserAsync).toHaveBeenCalledWith('https://github.com/devflow/app/pull/48');
  });
});

describe('csv-export', () => {
  beforeEach(() => {
    mockFileCreate.mockClear();
    mockFileWrite.mockClear();
    mockFileDelete.mockClear();
    mockIsAvailableAsync.mockReset().mockResolvedValue(true);
    mockShareAsync.mockReset().mockResolvedValue(undefined);
    mockFileExists = true;
  });

  it('detects and neutralizes CSV formula injection including whitespace/format prefixes', () => {
    expect(isFormulaInjectionRisk('=CMD|"/C calc"!A0')).toBe(true);
    expect(isFormulaInjectionRisk('+1+1')).toBe(true);
    expect(isFormulaInjectionRisk('-2+3')).toBe(true);
    expect(isFormulaInjectionRisk('@SUM(1+1)')).toBe(true);
    expect(isFormulaInjectionRisk('\tcmd')).toBe(true);
    expect(isFormulaInjectionRisk('\rcmd')).toBe(true);
    expect(isFormulaInjectionRisk('\ncmd')).toBe(true);
    expect(isFormulaInjectionRisk('\u000Bcmd')).toBe(true);
    expect(isFormulaInjectionRisk('\u000Ccmd')).toBe(true);
    expect(isFormulaInjectionRisk('  =HYPERLINK("http://evil")')).toBe(true);
    expect(isFormulaInjectionRisk('\u200B@SUM(A1)')).toBe(true);
    expect(isFormulaInjectionRisk('Normal task title')).toBe(false);

    expect(escapeCsvCell('=1+1')).toBe("'=1+1");
    expect(escapeCsvCell('+1+1')).toBe("'+1+1");
    expect(escapeCsvCell('-2+3')).toBe("'-2+3");
    expect(escapeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsvCell('  =1+1')).toBe('"\'  =1+1"');
    expect(escapeCsvCell('hello, "world"')).toBe('"hello, ""world"""');

    const safeCsv = buildSafeCsvContent([
      ['Key', 'Title'],
      ['T-1', '=cmd|\'/C calc\'!A0'],
      ['T-2', 'Safe title'],
    ]);
    expect(safeCsv.startsWith(UTF8_BOM)).toBe(true);
    expect(containsUnescapedCsvFormula(safeCsv)).toBe(false);
    expect(containsUnescapedCsvFormula(`${UTF8_BOM}Key,Title\r\nT-1,=1+1`)).toBe(true);
    expect(ensureUtf8Bom('a,b')).toBe(`${UTF8_BOM}a,b`);
    expect(ensureUtf8Bom(`${UTF8_BOM}a,b`)).toBe(`${UTF8_BOM}a,b`);

    const withoutBom = new TextEncoder().encode('a,b').buffer;
    const withBom = ensureUtf8BomBytes(withoutBom);
    expect(hasUtf8BomBytes(withBom)).toBe(true);
  });

  it('sanitizes Content-Disposition filenames and blocks path traversal', () => {
    expect(
      extractContentDispositionFilename(
        'attachment; filename="../../etc/passwd"',
        'fallback.csv',
        'csv',
      ),
    ).toBe('passwd.csv');

    expect(
      extractContentDispositionFilename(
        "attachment; filename*=UTF-8''board-sprint%2014.csv",
        'fallback.csv',
        'csv',
      ),
    ).toBe('board-sprint 14.csv');

    expect(sanitizeExportFilename('..\\..\\bad:name?.csv', 'fallback.csv', 'csv')).toBe(
      'bad_name_.csv',
    );
    expect(sanitizeExportFilename('', 'fallback.csv', 'csv')).toBe('fallback.csv');
  });

  it('downloads with 60s timeout, prepends BOM, shares via native sheet, and cleans up temp file even on error', async () => {
    const spy = jest.spyOn(apiClient, 'getBinaryWithMeta').mockResolvedValueOnce({
      data: new TextEncoder().encode('Key,Title\r\nT-1,OK').buffer,
      contentType: 'text/csv;charset=UTF-8',
      contentDisposition: 'attachment; filename="board-core.csv"',
      cacheControl: 'private, no-store',
      etag: null,
      status: 200,
      headers: new Headers(),
    });

    const result = await downloadAndShareExport({
      path: '/api/v1/boards/b1/export/csv?days=30&includeArchived=false',
      format: 'csv',
      fallbackFilename: 'fallback.csv',
    });

    expect(spy).toHaveBeenCalledWith(
      '/api/v1/boards/b1/export/csv?days=30&includeArchived=false',
      expect.objectContaining({ timeoutMs: EXPORT_TIMEOUT_MS }),
    );
    expect(EXPORT_TIMEOUT_MS).toBe(60_000);
    expect(result.filename).toBe('board-core.csv');
    expect(result.shared).toBe(true);
    expect(mockFileCreate).toHaveBeenCalled();
    expect(mockFileWrite).toHaveBeenCalled();
    expect(mockShareAsync).toHaveBeenCalledWith(
      'file:///cache/board-core.csv',
      expect.objectContaining({ mimeType: 'text/csv;charset=UTF-8' }),
    );
    expect(mockFileDelete).toHaveBeenCalledTimes(1);

    // Ensure cleanup also runs when shareAsync throws.
    spy.mockResolvedValueOnce({
      data: new TextEncoder().encode('%PDF-1.4').buffer,
      contentType: 'application/pdf',
      contentDisposition: 'attachment; filename="report.pdf"',
      cacheControl: 'private, no-store',
      etag: null,
      status: 200,
      headers: new Headers(),
    });
    mockShareAsync.mockRejectedValueOnce(new Error('Share dismissed'));

    await expect(
      downloadAndShareExport({
        path: '/api/v1/boards/b1/export/pdf?days=30',
        format: 'pdf',
        fallbackFilename: 'fallback.pdf',
      }),
    ).rejects.toThrow('Share dismissed');
    expect(mockFileDelete).toHaveBeenCalledTimes(2);

    spy.mockRestore();
  });
});

describe('board-filters', () => {
  const now = new Date('2026-12-15T12:00:00');
  const tasks: TaskListItem[] = [
    makeTask({
      id: 't1',
      taskKey: 'T-101',
      columnId: 'col-progress',
      title: 'Fix OAuth redirect',
      priority: 'URGENT',
      assigneeId: 'user-me',
      dueDate: '2026-12-14T18:00:00',
      statusCategory: 'IN_PROGRESS',
      labels: [{ id: 'lbl-sec', name: 'Bảo mật', color: '#6366F1' }],
      issueType: 'BUG',
      blocked: true,
      updatedAt: '2026-12-15T08:00:00Z',
    }),
    makeTask({
      id: 't2',
      taskKey: 'T-102',
      columnId: 'col-todo',
      title: 'Add calendar agenda',
      priority: 'HIGH',
      assigneeId: null,
      dueDate: '2026-12-15T18:00:00',
      statusCategory: 'TODO',
      labels: [{ id: 'lbl-mob', name: 'Di động', color: '#38BDF8' }],
      issueType: 'FEATURE',
      blocked: false,
      updatedAt: '2026-12-15T09:00:00Z',
    }),
    makeTask({
      id: 't3',
      taskKey: 'T-103',
      columnId: 'col-done',
      title: 'Release notes',
      priority: 'LOW',
      assigneeId: 'user-other',
      dueDate: '2026-12-19T12:00:00',
      statusCategory: 'DONE',
      labels: [],
      issueType: 'CHORE',
      blocked: false,
      updatedAt: '2026-12-15T10:00:00Z',
    }),
  ];

  it('filters across all 7 criteria and strips client-only columnId in server payload', () => {
    const empty = createEmptyBoardFilters();
    expect(countActiveBoardFilters(empty)).toBe(0);
    expect(filterBoardTasks(tasks, empty)).toHaveLength(3);

    expect(filterBoardTasks(tasks, { text: 'oauth' }).map((t) => t.id)).toEqual(['t1']);
    expect(filterBoardTasks(tasks, { columnId: 'col-todo' }).map((t) => t.id)).toEqual(['t2']);
    expect(
      filterBoardTasks(tasks, { assigneeId: 'me' }, { currentUserId: 'user-me', now }).map(
        (t) => t.id,
      ),
    ).toEqual(['t1']);
    expect(filterBoardTasks(tasks, { assigneeId: 'unassigned' }).map((t) => t.id)).toEqual(['t2']);
    expect(filterBoardTasks(tasks, { priority: 'URGENT' }).map((t) => t.id)).toEqual(['t1']);
    expect(filterBoardTasks(tasks, { labelIds: ['lbl-mob'] }).map((t) => t.id)).toEqual(['t2']);
    expect(filterBoardTasks(tasks, { due: 'OVERDUE' }, { now }).map((t) => t.id)).toEqual(['t1']);
    expect(filterBoardTasks(tasks, { due: 'TODAY' }, { now }).map((t) => t.id)).toEqual(['t2']);
    expect(filterBoardTasks(tasks, { due: 'THIS_WEEK' }, { now }).map((t) => t.id)).toEqual([
      't2',
      't3',
    ]);
    expect(filterBoardTasks(tasks, { issueType: 'BUG' }).map((t) => t.id)).toEqual(['t1']);
    expect(filterBoardTasks(tasks, { blockedOnly: true }).map((t) => t.id)).toEqual(['t1']);

    const combined = {
      text: '  OAuth  ',
      columnId: 'col-progress',
      assigneeId: 'me',
      priority: 'URGENT' as const,
      labelIds: ['lbl-sec'],
      due: 'OVERDUE' as const,
      issueType: 'BUG' as const,
      blockedOnly: true,
    };
    expect(countActiveBoardFilters(combined)).toBe(8);
    expect(toServerFilterCriteria(combined, 'user-me')).toEqual({
      text: 'OAuth',
      assigneeId: 'user-me',
      priority: 'URGENT',
      labelIds: ['lbl-sec'],
      due: 'OVERDUE',
      issueType: 'BUG',
      blockedOnly: true,
    });
  });

  it('sorts by dueDate (nulls last), priority, column, and updatedAt', () => {
    const withNoDue = [...tasks, makeTask({ id: 't4', taskKey: 'T-104', dueDate: null })];
    expect(sortBoardTasks(withNoDue, { sortBy: 'dueDate', direction: 'asc' }).map((t) => t.id)).toEqual([
      't1',
      't2',
      't3',
      't4',
    ]);
    expect(sortBoardTasks(tasks, { sortBy: 'priority', direction: 'asc' }).map((t) => t.id)).toEqual([
      't1',
      't2',
      't3',
    ]);
    expect(
      filterAndSortBoardTasks(
        tasks,
        { blockedOnly: false },
        { sortBy: 'updatedAt', direction: 'desc' },
      ).map((t) => t.id),
    ).toEqual(['t3', 't2', 't1']);
  });
});

describe('board-realtime', () => {
  function makeEvent(
    overrides: Partial<BoardMutationMessage> & Pick<BoardMutationMessage, 'eventId' | 'type'>,
  ): BoardMutationMessage {
    return {
      schemaVersion: 1,
      boardId: 'board-1',
      occurredAt: '2026-12-15T12:00:00Z',
      correlationId: 'corr-1',
      actorId: 'user-2',
      data: {
        taskId: null,
        columnId: null,
        sourceColumnId: null,
        destinationColumnId: null,
        fromPosition: null,
        toPosition: null,
        affectedColumnIds: [],
        changedFields: [],
        refresh: [],
      },
      ...overrides,
    };
  }

  it('deduplicates repeated eventIds and routes commentReactions / checklist / delete events', () => {
    const qc = new QueryClient();
    const invalidateSpy = jest.spyOn(qc, 'invalidateQueries');
    const onActiveTaskMutated = jest.fn();
    const onTasksRemovedOrArchived = jest.fn();
    const onBoardDeleted = jest.fn();

    const first = applyBoardMutationToCache(
      qc,
      makeEvent({
        eventId: 'evt-1',
        type: 'CARD_UPDATED',
        data: {
          taskId: 'task-1',
          columnId: null,
          sourceColumnId: null,
          destinationColumnId: null,
          fromPosition: null,
          toPosition: null,
          affectedColumnIds: [],
          changedFields: ['commentReactions'],
          refresh: ['TASK_DETAIL'],
        },
      }),
      { activeTaskId: 'task-1', onActiveTaskMutated },
    );

    expect(first.deduplicated).toBe(false);
    expect(first.invalidatedTargets).toEqual(['task-comments', 'task-activity']);
    expect(onActiveTaskMutated).toHaveBeenCalledTimes(1);

    // Duplicate event is ignored idempotently.
    const dup = applyBoardMutationToCache(
      qc,
      makeEvent({ eventId: 'evt-1', type: 'CARD_UPDATED' }),
    );
    expect(dup.deduplicated).toBe(true);
    expect(dup.invalidatedTargets).toEqual([]);

    // Checklist change invalidates checklist + task detail + column tasks.
    const checklist = applyBoardMutationToCache(
      qc,
      makeEvent({
        eventId: 'evt-2',
        type: 'CARD_CHECKLIST_CHANGED',
        data: {
          taskId: 'task-1',
          columnId: null,
          sourceColumnId: null,
          destinationColumnId: null,
          fromPosition: null,
          toPosition: null,
          affectedColumnIds: [],
          changedFields: [],
          refresh: [],
        },
      }),
    );
    expect(checklist.invalidatedTargets).toContain('task-checklist');

    // Archived card fires removal callback for selection pruning.
    applyBoardMutationToCache(
      qc,
      makeEvent({
        eventId: 'evt-3',
        type: 'CARD_ARCHIVED',
        data: {
          taskId: 'task-2',
          columnId: null,
          sourceColumnId: null,
          destinationColumnId: null,
          fromPosition: null,
          toPosition: null,
          affectedColumnIds: [],
          changedFields: [],
          refresh: ['ARCHIVE_DRAWER'],
        },
      }),
      { onTasksRemovedOrArchived },
    );
    expect(onTasksRemovedOrArchived).toHaveBeenCalledWith(['task-2'], expect.any(Object));

    // Board deletion triggers callback immediately.
    applyBoardMutationToCache(qc, makeEvent({ eventId: 'evt-4', type: 'BOARD_DELETED' }), {
      onBoardDeleted,
    });
    expect(onBoardDeleted).toHaveBeenCalledWith('board-1', expect.any(Object));

    // Presence writes directly into React Query cache.
    applyBoardPresenceToCache(qc, {
      boardId: 'board-1',
      activeUserIds: ['u1', 'u2'],
      memberCount: 2,
      updatedAt: '2026-12-15T12:00:00Z',
    });
    expect(qc.getQueryData(queryKeys.boards.presence('board-1'))).toEqual({
      boardId: 'board-1',
      activeUserIds: ['u1', 'u2'],
      memberCount: 2,
      updatedAt: '2026-12-15T12:00:00Z',
    });

    clearBoardRealtimeSeenCache(qc);
    qc.clear();
    invalidateSpy.mockRestore();
  });
});

describe('board-store', () => {
  beforeEach(() => {
    useWorkspaceStore.getState().reset();
    useBoardStore.getState().reset();
  });

  it('enforces the 50-task bulk selection cap and resets on workspace switch/logout', () => {
    const ids = Array.from({ length: 65 }, (_, index) => `task-${index + 1}`);
    const selectRes = useBoardStore.getState().selectTasksUpToCap(ids);
    expect(selectRes.capped).toBe(true);
    expect(selectRes.selectedIds).toHaveLength(50);
    expect(useBoardStore.getState().selectedTaskIds).toHaveLength(50);

    // Adding a 51st task via toggle is blocked and reports capped.
    const toggle51 = useBoardStore.getState().toggleTaskSelection('task-999');
    expect(toggle51.capped).toBe(true);
    expect(toggle51.addedCount).toBe(0);
    expect(useBoardStore.getState().selectedTaskIds).toHaveLength(50);

    // Removing one allows toggling a new one back up to 50.
    useBoardStore.getState().pruneSelectedTaskIds(['task-1', 'task-2']);
    expect(useBoardStore.getState().selectedTaskIds).toHaveLength(48);

    // Switching workspace automatically resets board store state.
    useBoardStore.getState().setActiveBoard('board-abc', 'ws-1');
    useBoardStore.getState().setActiveView('list');
    useWorkspaceStore.getState().setActiveWorkspace('ws-1');
    useBoardStore.getState().setActiveBoard('board-abc', 'ws-1');
    useBoardStore.getState().toggleTaskSelection('task-keep');

    useWorkspaceStore.getState().setActiveWorkspace('ws-2');
    expect(useBoardStore.getState().activeBoardId).toBeNull();
    expect(useBoardStore.getState().activeView).toBe('kanban');
    expect(useBoardStore.getState().selectedTaskIds).toEqual([]);

    // Logout (`useWorkspaceStore.reset()`) also clears board state.
    useBoardStore.getState().setActiveBoard('board-xyz', 'ws-2');
    useWorkspaceStore.getState().reset();
    expect(useBoardStore.getState().activeBoardId).toBeNull();
  });
});

describe('task-api & gitci-api helpers', () => {
  it('formats strong quoted ETags and rejects weak/empty If-Match values', () => {
    expect(formatTaskEtag('abc', 3)).toBe('"task-abc-v3"');
    expect(formatCommentEtag('c1', 2)).toBe('"comment-c1-v2"');
    expect(ensureStrongIfMatch('task-abc-v3')).toBe('"task-abc-v3"');
    expect(ensureStrongIfMatch('"task-abc-v3"')).toBe('"task-abc-v3"');
    expect(() => ensureStrongIfMatch('')).toThrow();
    expect(() => ensureStrongIfMatch('W/"task-abc-v3"')).toThrow();
  });

  it('enforces the exact 6-emoji reaction allowlist (PR #91)', () => {
    expect(COMMENT_REACTION_EMOJIS).toEqual([
      'THUMBS_UP',
      'HEART',
      'LAUGH',
      'HOORAY',
      'ROCKET',
      'EYES',
    ]);
    for (const emoji of COMMENT_REACTION_EMOJIS) {
      expect(isValidCommentReactionEmoji(emoji)).toBe(true);
    }
    expect(isValidCommentReactionEmoji('POOP')).toBe(false);
    expect(() =>
      addCommentReaction('t1', 'c1', 'INVALID' as never),
    ).toThrow(/Unsupported comment reaction emoji/);
  });

  it('sends strict { values: [{ fieldId, value }] } custom field payload', async () => {
    const putSpy = jest.spyOn(apiClient, 'put').mockResolvedValueOnce({
      taskId: 't1',
      boardId: 'b1',
      fields: [],
    });

    await updateTaskCustomFields('t1', {
      values: [
        { fieldId: 'f1', value: 'Production' },
        { fieldId: 'f2', value: 420 },
        { fieldId: 'f3', value: null },
      ],
    });

    expect(putSpy).toHaveBeenCalledWith(
      '/api/v1/tasks/t1/custom-fields',
      {
        values: [
          { fieldId: 'f1', value: 'Production' },
          { fieldId: 'f2', value: 420 },
          { fieldId: 'f3', value: null },
        ],
      },
      undefined,
    );
    putSpy.mockRestore();
  });

  it('filters invalid UUIDs, deduplicates, and chunks taskIds in batches of 50', async () => {
    const uuids = Array.from(
      { length: 55 },
      (_, i) => `00000000-0000-0000-0000-${String(i + 1).padStart(12, '0')}`,
    );
    const chunks = chunkTaskIds(['not-a-uuid', uuids[0], uuids[0].toUpperCase(), ...uuids]);
    expect(chunks).toHaveLength(2);
    expect(chunks[0]).toHaveLength(50);
    expect(chunks[1]).toHaveLength(5);

    const getSpy = jest
      .spyOn(apiClient, 'get')
      .mockResolvedValueOnce({ workspaceId: 'ws-1', items: [] })
      .mockResolvedValueOnce({ workspaceId: 'ws-1', items: [] });

    await getTaskGitSummariesBatched('ws-1', uuids);
    expect(getSpy).toHaveBeenCalledTimes(2);
    expect(getSpy.mock.calls[0][0]).toContain('taskIds=00000000-0000-0000-0000-000000000001');
    expect(getSpy.mock.calls[0][0]).toContain('&taskIds=00000000-0000-0000-0000-000000000002');
    getSpy.mockRestore();
  });
});
