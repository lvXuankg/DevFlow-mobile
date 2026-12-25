import {
  addAssigneeId,
  hasSameAssignees,
  isLegacyAssigneeBody,
  MAX_TASK_ASSIGNEES,
  readAssigneeIds,
  toAssigneeFields,
  upgradeLegacyAssigneeBody,
} from '@/lib/assignees';
import { matchesBoardFilters } from '@/lib/board-filters';
import type { TaskListItem } from '@/types/board';

describe('assignee helpers', () => {
  it('reads the full list and falls back to the primary field of old caches', () => {
    expect(readAssigneeIds({ assigneeId: 'a', assigneeIds: ['a', 'b'] })).toEqual(['a', 'b']);
    expect(readAssigneeIds({ assigneeId: 'a' })).toEqual(['a']);
    expect(readAssigneeIds({ assigneeId: null })).toEqual([]);
  });

  it('adds without dropping anyone and refuses to exceed the server limit', () => {
    expect(addAssigneeId(['a', 'b'], 'c')).toEqual(['a', 'b', 'c']);
    expect(addAssigneeId(['a', 'b'], 'a')).toEqual(['a', 'b']);
    const full = Array.from({ length: MAX_TASK_ASSIGNEES }, (_, i) => String(i));
    expect(addAssigneeId(full, 'extra')).toBeNull();
    expect(addAssigneeId(full, '3')).toEqual(full);
  });

  it('compares lists regardless of order and derives the primary assignee', () => {
    expect(hasSameAssignees(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(hasSameAssignees(['a'], ['a', 'b'])).toBe(false);
    expect(toAssigneeFields(['b', 'a'])).toEqual({ assigneeId: 'b', assigneeIds: ['b', 'a'] });
    expect(toAssigneeFields([])).toEqual({ assigneeId: null, assigneeIds: [] });
  });

  it('upgrades legacy PUT bodies by merging with the server list', () => {
    const body = { title: 'T', assigneeId: 'c' };
    expect(isLegacyAssigneeBody(body)).toBe(true);
    expect(isLegacyAssigneeBody({ title: 'T', assigneeIds: [] })).toBe(false);
    expect(upgradeLegacyAssigneeBody(body, { assigneeId: 'a', assigneeIds: ['a', 'b'] })).toEqual({
      title: 'T',
      assigneeIds: ['a', 'b', 'c'],
    });
    expect(
      upgradeLegacyAssigneeBody({ title: 'T', assigneeId: null }, { assigneeId: 'a', assigneeIds: ['a'] }),
    ).toEqual({ title: 'T', assigneeIds: ['a'] });
  });
});

describe('board filter by assignee', () => {
  const task = { assigneeId: 'a', assigneeIds: ['a', 'b'] } as unknown as TaskListItem;

  it('matches secondary assignees', () => {
    expect(matchesBoardFilters(task, { assigneeId: 'b' })).toBe(true);
    expect(matchesBoardFilters(task, { assigneeId: 'me' }, { currentUserId: 'b' })).toBe(true);
    expect(matchesBoardFilters(task, { assigneeId: 'z' })).toBe(false);
    expect(matchesBoardFilters(task, { assigneeId: 'unassigned' })).toBe(false);
  });
});
