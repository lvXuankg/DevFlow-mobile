import type { TFunction } from 'i18next';

/** Backend `changedFields` names that have a label under `taskDetail.comments.activityFieldLabels`. */
const LABELLED_FIELDS: ReadonlySet<string> = new Set([
  'title',
  'description',
  'priority',
  'comments',
  'checklist',
  'dueDate',
  'startDate',
  'storyPoints',
  'estimatedHours',
  'assignees',
  'assignee',
  'assigneeId',
  'assigneeIds',
  'labels',
  'customFields',
  'columnId',
  'wipLimit',
  'archived',
  'status',
  'attachments',
  'links',
  'name',
  'position',
  'role',
  'color',
  'sprints',
  'sprintId',
  'goal',
  'endDate',
  'issueType',
  'statusCategory',
  'backlogRank',
  'commentReactions',
  'gitActivity',
  'defaultBoardId',
]);

/** Readable, de-duplicated list of changed fields; a field without a label keeps its raw name. */
export function formatChangedFields(fields: readonly string[], t: TFunction): string {
  const labels = fields.map((field) =>
    LABELLED_FIELDS.has(field)
      ? t(`taskDetail.comments.activityFieldLabels.${field}` as never)
      : field,
  );
  return [...new Set(labels)].join(', ');
}
