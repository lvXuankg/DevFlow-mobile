import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopAppBar } from '@/components/molecules';
import { AppText, Badge, Button, Icon, type BadgeTone } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { formatDateTime } from '@/i18n/formatters';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryClient } from '@/lib/query-client';
import { workspaceOpsApi, workspaceOpsKeys } from '@/lib/workspace-ops-api';
import { useLocaleStore } from '@/stores/locale-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  GIT_OUTBOX_EVENT_TYPES,
  isWorkspaceManager,
  type GitOutboxEventType,
  type GitOutboxFailedItem,
} from '@/types/workspace-ops';

function eventTypeMeta(
  eventType: string,
  copy: ReturnType<typeof useWorkspaceAccountCopy>,
): { label: string; tone: BadgeTone; errorSummary: string } {
  switch (eventType) {
    case 'git.commit_linked':
      return {
        label: copy.outbox.typeCommit,
        tone: 'info',
        errorSummary: copy.outbox.humanErrorCommit,
      };
    case 'git.pr_opened':
      return {
        label: copy.outbox.typePrOpened,
        tone: 'violet',
        errorSummary: copy.outbox.humanErrorPrOpened,
      };
    case 'git.pr_merged':
      return {
        label: copy.outbox.typePrMerged,
        tone: 'success',
        errorSummary: copy.outbox.humanErrorPrMerged,
      };
    default:
      return {
        label: eventType,
        tone: 'warning',
        errorSummary: copy.outbox.humanErrorGeneric,
      };
  }
}

export function GitOutboxScreen() {
  const { colors, shadows } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const copy = useWorkspaceAccountCopy();
  const locale = useLocaleStore((state) => state.locale);

  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);

  const [selectedRepoId, setSelectedRepoId] = useState<string | undefined>(undefined);
  const [selectedEventType, setSelectedEventType] = useState<GitOutboxEventType | undefined>(
    undefined,
  );
  const [pageSize, setPageSize] = useState(20);
  const [requeueingId, setRequeueingId] = useState<string | null>(null);
  const [requeueingAll, setRequeueingAll] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const workspacesQuery = useQuery({
    queryKey: workspaceOpsKeys.workspaces,
    queryFn: ({ signal }) => workspaceOpsApi.listWorkspaces(signal),
    retry: false,
  });

  const activeWorkspace =
    workspacesQuery.data?.find((ws) => ws.id === activeWorkspaceId) ??
    workspacesQuery.data?.[0] ??
    null;
  const workspaceId = activeWorkspace?.id ?? '';
  const isManager = isWorkspaceManager(activeWorkspace?.role);

  const reposQuery = useQuery({
    queryKey: workspaceOpsKeys.githubRepos(workspaceId),
    queryFn: ({ signal }) => workspaceOpsApi.listGitHubRepositories(workspaceId, signal),
    enabled: Boolean(workspaceId) && isManager,
    retry: false,
  });

  const outboxQuery = useQuery({
    queryKey: workspaceOpsKeys.outboxFailed(workspaceId, {
      repositoryId: selectedRepoId,
      eventType: selectedEventType,
      page: 0,
      size: pageSize,
    }),
    queryFn: ({ signal }) =>
      workspaceOpsApi.listFailedOutboxEvents(
        workspaceId,
        {
          repositoryId: selectedRepoId,
          eventType: selectedEventType,
          page: 0,
          size: pageSize,
        },
        signal,
      ),
    enabled: Boolean(workspaceId) && isManager,
    retry: false,
  });

  const items = outboxQuery.data?.items ?? [];
  const totalElements = outboxQuery.data?.totalElements ?? 0;
  const hasMore = items.length < totalElements && pageSize < 50;
  const repositories = reposQuery.data?.repositories ?? [];

  const invalidateOutbox = () => {
    if (!workspaceId) {
      return;
    }
    void queryClient.invalidateQueries({
      queryKey: workspaceOpsKeys.outboxFailedRoot(workspaceId),
    });
  };

  const handleRetryOne = async (item: GitOutboxFailedItem) => {
    if (!workspaceId) {
      return;
    }
    setRequeueingId(item.id);
    setFeedback(null);
    try {
      await workspaceOpsApi.requeueOutboxEvent(workspaceId, item.id);
      setFeedback({ tone: 'success', text: copy.outbox.requeuedOne });
      invalidateOutbox();
    } catch (error) {
      setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? copy.common.retry });
    } finally {
      setRequeueingId(null);
    }
  };

  const handleRetryAll = async () => {
    if (!workspaceId) {
      return;
    }
    setRequeueingAll(true);
    setFeedback(null);
    try {
      const response = await workspaceOpsApi.requeueAllFailedOutbox(workspaceId, {
        repositoryId: selectedRepoId,
        eventType: selectedEventType,
      });
      setFeedback({
        tone: 'success',
        text: copy.outbox.requeuedMany(response.requeuedCount),
      });
      invalidateOutbox();
    } catch (error) {
      setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? copy.common.retry });
    } finally {
      setRequeueingAll(false);
    }
  };

  const isForbidden =
    outboxQuery.error instanceof ApiError && outboxQuery.error.status === 403;

  const pullRefresh = usePullRefresh(outboxQuery.isRefetching, () => {
    void outboxQuery.refetch();
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.outbox.title}
        onBack={() => router.back()}
        testID="git-outbox-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        <View style={styles.headerRow}>
          <Badge
            label={copy.outbox.failedCountBadge(totalElements)}
            tone={totalElements > 0 ? 'danger' : 'success'}
            size="md"
            dot
            testID="outbox-failed-count-badge"
          />
          <Button
            label={copy.outbox.retryAllCta}
            variant="primary"
            size="sm"
            leftIcon="Refresh"
            loading={requeueingAll}
            disabled={!isManager || totalElements === 0}
            onPress={() => {
              void handleRetryAll();
            }}
            testID="outbox-retry-all-button"
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedEventType(undefined)}
            testID="outbox-filter-type-all"
            style={[
              styles.chip,
              {
                backgroundColor: !selectedEventType
                  ? colors.brandPrimarySubtle
                  : colors.bgSurface,
                borderColor: !selectedEventType
                  ? colors.brandPrimary
                  : colors.borderSubtle,
              },
            ]}>
            <AppText
              variant="labelSmall"
              color={!selectedEventType ? colors.brandPrimary : colors.textSecondary}>
              {copy.outbox.filterTypeAll}
            </AppText>
          </Pressable>
          {GIT_OUTBOX_EVENT_TYPES.map((eventType) => {
            const meta = eventTypeMeta(eventType, copy);
            const selected = selectedEventType === eventType;
            return (
              <Pressable
                key={eventType}
                accessibilityRole="button"
                onPress={() => setSelectedEventType(eventType)}
                testID={`outbox-filter-type-${eventType}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={selected ? colors.brandPrimary : colors.textSecondary}>
                  {meta.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {repositories.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSelectedRepoId(undefined)}
              style={[
                styles.chip,
                {
                  backgroundColor: !selectedRepoId
                    ? colors.bgSurfaceInteractive
                    : colors.bgSurface,
                  borderColor: !selectedRepoId
                    ? colors.borderStrong
                    : colors.borderSubtle,
                },
              ]}>
              <AppText variant="labelSmall" tone="primary">
                {copy.outbox.filterRepoAll}
              </AppText>
            </Pressable>
            {repositories.map((repo) => {
              const selected = selectedRepoId === repo.id;
              return (
                <Pressable
                  key={repo.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedRepoId(repo.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected
                        ? colors.bgSurfaceInteractive
                        : colors.bgSurface,
                      borderColor: selected
                        ? colors.borderStrong
                        : colors.borderSubtle,
                    },
                  ]}>
                  <AppText variant="labelSmall" tone="secondary">
                    {repo.repository}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {feedback ? (
          <View
            testID="outbox-feedback-banner"
            style={[
              styles.feedbackBox,
              {
                backgroundColor:
                  feedback.tone === 'success' ? colors.successBg : colors.dangerBg,
                borderColor:
                  feedback.tone === 'success' ? colors.successFg : colors.dangerFg,
              },
            ]}>
            <AppText
              variant="bodySmall"
              color={feedback.tone === 'success' ? colors.successFg : colors.dangerFg}>
              {feedback.text}
            </AppText>
          </View>
        ) : null}

        {!isManager || isForbidden ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <Icon name="Lock" size={22} color={colors.textMuted} />
            <AppText variant="cardTitle" tone="primary">
              {copy.outbox.forbiddenTitle}
            </AppText>
            <AppText variant="bodySmall" tone="muted">
              {copy.outbox.forbiddenBody}
            </AppText>
          </View>
        ) : outboxQuery.isPending ? (
          <View style={styles.centerPad}>
            <ActivityIndicator color={colors.brandPrimary} />
          </View>
        ) : outboxQuery.isError ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.dangerFg },
            ]}>
            <AppText selectable variant="bodySmall" tone="danger">
              {getErrorMessage(outboxQuery.error)}
            </AppText>
          </View>
        ) : items.length === 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <Icon name="CheckCircle" size={26} color={colors.successFg} />
            <AppText variant="cardTitle" tone="primary">
              {copy.outbox.emptyTitle}
            </AppText>
            <AppText variant="bodySmall" tone="muted">
              {copy.outbox.emptyBody}
            </AppText>
          </View>
        ) : (
          <View style={styles.list}>
            {items.map((item) => {
              const meta = eventTypeMeta(item.eventType, copy);
              return (
                <View
                  key={item.id}
                  testID={`outbox-item-${item.id}`}
                  style={[
                    styles.card,
                    shadows.card,
                    { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  ]}>
                  <View style={styles.headerRow}>
                    <Badge label={meta.label} tone={meta.tone} size="sm" />
                    <Badge
                      label={copy.outbox.attemptsLabel(item.attempts)}
                      tone="warning"
                      size="sm"
                    />
                  </View>
                  <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                    {item.repo}
                  </AppText>
                  <AppText variant="bodySmall" tone="secondary">
                    {meta.errorSummary}
                  </AppText>
                  <View style={styles.headerRow}>
                    <AppText variant="microCaption" tone="muted">
                      {formatDateTime(item.occurredAt, locale)}
                    </AppText>
                    <Button
                      label={copy.outbox.retryOne}
                      variant="secondary"
                      size="sm"
                      leftIcon="Refresh"
                      loading={requeueingId === item.id}
                      disabled={requeueingAll}
                      onPress={() => {
                        void handleRetryOne(item);
                      }}
                      testID={`outbox-retry-${item.id}`}
                    />
                  </View>
                </View>
              );
            })}

            {hasMore ? (
              <Button
                label={copy.common.loadMore}
                variant="secondary"
                size="md"
                fullWidth
                onPress={() => setPageSize((prev) => Math.min(50, prev + 20))}
                testID="outbox-load-more"
              />
            ) : null}
          </View>
        )}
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
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  filterRow: {
    gap: SPACING.xs,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    justifyContent: 'center',
  },
  feedbackBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  list: {
    gap: SPACING.sm,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  centerPad: {
    padding: SPACING.xl,
    alignItems: 'center',
  },
});
