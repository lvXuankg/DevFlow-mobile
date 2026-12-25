import '@/global.css';
import '@/i18n';

import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import * as Linking from 'expo-linking';
import { Stack, useRootNavigationState, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BiometricAppLockObserver } from '@/components/account';
import { AppStatusBar } from '@/components/molecules';
import { GlobalOutboxSheetHost } from '@/components/offline';
import {
  GlobalSyncBannerHost,
  GlobalUndoToastHost,
  MfaFlowHost,
  navigateToParsedDeepLink,
  resolveAuthGuardRedirect,
} from '@/components/shell';
import { parseDeepLink, type ParsedDeepLink } from '@/lib/deep-links';
import { isGitHubAccountFlowInFlight } from '@/lib/github-account-flow';
import { clearPersistedQueryCache, offlinePersistOptions } from '@/lib/offline-cache';
import { startOfflineSyncEngine } from '@/lib/offline-sync-engine';
import { queryClient } from '@/lib/query-client';
import { stompClient } from '@/lib/stomp-client';
import { resetAiChatStore } from '@/stores/ai-chat-store';
import { registerPerUserResetHook, useAuthStore } from '@/stores/auth-store';
import { resetDiscoveryStore } from '@/stores/discovery-store';
import { useLocaleStore } from '@/stores/locale-store';
import { registerAccountWipeHook, useSecurityStore } from '@/stores/security-store';
import { useThemeStore } from '@/stores/theme-store';
import { DEVFLOW_FONTS, DevFlowThemeProvider, useDevFlowTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * Guards the restore/sign-out race: if the persisted cache finishes restoring after auth
 * resolved to signed-out, drop it so no previous user's data stays in memory.
 */
function handlePersistedCacheRestored(): void {
  const { isHydrated, isAuthenticated } = useAuthStore.getState();
  if (isHydrated && !isAuthenticated) {
    queryClient.clear();
    void clearPersistedQueryCache();
  }
}

function resetPhase4EphemeralStores(): void {
  resetDiscoveryStore();
  resetAiChatStore();
}

function resetPhase4PerUserStores(): void {
  useSecurityStore.getState().reset();
  resetDiscoveryStore();
  resetAiChatStore();
}

function RootNavigationShell({ isAppReady }: { isAppReady: boolean }) {
  const { colors } = useDevFlowTheme();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  const pendingDeepLinkRef = useRef<ParsedDeepLink | null>(null);
  const [deepLinkRevision, setDeepLinkRevision] = useState(0);
  const previousAuthenticatedRef = useRef(isAuthenticated);

  const isNavigationReady = Boolean(rootNavigationState?.key);

  useEffect(() => {
    const stopLifecycle = stompClient.startLifecycleListeners(queryClient);
    const stopOfflineSync = startOfflineSyncEngine(queryClient);
    return () => {
      stopLifecycle();
      stopOfflineSync();
    };
  }, []);

  useEffect(() => {
    if (!isAppReady) {
      return;
    }
    if (isAuthenticated) {
      void stompClient.connect();
    } else {
      void stompClient.disconnectAndClear();
    }
  }, [isAppReady, isAuthenticated]);

  useEffect(() => {
    if (previousAuthenticatedRef.current && !isAuthenticated) {
      pendingDeepLinkRef.current = null;
    }
    previousAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    let active = true;

    const handleIncomingUrl = (rawUrl: string | null) => {
      if (!active || !rawUrl || isGitHubAccountFlowInFlight()) {
        return;
      }
      const parsed = parseDeepLink(rawUrl);
      if (!parsed) {
        return;
      }
      pendingDeepLinkRef.current = parsed;
      setDeepLinkRevision((rev) => rev + 1);
    };

    void Linking.getInitialURL()
      .then((initialUrl) => {
        handleIncomingUrl(initialUrl);
      })
      .catch(() => {});

    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleIncomingUrl(url);
    });

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!isAppReady || !isNavigationReady) {
      return;
    }

    const pending = pendingDeepLinkRef.current;
    if (pending && (!pending.requiresAuth || isAuthenticated)) {
      pendingDeepLinkRef.current = null;
      navigateToParsedDeepLink(pending, router, {
        inAuthGroup: segments[0] === '(auth)',
      });
      return;
    }

    const redirectHref = resolveAuthGuardRedirect({
      isAuthenticated,
      segments,
    });

    if (redirectHref) {
      router.replace(redirectHref);
    }
  }, [isAppReady, isNavigationReady, isAuthenticated, deepLinkRevision, router, segments]);

  return (
    <View style={[styles.shell, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar />
      <GlobalSyncBannerHost />
      <View style={styles.stackHost}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="tasks/[taskId]"
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen
            name="ai-chat"
            options={{ presentation: 'modal' }}
          />
          <Stack.Screen name="offline" />
          <Stack.Screen name="dev/error-gallery" />
          <Stack.Screen name="dev-kit" />
        </Stack>
      </View>
      <BiometricAppLockObserver />
      <GlobalOutboxSheetHost />
      <GlobalUndoToastHost />
      <MfaFlowHost />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(DEVFLOW_FONTS);
  const hydrateTheme = useThemeStore((state) => state.hydrate);
  const isThemeHydrated = useThemeStore((state) => state.isHydrated);
  const hydrateLocale = useLocaleStore((state) => state.hydrate);
  const isLocaleHydrated = useLocaleStore((state) => state.isHydrated);
  const hydrateAuth = useAuthStore((state) => state.hydrate);
  const isAuthHydrated = useAuthStore((state) => state.isHydrated);

  useEffect(() => {
    const unregisterWipe = registerAccountWipeHook(resetPhase4EphemeralStores);
    const unregisterPerUserReset = registerPerUserResetHook(resetPhase4PerUserStores);
    return () => {
      unregisterWipe();
      unregisterPerUserReset();
    };
  }, []);

  useEffect(() => {
    void hydrateTheme();
    void hydrateLocale();
    void hydrateAuth();
  }, [hydrateTheme, hydrateLocale, hydrateAuth]);

  const isAppReady =
    (fontsLoaded || Boolean(fontError)) &&
    isThemeHydrated &&
    isLocaleHydrated &&
    isAuthHydrated;

  useEffect(() => {
    if (isAppReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isAppReady]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <PersistQueryClientProvider
          client={queryClient}
          persistOptions={offlinePersistOptions}
          onSuccess={handlePersistedCacheRestored}>
          <DevFlowThemeProvider>
            <RootNavigationShell isAppReady={isAppReady} />
          </DevFlowThemeProvider>
        </PersistQueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  shell: {
    flex: 1,
  },
  stackHost: {
    flex: 1,
  },
});
