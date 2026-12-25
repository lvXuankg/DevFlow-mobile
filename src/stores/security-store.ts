import { create } from 'zustand';

import {
  clearSecurityConfig,
  isAutoLockTimeoutKey,
  readSecurityConfig,
  saveAutoLockTimeout,
  saveProtectSecretsFlag,
  shouldLockAfterBackground,
} from '@/lib/biometric-lock';
import { clearPersistedQueryCache } from '@/lib/offline-cache';
import { queryClient } from '@/lib/query-client';
import { stompClient } from '@/lib/stomp-client';
import { tokenStorage } from '@/lib/token-storage';
import { useAuthStore } from '@/stores/auth-store';
import { clearOfflineOutbox } from '@/stores/offline-outbox-store';
import { usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import { useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import type { AutoLockTimeoutKey } from '@/types/account';

export interface SecurityStoreState {
  biometricEnabled: boolean;
  autoLockTimeout: AutoLockTimeoutKey;
  requireBiometricForSecrets: boolean;
  backgroundedAtMs: number | null;
  isLocked: boolean;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  setAutoLockTimeout: (timeout: AutoLockTimeoutKey) => Promise<void>;
  setRequireBiometricForSecrets: (enabled: boolean) => Promise<void>;
  recordBackgrounded: (timestampMs?: number) => void;
  evaluateForegroundLock: (nowMs?: number) => boolean;
  setLocked: (locked: boolean) => void;
  reset: () => void;
}

const INITIAL_SECURITY_STATE = {
  biometricEnabled: false,
  autoLockTimeout: '5m' as AutoLockTimeoutKey,
  requireBiometricForSecrets: false,
  backgroundedAtMs: null as number | null,
  isLocked: false,
  isHydrated: false,
};

export const useSecurityStore = create<SecurityStoreState>((set, get) => ({
  ...INITIAL_SECURITY_STATE,

  async hydrate() {
    const config = await readSecurityConfig();
    const authBiometricEnabled = useAuthStore.getState().biometricEnabled;
    const authLocked = useAuthStore.getState().isLocked;

    set({
      biometricEnabled: authBiometricEnabled,
      autoLockTimeout: config.autoLockTimeout,
      requireBiometricForSecrets: config.requireBiometricForSecrets,
      isLocked: authLocked,
      isHydrated: true,
    });
  },

  async setBiometricEnabled(enabled) {
    await useAuthStore.getState().setBiometricEnabled(enabled);
    set({
      biometricEnabled: enabled,
      ...(enabled ? {} : { backgroundedAtMs: null, isLocked: false }),
    });
  },

  async setAutoLockTimeout(timeout) {
    if (!isAutoLockTimeoutKey(timeout)) {
      return;
    }
    set({ autoLockTimeout: timeout });
    await saveAutoLockTimeout(timeout);
  },

  async setRequireBiometricForSecrets(enabled) {
    set({ requireBiometricForSecrets: enabled });
    await saveProtectSecretsFlag(enabled);
  },

  recordBackgrounded(timestampMs = Date.now()) {
    set({ backgroundedAtMs: timestampMs });
  },

  evaluateForegroundLock(nowMs = Date.now()) {
    const state = get();
    const authState = useAuthStore.getState();
    const enabled = state.biometricEnabled || authState.biometricEnabled;
    const shouldLock =
      authState.isAuthenticated &&
      shouldLockAfterBackground({
        biometricEnabled: enabled,
        backgroundedAtMs: state.backgroundedAtMs,
        nowMs,
        timeoutKey: state.autoLockTimeout,
      });

    set({ backgroundedAtMs: null });
    if (shouldLock) {
      set({ isLocked: true });
      authState.lockApp();
      return true;
    }
    return false;
  },

  setLocked(locked) {
    set({ isLocked: locked });
  },

  reset() {
    set({ ...INITIAL_SECURITY_STATE, isHydrated: true });
  },
}));

type ExtraResetHook = () => void;
const extraAccountWipeHooks = new Set<ExtraResetHook>();

/**
 * Allows peer modules (e.g. `resetDiscoveryStore`, `resetAiChatStore`) to plug
 * into GDPR erasure / full local account wipe without creating cross-slice imports.
 */
export function registerAccountWipeHook(hook: ExtraResetHook): () => void {
  extraAccountWipeHooks.add(hook);
  return () => {
    extraAccountWipeHooks.delete(hook);
  };
}

/**
 * Full local account data wipe executed after GDPR `DELETE /api/v1/auth/me` (204)
 * or full account reset. Clears SecureStore tokens, biometric/security flags,
 * TanStack Query cache, STOMP connection, and all per-user Zustand stores.
 */
export async function wipeAllLocalAccountData(
  additionalResets?: readonly ExtraResetHook[],
): Promise<void> {
  await Promise.allSettled([
    tokenStorage.clearTokens(),
    clearSecurityConfig(),
    stompClient.disconnectAndClear(),
    clearPersistedQueryCache(),
    clearOfflineOutbox(),
  ]);

  queryClient.clear();
  usePendingAuthFlowStore.getState().clearAll();
  useWorkspaceStore.getState().reset();
  useSyncStore.getState().reset();
  useSecurityStore.getState().reset();

  for (const hook of [...extraAccountWipeHooks, ...(additionalResets ?? [])]) {
    try {
      hook();
    } catch {
      // Never block GDPR cleanup if an optional reset hook throws.
    }
  }

  // Tokens were already cleared above; avoid redundant unauthenticated /logout call.
  await useAuthStore.getState().signOut({ callBackendLogout: false, resetWorkspace: true }).catch(() => {});
  useAuthStore.setState({
    status: 'unauthenticated',
    user: null,
    isAuthenticated: false,
    isLocked: false,
    isHydrated: true,
    biometricEnabled: false,
    lastMaskedEmail: null,
    lastDisplayName: null,
    lastAvatarUrl: null,
  });
}
