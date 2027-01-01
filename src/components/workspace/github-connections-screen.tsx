import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalDialogShell, TopAppBar } from '@/components/molecules';
import { AppText, Badge, Button, Icon, type BadgeTone } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { formatDateTime } from '@/i18n/formatters';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { boardApi } from '@/lib/board-api';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryClient } from '@/lib/query-client';
import { workspaceOpsApi, workspaceOpsKeys } from '@/lib/workspace-ops-api';
import { useLocaleStore } from '@/stores/locale-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { RADIUS, SPACING, TYPOGRAPHY, useDevFlowTheme } from '@/theme';
import {
  isWorkspaceManager,
  normalizeWorkspaceRole,
  type GitHubRepositoryConnectionResponse,
} from '@/types/workspace-ops';

import {
  WebhookSecretModal,
  type WebhookSecretModalMode,
} from './webhook-secret-modal';

interface RepoNotice {
  tone: 'success' | 'warning' | 'danger';
  text: string;
}

function statusBadgeProps(
  status: string,
  copy: ReturnType<typeof useWorkspaceAccountCopy>,
): { label: string; tone: BadgeTone } {
  switch (status.toUpperCase()) {
    case 'VERIFIED':
      return { label: copy.github.statusVerified, tone: 'success' };
    case 'DEGRADED':
      return { label: copy.github.statusDegraded, tone: 'danger' };
    case 'VERIFIED_LEGACY':
      return { label: copy.github.statusLegacy, tone: 'info' };
    default:
      return { label: copy.github.statusPending, tone: 'warning' };
  }
}

export function GitHubConnectionsScreen() {
  const { colors, shadows } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const copy = useWorkspaceAccountCopy();
  const locale = useLocaleStore((state) => state.locale);

  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const [modalMode, setModalMode] = useState<WebhookSecretModalMode>(null);
  const [copiedRepoId, setCopiedRepoId] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());
  const [checkingRepoId, setCheckingRepoId] = useState<string | null>(null);
  const [repoNotices, setRepoNotices] = useState<Record<string, RepoNotice>>({});
  const [disconnectTarget, setDisconnectTarget] =
    useState<GitHubRepositoryConnectionResponse | null>(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  const [disconnectedRepo, setDisconnectedRepo] = useState<string | null>(null);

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
  const isOwner = normalizeWorkspaceRole(activeWorkspace?.role) === 'OWNER';

  const reposQuery = useQuery({
    queryKey: workspaceOpsKeys.githubRepos(workspaceId),
    queryFn: ({ signal }) => workspaceOpsApi.listGitHubRepositories(workspaceId, signal),
    enabled: Boolean(workspaceId) && isManager,
    retry: false,
  });

  const boardsQuery = useQuery({
    queryKey: ['boards', 'workspace', workspaceId, 'picker'],
    queryFn: ({ signal }) =>
      boardApi.listWorkspaceBoards(workspaceId, { page: 0, size: 50 }, signal),
    enabled: Boolean(workspaceId) && isManager,
    retry: false,
  });

  const outboxCountQuery = useQuery({
    queryKey: workspaceOpsKeys.outboxFailed(workspaceId, { page: 0, size: 1 }),
    queryFn: ({ signal }) =>
      workspaceOpsApi.listFailedOutboxEvents(workspaceId, { page: 0, size: 1 }, signal),
    enabled: Boolean(workspaceId) && isManager,
    retry: false,
  });

  const repositories = reposQuery.data?.repositories ?? [];
  const callbackMissing =
    repositories.length > 0 && repositories.some((repo) => repo.callbackUrl === null);
  const failedCount = outboxCountQuery.data?.totalElements ?? 0;
  const connectDisabled = !isManager || callbackMissing;

  const handleCopyUrl = async (repo: GitHubRepositoryConnectionResponse) => {
    if (!repo.callbackUrl) {
      return;
    }
    await Clipboard.setStringAsync(repo.callbackUrl);
    setCopiedRepoId(repo.id);
  };

  const handleRefresh = () => {
    void reposQuery.refetch();
    void outboxCountQuery.refetch();
  };

  const handleCheck = async (repo: GitHubRepositoryConnectionResponse) => {
    setCheckingRepoId(repo.id);
    try {
      const check = await workspaceOpsApi.checkGitHubRepository(workspaceId, repo.id);
      setRepoNotices((prev) => ({
        ...prev,
        [repo.id]: {
          tone: check.healthy ? 'success' : 'warning',
          text: copy.github.checkResults[check.result],
        },
      }));
      void reposQuery.refetch();
    } catch (error) {
      setRepoNotices((prev) => ({
        ...prev,
        [repo.id]: { tone: 'danger', text: getErrorMessage(error) ?? copy.common.retry },
      }));
    } finally {
      setCheckingRepoId(null);
    }
  };

  const handleDisconnect = async () => {
    if (!disconnectTarget) {
      return;
    }
    setDisconnecting(true);
    setDisconnectError(null);
    try {
      await workspaceOpsApi.disconnectGitHubRepository(workspaceId, disconnectTarget.id);
      setDisconnectedRepo(disconnectTarget.repository);
      setDisconnectTarget(null);
      handleRefresh();
    } catch (error) {
      setDisconnectError(getErrorMessage(error));
    } finally {
      setDisconnecting(false);
    }
  };

  const isForbidden =
    reposQuery.error instanceof ApiError && reposQuery.error.status === 403;

  const pullRefresh = usePullRefresh(reposQuery.isRefetching, handleRefresh);

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.github.title}
        onBack={() => router.back()}
        testID="github-connections-top-bar"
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
        <Button
          label={`+ ${copy.github.connectCta}`}
          variant="primary"
          size="md"
          fullWidth
          disabled={connectDisabled}
          onPress={() => setModalMode({ kind: 'connect' })}
          testID="github-connect-repo-button"
        />

        {disconnectedRepo ? (
          <View
            testID="github-disconnected-banner"
            style={[
              styles.banner,
              { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
            ]}>
            <Icon name="AlertCircle" size={18} color={colors.infoFg} />
            <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
              {copy.github.disconnected(disconnectedRepo)}
            </AppText>
          </View>
        ) : null}

        {callbackMissing ? (
          <View
            testID="github-callback-missing-banner"
            style={[
              styles.banner,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="AlertTriangle" size={18} color={colors.warningFg} />
            <View style={styles.flexOne}>
              <AppText variant="labelSmall" color={colors.warningFg}>
                {copy.github.callbackMissingTitle}
              </AppText>
              <AppText variant="bodySmall" color={colors.warningFg}>
                {copy.github.callbackMissingBody}
              </AppText>
            </View>
          </View>
        ) : null}

        {failedCount > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(tabs)/workspace/git-outbox' as Href)}
            testID="github-failed-outbox-banner"
            style={[
              styles.banner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
            <AppText variant="bodySmall" color={colors.dangerFg} style={styles.flexOne}>
              {copy.github.failedBanner(failedCount)}
            </AppText>
            <AppText variant="labelSmall" color={colors.dangerFg}>
              {copy.github.failedBannerAction} →
            </AppText>
          </Pressable>
        ) : null}

        {!isManager || isForbidden ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <AppText variant="bodySmall" tone="muted">
              {copy.github.ownerAdminOnly}
            </AppText>
          </View>
        ) : reposQuery.isPending ? (
          <View style={styles.centerPad}>
            <ActivityIndicator color={colors.brandPrimary} />
          </View>
        ) : reposQuery.isError ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.dangerFg },
            ]}>
            <AppText selectable variant="bodySmall" tone="danger">
              {getErrorMessage(reposQuery.error)}
            </AppText>
          </View>
        ) : repositories.length === 0 ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <Icon name="GitHub" size={28} color={colors.textMuted} />
            <AppText variant="cardTitle" tone="primary">
              {copy.github.emptyTitle}
            </AppText>
            <AppText variant="bodySmall" tone="muted">
              {copy.github.emptyBody}
            </AppText>
          </View>
        ) : (
          repositories.map((repo) => {
            const badge = statusBadgeProps(repo.status, copy);
            const notice = repoNotices[repo.id];
            const graceActive =
              repo.previousSecretValidUntil !== null &&
              Date.parse(repo.previousSecretValidUntil) > nowMs;
            return (
              <View
                key={repo.id}
                testID={`github-repo-card-${repo.id}`}
                style={[
                  styles.card,
                  shadows.card,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                ]}>
                <View style={styles.rowBetween}>
                  <View style={styles.repoTitleRow}>
                    <Icon name="GitHub" size={18} color={colors.textPrimary} />
                    <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                      {repo.repository}
                    </AppText>
                  </View>
                  <Badge label={badge.label} tone={badge.tone} size="sm" dot />
                </View>

                <View style={styles.metricsRow}>
                  <Badge
                    label={copy.github.failures24h(repo.recentFailureCount)}
                    tone={repo.recentFailureCount > 0 ? 'danger' : 'neutral'}
                    size="sm"
                  />
                  <AppText variant="microCaption" tone="muted">
                    {copy.github.lastSyncLabel}:{' '}
                    {repo.lastDeliveryAt
                      ? formatDateTime(repo.lastDeliveryAt, locale)
                      : copy.github.neverSynced}
                  </AppText>
                </View>

                {graceActive && repo.previousSecretValidUntil ? (
                  <Badge
                    label={copy.github.graceActive(
                      formatDateTime(repo.previousSecretValidUntil, locale),
                    )}
                    tone="warning"
                    icon="Clock"
                    size="sm"
                  />
                ) : null}

                <View
                  style={[
                    styles.urlBox,
                    {
                      backgroundColor: colors.bgSurfaceElevated,
                      borderColor: colors.borderSubtle,
                    },
                  ]}>
                  <View style={styles.rowBetween}>
                    <AppText variant="eyebrow" tone="muted">
                      {copy.github.webhookUrlLabel}
                    </AppText>
                    <Button
                      label={
                        copiedRepoId === repo.id ? copy.common.copied : copy.common.copy
                      }
                      variant="ghost"
                      size="sm"
                      disabled={!repo.callbackUrl}
                      leftIcon={copiedRepoId === repo.id ? 'Check' : 'Copy'}
                      onPress={() => {
                        void handleCopyUrl(repo);
                      }}
                      testID={`github-copy-url-${repo.id}`}
                    />
                  </View>
                  <Text
                    selectable
                    style={[
                      TYPOGRAPHY.monoCode,
                      {
                        color: repo.callbackUrl
                          ? colors.textPrimary
                          : colors.warningFg,
                      },
                    ]}>
                    {repo.callbackUrl ?? copy.github.callbackMissingTitle}
                  </Text>
                </View>

                <View style={styles.actionsRow}>
                  <Button
                    label={copy.github.rotateSecret}
                    variant="secondary"
                    size="sm"
                    leftIcon="Key"
                    disabled={!repo.managedSecret}
                    onPress={() => setModalMode({ kind: 'rotate', repository: repo })}
                    testID={`github-rotate-${repo.id}`}
                  />
                  {isOwner ? (
                    <>
                      <Button
                        label={copy.github.checkCta}
                        variant="ghost"
                        size="sm"
                        loading={checkingRepoId === repo.id}
                        disabled={checkingRepoId !== null}
                        onPress={() => {
                          void handleCheck(repo);
                        }}
                        testID={`github-test-${repo.id}`}
                      />
                      <Button
                        label={copy.github.disconnectCta}
                        variant="danger"
                        size="sm"
                        onPress={() => {
                          setDisconnectError(null);
                          setDisconnectTarget(repo);
                        }}
                        testID={`github-disconnect-${repo.id}`}
                      />
                    </>
                  ) : null}
                </View>

                {notice ? (
                  <AppText
                    selectable
                    variant="bodySmall"
                    color={
                      notice.tone === 'success'
                        ? colors.successFg
                        : notice.tone === 'warning'
                          ? colors.warningFg
                          : colors.dangerFg
                    }
                    testID={`github-check-result-${repo.id}`}>
                    {notice.text}
                  </AppText>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      <ModalDialogShell
        visible={disconnectTarget !== null}
        onCancel={() => setDisconnectTarget(null)}
        onConfirm={() => {
          void handleDisconnect();
        }}
        title={copy.github.disconnectTitle}
        body={
          disconnectTarget ? copy.github.disconnectBody(disconnectTarget.repository) : undefined
        }
        tone="danger"
        cancelLabel={copy.common.cancel}
        confirmLabel={copy.github.disconnectCta}
        confirmLoading={disconnecting}
        testID="github-disconnect-dialog">
        {disconnectError ? (
          <AppText
            selectable
            variant="bodySmall"
            tone="danger"
            testID="github-disconnect-error">
            {disconnectError}
          </AppText>
        ) : null}
      </ModalDialogShell>

      {workspaceId ? (
        <WebhookSecretModal
          visible={modalMode !== null}
          workspaceId={workspaceId}
          mode={modalMode}
          boards={boardsQuery.data?.items ?? []}
          onClose={() => setModalMode(null)}
          onSuccess={() => {
            void queryClient.invalidateQueries({
              queryKey: workspaceOpsKeys.githubRepos(workspaceId),
            });
          }}
        />
      ) : null}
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
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  repoTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flex: 1,
    minWidth: 0,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  urlBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm,
    gap: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    flexWrap: 'wrap',
  },
  centerPad: {
    padding: SPACING.xl,
    alignItems: 'center',
  },
});
