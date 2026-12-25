import {
  useQueries,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  AiRiskDiagnosisSheet,
  type AiRiskDiagnosisTarget,
} from '@/components/inbox/ai-risk-diagnosis-sheet';
import {
  CiFailureSummarySheet,
  type CiFailureSummaryTarget,
} from '@/components/inbox/ci-failure-summary-sheet';
import {
  SnoozeMuteSheet,
  type SnoozeMuteTarget,
} from '@/components/inbox/snooze-mute-sheet';
import { TopAppBar } from '@/components/molecules';
import { useDefaultWorkspace } from '@/components/shell/use-default-workspace';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { formatRelativeTime } from '@/i18n';
import { discoveryApi } from '@/lib/discovery-api';
import { gitciApi } from '@/lib/gitci-api';
import { notificationApi } from '@/lib/notification-api';
import { queryKeys } from '@/lib/query-keys';
import { getTaskWithEtag } from '@/lib/task-api';
import type { TaskWithEtag } from '@/types/task';
import { useLocaleStore } from '@/stores/locale-store';
import { useNotificationSnoozeStore } from '@/stores/notification-snooze-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import {
  DAWN_SPOTLIGHT_COLORS,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';
import type { MyTaskItem } from '@/types/discovery';
import type { CiFailureClusterItem, GitCiRepository } from '@/types/gitci';
import type { NotificationResponse } from '@/types/notifications';

type TriageScopeFilter = 'all' | 'workspace';
type TriageSectionKey = 'risk' | 'ci' | 'review' | 'mentions';

interface TriageReviewItem {
  id: string;
  taskId: string | null;
  taskKey: string | null;
  prNumber: number | null;
  title: string;
  meta: string;
  dueLabel: string | null;
}

interface TriageCiCardItem extends CiFailureSummaryTarget {
  repoAndAge: string;
  displaySummary: string;
  attemptLabel: string | null;
  badgeLabel: string;
}

const MAX_ACTIVE_REPOS_FANOUT = 3;
const MAX_RISK_TASK_LOOKUPS = 10;
const DUE_SOON_WINDOW_MS = 48 * 60 * 60_000;
const TICKET_DASH_COUNT = 34;
const TASK_KEY_REGEX = /\b([A-Z][A-Z0-9]+-\d+)\b/;
const RUN_NUMBER_REGEX = /#(\d+)/;

function extractTaskKey(text: string): string | null {
  const match = TASK_KEY_REGEX.exec(text);
  return match ? match[1] : null;
}

function extractRunNumber(text: string): string | null {
  const match = RUN_NUMBER_REGEX.exec(text);
  return match ? match[1] : null;
}

/** Module-level so `useQueries` can keep a stable combined result between renders. */
function combineRiskTaskLookups(results: UseQueryResult<TaskWithEtag>[]) {
  return results.map((result) => ({ task: result.data?.data, isError: result.isError }));
}

function resolveDueState(
  dueDate: string | null,
  nowMs: number,
): { isOverdue: boolean; isDueSoon: boolean } {
  const dueMs = dueDate ? Date.parse(dueDate) : Number.NaN;
  return {
    isOverdue: Number.isFinite(dueMs) && dueMs < nowMs,
    isDueSoon:
      Number.isFinite(dueMs) && dueMs >= nowMs && dueMs - nowMs <= DUE_SOON_WINDOW_MS,
  };
}

function formatRiskTiming(dueDate: string | null, nowMs: number, t: TFunction): string {
  const dueMs = dueDate ? Date.parse(dueDate) : Number.NaN;
  if (!Number.isFinite(dueMs)) {
    return t('inbox.triage.atRisk');
  }
  const diffMs = nowMs - dueMs;
  if (diffMs <= 0) {
    return t('inbox.triage.dueInHours', {
      count: Math.max(1, Math.round(-diffMs / 3_600_000)),
    });
  }
  const duration =
    diffMs < 3_600_000
      ? t('inbox.triage.durationMinutes', {
          count: Math.max(1, Math.round(diffMs / 60_000)),
        })
      : diffMs < 86_400_000
        ? t('inbox.triage.durationHours', {
            count: Math.max(1, Math.round(diffMs / 3_600_000)),
          })
        : t('inbox.triage.durationDays', {
            count: Math.max(1, Math.round(diffMs / 86_400_000)),
          });
  return t('inbox.triage.overdueBy', { duration });
}

function isNotificationSnoozedAt(
  id: string,
  snoozedById: Record<string, string>,
  nowMs: number,
): boolean {
  const until = snoozedById[id];
  if (!until) {
    return false;
  }
  const parsed = Date.parse(until);
  return Number.isFinite(parsed) && parsed > nowMs;
}

function SkeletonPulseBlock({
  height,
  borderRadius = 14,
  width,
}: {
  height: number;
  borderRadius?: number;
  width?: number | `${number}%`;
}) {
  const { colors } = useDevFlowTheme();
  const [opacity] = useState(() => new Animated.Value(0.55));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.55,
          duration: 650,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => {
      animation.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      style={{
        height,
        width: width ?? '100%',
        borderRadius,
        backgroundColor: colors.bgSurfaceInteractive,
        opacity,
      }}
    />
  );
}

export interface TriageInboxScreenProps {
  onOpenNotifications?: () => void;
  onOpenTask?: (taskId: string) => void;
}

export function TriageInboxScreen({
  onOpenNotifications,
  onOpenTask,
}: TriageInboxScreenProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const locale = useLocaleStore((state) => state.locale);
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const resolvingWorkspace = useDefaultWorkspace();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const snoozedById = useNotificationSnoozeStore((state) => state.snoozedById);
  const setGlobalSnoozeUntil = useNotificationSnoozeStore(
    (state) => state.setGlobalSnoozeUntil,
  );

  const [scopeFilter, setScopeFilter] = useState<TriageScopeFilter>('all');
  const [selectedSection, setSelectedSection] = useState<TriageSectionKey | null>(null);
  const [referenceNowMs, setReferenceNowMs] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  const [riskModalTarget, setRiskModalTarget] = useState<AiRiskDiagnosisTarget | null>(null);
  const [ciModalTarget, setCiModalTarget] = useState<CiFailureSummaryTarget | null>(null);
  const [snoozeModalTarget, setSnoozeModalTarget] = useState<SnoozeMuteTarget | null>(null);

  const scrollViewRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionOffsetsRef = useRef<Partial<Record<TriageSectionKey, number>>>({});

  const scopeWorkspaceId =
    scopeFilter === 'workspace' && activeWorkspaceId ? activeWorkspaceId : undefined;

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

  // Fan-out stage 1: notifications + myTasks + Git/CI repositories via `useQueries`
  const [notificationsQuery, myTasksQuery, reposQuery] = useQueries({
    queries: [
      {
        queryKey: queryKeys.triage.feed(scopeWorkspaceId, { section: 'notifications' }),
        queryFn: ({ signal }) => notificationApi.getNotifications({ page: 0, size: 50 }, signal),
      },
      {
        queryKey: queryKeys.triage.feed(activeWorkspaceId, { section: 'my-tasks' }),
        queryFn: ({ signal }) =>
          discoveryApi.getMyTasks(
            {
              workspaceId: activeWorkspaceId,
              sort: 'dueDate',
              direction: 'asc',
              page: 0,
              size: 20,
            },
            signal,
          ),
        enabled: Boolean(activeWorkspaceId),
      },
      {
        queryKey: queryKeys.gitci.repositories(activeWorkspaceId ?? 'none'),
        queryFn: ({ signal }) => gitciApi.getGitCiRepositories(activeWorkspaceId!, signal),
        enabled: Boolean(activeWorkspaceId),
        retry: false,
      },
    ],
  });

  const activeRepositories = useMemo<GitCiRepository[]>(() => {
    const raw = reposQuery.data?.repositories ?? [];
    return raw
      .filter((repo) => {
        const normalized = repo.status.toUpperCase();
        return normalized !== 'DISABLED' && normalized !== 'ARCHIVED';
      })
      .slice(0, MAX_ACTIVE_REPOS_FANOUT);
  }, [reposQuery.data?.repositories]);

  // Fan-out stage 2: failure clusters for up to first 3 active repos via `useQueries`
  const clusterQueries = useQueries({
    queries: activeRepositories.map((repo) => ({
      queryKey: queryKeys.gitci.failureClusters(activeWorkspaceId!, repo.id, {
        page: 0,
        size: 10,
      }),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        gitciApi.getCiFailureClusters(
          {
            workspaceId: activeWorkspaceId!,
            repositoryId: repo.id,
            page: 0,
            size: 10,
          },
          signal,
        ),
      enabled: Boolean(activeWorkspaceId),
      retry: false,
    })),
  });

  const myTaskIds = useMemo(() => {
    const items = myTasksQuery.data?.items ?? [];
    return items.map((item) => item.taskId).slice(0, 50);
  }, [myTasksQuery.data?.items]);

  const taskSummariesQuery = useQuery({
    queryKey: queryKeys.gitci.taskSummaries(activeWorkspaceId ?? 'none', myTaskIds),
    queryFn: ({ signal }) =>
      gitciApi.getTaskGitSummariesBatched(activeWorkspaceId!, myTaskIds, signal),
    enabled: Boolean(activeWorkspaceId) && myTaskIds.length > 0,
    retry: false,
  });

  const taskById = useMemo(() => {
    const map = new Map<string, MyTaskItem>();
    for (const task of myTasksQuery.data?.items ?? []) {
      map.set(task.taskId, task);
    }
    return map;
  }, [myTasksQuery.data?.items]);

  const summaryByTaskId = taskSummariesQuery.data;

  const visibleNotifications = useMemo<NotificationResponse[]>(() => {
    const all = notificationsQuery.data?.content ?? [];
    return all.filter((item) => {
      if (scopeWorkspaceId && item.workspaceId !== scopeWorkspaceId) {
        return false;
      }
      if (isNotificationSnoozedAt(item.id, snoozedById, referenceNowMs)) {
        return false;
      }
      return true;
    });
  }, [notificationsQuery.data?.content, referenceNowMs, scopeWorkspaceId, snoozedById]);

  // Risk alerts can reference tasks outside "my tasks"; load those so the card shows real fields.
  const unmatchedRiskTaskIds = useMemo(() => {
    if (myTasksQuery.isLoading) {
      return [];
    }
    const ids = new Set<string>();
    for (const notif of visibleNotifications) {
      if (
        notif.type === 'risk.deadline_flagged' &&
        notif.referenceId &&
        !taskById.has(notif.referenceId)
      ) {
        ids.add(notif.referenceId);
      }
    }
    return [...ids].slice(0, MAX_RISK_TASK_LOOKUPS);
  }, [myTasksQuery.isLoading, taskById, visibleNotifications]);

  const riskTaskLookups = useQueries({
    queries: unmatchedRiskTaskIds.map((taskId) => ({
      queryKey: queryKeys.tasks.detail(taskId),
      queryFn: ({ signal }: { signal: AbortSignal }) => getTaskWithEtag(taskId, signal),
      retry: false,
    })),
    combine: combineRiskTaskLookups,
  });

  // 1) Risk items: overdue/due-soon tasks + `risk.deadline_flagged` notifications
  const riskItems = useMemo<AiRiskDiagnosisTarget[]>(() => {
    const items: AiRiskDiagnosisTarget[] = [];
    const seenTaskIds = new Set<string>();
    const riskNotifByTaskId = new Map<string, NotificationResponse>();

    for (const notif of visibleNotifications) {
      if (notif.type === 'risk.deadline_flagged' && notif.referenceId) {
        if (!riskNotifByTaskId.has(notif.referenceId)) {
          riskNotifByTaskId.set(notif.referenceId, notif);
        }
      }
    }

    for (const task of myTasksQuery.data?.items ?? []) {
      if (task.status === 'DONE') {
        continue;
      }
      const matchedNotif = riskNotifByTaskId.get(task.taskId);
      const { isOverdue, isDueSoon } = resolveDueState(task.dueDate, referenceNowMs);

      if (!isOverdue && !isDueSoon && !matchedNotif) {
        continue;
      }

      seenTaskIds.add(task.taskId);
      items.push({
        taskId: task.taskId,
        taskKey: task.taskKey,
        title: task.title,
        status: task.status,
        dueDate: task.dueDate,
        workspaceId: task.workspaceId,
        workspaceName: task.workspaceName,
        boardName: task.boardName,
        notificationId: matchedNotif?.id ?? null,
        diagnosisContent: matchedNotif?.content ?? null,
        flaggedAt: matchedNotif?.createdAt ?? null,
        isOverdue,
        isDueSoon,
      });
    }

    for (const notif of visibleNotifications) {
      if (notif.type !== 'risk.deadline_flagged') {
        continue;
      }
      const refId = notif.referenceId;
      // One card per task; `taskById` also skips finished tasks filtered out above.
      if (refId && (seenTaskIds.has(refId) || taskById.has(refId))) {
        continue;
      }
      if (refId) {
        seenTaskIds.add(refId);
      }
      const lookup = refId ? riskTaskLookups[unmatchedRiskTaskIds.indexOf(refId)] : undefined;
      const task = lookup?.task;
      if (task && (task.archived || task.statusCategory === 'DONE')) {
        continue;
      }
      items.push({
        taskId: lookup?.isError ? null : refId,
        taskKey:
          task?.taskKey ?? extractTaskKey(notif.title) ?? extractTaskKey(notif.content),
        title: task?.title ?? notif.title,
        status: task?.statusCategory ?? null,
        dueDate: task?.dueDate ?? null,
        workspaceId: task?.workspaceId ?? notif.workspaceId ?? activeWorkspaceId,
        workspaceName: null,
        boardName: null,
        notificationId: notif.id,
        diagnosisContent: notif.content,
        flaggedAt: notif.createdAt,
        ...resolveDueState(task?.dueDate ?? null, referenceNowMs),
      });
    }

    return items;
  }, [
    activeWorkspaceId,
    myTasksQuery.data?.items,
    referenceNowMs,
    riskTaskLookups,
    taskById,
    unmatchedRiskTaskIds,
    visibleNotifications,
  ]);

  // 2) CI Failure items: `ci.task_failed` / `ci.failure_summarized` notifications + failure clusters
  const ciItems = useMemo<TriageCiCardItem[]>(() => {
    const items: TriageCiCardItem[] = [];
    const seenKeys = new Set<string>();

    for (const notif of visibleNotifications) {
      if (notif.type !== 'ci.task_failed' && notif.type !== 'ci.failure_summarized') {
        continue;
      }
      const key = `notif:${notif.id}`;
      if (seenKeys.has(key)) {
        continue;
      }
      seenKeys.add(key);

      const matchedTask = notif.referenceId ? taskById.get(notif.referenceId) : undefined;
      const matchedSummary = notif.referenceId
        ? summaryByTaskId?.[notif.referenceId]
        : undefined;
      const runNumber =
        matchedSummary?.ci?.runId ??
        extractRunNumber(notif.title) ??
        extractRunNumber(notif.content);
      const repoName = matchedSummary?.ci?.repositoryName ?? null;
      const relative = formatRelativeTime(notif.createdAt, locale, referenceNowMs);

      items.push({
        id: notif.id,
        taskId: notif.referenceId,
        taskKey:
          matchedTask?.taskKey ??
          extractTaskKey(notif.title) ??
          extractTaskKey(notif.content),
        repositoryName: repoName,
        runNumber,
        commitSha: matchedSummary?.ci?.commitSha ?? null,
        clusterLabel: notif.title,
        attemptCount: matchedSummary?.ci?.runAttempt ?? null,
        method: null,
        similarity: null,
        summaryText: notif.content,
        rawDetails: `${notif.title}\n${notif.content}`,
        actionsUrl: matchedSummary?.ci?.url ?? null,
        occurredAt: notif.createdAt,
        badgeLabel: runNumber
          ? t('inbox.triage.ciRunBadge', { run: runNumber })
          : repoName ?? t('inbox.ciModal.title'),
        repoAndAge: repoName ? `${repoName} · ${relative}` : relative,
        displaySummary: notif.content || notif.title,
        attemptLabel: matchedSummary?.ci
          ? t('inbox.triage.ciAttempt', { attempt: matchedSummary.ci.runAttempt })
          : null,
      });
    }

    activeRepositories.forEach((repo, index) => {
      const clusterData = clusterQueries[index]?.data;
      const clusters: CiFailureClusterItem[] = clusterData?.items ?? [];
      for (const cluster of clusters) {
        const key = `cluster:${cluster.clusterId}`;
        if (seenKeys.has(key)) {
          continue;
        }
        seenKeys.add(key);

        const latestAttempt = cluster.attempts[0];
        const relative = formatRelativeTime(cluster.latestAt, locale, referenceNowMs);
        const attemptLines = cluster.attempts.map(
          (attempt) =>
            `run #${attempt.runId} · attempt ${attempt.runAttempt} · ${attempt.method}`,
        );

        items.push({
          id: cluster.clusterId,
          taskId: null,
          taskKey: null,
          repositoryName: repo.repository,
          runNumber: latestAttempt?.runId ?? null,
          commitSha: null,
          clusterLabel: cluster.label,
          attemptCount: cluster.count,
          method: cluster.method,
          similarity: cluster.similarity,
          summaryText: null,
          rawDetails: [cluster.label, ...attemptLines].join('\n'),
          attemptLines,
          actionsUrl: repo.repositoryUrl || null,
          occurredAt: cluster.latestAt,
          badgeLabel: latestAttempt?.runId
            ? t('inbox.triage.ciRunBadge', { run: latestAttempt.runId })
            : repo.repository,
          repoAndAge: `${repo.repository} · ${relative}`,
          displaySummary: cluster.label,
          attemptLabel: latestAttempt
            ? t('inbox.triage.ciAttempt', { attempt: latestAttempt.runAttempt })
            : null,
        });
      }
    });

    return items;
  }, [
    activeRepositories,
    clusterQueries,
    locale,
    referenceNowMs,
    summaryByTaskId,
    t,
    taskById,
    visibleNotifications,
  ]);

  // 3) Pending Review (`Chờ duyệt`) items: open PRs from task-summaries + `git.pr_opened`
  const reviewItems = useMemo<TriageReviewItem[]>(() => {
    const items: TriageReviewItem[] = [];
    const seenKeys = new Set<string>();

    for (const summary of Object.values(summaryByTaskId ?? {})) {
      if (summary.openPrCount <= 0 || !summary.primaryPr) {
        continue;
      }
      const key = `pr:${summary.primaryPr.repositoryName}#${summary.primaryPr.prNumber}`;
      if (seenKeys.has(key)) {
        continue;
      }
      seenKeys.add(key);

      const task = taskById.get(summary.taskId);
      const dueTime = task?.dueDate
        ? formatRelativeTime(task.dueDate, locale, referenceNowMs)
        : null;

      items.push({
        id: `summary-${summary.taskId}-${summary.primaryPr.prNumber}`,
        taskId: summary.taskId,
        taskKey: task?.taskKey ?? null,
        prNumber: summary.primaryPr.prNumber,
        title: summary.primaryPr.title,
        meta: `${summary.primaryPr.repositoryName} · ${summary.primaryPr.sourceBranch}`,
        dueLabel:
          task?.taskKey && dueTime
            ? `${task.taskKey} · ${dueTime}`
            : task?.taskKey ?? dueTime,
      });
    }

    for (const notif of visibleNotifications) {
      if (notif.type !== 'git.pr_opened') {
        continue;
      }
      const prNumRaw = extractRunNumber(notif.title) ?? extractRunNumber(notif.content);
      const prNumber = prNumRaw ? Number.parseInt(prNumRaw, 10) : null;
      const key = notif.referenceId ? `notif-pr:${notif.referenceId}` : `notif:${notif.id}`;
      if (seenKeys.has(key)) {
        continue;
      }
      seenKeys.add(key);

      const matchedTask = notif.referenceId ? taskById.get(notif.referenceId) : undefined;
      items.push({
        id: notif.id,
        taskId: notif.referenceId,
        taskKey:
          matchedTask?.taskKey ??
          extractTaskKey(notif.title) ??
          extractTaskKey(notif.content),
        prNumber,
        title: notif.title,
        meta: notif.content,
        dueLabel: formatRelativeTime(notif.createdAt, locale, referenceNowMs),
      });
    }

    return items;
  }, [locale, referenceNowMs, taskById, summaryByTaskId, visibleNotifications]);

  // 4) Mentions (`Đề cập`) notifications
  const mentionItems = useMemo<NotificationResponse[]>(() => {
    return visibleNotifications.filter((item) => item.type === 'task.comment_mentioned');
  }, [visibleNotifications]);

  const kpiMetrics = useMemo(() => {
    const riskCount = riskItems.length;
    const ciCount = ciItems.length;
    const reviewCount = reviewItems.length;
    const mentionCount = mentionItems.length;
    const maxCount = Math.max(1, riskCount, ciCount, reviewCount, mentionCount);

    return [
      {
        key: 'risk' as const,
        count: riskCount,
        label: t('inbox.triage.kpiRisk'),
        barColor: colors.warningFg,
        ratio: riskCount / maxCount,
      },
      {
        key: 'ci' as const,
        count: ciCount,
        label: t('inbox.triage.kpiCiFail'),
        barColor: colors.dangerFg,
        ratio: ciCount / maxCount,
      },
      {
        key: 'review' as const,
        count: reviewCount,
        label: t('inbox.triage.kpiReview'),
        barColor: colors.statusInProgress,
        ratio: reviewCount / maxCount,
      },
      {
        key: 'mentions' as const,
        count: mentionCount,
        label: t('inbox.triage.kpiMentions'),
        barColor: colors.brandPrimary,
        ratio: mentionCount / maxCount,
      },
    ];
  }, [
    ciItems.length,
    colors.brandPrimary,
    colors.dangerFg,
    colors.statusInProgress,
    colors.warningFg,
    mentionItems.length,
    reviewItems.length,
    riskItems.length,
    t,
  ]);

  const unreadCount = unreadQuery.data?.count ?? 0;
  const isInitialLoading =
    resolvingWorkspace ||
    notificationsQuery.isLoading ||
    (Boolean(activeWorkspaceId) && myTasksQuery.isLoading);

  const hasCoreError =
    notificationsQuery.isError &&
    (!activeWorkspaceId || myTasksQuery.isError);
  const hasPartialError =
    !hasCoreError &&
    (notificationsQuery.isError ||
      (Boolean(activeWorkspaceId) && myTasksQuery.isError) ||
      (Boolean(activeWorkspaceId) && reposQuery.isError));

  const totalActionableCount =
    riskItems.length + ciItems.length + reviewItems.length + mentionItems.length;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    setReferenceNowMs(Date.now());
    try {
      await Promise.allSettled([
        queryClient.invalidateQueries({ queryKey: queryKeys.triage.all }),
        ...unmatchedRiskTaskIds.map((taskId) =>
          queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) }),
        ),
        queryClient.invalidateQueries({ queryKey: queryKeys.notifications.unreadCount() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.notifications.preferences() }),
        ...(activeWorkspaceId
          ? [
              queryClient.invalidateQueries({
                queryKey: queryKeys.gitci.repositories(activeWorkspaceId),
              }),
            ]
          : []),
      ]);
    } finally {
      setRefreshing(false);
    }
  }, [activeWorkspaceId, queryClient, unmatchedRiskTaskIds]);

  const handleKpiPress = (section: TriageSectionKey) => {
    setSelectedSection((prev) => (prev === section ? null : section));
    const offsetY = sectionOffsetsRef.current[section];
    if (typeof offsetY === 'number') {
      scrollViewRef.current?.scrollTo({ y: Math.max(0, offsetY - 8), animated: true });
    }
  };

  const handleCycleScopeFilter = () => {
    if (!activeWorkspaceId) {
      return;
    }
    setScopeFilter((current) => (current === 'all' ? 'workspace' : 'all'));
  };

  const recordSectionLayout = (section: TriageSectionKey, y: number) => {
    sectionOffsetsRef.current[section] = y;
  };

  const topInset = isGlobalSyncBannerVisible ? 0 : insets.top;
  const unreadBadgeText = unreadCount > 99 ? '99+' : String(unreadCount);

  const primaryRisk = riskItems[0] ?? null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <View style={styles.topBarWrapper}>
        <TopAppBar
          variant="triage"
          title={t('inbox.title')}
          filterLabel={`${
            scopeFilter === 'workspace' && activeWorkspaceId
              ? t('inbox.triage.filterWorkspaceLabel')
              : t('inbox.triage.filterAllLabel')
          } ▾`}
          onPressFilter={activeWorkspaceId ? handleCycleScopeFilter : undefined}
          rightActions={[
            {
              key: 'notifications',
              icon: 'Bell',
              tone: 'secondary',
              accessibilityLabel: t('inbox.triage.unreadA11y', { count: unreadCount }),
              showDot: false,
              onPress: onOpenNotifications,
              testID: 'inbox-top-bar-action-notifications',
            },
          ]}
          testID="inbox-top-bar"
        />

        {unreadCount > 0 ? (
          <View
            pointerEvents="none"
            testID="inbox-bell-unread-badge"
            style={[
              styles.bellNumericBadge,
              {
                top: topInset + 8,
                backgroundColor: colors.dangerFg,
                borderColor: colors.bgCanvas,
              },
            ]}>
            <AppText
              variant="microCaption"
              color={colors.bgCanvas}
              numberOfLines={1}
              style={styles.bellBadgeText}>
              {unreadBadgeText}
            </AppText>
          </View>
        ) : null}
      </View>

      <ScrollView
        ref={scrollViewRef}
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.brandPrimary}
          />
        }>
        {/* 4-Metric KPI Strip */}
        <View testID="triage-kpi-strip" style={styles.kpiStrip}>
          {kpiMetrics.map((metric) => {
            const isSelected = selectedSection === metric.key;
            const fillPercent = `${Math.round(Math.max(0, Math.min(1, metric.ratio)) * 100)}%` as const;
            return (
              <Pressable
                key={metric.key}
                accessibilityRole="button"
                accessibilityLabel={`${metric.label}: ${metric.count}`}
                accessibilityState={{ selected: isSelected }}
                onPress={() => handleKpiPress(metric.key)}
                testID={`triage-kpi-${metric.key}`}
                style={({ pressed }) => [
                  styles.kpiTile,
                  { opacity: pressed ? 0.72 : 1 },
                ]}>
                <AppText
                  variant="triageTitle"
                  tone="primary"
                  numberOfLines={1}
                  testID={`triage-kpi-${metric.key}-count`}
                  style={styles.kpiCount}>
                  {metric.count}
                </AppText>
                <AppText
                  variant="labelSmall"
                  tone={isSelected ? 'brand' : 'secondary'}
                  numberOfLines={1}>
                  {metric.label}
                </AppText>
                <View
                  style={[
                    styles.kpiTrack,
                    { backgroundColor: colors.bgSurfaceInteractive },
                  ]}>
                  <View
                    style={[
                      styles.kpiFill,
                      {
                        width: fillPercent,
                        backgroundColor: metric.barColor,
                      },
                    ]}
                  />
                </View>
              </Pressable>
            );
          })}
        </View>

        {hasPartialError ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => void handleRefresh()}
            testID="triage-partial-error-banner"
            style={[styles.noticeBanner, { backgroundColor: colors.warningBg }]}>
            <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
            <AppText variant="bodySmall" tone="warning" style={styles.flexOne}>
              {t('inbox.triage.partialErrorBanner')}
            </AppText>
          </Pressable>
        ) : null}

        {isInitialLoading ? (
          <View testID="triage-skeleton" style={styles.skeletonStack}>
            <SkeletonPulseBlock height={164} borderRadius={19} />
            <SkeletonPulseBlock height={116} borderRadius={14} />
            <SkeletonPulseBlock height={88} borderRadius={14} />
          </View>
        ) : hasCoreError ? (
          <View
            testID="triage-error-state"
            style={[
              styles.stateCard,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <Icon name="AlertTriangle" size={24} color={colors.dangerFg} />
            <AppText variant="cardTitle" tone="primary" align="center">
              {t('inbox.triage.errorTitle')}
            </AppText>
            <Button
              label={t('common.retry')}
              variant="secondary"
              size="sm"
              onPress={() => void handleRefresh()}
              testID="triage-retry-button"
            />
          </View>
        ) : (
          <>
            {!activeWorkspaceId ? (
              <View
                testID="triage-no-workspace-card"
                style={[
                  styles.stateCard,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                ]}>
                <Icon name="LayoutGrid" size={24} color={colors.textMuted} />
                <AppText variant="cardTitle" tone="primary" align="center">
                  {t('inbox.triage.noWorkspaceTitle')}
                </AppText>
                <AppText variant="bodySmall" tone="muted" align="center">
                  {t('inbox.triage.noWorkspaceBody')}
                </AppText>
              </View>
            ) : null}

            {totalActionableCount === 0 && activeWorkspaceId ? (
              <View
                testID="triage-empty-state"
                style={[
                  styles.stateCard,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                ]}>
                <Icon name="Inbox" size={28} color={colors.successFg} />
                <AppText variant="cardTitle" tone="primary" align="center">
                  {t('inbox.triage.allCaughtUp')}
                </AppText>
                <AppText variant="bodySmall" tone="muted" align="center">
                  {t('inbox.emptySubtitle')}
                </AppText>
                <Button
                  label={t('inbox.notificationsTitle')}
                  variant="secondary"
                  size="sm"
                  leftIcon="Bell"
                  onPress={onOpenNotifications}
                  testID="triage-empty-notifications-button"
                />
              </View>
            ) : (
              <>
                {/* Section 1: Rủi ro tiến độ (Dawn Gold Ticket Card) */}
                <View
                  onLayout={(event) => recordSectionLayout('risk', event.nativeEvent.layout.y)}
                  style={styles.sectionBlock}>
                  <View style={styles.sectionHeader}>
                    <AppText variant="headingSmall" tone="primary">
                      {t('inbox.riskSpotlightTitle')}
                    </AppText>
                    <Pressable
                      accessibilityRole="button"
                      onPress={onOpenNotifications}
                      hitSlop={8}>
                      <AppText variant="bodySmall" tone="brand">
                        {t('inbox.triage.seeAll')}
                      </AppText>
                    </Pressable>
                  </View>

                  {primaryRisk ? (
                    <View
                      testID="triage-risk-ticket-card"
                      style={[
                        styles.ticketCard,
                        { backgroundColor: DAWN_SPOTLIGHT_COLORS.background },
                      ]}>
                      <View style={styles.ticketTopRow}>
                        <AppText
                          variant="monoKey"
                          color={DAWN_SPOTLIGHT_COLORS.foreground}>
                          {primaryRisk.taskKey}
                        </AppText>
                        <AppText variant="bodySmall" color="#792F1F">
                          {formatRiskTiming(primaryRisk.dueDate, referenceNowMs, t)}
                        </AppText>
                      </View>

                      <AppText
                        variant="displayMedium"
                        color={DAWN_SPOTLIGHT_COLORS.foreground}
                        numberOfLines={2}
                        style={styles.ticketTitle}>
                        {primaryRisk.title}
                      </AppText>

                      {/* Semicircular cutout notches + dashed perforation */}
                      <View style={styles.perforationRow}>
                        <View
                          style={[
                            styles.notchLeft,
                            { backgroundColor: colors.bgCanvas },
                          ]}
                        />
                        <View style={styles.dashTrack}>
                          {Array.from({ length: TICKET_DASH_COUNT }).map((_, idx) => (
                            <View key={idx} style={styles.dashSegment} />
                          ))}
                        </View>
                        <View
                          style={[
                            styles.notchRight,
                            { backgroundColor: colors.bgCanvas },
                          ]}
                        />
                      </View>

                      <View style={styles.ticketFooter}>
                        <AppText
                          variant="bodySmall"
                          color={DAWN_SPOTLIGHT_COLORS.foreground}
                          numberOfLines={1}
                          style={styles.flexOne}>
                          {[primaryRisk.workspaceName, primaryRisk.boardName]
                            .filter(Boolean)
                            .join(' · ') || t('inbox.riskSpotlightTitle')}
                        </AppText>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t('inbox.triage.whyDelayedAction')}
                          onPress={() => setRiskModalTarget(primaryRisk)}
                          testID="triage-open-risk-modal"
                          style={({ pressed }) => [
                            styles.ticketCta,
                            {
                              backgroundColor: DAWN_SPOTLIGHT_COLORS.ctaBackground,
                              opacity: pressed ? 0.86 : 1,
                            },
                          ]}>
                          <Icon
                            name="Zap"
                            size={16}
                            color={DAWN_SPOTLIGHT_COLORS.ctaForeground}
                          />
                          <AppText
                            variant="labelSmall"
                            color={DAWN_SPOTLIGHT_COLORS.ctaForeground}>
                            {t('inbox.triage.whyDelayedAction')}
                          </AppText>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.subtleEmptyCard,
                        { backgroundColor: colors.bgSurface },
                      ]}>
                      <AppText variant="labelSmall" tone="primary">
                        {t('inbox.triage.noRiskTitle')}
                      </AppText>
                      <AppText variant="bodySmall" tone="muted">
                        {t('inbox.triage.noRiskBody')}
                      </AppText>
                    </View>
                  )}
                </View>

                {/* Section 2: Kiểm thử thất bại */}
                <View
                  onLayout={(event) => recordSectionLayout('ci', event.nativeEvent.layout.y)}
                  style={styles.sectionBlock}>
                  <View style={styles.sectionHeader}>
                    <AppText variant="headingSmall" tone="primary">
                      {t('inbox.triage.ciFailuresSection')}
                    </AppText>
                  </View>

                  {ciItems.length > 0 ? (
                    <View style={styles.cardStack}>
                      {ciItems.slice(0, 3).map((item) => (
                        <View
                          key={item.id}
                          testID={`triage-ci-card-${item.id}`}
                          style={[
                            styles.surfaceCard,
                            { backgroundColor: colors.bgSurface },
                          ]}>
                          <View style={styles.cardMetaRow}>
                            <Badge
                              tone="danger"
                              size="sm"
                              dot
                              icon="AlertTriangle"
                              label={item.badgeLabel}
                              testID={`triage-ci-badge-${item.id}`}
                            />
                            <AppText
                              variant="microCaption"
                              tone="muted"
                              numberOfLines={1}
                              style={styles.metaRight}>
                              {item.repoAndAge}
                            </AppText>
                          </View>

                          <AppText
                            variant="taskCardTitle"
                            tone="primary"
                            numberOfLines={3}>
                            {item.displaySummary}
                          </AppText>

                          <View style={styles.ciFooter}>
                            <AppText variant="monoKey" tone="muted">
                              {item.attemptLabel}
                            </AppText>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={t('inbox.triage.ciSummarizeAction')}
                              onPress={() => setCiModalTarget(item)}
                              testID={`triage-open-ci-modal-${item.id}`}
                              style={({ pressed }) => [
                                styles.outlineCta,
                                {
                                  backgroundColor: colors.bgSurface,
                                  borderColor: colors.borderSubtle,
                                  opacity: pressed ? 0.78 : 1,
                                },
                              ]}>
                              <Icon
                                name="Sparkles"
                                size={15}
                                color={colors.brandPrimary}
                              />
                              <AppText variant="labelSmall" tone="primary">
                                {t('inbox.triage.ciSummarizeAction')}
                              </AppText>
                            </Pressable>
                          </View>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.subtleEmptyCard,
                        { backgroundColor: colors.bgSurface },
                      ]}>
                      <AppText variant="labelSmall" tone="primary">
                        {t('inbox.triage.noCiFailureTitle')}
                      </AppText>
                      <AppText variant="bodySmall" tone="muted">
                        {activeRepositories.length === 0 && activeWorkspaceId
                          ? t('inbox.triage.ciNoRepoHint')
                          : t('inbox.triage.noCiFailureBody')}
                      </AppText>
                    </View>
                  )}
                </View>

                {/* Section 3: Chờ bạn duyệt */}
                <View
                  onLayout={(event) => recordSectionLayout('review', event.nativeEvent.layout.y)}
                  style={styles.sectionBlock}>
                  <View style={styles.sectionHeader}>
                    <AppText variant="headingSmall" tone="primary">
                      {t('inbox.triage.pendingReviewSection')}
                    </AppText>
                  </View>

                  {reviewItems.length > 0 ? (
                    <View style={styles.cardStack}>
                      {reviewItems.slice(0, 3).map((item) => (
                        <Pressable
                          key={item.id}
                          accessibilityRole="button"
                          disabled={!item.taskId}
                          onPress={() => item.taskId && onOpenTask?.(item.taskId)}
                          testID={`triage-review-card-${item.id}`}
                          style={({ pressed }) => [
                            styles.surfaceCard,
                            {
                              backgroundColor: colors.bgSurface,
                              opacity: pressed && item.taskId ? 0.85 : 1,
                            },
                          ]}>
                          <View style={styles.cardMetaRow}>
                            <Badge
                              tone="violet"
                              size="sm"
                              icon="GitPullRequest"
                              label={
                                item.prNumber
                                  ? t('inbox.triage.prBadge', { number: item.prNumber })
                                  : 'PR'
                              }
                            />
                            {item.dueLabel ? (
                              <AppText
                                variant="microCaption"
                                tone="warning"
                                numberOfLines={1}
                                style={styles.metaRight}>
                                {item.dueLabel}
                              </AppText>
                            ) : null}
                          </View>
                          <AppText variant="cardTitle" tone="primary" numberOfLines={2}>
                            {item.title}
                          </AppText>
                          {item.meta ? (
                            <AppText variant="bodySmall" tone="muted" numberOfLines={1}>
                              {item.meta}
                            </AppText>
                          ) : null}
                        </Pressable>
                      ))}
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.subtleEmptyCard,
                        { backgroundColor: colors.bgSurface },
                      ]}>
                      <AppText variant="labelSmall" tone="primary">
                        {t('inbox.triage.noReviewTitle')}
                      </AppText>
                      <AppText variant="bodySmall" tone="muted">
                        {t('inbox.triage.noReviewBody')}
                      </AppText>
                    </View>
                  )}
                </View>

                {/* Section 4: Đề cập */}
                {mentionItems.length > 0 ? (
                  <View
                    onLayout={(event) =>
                      recordSectionLayout('mentions', event.nativeEvent.layout.y)
                    }
                    style={styles.sectionBlock}>
                    <View style={styles.sectionHeader}>
                      <AppText variant="headingSmall" tone="primary">
                        {t('inbox.triage.kpiMentions')}
                      </AppText>
                      <Pressable
                        accessibilityRole="button"
                        onPress={onOpenNotifications}
                        hitSlop={8}>
                        <AppText variant="bodySmall" tone="brand">
                          {t('inbox.triage.seeAll')}
                        </AppText>
                      </Pressable>
                    </View>

                    <View style={styles.cardStack}>
                      {mentionItems.slice(0, 3).map((notif) => (
                        <Pressable
                          key={notif.id}
                          accessibilityRole="button"
                          onPress={() =>
                            notif.referenceId
                              ? onOpenTask?.(notif.referenceId)
                              : onOpenNotifications?.()
                          }
                          testID={`triage-mention-card-${notif.id}`}
                          style={({ pressed }) => [
                            styles.surfaceCard,
                            {
                              backgroundColor: colors.bgSurface,
                              opacity: pressed ? 0.85 : 1,
                            },
                          ]}>
                          <View style={styles.cardMetaRow}>
                            <Badge
                              tone="brand"
                              size="sm"
                              icon="MessageSquare"
                              label={t('inbox.triage.kpiMentions')}
                            />
                            <AppText variant="microCaption" tone="muted">
                              {formatRelativeTime(notif.createdAt, locale, referenceNowMs)}
                            </AppText>
                          </View>
                          <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                            {notif.title}
                          </AppText>
                          <AppText variant="bodySmall" tone="secondary" numberOfLines={2}>
                            {notif.content}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* MOD-04 AI Risk Diagnosis */}
      <AiRiskDiagnosisSheet
        visible={riskModalTarget !== null}
        onClose={() => setRiskModalTarget(null)}
        target={riskModalTarget}
        onViewTask={(taskId) => onOpenTask?.(taskId)}
        onSnoozeAlert={(target) => {
          setRiskModalTarget(null);
          setSnoozeModalTarget({
            notificationId: target.notificationId,
            workspaceId: target.workspaceId ?? activeWorkspaceId,
            workspaceName: target.workspaceName,
            taskId: target.taskId,
            taskKey: target.taskKey,
            boardName: target.boardName,
          });
        }}
        testID="triage-risk-modal"
      />

      {/* MOD-05 CI Failure AI Summary */}
      <CiFailureSummarySheet
        visible={ciModalTarget !== null}
        onClose={() => setCiModalTarget(null)}
        target={ciModalTarget}
        onViewPr={(taskId) => onOpenTask?.(taskId)}
        testID="triage-ci-modal"
      />

      {/* MOD-06 Snooze & Mute */}
      <SnoozeMuteSheet
        visible={snoozeModalTarget !== null}
        onClose={() => setSnoozeModalTarget(null)}
        target={snoozeModalTarget}
        quietHoursEnd={preferencesQuery.data?.quietHoursEnd}
        preferences={preferencesQuery.data ?? null}
        testID="triage-snooze-modal"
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
  topBarWrapper: {
    position: 'relative',
  },
  bellNumericBadge: {
    position: 'absolute',
    right: 16,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: 104,
    gap: SPACING.lg,
  },
  kpiStrip: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiTile: {
    flex: 1,
    gap: 4,
  },
  kpiCount: {
    fontSize: 28,
    lineHeight: 34,
  },
  kpiTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
    marginTop: 2,
  },
  kpiFill: {
    height: 4,
    borderRadius: 2,
  },
  noticeBanner: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  skeletonStack: {
    gap: SPACING.md,
  },
  stateCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  cardStack: {
    gap: 10,
  },
  ticketCard: {
    borderRadius: 19,
    paddingVertical: 14,
    gap: 10,
    overflow: 'hidden',
  },
  ticketTopRow: {
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  ticketTitle: {
    paddingHorizontal: 18,
    fontSize: 24,
    lineHeight: 31,
  },
  perforationRow: {
    height: 16,
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notchLeft: {
    position: 'absolute',
    left: -8,
    width: 16,
    height: 16,
    borderRadius: 8,
    zIndex: 2,
  },
  notchRight: {
    position: 'absolute',
    right: -8,
    width: 16,
    height: 16,
    borderRadius: 8,
    zIndex: 2,
  },
  dashTrack: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    overflow: 'hidden',
  },
  dashSegment: {
    width: 5,
    height: 1,
    backgroundColor: 'rgba(34, 40, 49, 0.32)',
  },
  ticketFooter: {
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  ticketCta: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  surfaceCard: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: SPACING.sm,
  },
  cardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  metaRight: {
    flexShrink: 1,
    textAlign: 'right',
  },
  ciFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: 2,
  },
  outlineCta: {
    minHeight: 38,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  subtleEmptyCard: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
  },
});
