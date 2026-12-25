import { useRouter } from 'expo-router';
import type { StyleProp, ViewStyle } from 'react-native';

import { SyncBanner, type SyncBannerState } from '@/components/molecules';
import { useOfflineCopy } from '@/i18n/offline-copy';
import { runOutboxSync } from '@/lib/offline-sync-engine';
import { stompClient } from '@/lib/stomp-client';
import { useLocaleStore } from '@/stores/locale-store';
import { useSyncStore } from '@/stores/sync-store';

import { formatClockTime } from './format-time';
import { useOfflineUiStore } from './offline-ui-store';

export type OfflineBannerMode = 'hidden' | 'offline' | 'attention' | 'reconnecting';

/** Derives what the global banner shows from realtime + outbox state. */
export function resolveOfflineBannerMode(
  syncState: SyncBannerState,
  attentionCount: number,
): OfflineBannerMode {
  if (syncState === 'offline') {
    return 'offline';
  }
  if (attentionCount > 0) {
    return 'attention';
  }
  if (syncState === 'error') {
    return 'reconnecting';
  }
  return 'hidden';
}

export interface OfflineSyncBannerProps {
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Connected `SyncBanner` (Figma 17-824) for M-019:
 * - Offline → `WifiOff`, pending count, tap opens `SCR-34` (`/offline`).
 * - Error (412 conflict / uncertain / failed outbox) → tap opens `MOD-44`.
 * - Online → hidden once the queue is drained.
 */
export function OfflineSyncBanner({ testID = 'global-sync-banner', style }: OfflineSyncBannerProps) {
  const router = useRouter();
  const copy = useOfflineCopy();
  const locale = useLocaleStore((state) => state.locale);
  const syncState = useSyncStore((state) => state.syncState);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const attentionCount = useSyncStore((state) => state.attentionCount);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);
  const openOutboxSheet = useOfflineUiStore((state) => state.openOutboxSheet);

  const mode = resolveOfflineBannerMode(syncState, attentionCount);
  if (mode === 'hidden') {
    return null;
  }

  const time = formatClockTime(lastSyncedAt, locale);

  if (mode === 'offline') {
    const base = time ? copy.banner.offlineWithTime(time) : copy.banner.offline;
    const message = pendingCount > 0 ? `${base} · ${copy.banner.pending(pendingCount)}` : base;
    return (
      <SyncBanner
        state="offline"
        message={message}
        pendingCount={pendingCount}
        lastSyncedAt={time}
        retryLabel={copy.banner.retry}
        onRetry={() => {
          void stompClient.reconnectNow();
          void runOutboxSync({ trigger: 'manual' });
        }}
        onPress={() => router.push('/offline')}
        pressHint={copy.banner.openOffline}
        testID={testID}
        style={style}
      />
    );
  }

  if (mode === 'attention') {
    return (
      <SyncBanner
        state="error"
        message={copy.banner.attention(attentionCount)}
        retryLabel={copy.banner.review}
        onRetry={openOutboxSheet}
        onPress={openOutboxSheet}
        pressHint={copy.sheet.title}
        testID={testID}
        style={style}
      />
    );
  }

  return (
    <SyncBanner
      state="error"
      message={copy.banner.reconnecting}
      retryLabel={copy.banner.retry}
      onRetry={() => {
        void stompClient.reconnectNow();
        void runOutboxSync({ trigger: 'manual' });
      }}
      testID={testID}
      style={style}
    />
  );
}
