import { create } from 'zustand';

/** Unsaved input of one editor, e.g. key `task:<id>:overview`. */
interface SessionDraft {
  href: string;
  value: unknown;
}

interface ExpiredSession {
  userId: string;
  drafts: ReadonlyMap<string, SessionDraft>;
}

interface SessionDraftState {
  /** The last session ended because the server rejected it, not because the user signed out. */
  expired: boolean;
  saved: ExpiredSession | null;
}

const INITIAL_STATE: SessionDraftState = { expired: false, saved: null };

/**
 * M-019: unsaved text survives an expired session, in RAM only and only for the same user. It is
 * never written to storage, and signing out or signing in as somebody else drops it.
 */
export const useSessionDraftStore = create<SessionDraftState>(() => ({ ...INITIAL_STATE }));

/** Drafts of the editors on screen right now; moved to `saved` when the session expires. */
const liveDrafts = new Map<string, SessionDraft>();

export function setLiveDraft(key: string, draft: SessionDraft | null): void {
  if (draft) {
    liveDrafts.set(key, draft);
  } else {
    liveDrafts.delete(key);
  }
}

/** Call while the editors are still mounted, e.g. right before the app locks. */
export function stashLiveDrafts(userId: string | null | undefined): void {
  if (userId && liveDrafts.size > 0) {
    useSessionDraftStore.setState({ saved: { userId, drafts: new Map(liveDrafts) } });
  }
}

/** Call before the per-user reset. */
export function markSessionExpired(userId: string | null | undefined): void {
  stashLiveDrafts(userId);
  useSessionDraftStore.setState({ expired: true });
}

export function handleSessionStarted(userId: string): void {
  const { saved } = useSessionDraftStore.getState();
  useSessionDraftStore.setState({
    expired: false,
    saved: saved?.userId === userId ? saved : null,
  });
}

export function clearSessionDrafts(): void {
  useSessionDraftStore.setState({ ...INITIAL_STATE });
}

export function peekSavedDraft<T>(userId: string | null | undefined, key: string): T | null {
  const { saved } = useSessionDraftStore.getState();
  if (!saved || !userId || saved.userId !== userId) {
    return null;
  }
  return (saved.drafts.get(key)?.value as T | undefined) ?? null;
}

/** Removes a draft once its editor has taken it over. */
export function dropSavedDraft(key: string): void {
  const { saved } = useSessionDraftStore.getState();
  if (!saved?.drafts.has(key)) {
    return;
  }
  const drafts = new Map(saved.drafts);
  drafts.delete(key);
  useSessionDraftStore.setState({ saved: drafts.size > 0 ? { ...saved, drafts } : null });
}

/** Screen that holds the most recent draft of this user, to return to after signing in again. */
export function getSavedDraftHref(userId: string | null | undefined): string | null {
  const { saved } = useSessionDraftStore.getState();
  if (!saved || !userId || saved.userId !== userId) {
    return null;
  }
  return [...saved.drafts.values()].at(-1)?.href ?? null;
}
