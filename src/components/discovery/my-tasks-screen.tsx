import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { MyTasksFilterSheet } from '@/components/discovery/my-tasks-filter-sheet';
import { TopAppBar, type TopAppBarAction } from '@/components/molecules';
import {
  AppText,
  Badge,
  Button,
  Icon,
  type BadgeTone,
} from '@/components/ui';
import { useDiscoveryAiCopy } from '@/i18n/discovery-ai-copy';
import { authApi } from '@/lib/api-client';
import {
  addDaysIsoDate,
  countActiveMyTaskFilters,
  formatLocalIsoDate,
  getMyTasks,
  isTaskOverdue,
} from '@/lib/discovery-api';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { useDiscoveryStore } from '@/stores/discovery-store';
import { useLocaleStore } from '@/stores/locale-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type {
  ColumnStatusCategory,
  TaskPageResponse,
  TaskPriority,
} from '@/types/board';
import {
  DISCOVERY_LIMITS,
  MY_TASKS_BLOCKED_ONLY_SERVER_SUPPORTED,
  type MyTaskItem,
  type MyTaskQuickFilter,
  type MyTaskSortDirection,
  type MyTaskSortKey,
} from '@/types/discovery';

export interface MyTasksScreenProps {
  onOpenTask?: (taskId: string) => void;
  onOpenSearch?: () => void;
  onOpenAiChat?: () => void;
}

const STATUS_BADGE_TONE: Record<ColumnStatusCategory, BadgeTone> = {
  TODO: 'neutral',
  IN_PROGRESS: 'info',
  IN_REVIEW: 'violet',
  DONE: 'success',
};

const PRIORITY_BADGE_TONE: Record<TaskPriority, BadgeTone> = {
  LOW: 'neutral',
  MEDIUM: 'info',
  HIGH: 'warning',
  URGENT: 'danger',
};

const QUICK_FILTER_ORDER: readonly MyTaskQuickFilter[] = [
  'all',
  'blocked',
  'overdue',
  'highPriority',
  'byWorkspace',
  'dueSoon',
];

const SORT_CYCLE: readonly { key: MyTaskSortKey; direction: MyTaskSortDirection }[] = [
  { key: 'dueDate', direction: 'asc' },
  { key: 'priority', direction: 'desc' },
  { key: 'status', direction: 'asc' },
];

function extractDateTile(isoDate: string | null, locale: 'vi' | 'en', fallbackDay: string, fallbackMonth: string) {
  if (!isoDate) {
    return { day: fallbackDay, month: fallbackMonth, hasDate: false };
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return { day: fallbackDay, month: fallbackMonth, hasDate: false };
  }
  const day = String(date.getDate()).padStart(2, '0');
  const monthNum = date.getMonth() + 1;
  const month =
    locale === 'en'
      ? date.toLocaleString('en-US', { month: 'short' }).toUpperCase()
      : `TH${monthNum}`;
  return { day, month, hasDate: true };
}

function collectBlockedTaskIdsFromBoardCache(queryClient: ReturnType<typeof useQueryClient>): Set<string> {
  const blockedIds = new Set<string>();
  const entries = queryClient.getQueriesData<TaskPageResponse>({
    queryKey: ['boards'],
  });
  for (const [key, data] of entries) {
    if (!Array.isArray(key) || key[2] !== 'column-tasks' || !data || !Array.isArray(data.items)) {
      continue;
    }
    for (const task of data.items) {
      if (task && task.blocked === true && typeof task.id === 'string') {
        blockedIds.add(task.id);
      }
    }
  }
  return blockedIds;
}

export function MyTasksScreen({
  onOpenTask,
  onOpenSearch,
  onOpenAiChat,
}: MyTasksScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const copy = useDiscoveryAiCopy();
  const locale = useLocaleStore((state) => state.locale);
  const queryClient = useQueryClient();

  const quickFilter = useDiscoveryStore((state) => state.quickFilter);
  const filters = useDiscoveryStore((state) => state.filters);
  const setQuickFilter = useDiscoveryStore((state) => state.setQuickFilter);
  const setFilters = useDiscoveryStore((state) => state.setFilters);
  const patchFilters = useDiscoveryStore((state) => state.patchFilters);
  const resetFilters = useDiscoveryStore((state) => state.resetFilters);

  const [filterSheetVisible, setFilterSheetVisible] = useState(false);
  const [workspaceBarOpen, setWorkspaceBarOpen] = useState(false);

  const workspacesQuery = useQuery({
    queryKey: queryKeys.workspaces.list(),
    queryFn: ({ signal }) => authApi.getWorkspaces(signal),
  });
  const workspaces = workspacesQuery.data ?? [];

  const effectiveQueryParams = useMemo(() => {
    const now = new Date();
    let dueFrom = filters.dueFrom;
    let dueTo = filters.dueTo;

    if (quickFilter === 'overdue' && !dueTo) {
      dueTo = addDaysIsoDate(now, -1);
    } else if (quickFilter === 'dueSoon' && !dueFrom && !dueTo) {
      dueFrom = formatLocalIsoDate(now);
      dueTo = addDaysIsoDate(now, DISCOVERY_LIMITS.DUE_SOON_DAYS);
    }

    return {
      workspaceId: filters.workspaceId,
      priority: filters.priority,
      status: filters.status,
      dueFrom,
      dueTo,
      sort: filters.sort,
      direction: filters.direction,
    };
  }, [filters, quickFilter]);

  const myTasksQuery = useInfiniteQuery({
    queryKey: queryKeys.tasks.me(effectiveQueryParams.workspaceId, {
      priority: effectiveQueryParams.priority,
      status: effectiveQueryParams.status,
      dueFrom: effectiveQueryParams.dueFrom,
      dueTo: effectiveQueryParams.dueTo,
      sort: effectiveQueryParams.sort,
      direction: effectiveQueryParams.direction,
      size: DISCOVERY_LIMITS.DEFAULT_PAGE_SIZE,
    }),
    initialPageParam: 0,
    gcTime: 0,
    staleTime: 0,
    queryFn: ({ pageParam, signal }) =>
      getMyTasks(
        {
          ...effectiveQueryParams,
          page: pageParam,
          size: DISCOVERY_LIMITS.DEFAULT_PAGE_SIZE,
        },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.page + 1 < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });

  const allItems = useMemo(() => {
    const pages = myTasksQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: MyTaskItem[] = [];
    for (const page of pages) {
      for (const item of page.items) {
        if (!seen.has(item.taskId)) {
          seen.add(item.taskId);
          merged.push(item);
        }
      }
    }
    return merged;
  }, [myTasksQuery.data]);

  const blockedTaskIds = useMemo(() => {
    if (!filters.blockedOnly && quickFilter !== 'blocked') {
      return null;
    }
    return collectBlockedTaskIdsFromBoardCache(queryClient);
    // Recompute when query results update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.blockedOnly, quickFilter, queryClient, myTasksQuery.dataUpdatedAt]);

  const visibleItems = useMemo(() => {
    let items = allItems;
    if (filters.blockedOnly || quickFilter === 'blocked') {
      const blockedSet = blockedTaskIds ?? new Set<string>();
      items = items.filter((item) => blockedSet.has(item.taskId));
    }
    if (quickFilter === 'overdue') {
      items = items.filter((item) => isTaskOverdue(item.dueDate, item.status));
    }
    if (quickFilter === 'highPriority' && !filters.priority) {
      items = items.filter(
        (item) => item.priority === 'HIGH' || item.priority === 'URGENT',
      );
    }
    return items;
  }, [allItems, blockedTaskIds, filters.blockedOnly, filters.priority, quickFilter]);

  const totalElements =
    myTasksQuery.data?.pages[myTasksQuery.data.pages.length - 1]?.totalElements ??
    allItems.length;

  const activeFilterCount = countActiveMyTaskFilters(filters);
  const hasAnyActiveFilter = activeFilterCount > 0 || quickFilter !== 'all';

  const handlePressQuickFilter = (key: MyTaskQuickFilter) => {
    if (key === 'byWorkspace') {
      setWorkspaceBarOpen((open) => !open);
      setQuickFilter('byWorkspace');
      return;
    }
    setWorkspaceBarOpen(false);
    setQuickFilter(key);
  };

  const handleCycleSort = () => {
    const currentIdx = SORT_CYCLE.findIndex(
      (entry) => entry.key === filters.sort && entry.direction === filters.direction,
    );
    const next = SORT_CYCLE[(currentIdx + 1) % SORT_CYCLE.length];
    patchFilters({ sort: next.key, direction: next.direction });
  };

  const sortLabel = useMemo(() => {
    if (filters.sort === 'priority') {
      return filters.direction === 'desc'
        ? copy.myTasks.sortLabels.priorityDesc
        : copy.myTasks.sortLabels.priorityAsc;
    }
    if (filters.sort === 'status') {
      return filters.direction === 'asc'
        ? copy.myTasks.sortLabels.statusAsc
        : copy.myTasks.sortLabels.statusDesc;
    }
    return filters.direction === 'asc'
      ? copy.myTasks.sortLabels.dueDateAsc
      : copy.myTasks.sortLabels.dueDateDesc;
  }, [copy, filters.direction, filters.sort]);

  const topBarActions: TopAppBarAction[] = [
    {
      key: 'search',
      icon: 'Search',
      tone: 'secondary',
      accessibilityLabel: copy.myTasks.searchA11y,
      onPress: onOpenSearch,
      testID: 'my-tasks-action-search',
    },
    {
      key: 'ai',
      icon: 'Sparkles',
      tone: 'brand',
      accessibilityLabel: copy.myTasks.aiA11y,
      onPress: onOpenAiChat,
      testID: 'my-tasks-action-ai',
    },
    {
      key: 'filter',
      icon: 'Filter',
      tone: hasAnyActiveFilter ? 'brand' : 'secondary',
      showDot: activeFilterCount > 0,
      accessibilityLabel: copy.myTasks.filterA11y,
      onPress: () => setFilterSheetVisible(true),
      testID: 'my-tasks-action-filter',
    },
  ];

  const errorBannerText = useMemo(() => {
    if (!myTasksQuery.error) {
      return null;
    }
    if (myTasksQuery.error instanceof ApiError) {
      if (myTasksQuery.error.status === 404) {
        return copy.myTasks.errorNotFound;
      }
      if (myTasksQuery.error.status === 429) {
        return copy.myTasks.errorRateLimited(
          myTasksQuery.error.problem?.retryAfterSeconds,
        );
      }
      if (myTasksQuery.error.status === 503 || myTasksQuery.error.status === 408) {
        return copy.myTasks.errorUnavailable;
      }
    }
    return copy.myTasks.errorGeneric;
  }, [copy, myTasksQuery.error]);

  const renderTaskCard = ({ item, index }: { item: MyTaskItem; index: number }) => {
    const dateTile = extractDateTile(
      item.dueDate,
      locale,
      copy.myTasks.noDueDateDay,
      copy.myTasks.noDueDateMonth,
    );
    const overdue = isTaskOverdue(item.dueDate, item.status);
    const isBlocked = blockedTaskIds ? blockedTaskIds.has(item.taskId) : false;
    const isLast = index === visibleItems.length - 1;
    const breadcrumb = item.workspaceName
      ? `${item.workspaceName} / ${item.boardName}`
      : item.boardName;

    return (
      <View style={styles.timelineRow} testID={`my-tasks-item-${item.taskId}`}>
        <View style={styles.timelineLeft}>
          <View
            style={[
              styles.dateTile,
              {
                backgroundColor: overdue ? colors.dangerBg : colors.bgSurface,
                borderColor: overdue ? colors.dangerFg : colors.borderSubtle,
              },
            ]}>
            <AppText
              variant="cardTitle"
              color={overdue ? colors.dangerFg : dateTile.hasDate ? colors.textPrimary : colors.textMuted}
              style={styles.tabular}>
              {dateTile.day}
            </AppText>
            <AppText
              variant="eyebrow"
              color={overdue ? colors.dangerFg : colors.textMuted}
              numberOfLines={1}>
              {dateTile.month}
            </AppText>
          </View>
          {!isLast ? (
            <View
              style={[styles.timelineLine, { backgroundColor: colors.borderSubtle }]}
            />
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${item.taskKey ?? ''} ${item.title}`}
          onPress={() => onOpenTask?.(item.taskId)}
          testID={`my-tasks-card-${item.taskId}`}
          style={({ pressed }) => [
            styles.taskCard,
            shadows.card,
            {
              backgroundColor: pressed
                ? colors.bgSurfaceInteractive
                : colors.bgSurface,
              borderColor: overdue ? colors.dangerFg : colors.borderSubtle,
            },
          ]}>
          <View style={styles.cardHeader}>
            <AppText
              variant="microCaption"
              tone="muted"
              numberOfLines={1}
              style={styles.breadcrumbText}>
              {breadcrumb}
            </AppText>
            {item.taskKey ? (
              <AppText
                variant="monoKey"
                color={colors.brandPrimary}
                selectable>
                {item.taskKey}
              </AppText>
            ) : null}
          </View>

          <AppText
            variant="taskCardTitle"
            tone="primary"
            numberOfLines={2}>
            {item.title}
          </AppText>

          {(overdue || isBlocked) ? (
            <View style={styles.flagRow}>
              {overdue ? (
                <View style={styles.inlineFlag}>
                  <Icon name="Clock" size={12} color={colors.dangerFg} />
                  <AppText variant="microCaption" tone="danger">
                    {copy.myTasks.overdueLabel}
                  </AppText>
                </View>
              ) : null}
              {isBlocked ? (
                <View style={styles.inlineFlag}>
                  <Icon name="Ban" size={12} color={colors.warningFg} />
                  <AppText variant="microCaption" tone="warning">
                    {copy.myTasks.blockedLabel}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.badgeRow}>
            <Badge
              label={copy.myTasks.statuses[item.status]}
              tone={STATUS_BADGE_TONE[item.status]}
              size="sm"
              dot
            />
            <Badge
              label={copy.myTasks.priorities[item.priority]}
              tone={PRIORITY_BADGE_TONE[item.priority]}
              size="sm"
            />
          </View>
        </Pressable>
      </View>
    );
  };

  return (
    <View
      testID="my-tasks-screen"
      style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="triage"
        title={copy.myTasks.title}
        rightActions={topBarActions}
        testID="my-tasks-top-bar"
      />

      {/* 6 horizontal quick-filter chips */}
      <View style={styles.chipBarWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipScroll}>
          {QUICK_FILTER_ORDER.map((chipKey) => {
            const isSelected = quickFilter === chipKey;
            return (
              <Pressable
                key={chipKey}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => handlePressQuickFilter(chipKey)}
                testID={`my-tasks-chip-${chipKey}`}
                style={({ pressed }) => [
                  styles.quickChip,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : pressed
                        ? colors.bgSurfaceInteractive
                        : colors.bgSurface,
                    borderColor: isSelected
                      ? colors.brandPrimary
                      : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={isSelected ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {copy.myTasks.quickFilters[chipKey]}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Inline workspace selector when "Theo không gian" is active */}
      {(workspaceBarOpen || quickFilter === 'byWorkspace') && workspaces.length > 0 ? (
        <View style={styles.workspaceBarWrapper} testID="my-tasks-workspace-bar">
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipScroll}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: filters.workspaceId === null }}
              onPress={() => patchFilters({ workspaceId: null })}
              testID="my-tasks-ws-all"
              style={[
                styles.wsChip,
                {
                  backgroundColor:
                    filters.workspaceId === null ? colors.infoBg : colors.bgSurfaceElevated,
                  borderColor:
                    filters.workspaceId === null ? colors.infoFg : colors.borderSubtle,
                },
              ]}>
              <AppText
                variant="microCaption"
                color={filters.workspaceId === null ? colors.infoFg : colors.textSecondary}>
                {copy.myTasks.allWorkspaces}
              </AppText>
            </Pressable>
            {workspaces.map((ws) => {
              const selected = filters.workspaceId === ws.id;
              return (
                <Pressable
                  key={ws.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => patchFilters({ workspaceId: ws.id })}
                  testID={`my-tasks-ws-${ws.id}`}
                  style={[
                    styles.wsChip,
                    {
                      backgroundColor: selected ? colors.infoBg : colors.bgSurfaceElevated,
                      borderColor: selected ? colors.infoFg : colors.borderSubtle,
                    },
                  ]}>
                  <AppText
                    variant="microCaption"
                    color={selected ? colors.infoFg : colors.textSecondary}
                    numberOfLines={1}>
                    {ws.name}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Explicit backend gap notice for blockedOnly */}
      {!MY_TASKS_BLOCKED_ONLY_SERVER_SUPPORTED &&
      (filters.blockedOnly || quickFilter === 'blocked') ? (
        <View
          testID="my-tasks-blocked-gap-banner"
          style={[
            styles.noticeBanner,
            {
              backgroundColor: colors.warningBg,
              borderColor: colors.warningFg,
            },
          ]}>
          <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
          <View style={styles.noticeBody}>
            <AppText variant="labelSmall" tone="warning">
              {copy.myTasks.blockedGapBannerTitle}
            </AppText>
            <AppText variant="microCaption" tone="secondary">
              {copy.myTasks.blockedGapBannerBody}
            </AppText>
          </View>
        </View>
      ) : null}

      {quickFilter === 'highPriority' && !filters.priority ? (
        <View style={styles.subNoticeRow} testID="my-tasks-high-priority-notice">
          <Badge label={copy.myTasks.highPriorityNotice} tone="warning" size="sm" dot />
        </View>
      ) : null}

      {/* Count + Sort row */}
      <View style={styles.countSortRow}>
        <AppText
          variant="labelSmall"
          tone="muted"
          style={styles.tabular}
          testID="my-tasks-count">
          {copy.myTasks.countSummary(visibleItems.length, totalElements)}
        </AppText>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sortLabel}
          onPress={handleCycleSort}
          testID="my-tasks-sort-button"
          style={({ pressed }) => [
            styles.sortPill,
            {
              backgroundColor: pressed
                ? colors.bgSurfaceInteractive
                : colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <AppText variant="labelSmall" tone="secondary">
            {sortLabel}
          </AppText>
        </Pressable>
      </View>

      {/* Main list / loading / error / empty */}
      {myTasksQuery.isLoading ? (
        <View style={styles.centerState} testID="my-tasks-loading">
          <ActivityIndicator size="small" color={colors.brandPrimary} />
          <AppText variant="bodySmall" tone="muted">
            {copy.myTasks.loading}
          </AppText>
        </View>
      ) : errorBannerText ? (
        <View style={styles.centerState} testID="my-tasks-error">
          <Icon name="AlertCircle" size={28} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="secondary" align="center" selectable>
            {errorBannerText}
          </AppText>
          <Button
            label={copy.myTasks.retry}
            variant="secondary"
            size="sm"
            onPress={() => {
              void myTasksQuery.refetch();
            }}
            testID="my-tasks-retry"
          />
        </View>
      ) : (
        <FlatList
          data={visibleItems}
          keyExtractor={(item) => item.taskId}
          renderItem={renderTaskCard}
          contentContainerStyle={[
            styles.listContent,
            visibleItems.length === 0 ? styles.emptyContainer : null,
          ]}
          refreshControl={
            <RefreshControl
              refreshing={myTasksQuery.isRefetching && !myTasksQuery.isFetchingNextPage}
              onRefresh={() => {
                void myTasksQuery.refetch();
              }}
              tintColor={colors.brandPrimary}
            />
          }
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (myTasksQuery.hasNextPage && !myTasksQuery.isFetchingNextPage) {
              void myTasksQuery.fetchNextPage();
            }
          }}
          ListEmptyComponent={
            <View style={styles.centerState} testID="my-tasks-empty">
              <Icon name="CheckSquare" size={32} color={colors.textMuted} />
              <AppText variant="headingSmall" tone="primary" align="center">
                {hasAnyActiveFilter
                  ? copy.myTasks.emptyFilteredTitle
                  : copy.myTasks.emptyTitle}
              </AppText>
              <AppText variant="bodySmall" tone="muted" align="center">
                {hasAnyActiveFilter
                  ? copy.myTasks.emptyFilteredSubtitle
                  : copy.myTasks.emptySubtitle}
              </AppText>
              {hasAnyActiveFilter ? (
                <Button
                  label={copy.myTasks.clearFilters}
                  variant="secondary"
                  size="sm"
                  onPress={resetFilters}
                  testID="my-tasks-clear-filters"
                />
              ) : null}
            </View>
          }
          ListFooterComponent={
            myTasksQuery.hasNextPage ? (
              <View style={styles.footerLoader}>
                <Button
                  label={
                    myTasksQuery.isFetchingNextPage
                      ? copy.myTasks.loadingMore
                      : copy.myTasks.loadMore
                  }
                  variant="secondary"
                  size="sm"
                  loading={myTasksQuery.isFetchingNextPage}
                  onPress={() => {
                    void myTasksQuery.fetchNextPage();
                  }}
                  testID="my-tasks-load-more"
                />
              </View>
            ) : undefined
          }
        />
      )}

      <MyTasksFilterSheet
        visible={filterSheetVisible}
        onClose={() => setFilterSheetVisible(false)}
        filters={filters}
        workspaces={workspaces}
        onApply={(next) => setFilters(next)}
        onReset={resetFilters}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  chipBarWrapper: {
    paddingVertical: SPACING.xs,
  },
  workspaceBarWrapper: {
    paddingBottom: SPACING.xs,
  },
  chipScroll: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
  },
  quickChip: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wsChip: {
    minHeight: 28,
    paddingHorizontal: SPACING.sm + 2,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBanner: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.xs,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  noticeBody: {
    flex: 1,
    gap: 2,
  },
  subNoticeRow: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
  },
  countSortRow: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sortPill: {
    minHeight: 30,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING['3xl'],
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.md,
  },
  timelineLeft: {
    width: 48,
    alignItems: 'center',
  },
  dateTile: {
    width: 48,
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  timelineLine: {
    width: 1.5,
    flex: 1,
    minHeight: 16,
    marginVertical: 4,
  },
  taskCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    gap: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  breadcrumbText: {
    flex: 1,
  },
  flagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  inlineFlag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
    paddingTop: 2,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING['3xl'],
    gap: SPACING.md,
  },
  footerLoader: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
  },
});
