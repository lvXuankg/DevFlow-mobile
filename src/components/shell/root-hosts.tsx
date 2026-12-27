import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRootNavigationState, useRouter, useSegments, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { UndoToast } from '@/components/molecules';
import { OfflineSyncBanner, resolveOfflineBannerMode } from '@/components/offline/sync-banner';
import { applyRealtimeNotificationToCache } from '@/lib/notifications-realtime';
import { runOutboxSync } from '@/lib/offline-sync-engine';
import {
  resolvePushNotificationRoute,
  unregisterCurrentPushDevice,
} from '@/lib/push-notifications';
import { stompClient } from '@/lib/stomp-client';
import { registerBeforeSignOutHook, useAuthStore } from '@/stores/auth-store';
import { useNotificationSnoozeStore } from '@/stores/notification-snooze-store';
import { useSyncStore } from '@/stores/sync-store';
import { SPACING, useDevFlowTheme } from '@/theme';

function useRootRuntimeHosts(): void {
  const queryClient = useQueryClient();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const syncState = useSyncStore((state) => state.syncState);
  const isLocked = useAuthStore((state) => {
    const authState = state as typeof state & {
      isLocked?: boolean;
      status?: string;
    };
    return authState.isLocked === true || authState.status === 'locked';
  });

  const isNavigationReady = Boolean(rootNavigationState?.key);
  const isNavigationReadyRef = useRef(isNavigationReady);
  const pendingPushRouteRef = useRef<Href | null>(null);
  const previousAuthenticatedRef = useRef(isAuthenticated);
  const previousSyncStateRef = useRef(syncState);

  useEffect(() => {
    isNavigationReadyRef.current = isNavigationReady;
  }, [isNavigationReady]);

  useEffect(() => {
    if (previousAuthenticatedRef.current && !isAuthenticated) {
      pendingPushRouteRef.current = null;
    }
    previousAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated]);

  useEffect(() => {
    const previousSyncState = previousSyncStateRef.current;
    previousSyncStateRef.current = syncState;
    const recovered =
      (previousSyncState === 'offline' || previousSyncState === 'error') &&
      syncState === 'online';
    if (!recovered || !isAuthenticated || isLocked) {
      return;
    }
    if (!useAuthStore.getState().user?.id) {
      void useAuthStore.getState().refreshCurrentUser();
    }
    void queryClient.refetchQueries({
      type: 'active',
      predicate: (query) => query.state.status === 'error',
    });
    void runOutboxSync({ trigger: 'reconnect' });
  }, [isAuthenticated, isLocked, queryClient, syncState]);

  useEffect(() => {
    return registerBeforeSignOutHook(async () => {
      try {
        await unregisterCurrentPushDevice();
      } finally {
        useNotificationSnoozeStore.getState().clearAll();
      }
    });
  }, []);

  useEffect(() => {
    if (!isNavigationReady || !isLocked) {
      return;
    }
    // Typed routes narrow this tuple only when `.expo/types` exists, which is not the case on CI.
    const [group, screen] = segments as readonly string[];
    if (group === '(auth)' && screen === 'biometric-lock') {
      return;
    }
    router.replace('/(auth)/biometric-lock');
  }, [isLocked, isNavigationReady, router, segments]);

  useEffect(() => {
    if (!isAuthenticated || isLocked) {
      return;
    }
    return stompClient.subscribeNotifications((message) => {
      applyRealtimeNotificationToCache(queryClient, message);
    });
  }, [isAuthenticated, isLocked, queryClient]);

  useEffect(() => {
    if (
      process.env.EXPO_OS === 'web' ||
      typeof Notifications.addNotificationResponseReceivedListener !== 'function'
    ) {
      return;
    }

    let subscription: { remove: () => void } | null = null;
    try {
      subscription = Notifications.addNotificationResponseReceivedListener(
        (response) => {
          const rawData = response?.notification?.request?.content?.data;
          const data =
            typeof rawData === 'object' && rawData !== null && !Array.isArray(rawData)
              ? (rawData as Record<string, unknown>)
              : null;
          const targetRoute = resolvePushNotificationRoute(data);

          const authState = useAuthStore.getState() as {
            isAuthenticated: boolean;
            isLocked?: boolean;
            status?: string;
          };
          const currentlyLocked =
            authState.isLocked === true || authState.status === 'locked';

          if (
            !authState.isAuthenticated ||
            currentlyLocked ||
            !isNavigationReadyRef.current
          ) {
            pendingPushRouteRef.current = targetRoute;
            return;
          }

          router.push(targetRoute);
        },
      );
    } catch {
      // Gracefully ignore platforms where notification listeners are unavailable.
    }

    return () => {
      subscription?.remove();
    };
  }, [router]);

  useEffect(() => {
    if (
      !isAuthenticated ||
      isLocked ||
      !isNavigationReady ||
      !pendingPushRouteRef.current
    ) {
      return;
    }
    const targetRoute = pendingPushRouteRef.current;
    pendingPushRouteRef.current = null;
    router.push(targetRoute);
  }, [isAuthenticated, isLocked, isNavigationReady, router]);
}

/**
 * Root-level global `SyncBanner` host wired to `useSyncStore` and `stompClient.reconnectNow()`.
 * Also mounts root runtime hosts (before-sign-out hook, STOMP notifications, push tap routing,
 * and biometric lock gate). Automatically hides banner chrome when online.
 */
export function GlobalSyncBannerHost() {
  useRootRuntimeHosts();

  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const syncState = useSyncStore((state) => state.syncState);
  const attentionCount = useSyncStore((state) => state.attentionCount);

  const mode = resolveOfflineBannerMode(syncState, attentionCount);
  if (mode === 'hidden') {
    return null;
  }

  const topBackdropColor = mode === 'offline' ? colors.warningBg : colors.dangerBg;

  return (
    <View
      testID="global-sync-banner-wrapper"
      style={[
        styles.bannerWrapper,
        {
          paddingTop: insets.top,
          backgroundColor: topBackdropColor,
        },
      ]}>
      <OfflineSyncBanner testID="global-sync-banner" />
    </View>
  );
}

/**
 * Root-level global `UndoToast` overlay driven by `useSyncStore((s) => s.undoToast)`.
 * Positioned cleanly above bottom safe-area insets (and above the floating tab bar when in `(tabs)`).
 */
export function GlobalUndoToastHost() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const undoToast = useSyncStore((state) => state.undoToast);
  const dismissUndoToast = useSyncStore((state) => state.dismissUndoToast);

  if (!undoToast) {
    return null;
  }

  const inTabs = segments[0] === '(tabs)';
  const bottomInset = Math.max(insets.bottom, SPACING.md);
  const bottomOffset = inTabs ? bottomInset + 76 : bottomInset + SPACING.sm;

  return (
    <View
      pointerEvents="box-none"
      testID="global-undo-toast-host"
      style={[
        styles.toastOverlay,
        {
          bottom: bottomOffset,
        },
      ]}>
      <UndoToast
        visible
        message={undoToast.message}
        actionLabel={undoToast.actionLabel ?? t('sync.undo')}
        durationMs={undoToast.durationMs}
        onUndo={() => {
          const current = undoToast;
          dismissUndoToast(current.id);
          void current.onUndo();
        }}
        onDismiss={() => {
          const current = undoToast;
          dismissUndoToast(current.id);
          current.onDismiss?.();
        }}
        testID="global-undo-toast"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bannerWrapper: {
    width: '100%',
  },
  toastOverlay: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
    zIndex: 50,
  },
});
