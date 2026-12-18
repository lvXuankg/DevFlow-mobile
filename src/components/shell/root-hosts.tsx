import { useSegments } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SyncBanner, UndoToast } from '@/components/molecules';
import { getIntlLocale, type AppLocale } from '@/i18n';
import { stompClient } from '@/lib/stomp-client';
import { useLocaleStore } from '@/stores/locale-store';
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

/**
 * Root-level global `SyncBanner` host wired to `useSyncStore` and `stompClient.reconnectNow()`.
 * Automatically hidden when online (`hideWhenOnline`) so it adds zero layout chrome in healthy state.
 */
export function GlobalSyncBannerHost() {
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
