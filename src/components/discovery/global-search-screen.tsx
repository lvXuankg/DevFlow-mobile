import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AppText,
  Badge,
  Button,
  Icon,
  type BadgeTone,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useDiscoveryAiCopy } from '@/i18n/discovery-ai-copy';
import { authApi } from '@/lib/api-client';
import {
  highlightSearchMatches,
  searchWorkspaceTasksDiscovery,
  validateSearchQuery,
} from '@/lib/discovery-api';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { useDiscoveryStore } from '@/stores/discovery-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { FONT_FAMILIES, RADIUS, SPACING, TYPOGRAPHY, useDevFlowTheme } from '@/theme';
import type { ColumnStatusCategory, TaskPriority } from '@/types/board';
import {
  DISCOVERY_LIMITS,
  type WorkspaceTaskSearchItem,
} from '@/types/discovery';

export interface GlobalSearchScreenProps {
  initialWorkspaceId?: string | null;
  onBack?: () => void;
  onOpenTask?: (taskId: string) => void;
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

export function GlobalSearchScreen({
  initialWorkspaceId,
  onBack,
  onOpenTask,
}: GlobalSearchScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const copy = useDiscoveryAiCopy();
  const insets = useSafeAreaInsets();
  const isGlobalBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);

  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const currentUserId = useDiscoveryStore((state) => state.currentUserId);
  const recentSearchesByScope = useDiscoveryStore((state) => state.recentSearchesByScope);
  const addRecentSearch = useDiscoveryStore((state) => state.addRecentSearch);
  const clearRecentSearches = useDiscoveryStore((state) => state.clearRecentSearches);

  const workspacesQuery = useQuery({
    queryKey: queryKeys.workspaces.list(),
    queryFn: ({ signal }) => authApi.getWorkspaces(signal),
  });
  const workspaces = useMemo(
    () => workspacesQuery.data ?? [],
    [workspacesQuery.data],
  );

  const [workspaceOverrideId, setWorkspaceOverrideId] = useState<string | null>(
    initialWorkspaceId ?? activeWorkspaceId ?? null,
  );
  const selectedWorkspaceId = workspaceOverrideId ?? workspaces[0]?.id ?? null;
  const [workspacePickerOpen, setWorkspacePickerOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  const inputRef = useRef<ComponentRef<typeof TextInput> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const selectedWorkspace = useMemo(
    () => workspaces.find((ws) => ws.id === selectedWorkspaceId) ?? null,
    [selectedWorkspaceId, workspaces],
  );

  // Debounce raw query by 300ms and abort previous in-flight controller on change.
  useEffect(() => {
    searchAbortRef.current?.abort();
    const timer = setTimeout(() => {
      setDebouncedQuery(inputText);
    }, DISCOVERY_LIMITS.SEARCH_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [inputText]);

  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
    };
  }, []);

  const inputValidation = useMemo(() => validateSearchQuery(inputText), [inputText]);
  const debouncedValidation = useMemo(
    () => validateSearchQuery(debouncedQuery),
    [debouncedQuery],
  );

  const scopeKey = `${currentUserId ?? 'anon'}:${selectedWorkspaceId ?? 'none'}`;
  const recentSearches = recentSearchesByScope[scopeKey] ?? [];

  const canExecuteSearch = Boolean(selectedWorkspaceId && debouncedValidation.valid);

  // `gcTime: 0` and `staleTime: 0` enforce `Cache-Control: private, no-store` — never cached/persisted.
  const searchQuery = useInfiniteQuery({
    queryKey: [
      'discovery-search-ephemeral',
      selectedWorkspaceId ?? 'none',
      debouncedValidation.trimmed,
    ],
    enabled: canExecuteSearch,
    initialPageParam: 0,
    gcTime: 0,
    staleTime: 0,
    retry: false,
    queryFn: ({ pageParam, signal }) => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      const onUpstreamAbort = () => controller.abort();
      if (signal.aborted) {
        controller.abort();
      } else {
        signal.addEventListener('abort', onUpstreamAbort, { once: true });
      }

      return searchWorkspaceTasksDiscovery(
        selectedWorkspaceId ?? '',
        debouncedValidation.trimmed,
        { page: pageParam, size: DISCOVERY_LIMITS.DEFAULT_PAGE_SIZE },
        controller.signal,
      ).finally(() => {
        signal.removeEventListener('abort', onUpstreamAbort);
        if (searchAbortRef.current === controller) {
          searchAbortRef.current = null;
        }
      });
    },
    getNextPageParam: (lastPage) =>
      lastPage.page + 1 < lastPage.totalPages ? lastPage.page + 1 : undefined,
  });

  // Record recent query strictly in memory after a successful search.
  useEffect(() => {
    if (
      canExecuteSearch &&
      selectedWorkspaceId &&
      searchQuery.isSuccess &&
      debouncedValidation.valid
    ) {
      addRecentSearch(selectedWorkspaceId, debouncedValidation.trimmed);
    }
  }, [
    addRecentSearch,
    canExecuteSearch,
    debouncedValidation.trimmed,
    debouncedValidation.valid,
    searchQuery.isSuccess,
    selectedWorkspaceId,
  ]);

  const allResults = useMemo(() => {
    const pages = searchQuery.data?.pages ?? [];
    const seen = new Set<string>();
    const merged: WorkspaceTaskSearchItem[] = [];
    for (const page of pages) {
      for (const item of page.items) {
        if (!seen.has(item.taskId)) {
          seen.add(item.taskId);
          merged.push(item);
        }
      }
    }
    return merged;
  }, [searchQuery.data]);

  const { exactMatch, otherResults } = useMemo(() => {
    const targetKey = debouncedValidation.exactKeyNormalized;
    if (!targetKey) {
      return { exactMatch: null as WorkspaceTaskSearchItem | null, otherResults: allResults };
    }
    const found =
      allResults.find(
        (item) => item.taskKey?.toUpperCase() === targetKey.toUpperCase(),
      ) ?? null;
    if (!found) {
      return { exactMatch: null, otherResults: allResults };
    }
    return {
      exactMatch: found,
      otherResults: allResults.filter((item) => item.taskId !== found.taskId),
    };
  }, [allResults, debouncedValidation.exactKeyNormalized]);

  const renderHighlightedTitle = (title: string) => {
    const segments = highlightSearchMatches(title, debouncedValidation.trimmed);
    return (
      <Text style={[TYPOGRAPHY.taskCardTitle, { color: colors.textPrimary }]} numberOfLines={2}>
        {segments.map((seg, idx) => (
          <Text
            key={`${idx}-${seg.matched ? 'm' : 't'}`}
            style={
              seg.matched
                ? {
                    backgroundColor: colors.brandPrimarySubtle,
                    color: colors.brandPrimary,
                    fontFamily: FONT_FAMILIES.sansBold,
                  }
                : undefined
            }>
            {seg.text}
          </Text>
        ))}
      </Text>
    );
  };

  const renderResultCard = (item: WorkspaceTaskSearchItem, highlighted = false) => (
    <Pressable
      key={item.taskId}
      accessibilityRole="button"
      accessibilityLabel={`${item.taskKey ?? ''} ${item.title}`}
      onPress={() => onOpenTask?.(item.taskId)}
      testID={highlighted ? `search-exact-card-${item.taskId}` : `search-result-${item.taskId}`}
      style={({ pressed }) => [
        styles.resultCard,
        shadows.card,
        {
          backgroundColor: pressed
            ? colors.bgSurfaceInteractive
            : highlighted
              ? colors.brandPrimarySubtle
              : colors.bgSurface,
          borderColor: highlighted ? colors.brandPrimary : colors.borderSubtle,
        },
      ]}>
      <View style={styles.resultTopRow}>
        {item.taskKey ? (
          <AppText variant="monoKey" color={colors.brandPrimary} selectable>
            {item.taskKey}
          </AppText>
        ) : null}
        <AppText variant="microCaption" tone="muted" numberOfLines={1} style={styles.flexOne}>
          {item.boardName}
        </AppText>
        <Icon name="ChevronRight" size={16} color={colors.textMuted} />
      </View>

      {renderHighlightedTitle(item.title)}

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
  );

  const errorView = useMemo(() => {
    if (!searchQuery.error) {
      return null;
    }
    if (searchQuery.error instanceof ApiError) {
      if (searchQuery.error.status === 404) {
        return {
          testID: 'search-error-404',
          icon: 'ShieldCheck' as const,
          title: copy.search.notFoundTitle,
          body: copy.search.notFoundSubtitle,
          canRetry: false,
        };
      }
      if (searchQuery.error.status === 429) {
        return {
          testID: 'search-error-429',
          icon: 'Clock' as const,
          title: copy.search.rateLimitTitle,
          body: copy.search.rateLimitBody(
            searchQuery.error.problem?.retryAfterSeconds,
          ),
          canRetry: true,
        };
      }
      if (searchQuery.error.status === 503 || searchQuery.error.status === 408) {
        return {
          testID: 'search-error-503',
          icon: 'AlertTriangle' as const,
          title: copy.search.timeoutTitle,
          body: copy.search.timeoutBody,
          canRetry: true,
        };
      }
    }
    return {
      testID: 'search-error-generic',
      icon: 'AlertCircle' as const,
      title: copy.myTasks.errorGeneric,
      body: copy.search.privacyNotice,
      canRetry: true,
    };
  }, [copy, searchQuery.error]);

  const handleSelectRecent = (term: string) => {
    setInputText(term);
    setDebouncedQuery(term);
  };

  return (
    <View
      testID="global-search-screen"
      style={[
        styles.screen,
        {
          backgroundColor: colors.bgCanvas,
          paddingTop: isGlobalBannerVisible ? 0 : insets.top,
        },
      ]}>
      {/* Search Header */}
      <View style={styles.headerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.search.backA11y}
          onPress={onBack}
          testID="search-back-button"
          style={({ pressed }) => [
            styles.iconBtn,
            pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
          ]}>
          <Icon name="ChevronLeft" size={20} color={colors.textPrimary} />
        </Pressable>

        <View
          style={[
            styles.searchBox,
            {
              backgroundColor: colors.bgSurface,
              borderColor:
                inputValidation.reason === 'too_long'
                  ? colors.dangerFg
                  : colors.borderStrong,
            },
          ]}>
          <Icon name="Search" size={16} color={colors.textMuted} />
          <TextInput
            ref={inputRef}
            autoFocus
            value={inputText}
            onChangeText={setInputText}
            placeholder={copy.search.placeholder}
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            accessibilityLabel={copy.search.placeholder}
            testID="global-search-input"
            style={[TYPOGRAPHY.bodyMedium, styles.searchInput, { color: colors.textPrimary }]}
          />
          {inputText.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.search.clearA11y}
              onPress={() => {
                searchAbortRef.current?.abort();
                setInputText('');
                setDebouncedQuery('');
                inputRef.current?.focus();
              }}
              testID="search-clear-button"
              style={styles.clearBtn}>
              <Icon name="X" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* Workspace scope chip + privacy note */}
      <View style={styles.scopeRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setWorkspacePickerOpen((open) => !open)}
          testID="search-scope-chip"
          style={[
            styles.scopeChip,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <Icon name="LayoutGrid" size={14} color={colors.brandPrimary} />
          <AppText variant="labelSmall" tone="primary" numberOfLines={1}>
            {`${copy.search.scopePrefix} ${selectedWorkspace?.name ?? '—'}`}
          </AppText>
          <Icon name="ChevronDown" size={14} color={colors.textMuted} />
        </Pressable>
      </View>

      {workspacePickerOpen && workspaces.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.wsPicker}
          contentContainerStyle={styles.wsPickerScroll}
          testID="search-workspace-picker">
          {workspaces.map((ws) => {
            const active = ws.id === selectedWorkspaceId;
            return (
              <Pressable
                key={ws.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  searchAbortRef.current?.abort();
                  setWorkspaceOverrideId(ws.id);
                  setWorkspacePickerOpen(false);
                }}
                testID={`search-ws-option-${ws.id}`}
                style={[
                  styles.wsChip,
                  {
                    backgroundColor: active
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {ws.name}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Content states */}
      {!selectedWorkspaceId ? (
        <View style={styles.centerState} testID="search-no-workspace">
          <Icon name="LayoutGrid" size={28} color={colors.textMuted} />
          <AppText variant="headingSmall" tone="primary" align="center">
            {copy.search.noWorkspaceTitle}
          </AppText>
          <AppText variant="bodySmall" tone="muted" align="center">
            {copy.search.noWorkspaceSubtitle}
          </AppText>
        </View>
      ) : inputValidation.reason === 'too_long' ? (
        <View style={styles.hintCard} testID="search-too-long-hint">
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {copy.search.hintTooLong(DISCOVERY_LIMITS.MAX_QUERY_CODE_POINTS)}
          </AppText>
        </View>
      ) : !inputValidation.valid ? (
        <ScrollView
          contentContainerStyle={styles.idleContent}
          keyboardShouldPersistTaps="handled">
          <View
            testID="search-min-chars-hint"
            style={[
              styles.hintBox,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="Search" size={16} color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="secondary" style={styles.flexOne}>
              {copy.search.hintMinChars}
            </AppText>
          </View>

          {recentSearches.length > 0 ? (
            <View style={styles.recentSection} testID="search-recent-section">
              <View style={styles.recentHeader}>
                <AppText variant="labelSmall" tone="muted">
                  {copy.search.recentTitle}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => clearRecentSearches(selectedWorkspaceId)}
                  testID="search-clear-recent">
                  <AppText variant="microCaption" tone="brand">
                    {copy.search.clearRecent}
                  </AppText>
                </Pressable>
              </View>
              <View style={styles.recentChips}>
                {recentSearches.map((term) => (
                  <Pressable
                    key={term}
                    accessibilityRole="button"
                    onPress={() => handleSelectRecent(term)}
                    testID={`search-recent-chip-${term}`}
                    style={[
                      styles.recentChip,
                      {
                        backgroundColor: colors.bgSurface,
                        borderColor: colors.borderSubtle,
                      },
                    ]}>
                    <Icon name="Clock" size={12} color={colors.textMuted} />
                    <AppText variant="labelSmall" tone="secondary">
                      {term}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <AppText variant="microCaption" tone="muted" testID="search-privacy-notice">
            {copy.search.privacyNotice}
          </AppText>
        </ScrollView>
      ) : searchQuery.isLoading || searchQuery.isFetching && allResults.length === 0 ? (
        <View style={styles.centerState} testID="search-loading">
          <ActivityIndicator size="small" color={colors.brandPrimary} />
          <AppText variant="bodySmall" tone="muted">
            {copy.search.searching}
          </AppText>
        </View>
      ) : errorView ? (
        <View style={styles.centerState} testID={errorView.testID}>
          <Icon name={errorView.icon} size={28} color={colors.warningFg} />
          <AppText variant="headingSmall" tone="primary" align="center">
            {errorView.title}
          </AppText>
          <AppText variant="bodySmall" tone="muted" align="center" selectable>
            {errorView.body}
          </AppText>
          {errorView.canRetry ? (
            <Button
              label={copy.search.retry}
              variant="secondary"
              size="sm"
              onPress={() => {
                void searchQuery.refetch();
              }}
              testID="search-retry-button"
            />
          ) : null}
        </View>
      ) : (
        <FlatList
          data={otherResults}
          keyExtractor={(item) => item.taskId}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          initialNumToRender={8}
          maxToRenderPerBatch={6}
          windowSize={9}
          contentContainerStyle={[
            styles.listContent,
            !exactMatch && otherResults.length === 0 ? styles.emptyContainer : null,
          ]}
          ListHeaderComponent={
            exactMatch ? (
              <View style={styles.sectionBlock} testID="search-exact-match-section">
                <AppText variant="eyebrow" tone="brand">
                  {copy.search.exactMatchTitle}
                </AppText>
                {renderResultCard(exactMatch, true)}
                {otherResults.length > 0 ? (
                  <AppText
                    variant="eyebrow"
                    tone="muted"
                    style={styles.otherHeaderLabel}>
                    {copy.search.otherResultsTitle}
                  </AppText>
                ) : null}
              </View>
            ) : otherResults.length > 0 ? (
              <AppText variant="eyebrow" tone="muted" style={styles.sectionTitle}>
                {copy.search.allResultsTitle}
              </AppText>
            ) : undefined
          }
          renderItem={({ item }) => renderResultCard(item, false)}
          ListEmptyComponent={
            !exactMatch ? (
              <View style={styles.centerState} testID="search-empty">
                <Icon name="Search" size={28} color={colors.textMuted} />
                <AppText variant="headingSmall" tone="primary" align="center">
                  {copy.search.emptyTitle}
                </AppText>
                <AppText variant="bodySmall" tone="muted" align="center">
                  {copy.search.emptySubtitle}
                </AppText>
              </View>
            ) : undefined
          }
          ListFooterComponent={
            searchQuery.hasNextPage ? (
              <View style={styles.footerLoader}>
                <Button
                  label={
                    searchQuery.isFetchingNextPage
                      ? copy.search.loadingMore
                      : copy.search.loadMore
                  }
                  variant="secondary"
                  size="sm"
                  loading={searchQuery.isFetchingNextPage}
                  onPress={() => {
                    void searchQuery.fetchNextPage();
                  }}
                  testID="search-load-more"
                />
              </View>
            ) : undefined
          }
        />
      )}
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
  headerRow: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
  },
  clearBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scopeRow: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  scopeChip: {
    minHeight: 32,
    maxWidth: '100%',
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  // A horizontal ScrollView grows vertically by default and stretches its chips.
  wsPicker: {
    flexGrow: 0,
    flexShrink: 0,
  },
  wsPickerScroll: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
    gap: SPACING.sm,
  },
  wsChip: {
    minHeight: 30,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idleContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.lg,
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  hintCard: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  recentSection: {
    gap: SPACING.sm,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  recentChip: {
    minHeight: 32,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  listContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xs,
    paddingBottom: SPACING['3xl'],
    gap: SPACING.sm,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  sectionBlock: {
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  sectionTitle: {
    marginBottom: SPACING.xs,
  },
  otherHeaderLabel: {
    marginTop: SPACING.sm,
  },
  resultCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
    marginBottom: SPACING.sm,
  },
  resultTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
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
