import { useTranslation } from 'react-i18next';

import { useAgileCopy } from '@/i18n/agile-copy';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import type { ColumnStatusCategory, TaskIssueType, TaskPriority } from '@/types/board';

const PRIORITY_KEYS = {
  LOW: 'taskDetail.priority.low',
  MEDIUM: 'taskDetail.priority.medium',
  HIGH: 'taskDetail.priority.high',
  URGENT: 'taskDetail.priority.urgent',
} as const satisfies Record<TaskPriority, string>;

/** Display names for backend enum codes, so screens never print `MEDIUM` or `OWNER`. */
export function useEnumLabels() {
  const { t } = useTranslation();
  const { reports } = useAgileCopy();
  const { common } = useWorkspaceAccountCopy();

  const statusLabels: Record<ColumnStatusCategory, string> = {
    TODO: reports.statusTodo,
    IN_PROGRESS: reports.statusInProgress,
    IN_REVIEW: reports.statusInReview,
    DONE: reports.statusDone,
  };
  const roleLabels: Record<string, string | undefined> = {
    OWNER: common.owner,
    ADMIN: common.admin,
    MEMBER: common.member,
  };

  return {
    priority: (value: TaskPriority) => t(PRIORITY_KEYS[value]),
    issueType: (value: TaskIssueType) => t(`taskDetail.issueType.${value}`),
    status: (value: ColumnStatusCategory) => statusLabels[value],
    role: (value: string) => roleLabels[value] ?? value,
  };
}
