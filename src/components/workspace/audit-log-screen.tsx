import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AuditFilterSheet,
  EMPTY_AUDIT_FILTER,
  type AuditFilterDraft,
  type AuditTimeRange,
} from './audit-filter-sheet';
import { StateCard } from './state-card';
import { useActiveWorkspace } from './use-active-workspace';
import { TopAppBar } from '@/components/molecules';
import { AppText, Button } from '@/components/ui';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { formatDateTime } from '@/i18n/formatters';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { useWorkspaceAdminCopy, type WorkspaceAdminCopy } from '@/i18n/workspace-admin-copy';
import { formatChangedFields } from '@/lib/changed-field-labels';
import { downloadAndShareExport, EXPORT_TIMEOUT_MS } from '@/lib/csv-export';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError, isAbortError } from '@/lib/problem-detail';
import { auditExportPath, workspaceAdminApi, workspaceAdminKeys } from '@/lib/workspace-admin-api';
import { workspaceOpsApi, workspaceOpsKeys } from '@/lib/workspace-ops-api';
import { useLocaleStore } from '@/stores/locale-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { AuditLogFilter, AuditLogItem } from '@/types/workspace-admin';

const DAY_MS = 24 * 60 * 60 * 1000;
const RANGE_DAYS: Record<Exclude<AuditTimeRange, ''>, number> = { day: 1, week: 7, month: 30 };
const MEMBER_LOOKUP_SIZE = 50;

/** Resolved once when applied, so the query key stays stable between renders. */
function toApiFilter(draft: AuditFilterDraft): AuditLogFilter {
  return {
    ...(draft.source ? { source: draft.source } : {}),
    ...(draft.actor ? { actor: draft.actor } : {}),
    ...(draft.action ? { action: draft.action } : {}),
    ...(draft.range
      ? { from: new Date(Date.now() - RANGE_DAYS[draft.range] * DAY_MS).toISOString() }
      : {}),
  };
}

function actionLabel(action: string, copy: WorkspaceAdminCopy['audit']): string {
  const labels: Record<string, string> = copy.actions;
  return labels[action] ?? action;
}

export function AuditLogScreen() {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { t } = useTranslation();
  const adminCopy = useWorkspaceAdminCopy();
  const copy = adminCopy.audit;
  const { common } = useWorkspaceAccountCopy();
  const locale = useLocaleStore((state) => state.locale);
  const { workspacesQuery, workspaceId, isManager } = useActiveWorkspace();

  const [draft, setDraft] = useState<AuditFilterDraft>(EMPTY_AUDIT_FILTER);
  const [filter, setFilter] = useState<AuditLogFilter>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );
  const exportRef = useRef<AbortController | null>(null);

  useEffect(() => () => exportRef.current?.abort(), []);

  const membersQuery = useQuery({
    queryKey: workspaceOpsKeys.members(workspaceId, '', 0, MEMBER_LOOKUP_SIZE),
    queryFn: ({ signal }) =>
      workspaceOpsApi.listWorkspaceMembers(
        workspaceId,
        { page: 0, size: MEMBER_LOOKUP_SIZE },
        signal,
      ),
    enabled: Boolean(workspaceId) && isManager,
    retry: false,
  });
  const members = useMemo(() => membersQuery.data?.items ?? [], [membersQuery.data]);
  const memberNames = useMemo(
    () => new Map(members.map((member) => [member.userId, member.fullName])),
    [members],
  );

  const logQuery = useInfiniteQuery({
    queryKey: workspaceAdminKeys.auditLog(workspaceId, filter),
    queryFn: ({ pageParam, signal }) =>
      workspaceAdminApi.listAuditLogs(workspaceId, filter, pageParam, signal),
    initialPageParam: { page: 0 } as { page: number; cutoff?: string },
    getNextPageParam: (last) =>
      last.hasNext ? { page: last.page + 1, cutoff: last.cutoff } : undefined,
    enabled: Boolean(workspaceId) && isManager,
    retry: false,
  });

  const pages = logQuery.data?.pages;
  const items = useMemo(() => pages?.flatMap((page) => page.items) ?? [], [pages]);
  const activeFilterCount = Object.values(draft).filter(Boolean).length;
  const isForbidden = logQuery.error instanceof ApiError && logQuery.error.status === 403;
  const loadFailed = workspacesQuery.isError || (logQuery.isError && !pages);

  const applyFilter = (next: AuditFilterDraft) => {
    setDraft(next);
    setFilter(toApiFilter(next));
    setFilterOpen(false);
    setFeedback(null);
  };

  const actorName = (item: AuditLogItem): string => {
    if (item.actorKind === 'SYSTEM_GIT') {
      return copy.actorGit;
    }
    if (item.actorKind === 'DELETED_USER' || !item.actorId) {
      return copy.actorDeleted;
    }
    return memberNames.get(item.actorId) ?? copy.actorFormer;
  };

  const handleExport = async () => {
    if (exporting) {
      exportRef.current?.abort();
      return;
    }
    const controller = new AbortController();
    exportRef.current = controller;
    setExporting(true);
    setFeedback(null);
    try {
      const result = await downloadAndShareExport({
        path: auditExportPath(workspaceId, filter, pages?.[0]?.cutoff),
        format: 'csv',
        fallbackFilename: 'workspace-audit.csv',
        dialogTitle: copy.exportDialogTitle,
        signal: controller.signal,
        timeoutMs: EXPORT_TIMEOUT_MS,
      });
      setFeedback({
        tone: 'success',
        text:
          !result.shared && result.platform === 'native'
            ? copy.exportNoShare(result.filename)
            : copy.exported(result.filename),
      });
    } catch (error) {
      if (controller.signal.aborted) {
        setFeedback({ tone: 'success', text: copy.exportCancelled });
      } else if (isAbortError(error) || (error instanceof Error && error.name === 'TimeoutError')) {
        setFeedback({ tone: 'danger', text: copy.exportTimeout });
      } else {
        setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? common.retry });
      }
    } finally {
      exportRef.current = null;
      setExporting(false);
    }
  };

  const renderEmpty = () => {
    if (loadFailed && !isForbidden) {
      return (
        <StateCard
          tone="danger"
          body={getErrorMessage(workspacesQuery.error ?? logQuery.error) ?? common.retry}
          actionLabel={common.retry}
          onAction={() => {
            void (workspacesQuery.isError ? workspacesQuery.refetch() : logQuery.refetch());
          }}
          testID="audit-error"
        />
      );
    }
    if (isForbidden || (workspacesQuery.isSuccess && !isManager)) {
      return (
        <StateCard
          icon="Lock"
          title={adminCopy.forbiddenTitle}
          body={adminCopy.forbiddenBody}
          testID="audit-forbidden"
        />
      );
    }
    if (logQuery.isPending) {
      return <ActivityIndicator color={colors.brandPrimary} style={styles.loading} />;
    }
    return (
      <StateCard
        icon="Clock"
        title={copy.emptyTitle}
        body={activeFilterCount > 0 ? copy.emptyFiltered : copy.emptyBody}
        testID="audit-empty"
      />
    );
  };

  const pullRefresh = usePullRefresh(logQuery.isRefetching && !logQuery.isFetchingNextPage, () => {
    void logQuery.refetch();
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.title}
        onBack={() => router.back()}
        testID="audit-log-top-bar"
      />
      <FlatList
        testID="audit-log-list"
        data={isForbidden ? [] : items}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}
        onEndReachedThreshold={0.4}
        onEndReached={() => {
          if (logQuery.hasNextPage && !logQuery.isFetching && !logQuery.isFetchNextPageError) {
            void logQuery.fetchNextPage();
          }
        }}
        ListHeaderComponent={
          isManager && !isForbidden ? (
            <View style={styles.header}>
              <View style={styles.toolbar}>
                <Button
                  label={
                    activeFilterCount > 0
                      ? `${copy.filterCta} (${activeFilterCount})`
                      : copy.filterCta
                  }
                  variant="secondary"
                  size="sm"
                  onPress={() => setFilterOpen(true)}
                  testID="audit-filter-open"
                />
                <Button
                  label={exporting ? common.cancel : copy.exportCta}
                  variant="secondary"
                  size="sm"
                  leftIcon={exporting ? undefined : 'Download'}
                  disabled={!exporting && items.length === 0}
                  onPress={() => {
                    void handleExport();
                  }}
                  testID="audit-export"
                />
              </View>
              {feedback ? (
                <AppText
                  accessibilityLiveRegion="polite"
                  variant="bodySmall"
                  color={feedback.tone === 'success' ? colors.successFg : colors.dangerFg}
                  testID="audit-feedback">
                  {feedback.text}
                </AppText>
              ) : null}
            </View>
          ) : undefined
        }
        ListEmptyComponent={renderEmpty}
        renderItem={({ item }) => (
          <View
            testID={`audit-item-${item.id}`}
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <AppText variant="cardTitle" tone="primary">
              {actionLabel(item.action, copy)}
            </AppText>
            <AppText variant="bodySmall" tone="secondary">
              {actorName(item)}
            </AppText>
            {item.changedFields.length > 0 ? (
              <AppText variant="bodySmall" tone="muted">
                {copy.changedFields(formatChangedFields(item.changedFields, t))}
              </AppText>
            ) : null}
            <AppText variant="microCaption" tone="muted">
              {formatDateTime(item.occurredAt, locale)}
            </AppText>
          </View>
        )}
        ListFooterComponent={
          items.length === 0 || isForbidden ? undefined : logQuery.isFetchingNextPage ? (
            <ActivityIndicator color={colors.brandPrimary} style={styles.loading} />
          ) : logQuery.isFetchNextPageError ? (
            <StateCard
              tone="danger"
              body={getErrorMessage(logQuery.error) ?? common.retry}
              actionLabel={common.retry}
              onAction={() => {
                void logQuery.fetchNextPage();
              }}
              testID="audit-more-error"
            />
          ) : pages?.[pages.length - 1]?.pageLimitReached ? (
            <AppText variant="bodySmall" tone="muted" testID="audit-limit-reached">
              {copy.limitReached}
            </AppText>
          ) : undefined
        }
      />
      {filterOpen ? (
        <AuditFilterSheet
          value={draft}
          members={members}
          onApply={applyFilter}
          onClose={() => setFilterOpen(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.sm,
  },
  header: {
    gap: SPACING.sm,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  loading: {
    padding: SPACING.xl,
  },
});
