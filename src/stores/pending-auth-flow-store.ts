import { create } from 'zustand';

export interface PendingOAuthState {
  codeVerifier: string;
  state: string;
  startedAt: number;
}

export interface PendingAuthFlowState {
  pendingInviteToken: string | null;
  pendingOAuth: PendingOAuthState | null;
  prefillEmail: string | null;
  postLoginRedirect: string | null;
  setPendingInviteToken: (token: string | null) => void;
  consumePendingInviteToken: () => string | null;
  peekPendingInviteToken: () => string | null;
  setPendingOAuth: (pending: PendingOAuthState | null) => void;
  consumePendingOAuth: () => PendingOAuthState | null;
  setPrefillEmail: (email: string | null) => void;
  consumePrefillEmail: () => string | null;
  setPostLoginRedirect: (href: string | null) => void;
  clearAll: () => void;
}

const INITIAL_STATE = {
  pendingInviteToken: null as string | null,
  pendingOAuth: null as PendingOAuthState | null,
  prefillEmail: null as string | null,
  postLoginRedirect: null as string | null,
};

/**
 * Volatile RAM-only store for ephemeral auth/onboarding flow state (invite
 * tokens, OAuth PKCE verifier/state, email prefill, post-login redirect).
 * Intentionally never persisted to AsyncStorage or SecureStore.
 */
export const usePendingAuthFlowStore = create<PendingAuthFlowState>((set, get) => ({
  ...INITIAL_STATE,

  setPendingInviteToken: (token) => set({ pendingInviteToken: token }),

  consumePendingInviteToken: () => {
    const value = get().pendingInviteToken;
    set({ pendingInviteToken: null });
    return value;
  },

  peekPendingInviteToken: () => get().pendingInviteToken,

  setPendingOAuth: (pending) => set({ pendingOAuth: pending }),

  consumePendingOAuth: () => {
    const value = get().pendingOAuth;
    set({ pendingOAuth: null });
    return value;
  },

  setPrefillEmail: (email) => set({ prefillEmail: email }),

  consumePrefillEmail: () => {
    const value = get().prefillEmail;
    set({ prefillEmail: null });
    return value;
  },

  setPostLoginRedirect: (href) => set({ postLoginRedirect: href }),

  clearAll: () => set({ ...INITIAL_STATE }),
}));
