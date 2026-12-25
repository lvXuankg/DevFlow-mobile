import { create } from 'zustand';

import type { MfaEnrollmentResponse } from '@/types/account';

export type MfaFlowMode = 'enroll' | 'replace';

interface MfaFlowState {
  mode: MfaFlowMode | null;
  enrollment: MfaEnrollmentResponse | null;
  recoveryCodes: string[] | null;
  /** The server ended this session when MFA was turned on, so closing must sign out. */
  sessionRevoked: boolean;
  start: (mode: MfaFlowMode) => void;
  setEnrollment: (enrollment: MfaEnrollmentResponse | null) => void;
  showRecoveryCodes: (codes: string[], sessionRevoked: boolean) => void;
  reset: () => void;
}

const IDLE = {
  mode: null,
  enrollment: null,
  recoveryCodes: null,
  sessionRevoked: false,
} as const;

/**
 * Two-factor setup state. Lives outside the security screen because turning MFA on revokes every
 * session, which can move the app to the login screen while the recovery codes are still shown.
 * Holds secrets: memory only, never persisted or logged.
 */
export const useMfaFlowStore = create<MfaFlowState>((set) => ({
  ...IDLE,
  start: (mode) => set({ ...IDLE, mode }),
  setEnrollment: (enrollment) => set({ enrollment }),
  showRecoveryCodes: (recoveryCodes, sessionRevoked) =>
    set({ recoveryCodes, sessionRevoked, enrollment: null }),
  reset: () => set({ ...IDLE }),
}));
