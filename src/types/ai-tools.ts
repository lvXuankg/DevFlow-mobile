import type { ColumnStatusCategory } from '@/types/board';

export const AI_TOOLS_LIMITS = {
  MAX_CHECKLIST_SUGGESTIONS: 10,
  MAX_CHECKLIST_TITLE_LENGTH: 255,
  MAX_BOARD_BRIEF_LENGTH: 4_000,
  MAX_DRAFT_BOARD_NAME_LENGTH: 100,
  MAX_DRAFT_COLUMN_NAME_LENGTH: 100,
  MAX_DRAFT_TASK_TITLE_LENGTH: 200,
} as const;

/** `POST /api/v1/ai/tasks/{taskId}/checklist` — a proposal, nothing is saved. */
export interface AiChecklistProposal {
  workspaceId: string;
  taskId: string;
  items: string[];
}

export interface AiSummaryGitContext {
  commitCount: number;
  latestCommitShortSha: string | null;
  latestCommitMessagePreview: string | null;
  latestCommitAt: string | null;
  prCount: number;
  openPrCount: number;
  primaryPrNumber: number | null;
  primaryPrTitle: string | null;
  primaryPrStatus: string | null;
  ciStatus: string | null;
  ciConclusion: string | null;
  ciStaleForLatestCommit: boolean;
}

/** `POST /api/v1/ai/tasks/{taskId}/summary` — ephemeral, never written to the task. */
export interface AiTaskSummary {
  workspaceId: string;
  taskId: string;
  overview: string;
  decisions: string[];
  openQuestions: string[];
  nextActions: string[];
  includedCommentCount: number;
  totalCommentCount: number;
  truncated: boolean;
  selectionStrategy: 'ALL' | 'NEWEST_FIRST';
  gitContextIncluded: boolean;
  gitContext: AiSummaryGitContext | null;
}

export interface BoardDraftColumn {
  name: string;
  statusCategory: ColumnStatusCategory;
}

export interface BoardDraftTask {
  columnIndex: number;
  title: string;
  description: string | null;
}

/** `POST /api/v1/ai/board-drafts` — a proposal, nothing is saved. */
export interface AiBoardDraft {
  workspaceId: string;
  sourceDescriptionSummary: string;
  boardName: string;
  columns: BoardDraftColumn[];
  tasks: BoardDraftTask[];
}

/** Body of `POST /api/v1/workspaces/{workspaceId}/boards/from-draft`. */
export interface CreateBoardFromDraftRequest {
  name: string;
  columns: BoardDraftColumn[];
  tasks: BoardDraftTask[];
}
