import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';

import { DawnOffline } from '@/components/illustrations';
import { TopAppBar } from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { useOfflineCopy } from '@/i18n/offline-copy';
import { clearPersistedQueryCache } from '@/lib/offline-cache';
import {
  removePersistableQueries,
  summarizeOfflineCache,
  type OfflineCacheEntry,
} from '@/lib/offline-cache-summary';
import { runOutboxSync } from '@/lib/offline-sync-engine';
import { useLocaleStore } from '@/stores/locale-store';
import { useOfflineOutboxStore } from '@/stores/offline-outbox-store';
import { useSyncStore } from '@/stores/sync-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

import { formatClockTime } from './format-time';
import { OfflineSyncBanner } from './sync-banner';
import { OUTBOX_STATUS_TONE, describeOutboxItem } from './outbox-queue-sheet';
import { useOfflineUiStore } from './offline-ui-store';

const OUTBOX_PREVIEW_LIMIT = 3;
const CACHE_SUMMARY_DEBOUNCE_MS = 250;

function useOfflineCacheSummary(): OfflineCacheEntry[] {
  const queryClient = useQueryClient();
  const [entries, setEntries] = useState<OfflineCacheEntry[]>(() =>
    summarizeOfflineCache(queryClient),
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = queryClient.getQueryCache().subscribe(() => {
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = null;
        setEntries(summarizeOfflineCache(queryClient));
      }, CACHE_SUMMARY_DEBOUNCE_MS);
    });
    return () => {
      if (timer) {
        clearTimeout(timer);
      }
      unsubscribe();
    };
  }, [queryClient]);

  return entries;
}

export function OfflineCacheScreen() {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const copy = useOfflineCopy();
  const locale = useLocaleStore((state) => state.locale);
  const syncState = useSyncStore((state) => state.syncState);
  const items = useOfflineOutboxStore(useShallow((state) => state.items));
  const openOutboxSheet = useOfflineUiStore((state) => state.openOutboxSheet);
  const entries = useOfflineCacheSummary();

  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      await runOutboxSync({ trigger: 'manual' });
    } finally {
      setSyncing(false);
    }
  };

  const handleClearCache = async () => {
    removePersistableQueries(queryClient);
    await clearPersistedQueryCache();
    setNotice(copy.screen.clearCacheDone);
  };

  const preview = items.slice(0, OUTBOX_PREVIEW_LIMIT);

  return (
    <View testID="offline-screen" style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.screen.title}
        onBack={handleBack}
        testID="offline-top-bar"
      />
      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        {syncState === 'offline' ? <OfflineSyncBanner testID="offline-screen-banner" /> : null}

        <View style={styles.hero}>
          <DawnOffline height={168} testID="offline-hero-illustration" />
          <AppText variant="headingSmall">{copy.screen.heroTitle}</AppText>
          <AppText variant="bodySmall" tone="secondary">
            {copy.screen.heroBody}
          </AppText>
        </View>

        {notice ? (
          <View
            testID="offline-notice"
            style={[styles.notice, { backgroundColor: colors.successBg, borderColor: colors.successFg }]}>
            <AppText variant="bodySmall" color={colors.successFg}>
              {notice}
            </AppText>
          </View>
        ) : null}

        <View
          testID="offline-cache-card"
          style={[styles.card, { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle }]}>
          <View style={styles.cardHeader}>
            <Icon name="Inbox" size={18} color={colors.textSecondary} />
            <AppText variant="cardTitle" style={styles.flexOne}>
              {copy.screen.cacheTitle}
            </AppText>
          </View>
          {entries.length === 0 ? (
            <AppText testID="offline-cache-empty" variant="bodySmall" tone="muted">
              {copy.screen.cacheEmpty}
            </AppText>
          ) : (
            entries.map((entry) => {
              const time = formatClockTime(entry.updatedAt, locale);
              const title =
                entry.kind === 'myTasks' ? copy.screen.myTasks : (entry.title ?? entry.id);
              const meta =
                entry.kind === 'board'
                  ? copy.screen.boardMeta(entry.taskCount, entry.columnCount)
                  : copy.screen.tasksMeta(entry.taskCount);
              return (
                <View
                  key={`${entry.kind}-${entry.id}`}
                  testID={`offline-cache-entry-${entry.id}`}
                  style={[styles.row, { borderColor: colors.borderSubtle }]}>
                  <View style={styles.flexOne}>
                    <AppText variant="bodyMedium" numberOfLines={1}>
                      {title}
                    </AppText>
                    <AppText variant="microCaption" tone="muted">
                      {time ? `${meta} · ${copy.screen.cachedAt(time)}` : meta}
                    </AppText>
                  </View>
                  <Badge label={copy.screen.cacheSaved} tone="success" size="sm" dot />
                </View>
              );
            })
          )}
          {entries.length > 0 ? (
            <Button
              label={copy.screen.clearCache}
              variant="ghost"
              size="sm"
              leftIcon="Trash"
              onPress={() => {
                void handleClearCache();
              }}
              testID="offline-clear-cache"
            />
          ) : null}
        </View>

        <View
          testID="offline-outbox-card"
          style={[styles.card, { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle }]}>
          <View style={styles.cardHeader}>
            <Icon name="Refresh" size={18} color={colors.textSecondary} />
            <AppText variant="cardTitle" style={styles.flexOne}>
              {copy.screen.outboxTitle}
            </AppText>
            <Badge
              label={String(items.length)}
              tone={items.length > 0 ? 'warning' : 'neutral'}
              size="sm"
              testID="offline-outbox-count"
            />
          </View>
          {items.length === 0 ? (
            <AppText testID="offline-outbox-empty" variant="bodySmall" tone="muted">
              {copy.screen.outboxEmpty}
            </AppText>
          ) : (
            <>
              <AppText variant="bodySmall" tone="secondary">
                {copy.screen.outboxCount(items.length)}
              </AppText>
              {preview.map((item) => (
                <View
                  key={item.id}
                  testID={`offline-outbox-preview-${item.id}`}
                  style={[styles.row, { borderColor: colors.borderSubtle }]}>
                  <AppText variant="bodyMedium" numberOfLines={1} style={styles.flexOne}>
                    {describeOutboxItem(item, copy)}
                  </AppText>
                  <Badge label={copy.status[item.status]} tone={OUTBOX_STATUS_TONE[item.status]} size="sm" />
                </View>
              ))}
            </>
          )}
          <View style={styles.actions}>
            <Button
              label={copy.screen.manage}
              variant="secondary"
              size="sm"
              onPress={openOutboxSheet}
              disabled={items.length === 0}
              testID="offline-open-outbox"
              style={styles.flexOne}
            />
            <Button
              label={copy.screen.syncNow}
              variant="primary"
              size="sm"
              leftIcon="Refresh"
              loading={syncing}
              disabled={items.length === 0}
              onPress={() => {
                void handleSyncNow();
              }}
              testID="offline-sync-now"
              style={styles.flexOne}
            />
          </View>
        </View>

        <View
          testID="offline-etag-note"
          style={[styles.note, { backgroundColor: colors.infoBg, borderColor: colors.infoFg }]}>
          <Icon name="AlertTriangle" size={16} color={colors.infoFg} />
          <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
            {copy.screen.etagReassurance}
          </AppText>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  hero: {
    gap: SPACING.xs,
  },
  notice: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
});
