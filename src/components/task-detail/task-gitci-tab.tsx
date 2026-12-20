import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { PrCheckRunSheet } from '@/components/task-detail/pr-check-run-sheet';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Icon,
  type BadgeTone,
  type IconName,
} from '@/components/ui';
import { formatRelativeTime } from '@/i18n';
import { getErrorMessage } from '@/lib/error-messages';
import { gitciApi } from '@/lib/gitci-api';
import {
  isSafeGitHubUrl,
  openSafeGitHubBrowserUrl,
} from '@/lib/gitci-url-guard';
import { queryKeys } from '@/lib/query-keys';
import { useLocaleStore } from '@/stores/locale-store';
import {
  COMPONENT_RADIUS,
  FONT_FAMILIES,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';
import type {
  PullRequestAvailability,
  PullRequestCheck,
  PullRequestReviewState,
  PullRequestSummary,
  TaskGitCiRunItem,
  TaskGitPrSummary,
} from '@/types/gitci';
import type { CiFailureSummaryTarget } from '@/types/phase3-contracts';

export interface TaskGitCiTabProps {
  taskId: string;
  workspaceId: string;
  onOpenAiFailureSummary?: (target: CiFailureSummaryTarget) => void;
  testID?: string;
}

function resolvePrStatusMeta(
  status: string,
  t: (key: 'gitci.prStatus.OPEN' | 'gitci.prStatus.MERGED' | 'gitci.prStatus.CLOSED' | 'gitci.prStatus.DRAFT') => string,
): { tone: BadgeTone; label: string; icon: IconName } {
  switch (status.toUpperCase()) {
    case 'MERGED':
      return { tone: 'violet', label: t('gitci.prStatus.MERGED'), icon: 'GitMerge' };
    case 'CLOSED':
      return { tone: 'danger', label: t('gitci.prStatus.CLOSED'), icon: 'Ban' };
    case 'DRAFT':
      return { tone: 'neutral', label: t('gitci.prStatus.DRAFT'), icon: 'GitPullRequest' };
    case 'OPEN':
    default:
      return { tone: 'success', label: t('gitci.prStatus.OPEN'), icon: 'GitPullRequest' };
  }
}

function resolveCiStatusMeta(
  status: string | null | undefined,
  conclusion: string | null | undefined,
  locale: 'vi' | 'en',
): { tone: BadgeTone; label: string; icon: IconName; isFailure: boolean } {
  const key = (conclusion ?? status ?? '').toUpperCase();
  switch (key) {
    case 'SUCCESS':
    case 'PASSED':
      return {
        tone: 'success',
        label: locale === 'en' ? 'Passed' : 'Đạt',
        icon: 'CheckCircle',
        isFailure: false,
      };
    case 'FAILED':
    case 'FAILURE':
    case 'TIMED_OUT':
    case 'ACTION_REQUIRED':
    case 'STARTUP_FAILURE':
      return {
        tone: 'danger',
        label: locale === 'en' ? 'Failed' : 'Lỗi',
        icon: 'AlertTriangle',
        isFailure: true,
      };
    case 'RUNNING':
    case 'IN_PROGRESS':
    case 'QUEUED':
    case 'PENDING':
    case 'WAITING':
      return {
        tone: 'info',
        label: locale === 'en' ? 'Running' : 'Đang chạy',
        icon: 'Clock',
        isFailure: false,
      };
    case 'CANCELLED':
    case 'SKIPPED':
    case 'NEUTRAL':
    case 'STALE':
      return {
        tone: 'neutral',
        label: key,
        icon: 'Ban',
        isFailure: false,
      };
    default:
      return {
        tone: 'neutral',
        label: locale === 'en' ? 'Unknown' : 'Không rõ',
        icon: 'Clock',
        isFailure: false,
      };
  }
}

function resolveReviewBadgeTone(state: PullRequestReviewState): BadgeTone {
  switch (state) {
    case 'APPROVED':
      return 'success';
    case 'CHANGES_REQUESTED':
      return 'danger';
    case 'PENDING':
    default:
      return 'warning';
  }
}

function formatDurationShort(durationMillis: number | null): string | null {
  if (typeof durationMillis !== 'number' || !Number.isFinite(durationMillis)) {
    return null;
  }
  const totalSeconds = Math.max(0, Math.round(durationMillis / 1_000));
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${seconds}s`;
}

function isFailedCheck(check: PullRequestCheck): boolean {
  const key = (check.conclusion ?? check.status).toUpperCase();
  return (
    key === 'FAILURE' ||
    key === 'FAILED' ||
    key === 'TIMED_OUT' ||
    key === 'ACTION_REQUIRED' ||
    key === 'STARTUP_FAILURE'
  );
}

/**
 * `SCR-20` Task Detail Tab 4: Linked Pull Requests, Reviewers, CI Check Runs,
 * availability handling (`AVAILABLE`/`NOT_CONFIGURED`/`UNAVAILABLE`), expanded
 * Git activity (commits + CI runs), and `MOD-27` check run detail sheet.
 */
export function TaskGitCiTab({
  taskId,
  workspaceId,
  onOpenAiFailureSummary,
  testID = 'task-gitci-tab',
}: TaskGitCiTabProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);

  const [prPage, setPrPage] = useState(0);
  const [selectedPrId, setSelectedPrId] = useState<string | null>(null);
  const [activeCheck, setActiveCheck] = useState<PullRequestCheck | null>(null);
  const [urlError, setUrlError] = useState<string | null>(null);

  const pullRequestsQuery = useQuery({
    queryKey: queryKeys.gitci.pullRequests(workspaceId, taskId, prPage),
    queryFn: ({ signal }) =>
      gitciApi.getTaskPullRequests(workspaceId, taskId, prPage, signal),
    enabled: workspaceId.length > 0 && taskId.length > 0,
  });

  const activityQuery = useQuery({
    queryKey: queryKeys.gitci.taskActivity(workspaceId, taskId, 20, 20, 10),
    queryFn: ({ signal }) =>
      gitciApi.getTaskGitActivity(
        workspaceId,
        taskId,
        { commitsLimit: 20, prsLimit: 20, ciRunsLimit: 10 },
        signal,
      ),
    enabled: workspaceId.length > 0 && taskId.length > 0,
  });

  const pullRequests = useMemo(
    () => pullRequestsQuery.data?.pullRequests ?? [],
    [pullRequestsQuery.data],
  );

  const activePr: PullRequestSummary | null = useMemo(() => {
    if (pullRequests.length === 0) {
      return null;
    }
    if (selectedPrId) {
      const matched = pullRequests.find((pr) => pr.id === selectedPrId);
      if (matched) {
        return matched;
      }
    }
    return pullRequests[0];
  }, [pullRequests, selectedPrId]);

  const checksQuery = useQuery({
    queryKey: queryKeys.gitci.pullRequestChecks(
      workspaceId,
      taskId,
      activePr?.id ?? '',
    ),
    queryFn: ({ signal }) =>
      gitciApi.getPullRequestChecks(
        workspaceId,
        taskId,
        activePr?.id ?? '',
        signal,
      ),
    enabled: Boolean(activePr?.id && workspaceId.length > 0 && taskId.length > 0),
  });

  const activityPrByNumber = useMemo(() => {
    const map = new Map<number, TaskGitPrSummary>();
    for (const pr of activityQuery.data?.pullRequests ?? []) {
      map.set(pr.prNumber, pr);
    }
    return map;
  }, [activityQuery.data]);

  const commits = activityQuery.data?.commits ?? [];
  const ciRuns = activityQuery.data?.ciRuns ?? [];
  const totalCommits = activityQuery.data?.totalCommits ?? commits.length;
  const activePrActivity = activePr
    ? activityPrByNumber.get(activePr.prNumber)
    : undefined;
  const headSha =
    checksQuery.data?.headSha ??
    activityQuery.data?.summary?.latestCommit?.sha ??
    null;

  const isRefreshing =
    pullRequestsQuery.isRefetching ||
    activityQuery.isRefetching ||
    checksQuery.isRefetching;

  const handleRefresh = () => {
    void pullRequestsQuery.refetch();
    void activityQuery.refetch();
    if (activePr) {
      void checksQuery.refetch();
    }
  };

  const handleOpenExternalGitHubUrl = async (url: string) => {
    setUrlError(null);
    const opened = await openSafeGitHubBrowserUrl(url);
    if (!opened) {
      setUrlError(t('gitci.unsafeGithubLink'));
    }
  };

  const handleSummarizeFailure = () => {
    if (!onOpenAiFailureSummary) {
      return;
    }
    const failedCheck = checksQuery.data?.checks.find(isFailedCheck) ?? null;
    const failedRun =
      ciRuns.find((run) => run.status === 'FAILED') ?? ciRuns[0] ?? null;

    if (failedCheck && activePr) {
      onOpenAiFailureSummary({
        id: failedCheck.id,
        taskId,
        repositoryName: activePr.repositoryName,
        runNumber: failedCheck.id,
        commitSha: headSha,
        clusterLabel: failedCheck.name,
        summaryText: `${failedCheck.name} · ${failedCheck.conclusion ?? failedCheck.status}`,
        rawDetails: [
          `PR #${activePr.prNumber}: ${activePr.title}`,
          `Check: ${failedCheck.name}`,
          `Status: ${failedCheck.status}`,
          failedCheck.conclusion ? `Conclusion: ${failedCheck.conclusion}` : null,
        ]
          .filter((line): line is string => Boolean(line))
          .join('\n'),
        actionsUrl:
          failedCheck.checkUrl && isSafeGitHubUrl(failedCheck.checkUrl)
            ? failedCheck.checkUrl
            : null,
      });
      return;
    }

    if (failedRun) {
      onOpenAiFailureSummary({
        id: failedRun.failureId ?? failedRun.runId,
        taskId,
        repositoryName: failedRun.repositoryName,
        runNumber: failedRun.runId,
        commitSha: failedRun.commitSha,
        clusterLabel: `${failedRun.repositoryName} #${failedRun.runId}`,
        attemptCount: failedRun.runAttempt,
        summaryText: `CI ${failedRun.status} (${failedRun.providerConclusion ?? failedRun.status})`,
        rawDetails: `Run #${failedRun.runId} · Attempt ${failedRun.runAttempt} · ${failedRun.commitSha}`,
        actionsUrl:
          failedRun.url && isSafeGitHubUrl(failedRun.url) ? failedRun.url : null,
      });
    }
  };

  const handleOpenRunAiSummary = (run: TaskGitCiRunItem) => {
    if (!onOpenAiFailureSummary) {
      return;
    }
    onOpenAiFailureSummary({
      id: run.failureId ?? run.runId,
      taskId,
      repositoryName: run.repositoryName,
      runNumber: run.runId,
      commitSha: run.commitSha,
      clusterLabel: `${run.repositoryName} #${run.runId}`,
      attemptCount: run.runAttempt,
      summaryText: `${run.status} · ${run.providerConclusion ?? run.status}`,
      rawDetails: `Commit ${run.commitSha} · Run #${run.runId}`,
      actionsUrl: run.url && isSafeGitHubUrl(run.url) ? run.url : null,
    });
  };

  const renderAvailabilityNotice = (
    availability: PullRequestAvailability,
    sectionTestId: string,
  ) => {
    if (availability === 'NOT_CONFIGURED') {
      return (
        <View
          testID={`${sectionTestId}-not-configured`}
          style={[
            styles.availabilityBox,
            {
              backgroundColor: colors.warningBg,
              borderColor: colors.warningFg,
            },
          ]}>
          <Icon name="GitHub" size={18} color={colors.warningFg} />
          <View style={styles.flexOne}>
            <AppText variant="bodySmall" tone="warning">
              {t('gitci.notConfigured')}
            </AppText>
            <AppText variant="microCaption" tone="muted">
              {locale === 'en'
                ? 'Open Tab 4 (Workspace) -> Connect GitHub.'
                : 'Mở Tab 4 (Không gian) → Kết nối GitHub.'}
            </AppText>
          </View>
        </View>
      );
    }

    if (availability === 'UNAVAILABLE') {
      return (
        <View
          testID={`${sectionTestId}-unavailable`}
          style={[
            styles.availabilityBox,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertTriangle" size={18} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {t('gitci.unavailable')}
          </AppText>
          <Button
            variant="secondary"
            size="sm"
            leftIcon="Refresh"
            label={t('sync.retry')}
            onPress={() => {
              void checksQuery.refetch();
            }}
            testID={`${sectionTestId}-retry`}
          />
        </View>
      );
    }

    return null;
  };

  if (pullRequestsQuery.isLoading && activityQuery.isLoading) {
    return (
      <View style={styles.centerState} testID={`${testID}-loading`}>
        <ActivityIndicator color={colors.brandPrimary} />
      </View>
    );
  }

  if (pullRequestsQuery.isError && activityQuery.isError) {
    return (
      <View style={styles.scrollContent} testID={`${testID}-error`}>
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <Icon name="AlertTriangle" size={24} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" align="center">
            {getErrorMessage(pullRequestsQuery.error, locale) ??
              t('gitci.unavailable')}
          </AppText>
          <Button
            variant="secondary"
            size="sm"
            leftIcon="Refresh"
            label={t('sync.retry')}
            onPress={handleRefresh}
            testID={`${testID}-error-retry`}
          />
        </View>
      </View>
    );
  }

  const hasAnyContent =
    pullRequests.length > 0 || commits.length > 0 || ciRuns.length > 0;

  if (!hasAnyContent) {
    return (
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        testID={`${testID}-empty`}>
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <Icon name="GitPullRequest" size={28} color={colors.textMuted} />
          <AppText variant="cardTitle" tone="primary" align="center">
            {t('gitci.emptyTitle')}
          </AppText>
          <AppText variant="bodySmall" tone="muted" align="center">
            {t('gitci.emptySubtitle')}
          </AppText>
        </View>
      </ScrollView>
    );
  }

  const primaryPrMeta = activePr ? resolvePrStatusMeta(activePr.status, t) : null;
  const summaryCiStatus =
    activityQuery.data?.summary?.ci?.status ??
    checksQuery.data?.checks.find(isFailedCheck)?.conclusion ??
    checksQuery.data?.checks[0]?.conclusion ??
    checksQuery.data?.checks[0]?.status ??
    ciRuns[0]?.status ??
    null;
  const summaryCiMeta = summaryCiStatus
    ? resolveCiStatusMeta(summaryCiStatus, null, locale)
    : null;
  const canSummarizeFailure = Boolean(
    onOpenAiFailureSummary &&
      (checksQuery.data?.checks.some(isFailedCheck) ||
        ciRuns.some((run) => run.status === 'FAILED')),
  );

  return (
    <View style={styles.root} testID={testID}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.brandPrimary}
          />
        }>
        {/* Summary chip strip: PR status, CI status, commit count */}
        <View style={styles.summaryStrip} testID={`${testID}-summary-strip`}>
          {primaryPrMeta ? (
            <Badge
              tone={primaryPrMeta.tone}
              size="md"
              icon={primaryPrMeta.icon}
              label={primaryPrMeta.label}
              testID={`${testID}-summary-pr-chip`}
            />
          ) : null}
          {summaryCiMeta ? (
            <Badge
              tone={summaryCiMeta.tone}
              size="md"
              icon={summaryCiMeta.icon}
              label={`CI · ${summaryCiMeta.label}`}
              testID={`${testID}-summary-ci-chip`}
            />
          ) : null}
          <Badge
            tone="neutral"
            size="md"
            icon="GitCommit"
            label={`${totalCommits} commits`}
            testID={`${testID}-summary-commits-chip`}
          />
        </View>

        {urlError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-url-error`}
            style={[
              styles.availabilityBox,
              {
                backgroundColor: colors.warningBg,
                borderColor: colors.warningFg,
              },
            ]}>
            <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
            <AppText variant="bodySmall" tone="warning" style={styles.flexOne}>
              {urlError}
            </AppText>
          </View>
        ) : null}

        {/* Pull Request cards */}
        {pullRequests.length > 0 ? (
          <View style={styles.section} testID={`${testID}-prs-section`}>
            {pullRequests.map((pr) => {
              const prMeta = resolvePrStatusMeta(pr.status, t);
              const activityInfo = activityPrByNumber.get(pr.prNumber);
              const isSelected = activePr?.id === pr.id;
              const safePrUrl = isSafeGitHubUrl(pr.url);
              const prTitleLine = activityInfo?.sourceBranch
                ? `PR #${pr.prNumber} · ${activityInfo.sourceBranch}`
                : `PR #${pr.prNumber} · ${pr.repositoryName}`;
              const displaySha =
                isSelected && headSha ? headSha.slice(0, 7) : null;

              return (
                <Pressable
                  key={pr.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setSelectedPrId(pr.id)}
                  testID={`${testID}-pr-card-${pr.prNumber}`}
                  style={[
                    styles.prCard,
                    {
                      backgroundColor: colors.bgSurface,
                      borderColor: isSelected
                        ? colors.brandPrimary
                        : colors.borderSubtle,
                    },
                  ]}>
                  <View style={styles.prHeaderRow}>
                    <View style={styles.prHeaderLeft}>
                      <AppText
                        variant="cardTitle"
                        tone="primary"
                        numberOfLines={1}>
                        {prTitleLine}
                      </AppText>
                      <AppText
                        variant="bodySmall"
                        tone="secondary"
                        numberOfLines={2}>
                        {pr.title}
                      </AppText>
                    </View>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('gitci.openOnGithub')}
                      accessibilityState={{ disabled: !safePrUrl }}
                      disabled={!safePrUrl}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      onPress={() => {
                        void handleOpenExternalGitHubUrl(pr.url);
                      }}
                      testID={`${testID}-pr-external-${pr.prNumber}`}
                      style={[
                        styles.externalIconBtn,
                        {
                          backgroundColor: colors.bgSurfaceElevated,
                          borderColor: colors.borderSubtle,
                          opacity: safePrUrl ? 1 : 0.45,
                        },
                      ]}>
                      <Icon
                        name="ExternalLink"
                        size={16}
                        color={safePrUrl ? colors.brandCyan : colors.textDisabled}
                      />
                    </Pressable>
                  </View>

                  <View style={styles.prFooterRow}>
                    <Badge
                      tone={prMeta.tone}
                      size="sm"
                      icon={prMeta.icon}
                      label={prMeta.label}
                    />
                    {displaySha ? (
                      <AppText
                        variant="monoCode"
                        tone="cyan"
                        selectable
                        style={styles.monoText}>
                        {displaySha}
                      </AppText>
                    ) : null}
                    {activityInfo?.updatedAt ? (
                      <AppText variant="microCaption" tone="muted">
                        {formatRelativeTime(activityInfo.updatedAt, locale)}
                      </AppText>
                    ) : null}
                  </View>
                </Pressable>
              );
            })}

            {prPage > 0 || pullRequestsQuery.data?.hasMore ? (
              <View style={styles.paginationRow}>
                <Button
                  variant="secondary"
                  size="sm"
                  label={locale === 'en' ? 'Previous' : 'Trang trước'}
                  disabled={prPage === 0}
                  onPress={() => setPrPage((p) => Math.max(0, p - 1))}
                  testID={`${testID}-pr-prev-page`}
                />
                <AppText variant="microCaption" tone="muted" style={styles.tabularText}>
                  {`${prPage + 1}`}
                </AppText>
                <Button
                  variant="secondary"
                  size="sm"
                  label={locale === 'en' ? 'Next' : 'Trang tiếp'}
                  disabled={!pullRequestsQuery.data?.hasMore}
                  onPress={() => setPrPage((p) => p + 1)}
                  testID={`${testID}-pr-next-page`}
                />
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Reviewers & CI Check Runs for the active PR */}
        {activePr ? (
          checksQuery.isLoading ? (
            <View style={styles.centerState} testID={`${testID}-checks-loading`}>
              <ActivityIndicator color={colors.brandPrimary} />
            </View>
          ) : checksQuery.isError ? (
            <View
              testID={`${testID}-checks-error`}
              style={[
                styles.availabilityBox,
                {
                  backgroundColor: colors.dangerBg,
                  borderColor: colors.dangerFg,
                },
              ]}>
              <Icon name="AlertTriangle" size={18} color={colors.dangerFg} />
              <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
                {getErrorMessage(checksQuery.error, locale) ??
                  t('gitci.unavailable')}
              </AppText>
              <Button
                variant="secondary"
                size="sm"
                leftIcon="Refresh"
                label={t('sync.retry')}
                onPress={() => {
                  void checksQuery.refetch();
                }}
              />
            </View>
          ) : checksQuery.data ? (
            <>
              {/* Reviewers section */}
              <View style={styles.section} testID={`${testID}-reviewers-section`}>
                <AppText variant="eyebrow" tone="muted">
                  {t('gitci.reviewersHeading')}
                </AppText>

                {checksQuery.data.reviewAvailability !== 'AVAILABLE' ? (
                  renderAvailabilityNotice(
                    checksQuery.data.reviewAvailability,
                    `${testID}-reviewers`,
                  )
                ) : checksQuery.data.reviewers.length === 0 ? (
                  <AppText variant="bodySmall" tone="muted">
                    {locale === 'en'
                      ? 'No reviewers assigned yet.'
                      : 'Chưa có người duyệt.'}
                  </AppText>
                ) : (
                  <View
                    style={[
                      styles.groupedCard,
                      {
                        backgroundColor: colors.bgSurface,
                        borderColor: colors.borderSubtle,
                      },
                    ]}>
                    {checksQuery.data.reviewers.map((reviewer, idx) => (
                      <View
                        key={reviewer.login}
                        testID={`${testID}-reviewer-${reviewer.login}`}
                        style={[
                          styles.reviewerRow,
                          idx > 0
                            ? {
                                borderTopWidth: 1,
                                borderTopColor: colors.borderSubtle,
                              }
                            : null,
                        ]}>
                        <Avatar name={reviewer.login} size="sm" tone="emerald" />
                        <AppText
                          variant="bodySmall"
                          tone="primary"
                          style={styles.flexOne}>
                          {`@${reviewer.login}`}
                        </AppText>
                        <Badge
                          tone={resolveReviewBadgeTone(reviewer.state)}
                          size="sm"
                          label={t(`gitci.reviewState.${reviewer.state}`)}
                        />
                      </View>
                    ))}
                  </View>
                )}
              </View>

              {/* CI Check Runs section */}
              <View style={styles.section} testID={`${testID}-checks-section`}>
                <View style={styles.sectionHeaderRow}>
                  <AppText variant="eyebrow" tone="muted">
                    {t('gitci.checksHeading')}
                  </AppText>
                  {onOpenAiFailureSummary ? (
                    <Button
                      variant={canSummarizeFailure ? 'primary' : 'secondary'}
                      size="sm"
                      leftIcon="Sparkles"
                      label={t('gitci.summarizeFailure')}
                      disabled={!canSummarizeFailure}
                      onPress={handleSummarizeFailure}
                      testID={`${testID}-summarize-failure`}
                    />
                  ) : null}
                </View>

                {checksQuery.data.checksAvailability !== 'AVAILABLE' ? (
                  renderAvailabilityNotice(
                    checksQuery.data.checksAvailability,
                    `${testID}-checks`,
                  )
                ) : checksQuery.data.checks.length === 0 ? (
                  <AppText variant="bodySmall" tone="muted">
                    {locale === 'en'
                      ? 'No CI check runs reported yet.'
                      : 'Chưa có kết quả kiểm thử CI.'}
                  </AppText>
                ) : (
                  <View
                    style={[
                      styles.groupedCard,
                      {
                        backgroundColor: colors.bgSurface,
                        borderColor: colors.borderSubtle,
                      },
                    ]}>
                    {checksQuery.data.checks.map((check, idx) => {
                      const ciMeta = resolveCiStatusMeta(
                        check.status,
                        check.conclusion,
                        locale,
                      );
                      const duration = formatDurationShort(check.durationMillis);
                      const toneColor =
                        ciMeta.tone === 'success'
                          ? colors.successFg
                          : ciMeta.tone === 'danger'
                            ? colors.dangerFg
                            : ciMeta.tone === 'info'
                              ? colors.infoFg
                              : colors.textMuted;

                      return (
                        <Pressable
                          key={check.id}
                          accessibilityRole="button"
                          onPress={() => setActiveCheck(check)}
                          testID={`${testID}-check-row-${check.id}`}
                          style={({ pressed }) => [
                            styles.checkRow,
                            idx > 0
                              ? {
                                  borderTopWidth: 1,
                                  borderTopColor: colors.borderSubtle,
                                }
                              : null,
                            pressed
                              ? { backgroundColor: colors.bgSurfaceInteractive }
                              : null,
                          ]}>
                          <Icon name={ciMeta.icon} size={18} color={toneColor} />
                          <View style={styles.checkMeta}>
                            <AppText
                              variant="bodySmall"
                              tone="primary"
                              numberOfLines={1}>
                              {check.name}
                            </AppText>
                            {duration ? (
                              <AppText
                                variant="microCaption"
                                tone="muted"
                                style={styles.tabularText}>
                                {duration}
                              </AppText>
                            ) : null}
                          </View>
                          <Badge
                            tone={ciMeta.tone}
                            size="sm"
                            label={ciMeta.label}
                          />
                          <Icon
                            name="ChevronRight"
                            size={16}
                            color={colors.textMuted}
                          />
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            </>
          ) : null
        ) : null}

        {/* Expanded Git Activity: commits & recent CI runs */}
        {commits.length > 0 ? (
          <View style={styles.section} testID={`${testID}-commits-section`}>
            <AppText variant="eyebrow" tone="muted">
              {`Commits (${totalCommits})`}
            </AppText>
            <View
              style={[
                styles.groupedCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              {commits.map((commit, idx) => {
                const safeCommitUrl = isSafeGitHubUrl(commit.url);
                return (
                  <View
                    key={commit.sha}
                    style={[
                      styles.commitRow,
                      idx > 0
                        ? {
                            borderTopWidth: 1,
                            borderTopColor: colors.borderSubtle,
                          }
                        : null,
                    ]}>
                    <Icon name="GitCommit" size={16} color={colors.brandCyan} />
                    <View style={styles.flexOne}>
                      <AppText
                        variant="bodySmall"
                        tone="primary"
                        numberOfLines={1}>
                        {commit.messagePreview}
                      </AppText>
                      <View style={styles.commitMetaRow}>
                        <AppText
                          variant="monoCode"
                          tone="cyan"
                          selectable
                          style={styles.monoText}>
                          {commit.shortSha}
                        </AppText>
                        <AppText variant="microCaption" tone="muted">
                          {formatRelativeTime(commit.committedAt, locale)}
                        </AppText>
                      </View>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('gitci.openOnGithub')}
                      disabled={!safeCommitUrl}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      onPress={() => {
                        void handleOpenExternalGitHubUrl(commit.url);
                      }}
                      style={{ opacity: safeCommitUrl ? 1 : 0.4 }}>
                      <Icon
                        name="ExternalLink"
                        size={15}
                        color={
                          safeCommitUrl ? colors.brandCyan : colors.textDisabled
                        }
                      />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {ciRuns.length > 0 ? (
          <View style={styles.section} testID={`${testID}-ci-runs-section`}>
            <AppText variant="eyebrow" tone="muted">
              {locale === 'en' ? 'Recent CI Runs' : 'Lần chạy CI gần đây'}
            </AppText>
            <View
              style={[
                styles.groupedCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              {ciRuns.map((run, idx) => {
                const runMeta = resolveCiStatusMeta(
                  run.status,
                  run.providerConclusion,
                  locale,
                );
                const safeRunUrl = run.url ? isSafeGitHubUrl(run.url) : false;
                return (
                  <View
                    key={`${run.runId}-${run.runAttempt}`}
                    style={[
                      styles.commitRow,
                      idx > 0
                        ? {
                            borderTopWidth: 1,
                            borderTopColor: colors.borderSubtle,
                          }
                        : null,
                    ]}>
                    <Badge tone={runMeta.tone} size="sm" label={runMeta.label} />
                    <View style={styles.flexOne}>
                      <AppText
                        variant="bodySmall"
                        tone="primary"
                        numberOfLines={1}>
                        {`#${run.runId} · ${run.repositoryName}`}
                      </AppText>
                      <AppText
                        variant="monoCode"
                        tone="muted"
                        selectable
                        style={styles.monoText}>
                        {locale === 'en'
                          ? `${run.commitSha.slice(0, 7)} · Attempt ${run.runAttempt}`
                          : `${run.commitSha.slice(0, 7)} · Lần ${run.runAttempt}`}
                      </AppText>
                    </View>
                    {run.status === 'FAILED' && onOpenAiFailureSummary ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('gitci.summarizeFailure')}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                        onPress={() => handleOpenRunAiSummary(run)}>
                        <Icon
                          name="Sparkles"
                          size={16}
                          color={colors.brandPrimary}
                        />
                      </Pressable>
                    ) : null}
                    {run.url ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('gitci.openOnGithub')}
                        disabled={!safeRunUrl}
                        hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                        onPress={() => {
                          if (run.url) {
                            void handleOpenExternalGitHubUrl(run.url);
                          }
                        }}
                        style={{ opacity: safeRunUrl ? 1 : 0.4 }}>
                        <Icon
                          name="ExternalLink"
                          size={15}
                          color={
                            safeRunUrl ? colors.brandCyan : colors.textDisabled
                          }
                        />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {/* MOD-27 PR Check Run Detail Sheet */}
      <PrCheckRunSheet
        visible={activeCheck !== null}
        onClose={() => setActiveCheck(null)}
        check={activeCheck}
        pr={activePr}
        headSha={headSha}
        branchName={activePrActivity?.sourceBranch ?? null}
        taskId={taskId}
        onOpenAiFailureSummary={onOpenAiFailureSummary}
        testID={`${testID}-check-sheet`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING['2xl'],
    gap: SPACING.lg,
  },
  centerState: {
    paddingVertical: SPACING['2xl'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
  },
  summaryStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  prCard: {
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  prHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  prHeaderLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  externalIconBtn: {
    width: 34,
    height: 34,
    borderRadius: COMPONENT_RADIUS.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prFooterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  monoText: {
    fontFamily: FONT_FAMILIES.monoRegular,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.xs,
  },
  groupedCard: {
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
  },
  reviewerRow: {
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  checkRow: {
    minHeight: 52,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  checkMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  commitRow: {
    minHeight: 52,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  commitMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  availabilityBox: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  emptyCard: {
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
});
