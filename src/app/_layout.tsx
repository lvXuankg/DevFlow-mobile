import '@/global.css';
import '@/i18n';

import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useFonts } from 'expo-font';
import { Stack, useRootNavigationState, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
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
  PUSHED_STACK_OPTIONS,
  SwipeBackLayout,
  resolveAuthGuardRedirect,
} from '@/components/shell';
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

export { RootErrorBoundary as ErrorBoundary } from '@/components/error/route-error-boundary';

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

export const unstable_settings = {
  anchor: '(tabs)',
};

/** Board admin screens and the offline queue; modals and the tab groups keep their own gestures. */
function isSwipeBackRoute(routeName: string): boolean {
  return routeName.startsWith('boards/') || routeName === 'offline';
}

function RootNavigationShell({ isAppReady }: { isAppReady: boolean }) {
  const { colors } = useDevFlowTheme();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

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
    if (!isAppReady || !isNavigationReady) {
      return;
    }

    const redirectHref = resolveAuthGuardRedirect({
      isAuthenticated,
      segments,
    });

    if (redirectHref) {
      router.replace(redirectHref);
    }
  }, [isAppReady, isNavigationReady, isAuthenticated, router, segments]);

  return (
    <View style={[styles.shell, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar />
      <GlobalSyncBannerHost />
      <View style={styles.stackHost}>
        <Stack
          screenOptions={PUSHED_STACK_OPTIONS}
          screenLayout={(props) =>
            isSwipeBackRoute(props.route.name) ? (
              <SwipeBackLayout {...props} />
            ) : (
              <>{props.children}</>
            )
          }>
          <Stack.Screen name="index" options={{ animation: 'fade' }} />
          <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen
            name="tasks/[taskId]"
            options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
          />
          <Stack.Screen
            name="ai-chat"
            options={{ presentation: 'modal', animation: 'slide_from_bottom' }}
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

  // Text laid out before the fonts load keeps the fallback font's width, so Android cuts off the
  // last glyph once the real font is drawn. Native waits behind the splash screen; web still
  // renders at once because its pages are pre-rendered.
  const shouldRenderShell = isAppReady || process.env.EXPO_OS === 'web';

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
            {shouldRenderShell ? <RootNavigationShell isAppReady={isAppReady} /> : null}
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
