import { create } from 'zustand';

import { authApi, setUnauthorizedHandler } from '@/lib/api-client';
import { queryClient } from '@/lib/query-client';
import { stompClient } from '@/lib/stomp-client';
import { tokenStorage } from '@/lib/token-storage';
import { useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import type { UserSummary } from '@/types/auth';

export interface AuthState {
  user: UserSummary | null;
  isHydrated: boolean;
  isAuthenticated: boolean;
  hydrate: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

function resetPerUserState() {
  queryClient.clear();
  useWorkspaceStore.getState().reset();
  useSyncStore.getState().reset();
}

export const useAuthStore = create<AuthState>((set) => {
  setUnauthorizedHandler(() => {
    void tokenStorage.clearTokens();
    void stompClient.disconnectAndClear();
    resetPerUserState();
    set({ user: null, isAuthenticated: false, isHydrated: true });
  });

  return {
    user: null,
    isHydrated: false,
    isAuthenticated: false,

    async hydrate() {
      const { accessToken, refreshToken } = await tokenStorage.getTokens();
      if (!accessToken && !refreshToken) {
        set({ user: null, isAuthenticated: false, isHydrated: true });
        return;
      }

      try {
        const user = await authApi.getCurrentUser();
        set({ user, isAuthenticated: true, isHydrated: true });
      } catch {
        await Promise.allSettled([
          tokenStorage.clearTokens(),
          stompClient.disconnectAndClear(),
        ]);
        resetPerUserState();
        set({ user: null, isAuthenticated: false, isHydrated: true });
      }
    },

    async signIn(email, password) {
      const response = await authApi.login(email, password);
      await tokenStorage.saveTokens(response.accessToken, response.refreshToken);
      set({ user: response.user, isAuthenticated: true, isHydrated: true });
    },

    async signOut() {
      await Promise.allSettled([
        tokenStorage.clearTokens(),
        stompClient.disconnectAndClear(),
      ]);
      resetPerUserState();
      set({ user: null, isAuthenticated: false, isHydrated: true });
    },
  };
});
