import { useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { useRootNavigationState, useRouter, useSegments, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SyncBanner, UndoToast } from '@/components/molecules';
import { getIntlLocale, type AppLocale } from '@/i18n';
import { applyRealtimeNotificationToCache } from '@/lib/notifications-realtime';
import {
  resolvePushNotificationRoute,
  unregisterCurrentPushDevice,
} from '@/lib/push-notifications';
import { stompClient } from '@/lib/stomp-client';
import { registerBeforeSignOutHook, useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useNotificationSnoozeStore } from '@/stores/notification-snooze-store';
import { useSyncStore } from '@/stores/sync-store';
import { SPACING, useDevFlowTheme } from '@/theme';

function formatSyncTime(isoTimestamp: string | null, locale: AppLocale): string | undefined {
  if (!isoTimestamp) {
    return undefined;
  }
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }

  try {
    return new Intl.DateTimeFormat(getIntlLocale(locale), {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(parsed);
  } catch {
    const hours = String(parsed.getHours()).padStart(2, '0');
    const minutes = String(parsed.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }
}

function useRootRuntimeHosts(): void {
  const queryClient = useQueryClient();
  const router = useRouter();
  const segments = useSegments();
  const rootNavigationState = useRootNavigationState();

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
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
    if (segments[0] === '(auth)' && segments[1] === 'biometric-lock') {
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
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const locale = useLocaleStore((state) => state.locale);
  const syncState = useSyncStore((state) => state.syncState);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);

  if (syncState === 'online') {
    return null;
  }

  const formattedTime = formatSyncTime(lastSyncedAt, locale);

  const bannerMessage = (() => {
    if (syncState === 'offline') {
      const base = formattedTime
        ? t('sync.offlineWithTime', { time: formattedTime })
        : t('sync.offline');
      return pendingCount > 0 ? `${base} (${pendingCount})` : base;
    }
    return t('sync.reconnecting');
  })();

  const topBackdropColor =
    syncState === 'offline' ? colors.warningBg : colors.dangerBg;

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
      <SyncBanner
        state={syncState}
        pendingCount={pendingCount}
        lastSyncedAt={formattedTime}
        message={bannerMessage}
        retryLabel={t('sync.retry')}
        hideWhenOnline
        onRetry={() => {
          void stompClient.reconnectNow();
        }}
        testID="global-sync-banner"
      />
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
