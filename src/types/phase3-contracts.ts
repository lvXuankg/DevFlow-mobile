import type {
  AiRiskDiagnosisSheetProps,
  AiRiskDiagnosisTarget,
} from '@/components/inbox/ai-risk-diagnosis-sheet';
import type {
  CiFailureSummarySheetProps,
  CiFailureSummaryTarget,
} from '@/components/inbox/ci-failure-summary-sheet';
import type {
  ActiveBoardFilters,
  BoardBulkActionResponse,
  BoardBulkActionType,
  BoardFilterPresetResponse,
  BoardSummary,
  ColumnResponse,
  TaskIssueType,
  TaskLabelRef,
  TaskListItem,
  TaskPriority,
  TaskTemplateResponse,
} from '@/types/board';
import type {
  TaskCommentMention,
  WorkspaceMemberSummary,
} from '@/types/task';

export type {
  AiRiskDiagnosisSheetProps,
  AiRiskDiagnosisTarget,
  CiFailureSummarySheetProps,
  CiFailureSummaryTarget,
};

/**
 * Canonical Phase 3 Task Detail 4-tab order matching Figma PG-06 (`SCR-17..20`):
 * `overview` (`Tổng quan`) | `progress` (`Tiến độ, tệp`) | `comments` (`Trao đổi`) | `git` (`Mã nguồn`).
 */
export type Phase3TaskDetailTabKey = 'overview' | 'progress' | 'comments' | 'git';

// ---------------------------------------------------------------------------
// PG-05 Board modals shared contracts
// ---------------------------------------------------------------------------

/** `MOD-07` Workspace & Board Switcher */
export interface BoardSwitcherSheetProps {
  visible: boolean;
  onClose: () => void;
  workspaceName: string;
  memberCount?: number;
  boards: readonly BoardSummary[];
  activeBoardId: string | null;
  onSelectBoard: (boardId: string) => void;
  onOpenCreateBoard: () => void;
  onSwitchWorkspace: () => void;
  testID?: string;
}

/** `MOD-08` Board Filter & Presets Sheet */
export interface BoardFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  boardId: string;
  columns: readonly ColumnResponse[];
  labels: readonly TaskLabelRef[];
  members: readonly WorkspaceMemberSummary[];
  currentUserId: string | null;
  filters: ActiveBoardFilters;
  presets: readonly BoardFilterPresetResponse[];
  canManageBoardPresets: boolean;
  onApplyFilters: (filters: ActiveBoardFilters) => void;
  onResetFilters: () => void;
  onApplyPreset: (preset: BoardFilterPresetResponse) => void;
  onSavePreset?: (name: string, scope: 'USER' | 'BOARD', filters: ActiveBoardFilters) => void;
  onDeletePreset?: (presetId: string) => void;
  testID?: string;
}

/** `MOD-09` Quick Capture & Create Task */
export interface QuickCreateTaskSheetProps {
  visible: boolean;
  onClose: () => void;
  boardId: string;
  columns: readonly ColumnResponse[];
  defaultColumnId: string | null;
  templates: readonly TaskTemplateResponse[];
  members: readonly WorkspaceMemberSummary[];
  onCreated?: (taskId: string) => void;
  testID?: string;
}

/** `MOD-10` Card Quick Actions & Move */
export interface CardQuickActionsSheetProps {
  visible: boolean;
  onClose: () => void;
  task: TaskListItem | null;
  columns: readonly ColumnResponse[];
  currentUserId: string | null;
  isWatching: boolean;
  readOnly?: boolean;
  onMoveToColumn: (task: TaskListItem, columnId: string) => void;
  onAssignToMe: (task: TaskListItem) => void;
  onToggleWatch: (task: TaskListItem) => void;
  onCopyLink: (task: TaskListItem) => void;
  onArchiveTask: (task: TaskListItem) => void;
  testID?: string;
}

/** `MOD-11` Bulk Action & Partial Errors */
export interface BulkActionSheetProps {
  visible: boolean;
  onClose: () => void;
  boardId: string;
  action: BoardBulkActionType | null;
  selectedTaskIds: readonly string[];
  columns: readonly ColumnResponse[];
  members: readonly WorkspaceMemberSummary[];
  lastResult?: BoardBulkActionResponse | null;
  onSubmit: (payload: {
    action: BoardBulkActionType;
    destinationColumnId?: string | null;
    assigneeId?: string | null;
    priority?: TaskPriority | null;
    archived?: boolean;
  }) => Promise<BoardBulkActionResponse | void> | void;
  onKeepFailedSelection?: (failedTaskIds: readonly string[]) => void;
  testID?: string;
}

/** `MOD-12` Column Edit, Reorder & WIP */
export interface ColumnEditSheetProps {
  visible: boolean;
  onClose: () => void;
  column: ColumnResponse | null;
  columnCount: number;
  taskCount?: number;
  readOnly?: boolean;
  onSaved?: (column: ColumnResponse) => void;
  onDeleted?: (columnId: string) => void;
  testID?: string;
}

/** `MOD-13` Board More Menu (`⋯`, 9 rows matching Figma order) */
export type BoardMoreMenuDestination =
  | 'plan'
  | 'reports'
  | 'automation'
  | 'insights'
  | 'archived'
  | 'labels'
  | 'custom-fields'
  | 'export'
  | 'settings';

export interface BoardMoreMenuSheetProps {
  visible: boolean;
  onClose: () => void;
  boardId: string;
  boardName?: string;
  archived?: boolean;
  onSelectDestination: (destination: BoardMoreMenuDestination) => void;
  testID?: string;
}

/** `MOD-15` Create Board Modal */
export interface CreateBoardModalProps {
  visible: boolean;
  onClose: () => void;
  workspaceId: string;
  workspaceName: string;
  onCreated?: (boardId: string) => void;
  testID?: string;
}

// ---------------------------------------------------------------------------
// PG-06 Task Detail shared modal/sheet contracts
// ---------------------------------------------------------------------------

/** `MOD-23` Schedule & Estimation Picker (reused by `SCR-14` Gantt & `SCR-17` Overview) */
export interface TaskScheduleEstimationSheetProps {
  visible: boolean;
  onClose: () => void;
  taskId: string;
  taskKey: string;
  etag: string | null;
  startDate: string | null;
  dueDate: string | null;
  issueType: TaskIssueType;
  storyPoints: number | null;
  readOnly?: boolean;
  onSaved?: (payload: {
    startDate: string | null;
    dueDate: string | null;
    issueType: TaskIssueType;
    storyPoints: number | null;
    nextEtag: string | null;
  }) => void;
  onConflict?: () => void;
  testID?: string;
}

/** `MOD-25` @Mention Autocomplete & HTTP 412 Conflict Dialog (reused by `SCR-17` & `SCR-19`) */
export interface MentionAutocompletePopupProps {
  visible: boolean;
  query: string;
  members: readonly WorkspaceMemberSummary[];
  onSelectMember: (member: WorkspaceMemberSummary) => void;
  onClose: () => void;
  testID?: string;
}

export type ConflictResourceKind = 'task' | 'comment';

export interface EtagConflictDialogProps {
  visible: boolean;
  resourceKind: ConflictResourceKind;
  draftText?: string | null;
  onCopyDraft: () => Promise<void> | void;
  onReloadLatest: () => void;
  onClose: () => void;
  testID?: string;
}

/** `MOD-28` Archive / Delete / Discard Draft Confirmations (reused by `SCR-17` & `SCR-19`) */
export type ConfirmDialogVariant =
  | 'delete-task'
  | 'delete-comment'
  | 'discard-or-archive';

export interface TaskConfirmDialogProps {
  visible: boolean;
  variant: ConfirmDialogVariant;
  taskKey?: string;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  onSecondaryAction?: () => void;
  testID?: string;
}

export interface CommentDraftState {
  content: string;
  mentions: TaskCommentMention[];
}
