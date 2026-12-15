import { create } from 'zustand';

import { authApi, setUnauthorizedHandler } from '@/lib/api-client';
import { queryClient } from '@/lib/query-client';
import { tokenStorage } from '@/lib/token-storage';
import type { UserSummary } from '@/types/auth';

interface AuthState {
  user: UserSummary | null;
  isHydrated: boolean;
  isAuthenticated: boolean;
  hydrate: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => {
  setUnauthorizedHandler(() => {
    queryClient.clear();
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
        await tokenStorage.clearTokens();
        set({ user: null, isAuthenticated: false, isHydrated: true });
      }
    },

    async signIn(email, password) {
      const response = await authApi.login(email, password);
      await tokenStorage.saveTokens(response.accessToken, response.refreshToken);
      set({ user: response.user, isAuthenticated: true, isHydrated: true });
    },

    async signOut() {
      await tokenStorage.clearTokens();
      queryClient.clear();
      set({ user: null, isAuthenticated: false, isHydrated: true });
    },
  };
});
