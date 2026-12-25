import { create } from 'zustand';

export interface PendingOAuthState {
  codeVerifier: string;
  state: string;
  startedAt: number;
}

export interface PendingMfaState {
  challenge: string;
  /** Deadline on the device clock (epoch ms). */
  expiresAtMs: number;
}

const MFA_CHALLENGE_MAX_TTL_MS = 5 * 60_000;

/**
 * Converts the server's `expiresAt` into a device-clock deadline. When the device clock is so far
 * off that the remaining time is impossible, assume the full lifetime instead of locking the user
 * out; the server still has the final say through `MFA_CHALLENGE_INVALID`.
 */
export function resolveMfaDeadline(expiresAt: string, nowMs = Date.now()): number {
  const remaining = Date.parse(expiresAt) - nowMs;
  const isPlausible = remaining > 0 && remaining <= MFA_CHALLENGE_MAX_TTL_MS;
  return nowMs + (isPlausible ? remaining : MFA_CHALLENGE_MAX_TTL_MS);
}

export interface PendingAuthFlowState {
  pendingInviteToken: string | null;
  pendingOAuth: PendingOAuthState | null;
  prefillEmail: string | null;
  postLoginRedirect: string | null;
  pendingMfa: PendingMfaState | null;
  setPendingInviteToken: (token: string | null) => void;
  consumePendingInviteToken: () => string | null;
  peekPendingInviteToken: () => string | null;
  setPendingOAuth: (pending: PendingOAuthState | null) => void;
  consumePendingOAuth: () => PendingOAuthState | null;
  setPrefillEmail: (email: string | null) => void;
  consumePrefillEmail: () => string | null;
  setPostLoginRedirect: (href: string | null) => void;
  setPendingMfa: (pending: PendingMfaState | null) => void;
  clearAll: () => void;
}

const INITIAL_STATE = {
  pendingInviteToken: null as string | null,
  pendingOAuth: null as PendingOAuthState | null,
  prefillEmail: null as string | null,
  postLoginRedirect: null as string | null,
  pendingMfa: null as PendingMfaState | null,
};

/**
 * Volatile RAM-only store for ephemeral auth/onboarding flow state (invite
 * tokens, OAuth PKCE verifier/state, MFA challenge, email prefill, post-login redirect).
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

  setPendingMfa: (pending) => set({ pendingMfa: pending }),

  clearAll: () => set({ ...INITIAL_STATE }),
}));
