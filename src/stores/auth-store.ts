import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';

import { translate } from '@/i18n';
import { authApi, setUnauthorizedHandler } from '@/lib/api-client';
import { authFlowApi } from '@/lib/auth-api';
import { clearPersistedQueryCache } from '@/lib/offline-cache';
import { maskEmail } from '@/lib/password-validation';
import { ApiError } from '@/lib/problem-detail';
import { queryClient } from '@/lib/query-client';
import { stompClient } from '@/lib/stomp-client';
import { tokenStorage } from '@/lib/token-storage';
import { clearOfflineOutbox } from '@/stores/offline-outbox-store';
import { resolveMfaDeadline, usePendingAuthFlowStore } from '@/stores/pending-auth-flow-store';
import {
  clearSessionDrafts,
  handleSessionStarted,
  markSessionExpired,
  stashLiveDrafts,
} from '@/stores/session-draft-store';
import { useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import {
  isMfaRequiredResponse,
  type AuthResponse,
  type SignInResponse,
  type UserSummary,
} from '@/types/auth';

const BIOMETRIC_ENABLED_KEY = 'devflow_biometric_enabled';
const LAST_PROFILE_KEY = 'devflow_last_profile';
const BEFORE_SIGN_OUT_TIMEOUT_MS = 2_500;
const LOGOUT_TIMEOUT_MS = 2_500;

const isWeb = process.env.EXPO_OS === 'web';

export type AuthStatus = 'hydrating' | 'authenticated' | 'locked' | 'unauthenticated';

export type BiometricUnlockFailureReason =
  | 'unavailable'
  | 'not_enrolled'
  | 'cancelled'
  | 'failed';

export interface BiometricUnlockResult {
  ok: boolean;
  reason?: BiometricUnlockFailureReason;
}

export interface SignOutOptions {
  callBackendLogout?: boolean;
  resetWorkspace?: boolean;
}

interface StoredLastProfile {
  maskedEmail: string;
  displayName: string;
  avatarUrl: string | null;
}

export type SignInOutcome = 'signed_in' | 'mfa_required';

export interface AuthState {
  status: AuthStatus;
  user: UserSummary | null;
  isHydrated: boolean;
  isAuthenticated: boolean;
  isLocked: boolean;
  biometricEnabled: boolean;
  lastMaskedEmail: string | null;
  lastDisplayName: string | null;
  lastAvatarUrl: string | null;
  hydrate: () => Promise<void>;
  /** Best-effort reload of `/auth/me` after recovering from an offline cold start. */
  refreshCurrentUser: () => Promise<void>;
  setSession: (response: AuthResponse) => Promise<void>;
  /** Applies an updated profile of the signed-in user without touching tokens. */
  updateUser: (user: UserSummary) => Promise<void>;
  /**
   * Finishes any sign-in response: saves the session, or keeps the MFA challenge in RAM when the
   * backend still needs a second factor (no token is written in that case).
   */
  completeSignIn: (response: SignInResponse) => Promise<SignInOutcome>;
  signIn: (
    email: string,
    password: string,
    turnstileToken?: string | null,
  ) => Promise<SignInOutcome>;
  signOut: (options?: SignOutOptions) => Promise<void>;
  switchAccount: () => Promise<void>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  lockApp: () => void;
  unlockWithBiometric: () => Promise<BiometricUnlockResult>;
}

type BeforeSignOutHook = () => Promise<void>;
type PerUserResetHook = () => void;

const beforeSignOutHooks = new Set<BeforeSignOutHook>();
const perUserResetHooks = new Set<PerUserResetHook>();

/**
 * Registers a best-effort async hook executed BEFORE tokens are cleared on
 * user-initiated `signOut()` / `switchAccount()` (e.g. push token unregister).
 * Returns an unsubscribe function.
 */
export function registerBeforeSignOutHook(hook: BeforeSignOutHook): () => void {
  beforeSignOutHooks.add(hook);
  return () => {
    beforeSignOutHooks.delete(hook);
  };
}

/**
 * Registers a synchronous reset hook executed inside `resetPerUserState()` on
 * sign-out or 401 refresh failure (avoids circular imports from auth-store).
 * Returns an unsubscribe function.
 */
export function registerPerUserResetHook(hook: PerUserResetHook): () => void {
  perUserResetHooks.add(hook);
  return () => {
    perUserResetHooks.delete(hook);
  };
}

async function runBeforeSignOutHooks(): Promise<void> {
  const hooks = [...beforeSignOutHooks];
  if (hooks.length === 0) {
    return;
  }

  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  const runAll = Promise.allSettled(
    hooks.map(async (hook) => {
      try {
        await hook();
      } catch {
        // Logout must always complete even when hooks fail offline.
      }
    }),
  );
  const timeoutPromise = new Promise<void>((resolve) => {
    timeoutId = setTimeout(resolve, BEFORE_SIGN_OUT_TIMEOUT_MS);
  });

  try {
    await Promise.race([runAll, timeoutPromise]);
  } finally {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
  }
}

async function readMetaItem(key: string): Promise<string | null> {
  try {
    if (isWeb) {
      return typeof globalThis.localStorage !== 'undefined'
        ? globalThis.localStorage.getItem(key)
        : null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeMetaItem(key: string, value: string): Promise<void> {
  try {
    if (isWeb) {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore storage failures for non-secret auth display metadata.
  }
}

async function deleteMetaItem(key: string): Promise<void> {
  try {
    if (isWeb) {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore storage failures during cleanup.
  }
}

async function readBiometricEnabled(): Promise<boolean> {
  const raw = await readMetaItem(BIOMETRIC_ENABLED_KEY);
  return raw === 'true';
}

async function readLastProfile(): Promise<StoredLastProfile | null> {
  const raw = await readMetaItem(LAST_PROFILE_KEY);
  if (!raw) {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (
      typeof parsed.maskedEmail === 'string' &&
      typeof parsed.displayName === 'string'
    ) {
      return {
        maskedEmail: parsed.maskedEmail,
        displayName: parsed.displayName,
        avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : null,
      };
    }
  } catch {
    // Ignore corrupted metadata JSON.
  }
  return null;
}

function toLastProfile(user: UserSummary): StoredLastProfile {
  return {
    maskedEmail: maskEmail(user.email),
    displayName: user.fullName,
    avatarUrl: user.avatarUrl,
  };
}

async function persistLastProfile(profile: StoredLastProfile): Promise<void> {
  await writeMetaItem(LAST_PROFILE_KEY, JSON.stringify(profile));
}

function resetPerUserState(resetWorkspace = true): void {
  usePendingAuthFlowStore.getState().clearAll();
  queryClient.clear();
  // M-019: never leak the persisted read cache or queued offline writes across accounts.
  void clearPersistedQueryCache();
  void clearOfflineOutbox();
  if (resetWorkspace) {
    useWorkspaceStore.getState().reset();
  }
  useSyncStore.getState().reset();
  for (const hook of [...perUserResetHooks]) {
    try {
      hook();
    } catch {
      // Never block sign-out or 401 cleanup if an optional reset hook throws.
    }
  }
}

export const useAuthStore = create<AuthState>((set, get) => {
  setUnauthorizedHandler(() => {
    // Late 401s after a sign-out are not an expired session.
    if (get().status !== 'unauthenticated') {
      markSessionExpired(get().user?.id);
    }
    void tokenStorage.clearTokens();
    void stompClient.disconnectAndClear();
    resetPerUserState(true);
    set({
      status: 'unauthenticated',
      user: null,
      isAuthenticated: false,
      isLocked: false,
      isHydrated: true,
    });
  });

  return {
    status: 'hydrating',
    user: null,
    isHydrated: false,
    isAuthenticated: false,
    isLocked: false,
    biometricEnabled: false,
    lastMaskedEmail: null,
    lastDisplayName: null,
    lastAvatarUrl: null,

    async hydrate() {
      const [{ accessToken, refreshToken }, biometricEnabled, lastProfile] =
        await Promise.all([
          tokenStorage.getTokens(),
          readBiometricEnabled(),
          readLastProfile(),
        ]);

      const profileState = {
        biometricEnabled,
        lastMaskedEmail: lastProfile?.maskedEmail ?? null,
        lastDisplayName: lastProfile?.displayName ?? null,
        lastAvatarUrl: lastProfile?.avatarUrl ?? null,
      };

      if (!accessToken && !refreshToken) {
        set({
          ...profileState,
          status: 'unauthenticated',
          user: null,
          isAuthenticated: false,
          isLocked: false,
          isHydrated: true,
        });
        return;
      }

      if (biometricEnabled) {
        set({
          ...profileState,
          status: 'locked',
          user: null,
          isAuthenticated: false,
          isLocked: true,
          isHydrated: true,
        });
        return;
      }

      try {
        const user = await authApi.getCurrentUser();
        const profile = toLastProfile(user);
        await persistLastProfile(profile);
        set({
          biometricEnabled,
          lastMaskedEmail: profile.maskedEmail,
          lastDisplayName: profile.displayName,
          lastAvatarUrl: profile.avatarUrl,
          status: 'authenticated',
          user,
          isAuthenticated: true,
          isLocked: false,
          isHydrated: true,
        });
      } catch (error) {
        const isAuthRejected =
          error instanceof ApiError && (error.status === 401 || error.status === 403);
        if (!isAuthRejected) {
          // Keep tokens, persisted query cache, and offline outbox intact across offline/5xx launches.
          useSyncStore.getState().setSyncState('offline');
          set({
            ...profileState,
            status: 'authenticated',
            user: lastProfile
              ? {
                  id: '',
                  email: lastProfile.maskedEmail,
                  fullName: lastProfile.displayName,
                  avatarUrl: lastProfile.avatarUrl,
                }
              : null,
            isAuthenticated: true,
            isLocked: false,
            isHydrated: true,
          });
          return;
        }
        await Promise.allSettled([
          tokenStorage.clearTokens(),
          stompClient.disconnectAndClear(),
        ]);
        resetPerUserState(true);
        set({
          ...profileState,
          status: 'unauthenticated',
          user: null,
          isAuthenticated: false,
          isLocked: false,
          isHydrated: true,
        });
      }
    },

    async refreshCurrentUser() {
      if (!get().isAuthenticated) {
        return;
      }
      try {
        const user = await authApi.getCurrentUser();
        const profile = toLastProfile(user);
        await persistLastProfile(profile);
        if (!get().isAuthenticated) {
          return;
        }
        set({
          user,
          lastMaskedEmail: profile.maskedEmail,
          lastDisplayName: profile.displayName,
          lastAvatarUrl: profile.avatarUrl,
        });
      } catch (error) {
        const isAuthRejected =
          error instanceof ApiError && (error.status === 401 || error.status === 403);
        if (!isAuthRejected) {
          return;
        }
        await Promise.allSettled([
          tokenStorage.clearTokens(),
          stompClient.disconnectAndClear(),
        ]);
        resetPerUserState(true);
        set({
          status: 'unauthenticated',
          user: null,
          isAuthenticated: false,
          isLocked: false,
          isHydrated: true,
        });
      }
    },

    async setSession(response) {
      const profile = toLastProfile(response.user);
      await Promise.all([
        tokenStorage.saveTokens(response.accessToken, response.refreshToken),
        persistLastProfile(profile),
      ]);
      handleSessionStarted(response.user.id);
      set({
        status: 'authenticated',
        user: response.user,
        isAuthenticated: true,
        isLocked: false,
        isHydrated: true,
        lastMaskedEmail: profile.maskedEmail,
        lastDisplayName: profile.displayName,
        lastAvatarUrl: profile.avatarUrl,
      });
    },

    async updateUser(user) {
      if (get().user?.id !== user.id) {
        return;
      }
      const profile = toLastProfile(user);
      set({
        user,
        lastMaskedEmail: profile.maskedEmail,
        lastDisplayName: profile.displayName,
        lastAvatarUrl: profile.avatarUrl,
      });
      await persistLastProfile(profile);
    },

    async completeSignIn(response) {
      const pendingStore = usePendingAuthFlowStore.getState();
      if (isMfaRequiredResponse(response)) {
        pendingStore.setPendingMfa({
          challenge: response.challenge,
          expiresAtMs: resolveMfaDeadline(response.expiresAt),
        });
        return 'mfa_required';
      }
      await get().setSession(response);
      pendingStore.setPendingMfa(null);
      return 'signed_in';
    },

    async signIn(email, password, turnstileToken) {
      const response = await authFlowApi.login({ email, password, turnstileToken });
      return get().completeSignIn(response);
    },

    async signOut(options) {
      const callBackendLogout = options?.callBackendLogout ?? true;
      const resetWorkspace = options?.resetWorkspace ?? true;

      const { refreshToken } = await tokenStorage.getTokens();
      await runBeforeSignOutHooks();

      if (callBackendLogout) {
        await authFlowApi
          .logout(refreshToken ?? undefined, { timeoutMs: LOGOUT_TIMEOUT_MS })
          .catch(() => {});
      }

      await Promise.allSettled([
        tokenStorage.clearTokens(),
        stompClient.disconnectAndClear(),
      ]);
      resetPerUserState(resetWorkspace);
      clearSessionDrafts();
      set({
        status: 'unauthenticated',
        user: null,
        isAuthenticated: false,
        isLocked: false,
        isHydrated: true,
      });
    },

    async switchAccount() {
      await get().signOut({ callBackendLogout: true, resetWorkspace: true });
      await Promise.allSettled([
        deleteMetaItem(BIOMETRIC_ENABLED_KEY),
        deleteMetaItem(LAST_PROFILE_KEY),
      ]);
      set({
        biometricEnabled: false,
        lastMaskedEmail: null,
        lastDisplayName: null,
        lastAvatarUrl: null,
      });
    },

    async setBiometricEnabled(enabled) {
      await writeMetaItem(BIOMETRIC_ENABLED_KEY, enabled ? 'true' : 'false');
      set({ biometricEnabled: enabled });
    },

    lockApp() {
      if (!get().isAuthenticated) {
        return;
      }
      stashLiveDrafts(get().user?.id);
      set({
        status: 'locked',
        user: null,
        isAuthenticated: false,
        isLocked: true,
      });
    },

    async unlockWithBiometric() {
      if (isWeb) {
        return { ok: false, reason: 'unavailable' };
      }

      try {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        if (!hasHardware) {
          return { ok: false, reason: 'unavailable' };
        }

        const isEnrolled = await LocalAuthentication.isEnrolledAsync();
        if (!isEnrolled) {
          return { ok: false, reason: 'not_enrolled' };
        }

        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: translate('auth.biometric.promptMessage'),
          cancelLabel: translate('common.cancel'),
          disableDeviceFallback: false,
        });

        if (!result.success) {
          if (
            result.error === 'user_cancel' ||
            result.error === 'system_cancel' ||
            result.error === 'app_cancel'
          ) {
            return { ok: false, reason: 'cancelled' };
          }
          if (result.error === 'not_enrolled') {
            return { ok: false, reason: 'not_enrolled' };
          }
          if (result.error === 'not_available') {
            return { ok: false, reason: 'unavailable' };
          }
          return { ok: false, reason: 'failed' };
        }

        const { accessToken, refreshToken } = await tokenStorage.getTokens();
        if (!accessToken && !refreshToken) {
          resetPerUserState(true);
          set({
            status: 'unauthenticated',
            user: null,
            isAuthenticated: false,
            isLocked: false,
            isHydrated: true,
          });
          return { ok: false, reason: 'failed' };
        }

        const user = await authApi.getCurrentUser();
        const profile = toLastProfile(user);
        await persistLastProfile(profile);
        set({
          status: 'authenticated',
          user,
          isAuthenticated: true,
          isLocked: false,
          isHydrated: true,
          lastMaskedEmail: profile.maskedEmail,
          lastDisplayName: profile.displayName,
          lastAvatarUrl: profile.avatarUrl,
        });
        return { ok: true };
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          await Promise.allSettled([
            tokenStorage.clearTokens(),
            stompClient.disconnectAndClear(),
          ]);
          resetPerUserState(true);
          set({
            status: 'unauthenticated',
            user: null,
            isAuthenticated: false,
            isLocked: false,
            isHydrated: true,
          });
        }
        return { ok: false, reason: 'failed' };
      }
    },
  };
});
