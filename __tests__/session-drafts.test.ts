import {
  clearSessionDrafts,
  dropSavedDraft,
  getSavedDraftHref,
  handleSessionStarted,
  markSessionExpired,
  peekSavedDraft,
  setLiveDraft,
  useSessionDraftStore,
} from '@/stores/session-draft-store';

const KEY = 'task:t-1:overview';
const HREF = '/tasks/t-1?tab=overview';

describe('session drafts (M-019, expired session)', () => {
  beforeEach(() => {
    setLiveDraft(KEY, null);
    clearSessionDrafts();
  });

  it('gives the draft back to the same user after signing in again', () => {
    setLiveDraft(KEY, { href: HREF, value: { title: 'Unsaved' } });
    markSessionExpired('user-a');
    // The editor unmounts when the app moves to the sign-in screen.
    setLiveDraft(KEY, null);
    expect(useSessionDraftStore.getState().expired).toBe(true);

    handleSessionStarted('user-a');

    expect(useSessionDraftStore.getState().expired).toBe(false);
    expect(getSavedDraftHref('user-a')).toBe(HREF);
    expect(peekSavedDraft('user-a', KEY)).toEqual({ title: 'Unsaved' });

    dropSavedDraft(KEY);
    expect(useSessionDraftStore.getState().saved).toBeNull();
  });

  it('never shows the draft to another user', () => {
    setLiveDraft(KEY, { href: HREF, value: 'secret' });
    markSessionExpired('user-a');

    expect(peekSavedDraft('user-b', KEY)).toBeNull();
    handleSessionStarted('user-b');

    expect(useSessionDraftStore.getState().saved).toBeNull();
    expect(peekSavedDraft('user-a', KEY)).toBeNull();
  });

  it('drops everything on sign-out', () => {
    setLiveDraft(KEY, { href: HREF, value: 'text' });
    markSessionExpired('user-a');
    clearSessionDrafts();
    expect(useSessionDraftStore.getState()).toEqual({ expired: false, saved: null });
  });

  it('reports an expired session without a draft', () => {
    markSessionExpired('user-a');
    expect(useSessionDraftStore.getState()).toEqual({ expired: true, saved: null });
  });
});
