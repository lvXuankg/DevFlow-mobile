import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopAppBar } from '@/components/molecules/top-app-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { InputField } from '@/components/ui/input-field';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { useBoardAdminCopy } from '@/i18n/board-admin-copy';
import { formatElapsedTime } from '@/i18n/formatters';
import { boardApi } from '@/lib/board-api';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import { resolveErrorDescriptor } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { formatTaskEtag, taskApi } from '@/lib/task-api';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';
import type { ArchivedTaskItem } from '@/types/board';

export interface ArchivedCardsScreenProps {
  boardId: string;
  onBack?: () => void;
  onOpenTask?: (taskId: string) => void;
  testID?: string;
}

const ARCHIVED_PAGE_SIZE = 20;

export function ArchivedCardsScreen({
  boardId,
  onBack,
  onOpenTask,
  testID = 'archived-cards-screen',
}: ArchivedCardsScreenProps) {
  const copy = useBoardAdminCopy();
  const locale = useLocaleStore((state) => state.locale);
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const [searchTerm, setSearchTerm] = useState('');
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!boardId) {
      return;
    }
    return subscribeToBoardRealtime(queryClient, boardId, {
      onBoardDeleted: () => {
        onBack?.();
      },
    });
  }, [boardId, onBack, queryClient]);

  const archivedQuery = useInfiniteQuery({
    queryKey: [...queryKeys.boards.archived(boardId), 'infinite', ARCHIVED_PAGE_SIZE] as const,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      boardApi.listArchivedTasks(
        boardId,
        { page: pageParam, size: ARCHIVED_PAGE_SIZE },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      lastPage.page + 1 < lastPage.totalPages ? lastPage.page + 1 : undefined,
    enabled: Boolean(boardId),
  });

  const restoreMutation = useMutation({
    mutationFn: async (task: ArchivedTaskItem) => {
      const ifMatch = formatTaskEtag(task.id, task.version);
      return taskApi.restoreTask(task.id, ifMatch);
    },
    onMutate: (task) => {
      setRestoringId(task.id);
      setFeedbackError(null);
      setFeedbackSuccess(null);
    },
    onSuccess: (_result, task) => {
      setFeedbackSuccess(copy.archived.restoredNotice(task.taskKey));
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.archived(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.progressRoot(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.activityRoot(boardId) });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.isPreconditionFailed) {
        setFeedbackError(copy.archived.versionConflict);
        void archivedQuery.refetch();
        return;
      }
      const descriptor = resolveErrorDescriptor(error);
      setFeedbackError(descriptor?.message ?? copy.archived.restoreFailed);
    },
    onSettled: () => {
      setRestoringId(null);
    },
  });

  const firstPage = archivedQuery.data?.pages[0];
  const totalElements = firstPage?.totalElements ?? 0;
  const restoreAllowed = firstPage?.restoreAllowed ?? true;

  const allItems = useMemo(
    () => archivedQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [archivedQuery.data],
  );

  const filteredItems = useMemo(() => {
    const trimmed = searchTerm.trim().toLowerCase();
    if (trimmed.length === 0) {
      return allItems;
    }
    return allItems.filter(
      (item) =>
        item.taskKey.toLowerCase().includes(trimmed) ||
        item.title.toLowerCase().includes(trimmed),
    );
  }, [allItems, searchTerm]);

  const loadError = archivedQuery.error ? resolveErrorDescriptor(archivedQuery.error) : null;
  const screenTitle = copy.archived.titleCount(totalElements);

  const pullRefresh = usePullRefresh(archivedQuery.isRefetching, () => archivedQuery.refetch());

  if (!boardId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
        <TopAppBar variant="subpage" title={copy.archived.titleEmpty} onBack={onBack} />
        <View style={styles.centeredState}>
          <AppText variant="bodyMedium" tone="muted">
            {copy.common.invalidBoardId}
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
      <TopAppBar variant="subpage" title={screenTitle} onBack={onBack} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, SPACING['2xl']) },
        ]}>
        <InputField
          placeholder={copy.archived.searchPlaceholder}
          leftIcon="Search"
          value={searchTerm}
          onChangeText={setSearchTerm}
          accessibilityLabel={copy.archived.searchLabel}
          testID={`${testID}-search-input`}
        />

        {!restoreAllowed ? (
          <View
            testID={`${testID}-restore-disabled-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
            ]}>
            <Icon name="Archive" size={16} color={colors.infoFg} />
            <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
              {copy.archived.readOnly}
            </AppText>
          </View>
        ) : null}

        {feedbackError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-error-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
            <AppText
              variant="bodySmall"
              color={colors.dangerFg}
              selectable
              style={styles.flexOne}>
              {feedbackError}
            </AppText>
          </View>
        ) : null}

        {feedbackSuccess ? (
          <View
            testID={`${testID}-success-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.successBg, borderColor: colors.successFg },
            ]}>
            <Icon name="CheckCircle" size={16} color={colors.successFg} />
            <AppText variant="bodySmall" color={colors.successFg} style={styles.flexOne}>
              {feedbackSuccess}
            </AppText>
          </View>
        ) : null}

        {archivedQuery.isLoading ? (
          <View style={styles.centeredState}>
            <ActivityIndicator color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="muted">
              {copy.archived.loading}
            </AppText>
          </View>
        ) : loadError ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.banner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
            <View style={styles.flexOne}>
              <AppText variant="cardTitle" color={colors.dangerFg}>
                {loadError.title}
              </AppText>
              <AppText variant="bodySmall" color={colors.dangerFg} selectable>
                {loadError.message}
              </AppText>
            </View>
            <Button
              variant="secondary"
              size="sm"
              label={copy.common.retry}
              onPress={() => void archivedQuery.refetch()}
            />
          </View>
        ) : filteredItems.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <Icon name="Archive" size={28} color={colors.textMuted} />
            <AppText variant="bodyMedium" tone="muted">
              {searchTerm.trim().length > 0
                ? copy.archived.noMatch
                : copy.archived.empty}
            </AppText>
          </View>
        ) : (
          <View testID={`${testID}-list`} style={styles.listStack}>
            {filteredItems.map((item) => {
              const isRestoring = restoringId === item.id;
              return (
                <View
                  key={item.id}
                  testID={`${testID}-item-${item.id}`}
                  style={[
                    styles.itemCard,
                    { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  ]}>
                  <View style={styles.itemHeader}>
                    <Badge label={item.taskKey} tone="neutral" size="sm" />
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon="RotateCcw"
                      label={copy.archived.restoreCta}
                      loading={isRestoring}
                      disabled={!restoreAllowed || isRestoring || restoreMutation.isPending}
                      onPress={() => restoreMutation.mutate(item)}
                      testID={`${testID}-restore-${item.id}`}
                    />
                  </View>

                  <Pressable
                    disabled={!onOpenTask}
                    onPress={() => onOpenTask?.(item.id)}
                    style={styles.titleBlock}>
                    <AppText variant="cardTitle" tone="primary" numberOfLines={2}>
                      {item.title}
                    </AppText>
                    <AppText variant="microCaption" tone="muted">
                      {copy.archived.archivedAt} {formatElapsedTime(item.archivedAt, locale)} · v{item.version}
                    </AppText>
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        {archivedQuery.hasNextPage ? (
          <Button
            variant="secondary"
            size="md"
            fullWidth
            label={copy.archived.loadMore}
            loading={archivedQuery.isFetchingNextPage}
            onPress={() => void archivedQuery.fetchNextPage()}
            testID={`${testID}-load-more`}
          />
        ) : null}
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
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  listStack: {
    gap: SPACING.sm,
  },
  itemCard: {
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  titleBlock: {
    gap: 4,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  emptyCard: {
    padding: SPACING['2xl'],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  centeredState: {
    paddingVertical: SPACING['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
});
