import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';

import { ApiErrorCard } from '@/components/error/api-error-card';
import {
  SnoozeMuteSheet,
  formatClockHhMm,
  type SnoozeMuteTarget,
} from '@/components/inbox/snooze-mute-sheet';
import { TopAppBar } from '@/components/molecules';
import { AppText, Icon, type IconName } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useStableCallback } from '@/hooks/use-stable-callback';
import { formatElapsedTime } from '@/i18n';
import { getErrorMessage } from '@/lib/error-messages';
import { notificationApi } from '@/lib/notification-api';
import {
  getOutboxFullMessage,
  isOutboxFullError,
  notifyOutboxQueued,
  offlineMarkAllNotificationsRead,
  offlineMarkNotificationRead,
} from '@/lib/offline-mutations';
import {
  patchAllReadInCache,
  patchNotificationReadInCache,
  removeNotificationFromCache,
  restoreNotificationInCache,
  type NotificationCacheSnapshot,
} from '@/lib/notifications-realtime';
import { queryKeys } from '@/lib/query-keys';
import { extractTaskKey } from '@/lib/task-key';
import { useLocaleStore } from '@/stores/locale-store';
import { useNotificationSnoozeStore } from '@/stores/notification-snooze-store';
import { useSyncStore } from '@/stores/sync-store';
import { RADIUS, SPACING, useDevFlowTheme, type DevFlowColors } from '@/theme';
import type { NotificationResponse } from '@/types/notifications';

type CenterFilterKey = 'all' | 'unread' | 'mentions' | 'ci';

const PAGE_SIZE = 20;
const DELETE_UNDO_WINDOW_MS = 5000;

const MENTION_AND_PR_TYPES: ReadonlySet<string> = new Set([
  'task.comment_mentioned',
  'task.commented',
  'git.pr_opened',
  'git.pr_merged',
]);

const AI_AND_CI_TYPES: ReadonlySet<string> = new Set([
  'ci.task_failed',
  'ci.failure_summarized',
  'risk.deadline_flagged',
]);

const TASK_ROUTE_TYPES: ReadonlySet<string> = new Set([
  'ci.task_failed',
  'ci.failure_summarized',
  'risk.deadline_flagged',
  'task.assigned',
  'task.created',
  'task.commented',
  'task.comment_mentioned',
  'task.status_changed',
  'task.watcher_subscribed',
  'git.pr_opened',
  'git.pr_merged',
]);

function resolveNotificationVisual(type: string): {
  bgKey: keyof DevFlowColors;
  fgKey: keyof DevFlowColors;
  icon: IconName;
} {
  switch (type) {
    case 'ci.task_failed':
    case 'ci.failure_summarized':
      return { bgKey: 'dangerBg', fgKey: 'dangerFg', icon: 'AlertTriangle' };
    case 'risk.deadline_flagged':
      return { bgKey: 'warningBg', fgKey: 'warningFg', icon: 'Clock' };
    case 'git.pr_merged':
      return { bgKey: 'successBg', fgKey: 'successFg', icon: 'GitMerge' };
    case 'git.pr_opened':
      return { bgKey: 'brandVioletSubtle', fgKey: 'brandViolet', icon: 'GitPullRequest' };
    case 'task.comment_mentioned':
      return { bgKey: 'brandPrimarySubtle', fgKey: 'brandPrimary', icon: 'MessageSquare' };
    case 'task.commented':
      return { bgKey: 'infoBg', fgKey: 'infoFg', icon: 'MessageSquare' };
    case 'task.assigned':
    case 'task.created':
    case 'task.status_changed':
    case 'task.watcher_subscribed':
      return { bgKey: 'infoBg', fgKey: 'infoFg', icon: 'CheckSquare' };
    default:
      return { bgKey: 'bgSurfaceInteractive', fgKey: 'textSecondary', icon: 'Bell' };
  }
}

interface SwipeableNotificationRowProps {
  item: NotificationResponse;
  relativeTime: string;
  readLabel: string;
  snoozeLabel: string;
  deleteLabel: string;
  onPress: (item: NotificationResponse) => void;
  onMarkRead: (item: NotificationResponse) => void;
  onSnooze: (item: NotificationResponse) => void;
  onDelete: (item: NotificationResponse) => void;
}

const SwipeableNotificationRow = memo(function SwipeableNotificationRow({
  item,
  relativeTime,
  readLabel,
  snoozeLabel,
  deleteLabel,
  onPress,
  onMarkRead,
  onSnooze,
  onDelete,
}: SwipeableNotificationRowProps) {
  const { colors } = useDevFlowTheme();
  const swipeableRef = useRef<{ close: () => void } | null>(null);
  const visual = resolveNotificationVisual(item.type);

  const closeSwipeable = () => {
    swipeableRef.current?.close();
  };

  return (
    <ReanimatedSwipeable
      ref={swipeableRef as never}
      friction={2}
      overshootRight={false}
      rightThreshold={36}
      // Unread rows use a translucent tint in dark mode: keep the actions behind them hidden.
      childrenContainerStyle={{ backgroundColor: colors.bgCanvas }}
      renderRightActions={() => (
        <View style={styles.swipeActionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={readLabel}
            onPress={() => {
              closeSwipeable();
              onMarkRead(item);
            }}
            testID={`notif-swipe-read-${item.id}`}
            style={[styles.swipeActionBtn, { backgroundColor: colors.infoBg }]}>
            <Icon name="Check" size={15} color={colors.infoFg} />
            <AppText
              variant="microCaption"
              color={colors.infoFg}
              numberOfLines={1}>
              {readLabel}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={snoozeLabel}
            onPress={() => {
              closeSwipeable();
              onSnooze(item);
            }}
            testID={`notif-swipe-snooze-${item.id}`}
            style={[styles.swipeActionBtn, { backgroundColor: colors.warningBg }]}>
            <Icon name="Clock" size={15} color={colors.warningFg} />
            <AppText
              variant="microCaption"
              color={colors.warningFg}
              numberOfLines={1}>
              {snoozeLabel}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={deleteLabel}
            onPress={() => {
              closeSwipeable();
              onDelete(item);
            }}
            testID={`notif-swipe-delete-${item.id}`}
            style={[styles.swipeActionBtn, { backgroundColor: colors.dangerBg }]}>
            <Icon name="Trash" size={15} color={colors.dangerFg} />
            <AppText
              variant="microCaption"
              color={colors.dangerFg}
              numberOfLines={1}>
              {deleteLabel}
            </AppText>
          </Pressable>
        </View>
      )}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${item.content}`}
        accessibilityActions={[
          { name: 'markRead', label: readLabel },
          { name: 'snooze', label: snoozeLabel },
          { name: 'delete', label: deleteLabel },
        ]}
        onAccessibilityAction={(event) => {
          switch (event.nativeEvent.actionName) {
            case 'markRead':
              onMarkRead(item);
              break;
            case 'snooze':
              onSnooze(item);
              break;
            case 'delete':
              onDelete(item);
              break;
          }
        }}
        onPress={() => onPress(item)}
        testID={`notif-row-${item.id}`}
        style={({ pressed }) => [
          styles.flatRow,
          {
            backgroundColor: pressed
              ? colors.bgSurface
              : !item.isRead
                ? colors.brandPrimarySubtle
                : colors.bgCanvas,
            borderBottomColor: colors.borderStrong,
          },
        ]}>
        <View
          style={[
            styles.circleIconBox,
            { backgroundColor: colors[visual.bgKey] },
          ]}>
          <Icon name={visual.icon} size={18} color={colors[visual.fgKey]} />
        </View>

        <View style={styles.rowBody}>
          <View style={styles.rowHeader}>
            <AppText
              variant="taskCardTitle"
              tone="primary"
              numberOfLines={1}
              style={styles.flexOne}>
              {item.title}
            </AppText>
            {!item.isRead ? (
              <View
                testID={`notif-unread-dot-${item.id}`}
                style={[styles.unreadDot, { backgroundColor: colors.brandPrimary }]}
              />
            ) : null}
          </View>

          <AppText variant="bodySmall" tone="secondary" numberOfLines={3}>
            {item.content}
          </AppText>

          <AppText variant="microCaption" tone="muted" numberOfLines={1}>
            {relativeTime}
          </AppText>
        </View>
      </Pressable>
    </ReanimatedSwipeable>
  );
});

export interface NotificationCenterScreenProps {
  onBack?: () => void;
  onOpenTask?: (taskId: string) => void;
  onOpenPreferences?: () => void;
}

export function NotificationCenterScreen({
  onBack,
  onOpenTask,
  onOpenPreferences,
}: NotificationCenterScreenProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const locale = useLocaleStore((state) => state.locale);
  const snoozedById = useNotificationSnoozeStore((state) => state.snoozedById);
  const globalSnoozeUntil = useNotificationSnoozeStore(
    (state) => state.globalSnoozeUntil,
  );
  const setGlobalSnoozeUntil = useNotificationSnoozeStore(
    (state) => state.setGlobalSnoozeUntil,
  );
  const showUndoToast = useSyncStore((state) => state.showUndoToast);

  const [activeFilter, setActiveFilter] = useState<CenterFilterKey>('all');
  const [clockMs, setClockMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [snoozeTarget, setSnoozeTarget] = useState<SnoozeMuteTarget | null>(null);

  const pendingDeletesRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );
  const pendingDeleteSnapshotsRef = useRef<Map<string, NotificationCacheSnapshot>>(
    new Map(),
  );
  const isMountedRef = useRef(true);

  const commitPendingDelete = useCallback(
    (id: string) => {
      const timer = pendingDeletesRef.current.get(id);
      if (timer !== undefined) {
        clearTimeout(timer);
        pendingDeletesRef.current.delete(id);
      }
      const snapshot = pendingDeleteSnapshotsRef.current.get(id);
      if (!snapshot) {
        return;
      }
      pendingDeleteSnapshotsRef.current.delete(id);

      void notificationApi.deleteNotification(id).catch(() => {
        restoreNotificationInCache(queryClient, snapshot);
        if (isMountedRef.current) {
          setActionError(t('inbox.center.deleteFailed'));
        }
      });
    },
    [queryClient, t],
  );

  useEffect(() => {
    isMountedRef.current = true;
    const pendingDeletes = pendingDeletesRef.current;
    const pendingSnapshots = pendingDeleteSnapshotsRef.current;
    return () => {
      isMountedRef.current = false;
      const pendingIds = Array.from(pendingSnapshots.keys());
      for (const timer of pendingDeletes.values()) {
        clearTimeout(timer);
      }
      pendingDeletes.clear();
      for (const id of pendingIds) {
        const snapshot = pendingSnapshots.get(id);
        pendingSnapshots.delete(id);
        if (snapshot) {
          void notificationApi.deleteNotification(id).catch(() => {
            restoreNotificationInCache(queryClient, snapshot);
          });
        }
      }
    };
  }, [queryClient]);

  const unreadQuery = useQuery({
    queryKey: queryKeys.notifications.unreadCount(),
    queryFn: ({ signal }) => notificationApi.getUnreadCount(signal),
  });

  const preferencesQuery = useQuery({
    queryKey: queryKeys.notifications.preferences(),
    queryFn: ({ signal }) => notificationApi.getNotificationPreferences(signal),
  });

  useEffect(() => {
    if (preferencesQuery.data) {
      setGlobalSnoozeUntil(preferencesQuery.data.snoozeUntil ?? null);
    }
  }, [preferencesQuery.data, setGlobalSnoozeUntil]);

  const notificationsQuery = useInfiniteQuery({
    queryKey: queryKeys.notifications.list({}),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      notificationApi.getNotifications({ page: pageParam, size: PAGE_SIZE }, signal),
    getNextPageParam: (lastPage) =>
      lastPage.hasNext ? lastPage.page + 1 : undefined,
  });
  // The list can refresh by itself (realtime), so "now" is never older than its data.
  const referenceNowMs = Math.max(clockMs, notificationsQuery.dataUpdatedAt);

  const allNotifications = useMemo<NotificationResponse[]>(() => {
    const pages = notificationsQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const items: NotificationResponse[] = [];
    for (const page of pages) {
      for (const item of page.content) {
        if (seen.has(item.id)) {
          continue;
        }
        seen.add(item.id);
        items.push(item);
      }
    }
    return items;
  }, [notificationsQuery.data?.pages]);

  const visibleUnsnoozed = useMemo(() => {
    return allNotifications.filter((item) => {
      const untilIso = snoozedById[item.id];
      if (!untilIso) {
        return true;
      }
      const parsedMs = Date.parse(untilIso);
      return !(Number.isFinite(parsedMs) && parsedMs > referenceNowMs);
    });
  }, [allNotifications, referenceNowMs, snoozedById]);

  const filteredItems = useMemo(() => {
    switch (activeFilter) {
      case 'unread':
        return visibleUnsnoozed.filter((item) => !item.isRead);
      case 'mentions':
        return visibleUnsnoozed.filter((item) => MENTION_AND_PR_TYPES.has(item.type));
      case 'ci':
        return visibleUnsnoozed.filter((item) => AI_AND_CI_TYPES.has(item.type));
      default:
        return visibleUnsnoozed;
    }
  }, [activeFilter, visibleUnsnoozed]);

  const unreadCount = unreadQuery.data?.count ?? 0;

  const preferencesData = preferencesQuery.data;
  const activeSnoozeBannerText = (() => {
    const candidateIso = globalSnoozeUntil ?? preferencesData?.snoozeUntil ?? null;
    if (candidateIso) {
      const parsedMs = Date.parse(candidateIso);
      if (Number.isFinite(parsedMs) && parsedMs > referenceNowMs) {
        return t('inbox.center.snoozedUntil', {
          time: formatClockHhMm(new Date(parsedMs)),
        });
      }
    }
    if (preferencesData?.quietHoursEnabled && preferencesData.quietHoursEnd) {
      return t('inbox.center.quietHoursUntil', {
        time: preferencesData.quietHoursEnd,
      });
    }
    return null;
  })();

  const handleMarkRead = useCallback(
    async (item: NotificationResponse) => {
      if (item.isRead) {
        return;
      }
      setActionError(null);
      const snapshot = patchNotificationReadInCache(queryClient, item.id);
      try {
        // M-019: queued offline reads keep the optimistic cache patch and replay later.
        await offlineMarkNotificationRead(item.id);
      } catch (error) {
        restoreNotificationInCache(queryClient, snapshot);
        setActionError(
          isOutboxFullError(error)
            ? getOutboxFullMessage()
            : (getErrorMessage(error) ?? t('errors.unknown')),
        );
      }
    },
    [queryClient, t],
  );

  const handleMarkAllRead = useCallback(async () => {
    setActionError(null);
    setActionNotice(null);
    const snapshot = patchAllReadInCache(queryClient);
    try {
      const outcome = await offlineMarkAllNotificationsRead();
      if (outcome.status === 'queued') {
        notifyOutboxQueued(outcome.item);
      } else {
        setActionNotice(t('inbox.center.markAllDone'));
      }
    } catch (error) {
      restoreNotificationInCache(queryClient, snapshot);
      setActionError(
        isOutboxFullError(error)
          ? getOutboxFullMessage()
          : (getErrorMessage(error) ?? t('errors.unknown')),
      );
    }
  }, [queryClient, t]);

  const handleDelete = useCallback(
    (item: NotificationResponse) => {
      setActionError(null);
      const existingTimer = pendingDeletesRef.current.get(item.id);
      if (existingTimer !== undefined) {
        clearTimeout(existingTimer);
        pendingDeletesRef.current.delete(item.id);
      }

      const snapshot = removeNotificationFromCache(queryClient, item.id);
      pendingDeleteSnapshotsRef.current.set(item.id, snapshot);

      const timer = setTimeout(() => {
        commitPendingDelete(item.id);
      }, DELETE_UNDO_WINDOW_MS);
      pendingDeletesRef.current.set(item.id, timer);

      showUndoToast({
        message: t('inbox.center.deletedToast'),
        actionLabel: t('sync.undo'),
        durationMs: DELETE_UNDO_WINDOW_MS,
        onUndo: () => {
          const activeTimer = pendingDeletesRef.current.get(item.id);
          if (activeTimer !== undefined) {
            clearTimeout(activeTimer);
            pendingDeletesRef.current.delete(item.id);
          }
          const savedSnapshot = pendingDeleteSnapshotsRef.current.get(item.id);
          pendingDeleteSnapshotsRef.current.delete(item.id);
          restoreNotificationInCache(queryClient, savedSnapshot ?? snapshot);
        },
        onDismiss: () => {
          commitPendingDelete(item.id);
        },
      });
    },
    [commitPendingDelete, queryClient, showUndoToast, t],
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setActionError(null);
    setActionNotice(null);
    setClockMs(Date.now());
    try {
      await Promise.allSettled([
        notificationsQuery.refetch(),
        unreadQuery.refetch(),
        preferencesQuery.refetch(),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [notificationsQuery, preferencesQuery, unreadQuery]);

  const handlePressRow = useStableCallback((item: NotificationResponse) => {
    if (!item.isRead) {
      void handleMarkRead(item);
    }
    if (item.referenceId && TASK_ROUTE_TYPES.has(item.type)) {
      onOpenTask?.(item.referenceId);
    }
  });
  const handleMarkReadRow = useStableCallback((item: NotificationResponse) => {
    void handleMarkRead(item);
  });
  const handleSnoozeRow = useStableCallback((item: NotificationResponse) => {
    setSnoozeTarget({
      notificationId: item.id,
      workspaceId: item.workspaceId,
      taskId:
        item.referenceId && TASK_ROUTE_TYPES.has(item.type) ? item.referenceId : null,
      taskKey: extractTaskKey(item.title, item.content),
    });
  });
  const handleDeleteRow = useStableCallback(handleDelete);

  const filterChips: readonly { key: CenterFilterKey; label: string }[] = [
    {
      key: 'all',
      label: t('inbox.center.chipAllCount', { count: visibleUnsnoozed.length }),
    },
    { key: 'unread', label: t('inbox.center.chipUnread') },
    { key: 'mentions', label: t('inbox.center.chipMentionsPr') },
    { key: 'ci', label: t('inbox.center.chipAiCi') },
  ];

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('inbox.center.titleWithCount', { count: unreadCount })}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
        rightActions={[]}
        testID="notifications-top-bar"
      />

      <FlatList
        data={filteredItems}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={9}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.brandPrimary}
          />
        }
        onEndReached={() => {
          if (
            notificationsQuery.hasNextPage &&
            !notificationsQuery.isFetchingNextPage
          ) {
            void notificationsQuery.fetchNextPage();
          }
        }}
        onEndReachedThreshold={0.4}
        ListHeaderComponent={
          <View style={styles.headerStack}>
            {/* Quiet Hours / Action Bar */}
            <View
              testID="notifications-action-bar"
              style={[styles.actionBar, { backgroundColor: colors.bgSurface }]}>
              <View style={styles.dndSlot}>
                {activeSnoozeBannerText ? (
                  <View style={styles.dndPill}>
                    <Icon name="Moon" size={14} color={colors.brandViolet} />
                    <AppText
                      variant="labelSmall"
                      tone="violet"
                      numberOfLines={1}
                      testID="notifications-dnd-status">
                      {activeSnoozeBannerText}
                    </AppText>
                  </View>
                ) : null}
              </View>

              <View style={styles.actionBarRight}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('inbox.center.readAllShort')}
                  onPress={() => void handleMarkAllRead()}
                  hitSlop={8}
                  testID="notifications-read-all-button">
                  <AppText variant="labelSmall" tone="brand">
                    {t('inbox.center.readAllShort')}
                  </AppText>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('inbox.center.settingsA11y')}
                  onPress={onOpenPreferences}
                  hitSlop={8}
                  testID="notifications-open-preferences"
                  style={styles.gearButton}>
                  <Icon name="Settings" size={18} color={colors.textSecondary} />
                </Pressable>
              </View>
            </View>

            {/* 4 Filter Chips */}
            <View testID="notifications-filter-row" style={styles.filterRow}>
              {filterChips.map((chip) => {
                const selected = activeFilter === chip.key;
                return (
                  <Pressable
                    key={chip.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    onPress={() => setActiveFilter(chip.key)}
                    testID={`notifications-filter-${chip.key}`}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: selected
                          ? colors.brandPrimary
                          : colors.bgSurface,
                      },
                    ]}>
                    <AppText
                      variant="labelSmall"
                      color={selected ? colors.textOnBrand : colors.textSecondary}
                      numberOfLines={1}
                      style={styles.filterChipLabel}>
                      {chip.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            {actionError ? (
              <View
                accessibilityRole="alert"
                testID="notifications-action-error"
                style={[styles.banner, { backgroundColor: colors.dangerBg }]}>
                <Icon name="AlertTriangle" size={15} color={colors.dangerFg} />
                <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
                  {actionError}
                </AppText>
              </View>
            ) : null}

            {actionNotice ? (
              <View
                accessibilityLiveRegion="polite"
                style={[styles.banner, { backgroundColor: colors.successBg }]}>
                <Icon name="Check" size={15} color={colors.successFg} />
                <AppText variant="bodySmall" tone="success" style={styles.flexOne}>
                  {actionNotice}
                </AppText>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => (
          <SwipeableNotificationRow
            item={item}
            relativeTime={formatElapsedTime(item.createdAt, locale, referenceNowMs)}
            readLabel={t('inbox.center.swipeRead')}
            snoozeLabel={t('inbox.center.swipeSnooze')}
            deleteLabel={t('inbox.center.swipeDelete')}
            onPress={handlePressRow}
            onMarkRead={handleMarkReadRow}
            onSnooze={handleSnoozeRow}
            onDelete={handleDeleteRow}
          />
        )}
        ListEmptyComponent={
          notificationsQuery.isLoading ? (
            <View testID="notifications-skeleton" style={styles.skeletonList}>
              {[0, 1, 2, 3].map((idx) => (
                <View
                  key={idx}
                  style={[
                    styles.skeletonRow,
                    { borderBottomColor: colors.borderSubtle },
                  ]}>
                  <View
                    style={[
                      styles.skeletonCircle,
                      { backgroundColor: colors.bgSurfaceInteractive },
                    ]}
                  />
                  <View style={styles.skeletonLines}>
                    <View
                      style={[
                        styles.skeletonBar,
                        { backgroundColor: colors.bgSurfaceInteractive, width: '60%' },
                      ]}
                    />
                    <View
                      style={[
                        styles.skeletonBar,
                        { backgroundColor: colors.bgSurfaceInteractive, width: '92%' },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          ) : notificationsQuery.isError ? (
            <ApiErrorCard
              error={notificationsQuery.error}
              onRetry={() => void handleRefresh()}
              testID="notifications-error-state"
            />
          ) : (
            <View
              testID="notifications-empty-state"
              style={[styles.emptyCard, { backgroundColor: colors.bgSurface }]}>
              <Icon name="Inbox" size={24} color={colors.textMuted} />
              <AppText variant="cardTitle" tone="primary" align="center">
                {t('inbox.center.emptyFilteredTitle')}
              </AppText>
              <AppText variant="bodySmall" tone="muted" align="center">
                {t('inbox.center.emptyFilteredSubtitle')}
              </AppText>
            </View>
          )
        }
        ListFooterComponent={
          notificationsQuery.hasNextPage ? (
            <Pressable
              accessibilityRole="button"
              disabled={notificationsQuery.isFetchingNextPage}
              onPress={() => void notificationsQuery.fetchNextPage()}
              testID="notifications-load-more"
              style={({ pressed }) => [
                styles.loadMoreButton,
                {
                  backgroundColor: colors.bgSurface,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}>
              {notificationsQuery.isFetchingNextPage ? (
                <ActivityIndicator size="small" color={colors.brandPrimary} />
              ) : (
                <AppText variant="cardTitle" tone="secondary">
                  {t('inbox.center.loadMoreGeneric')}
                </AppText>
              )}
            </Pressable>
          ) : undefined
        }
      />

      <SnoozeMuteSheet
        visible={snoozeTarget !== null}
        onClose={() => setSnoozeTarget(null)}
        onSnoozed={() => setClockMs(Date.now())}
        target={snoozeTarget}
        quietHoursEnd={preferencesQuery.data?.quietHoursEnd}
        preferences={preferencesQuery.data ?? null}
        testID="notifications-snooze-modal"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: 96,
  },
  headerStack: {
    gap: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  actionBar: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  dndSlot: {
    flex: 1,
    minWidth: 0,
  },
  dndPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  gearButton: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterChipLabel: {
    // Android measures custom fonts slightly short, which ellipsized "AI & CI".
    paddingHorizontal: 6,
  },
  filterChip: {
    minHeight: 35,
    paddingHorizontal: 4,
    borderRadius: RADIUS.micro,
    alignItems: 'center',
    justifyContent: 'center',
  },
  banner: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flatRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 4,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  circleIconBox: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 2,
  },
  rowBody: {
    flex: 1,
    gap: 4,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: RADIUS.full,
    flexShrink: 0,
  },
  swipeActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 6,
    gap: 4,
  },
  swipeActionBtn: {
    width: 52,
    height: 69,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  skeletonList: {
    paddingTop: SPACING.sm,
  },
  skeletonRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  skeletonCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  skeletonLines: {
    flex: 1,
    gap: 8,
  },
  skeletonBar: {
    height: 12,
    borderRadius: 6,
  },
  emptyCard: {
    marginTop: SPACING.lg,
    borderRadius: 16,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  loadMoreButton: {
    marginTop: SPACING.md,
    height: 48,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
