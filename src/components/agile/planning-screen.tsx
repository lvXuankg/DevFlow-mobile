import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BacklogReorderList } from '@/components/agile/backlog-reorder-list';
import {
  SprintFormSheet,
  type SprintFormSubmitPayload,
} from '@/components/agile/sprint-form-sheet';
import {
  SprintLifecycleModal,
  type SprintLifecycleMode,
} from '@/components/agile/sprint-lifecycle-modal';
import { useAgileBoardContext } from '@/components/agile/use-agile-board-context';
import {
  BoardSubNav,
  BottomSheetShell,
  TopAppBar,
} from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { resolveAgileErrorMessage, useAgileCopy } from '@/i18n/agile-copy';
import { useEnumLabels } from '@/i18n/enum-labels';
import { agileApi } from '@/lib/agile-api';
import { agileQueryKeys } from '@/lib/agile-query-keys';
import { ApiError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme';
import { FONT_FAMILIES, RADIUS, SPACING } from '@/theme/tokens';
import type {
  BacklogResponse,
  BacklogTaskItem,
  ReorderBacklogTaskRequest,
  SprintResponse,
  SprintUnfinishedAction,
} from '@/types/agile';

function formatShortIsoDate(isoDate: string, locale: 'vi' | 'en'): string {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) {
    return isoDate;
  }
  const [, month, day] = parts;
  return locale === 'vi' ? `${day}/${month}` : `${month}/${day}`;
}

function formatSprintCountdown(
  startDate: string | null,
  endDate: string | null,
  copy: ReturnType<typeof useAgileCopy>,
  locale: 'vi' | 'en',
): string {
  if (!startDate && !endDate) {
    return copy.planning.noDates;
  }
  const range =
    startDate && endDate
      ? `${formatShortIsoDate(startDate, locale)} – ${formatShortIsoDate(endDate, locale)}`
      : formatShortIsoDate(endDate ?? startDate ?? '', locale);

  if (!endDate) {
    return range;
  }
  const todayUtc = new Date();
  todayUtc.setUTCHours(0, 0, 0, 0);
  const [y, m, d] = endDate.split('-').map(Number);
  const endUtc = new Date(Date.UTC(y, m - 1, d));
  const diffDays = Math.round((endUtc.getTime() - todayUtc.getTime()) / 86_400_000);
  if (diffDays > 0) {
    return `${range} · ${copy.planning.daysLeft(diffDays)}`;
  }
  if (diffDays === 0) {
    return `${range} · ${copy.planning.dueToday}`;
  }
  return `${range} · ${copy.planning.overdueDays(Math.abs(diffDays))}`;
}

export interface PlanningScreenProps {
  boardId?: string;
}

/** `SCR-21` Agile Backlog & Sprint Planning screen. */
export function PlanningScreen({ boardId }: PlanningScreenProps) {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const locale = useLocaleStore((s) => s.locale);
  const copy = useAgileCopy();
  const enumLabels = useEnumLabels();

  const ctx = useAgileBoardContext(boardId, { invalidateReportsOnRealtime: false });
  const effectiveBoardId = ctx.effectiveBoardId;

  const [completedExpanded, setCompletedExpanded] = useState(false);
  const [sprintFormOpen, setSprintFormOpen] = useState(false);
  const [editingSprint, setEditingSprint] = useState<SprintResponse | null>(null);
  const [sprintFormError, setSprintFormError] = useState<string | null>(null);

  const [lifecycleOpen, setLifecycleOpen] = useState(false);
  const [lifecycleMode, setLifecycleMode] = useState<SprintLifecycleMode>('start');
  const [lifecycleSprint, setLifecycleSprint] = useState<SprintResponse | null>(null);
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);

  const [moveTaskTarget, setMoveTaskTarget] = useState<BacklogTaskItem | null>(null);
  const [banner, setBanner] = useState<{
    tone: 'success' | 'warning' | 'danger' | 'info';
    message: string;
  } | null>(null);

  const sprintsQuery = useQuery<SprintResponse[]>({
    queryKey: effectiveBoardId
      ? agileQueryKeys.sprints(effectiveBoardId)
      : ['sprints', 'board', '__none__'],
    queryFn: ({ signal }) => agileApi.listSprints(effectiveBoardId!, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const backlogQuery = useQuery<BacklogResponse>({
    queryKey: effectiveBoardId
      ? agileQueryKeys.backlog(effectiveBoardId)
      : ['sprints', 'backlog', '__none__'],
    queryFn: ({ signal }) => agileApi.getBacklog(effectiveBoardId!, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const sprints = useMemo(() => sprintsQuery.data ?? [], [sprintsQuery.data]);
  const activeSprint = useMemo(
    () => sprints.find((s) => s.status === 'ACTIVE') ?? null,
    [sprints],
  );
  const plannedSprints = useMemo(
    () => sprints.filter((s) => s.status === 'PLANNED'),
    [sprints],
  );
  const completedSprints = useMemo(
    () => sprints.filter((s) => s.status === 'COMPLETED'),
    [sprints],
  );
  const backlogItems = useMemo(
    () => backlogQuery.data?.items ?? [],
    [backlogQuery.data?.items],
  );

  const invalidatePlanning = async () => {
    if (!effectiveBoardId) return;
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: agileQueryKeys.sprints(effectiveBoardId) }),
      queryClient.invalidateQueries({ queryKey: agileQueryKeys.backlog(effectiveBoardId) }),
      queryClient.invalidateQueries({ queryKey: agileQueryKeys.reports.boardRoot(effectiveBoardId) }),
    ]);
  };

  // Optimistic LexoRank reorder with rollback on error
  const reorderMutation = useMutation({
    mutationFn: async (vars: {
      fromIndex: number;
      toIndex: number;
      request: ReorderBacklogTaskRequest;
    }) => agileApi.reorderBacklogTask(effectiveBoardId!, vars.request),
    onMutate: async (vars) => {
      if (!effectiveBoardId) return { previous: undefined };
      const key = agileQueryKeys.backlog(effectiveBoardId);
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<BacklogResponse>(key);
      if (previous) {
        const nextItems = [...previous.items];
        const [moved] = nextItems.splice(vars.fromIndex, 1);
        nextItems.splice(vars.toIndex, 0, moved);
        queryClient.setQueryData<BacklogResponse>(key, {
          ...previous,
          items: nextItems,
        });
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (effectiveBoardId && context?.previous) {
        queryClient.setQueryData<BacklogResponse>(
          agileQueryKeys.backlog(effectiveBoardId),
          context.previous,
        );
      }
      setBanner({ tone: 'danger', message: copy.planning.reorderFailed });
    },
    onSuccess: (res) => {
      if (!effectiveBoardId) return;
      const key = agileQueryKeys.backlog(effectiveBoardId);
      const current = queryClient.getQueryData<BacklogResponse>(key);
      if (current && !res.rebalanced) {
        queryClient.setQueryData<BacklogResponse>(key, {
          ...current,
          items: current.items.map((item) =>
            item.id === res.taskId ? { ...item, backlogRank: res.backlogRank } : item,
          ),
        });
      } else {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });

  const saveSprintMutation = useMutation({
    mutationFn: async (payload: SprintFormSubmitPayload) => {
      let saved: SprintResponse;
      if (payload.sprintId) {
        saved = await agileApi.updateSprint(payload.sprintId, {
          name: payload.name,
          goal: payload.goal,
          startDate: payload.startDate,
          endDate: payload.endDate,
        });
      } else {
        saved = await agileApi.createSprint(effectiveBoardId!, {
          name: payload.name,
          goal: payload.goal,
          startDate: payload.startDate,
          endDate: payload.endDate,
        });
      }
      if (payload.selectedBacklogTaskIds.length > 0) {
        saved = await agileApi.assignSprintTasks(saved.id, payload.selectedBacklogTaskIds);
      }
      return saved;
    },
    onSuccess: () => {
      setSprintFormOpen(false);
      setEditingSprint(null);
      setSprintFormError(null);
      setBanner({ tone: 'success', message: copy.planning.sprintSavedToast });
      void invalidatePlanning();
    },
    onError: (error) => {
      const msg = resolveAgileErrorMessage(error, locale);
      if (msg) setSprintFormError(msg);
    },
  });

  const startSprintMutation = useMutation({
    mutationFn: (payload: {
      sprintId: string;
      startDate: string | null;
      endDate: string | null;
      goal: string | null;
    }) =>
      agileApi.startSprint(payload.sprintId, {
        startDate: payload.startDate,
        endDate: payload.endDate,
        goal: payload.goal,
      }),
    onSuccess: () => {
      setLifecycleOpen(false);
      setLifecycleError(null);
      setBanner({ tone: 'success', message: copy.planning.sprintStartedToast });
      void invalidatePlanning();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        const msg =
          error.code === 'ACTIVE_SPRINT_EXISTS'
            ? copy.planning.activeSprintExistsBanner
            : resolveAgileErrorMessage(error, locale) ?? copy.planning.activeSprintExistsBanner;
        setLifecycleError(msg);
        return;
      }
      const msg = resolveAgileErrorMessage(error, locale);
      if (msg) setLifecycleError(msg);
    },
  });

  const completeSprintMutation = useMutation({
    mutationFn: (payload: {
      sprintId: string;
      unfinishedAction: SprintUnfinishedAction;
      targetSprintId: string | null;
    }) =>
      agileApi.completeSprint(payload.sprintId, {
        unfinishedAction: payload.unfinishedAction,
        targetSprintId: payload.targetSprintId,
      }),
    onSuccess: () => {
      setLifecycleOpen(false);
      setLifecycleError(null);
      setBanner({ tone: 'success', message: copy.planning.sprintCompletedToast });
      void invalidatePlanning();
    },
    onError: (error) => {
      const msg = resolveAgileErrorMessage(error, locale);
      if (msg) setLifecycleError(msg);
    },
  });

  const assignTaskMutation = useMutation({
    mutationFn: (vars: { sprintId: string; taskId: string }) =>
      agileApi.assignSprintTasks(vars.sprintId, [vars.taskId]),
    onSuccess: () => {
      setMoveTaskTarget(null);
      setBanner({ tone: 'success', message: copy.planning.movedToSprintToast });
      void invalidatePlanning();
    },
    onError: (error) => {
      const msg = resolveAgileErrorMessage(error, locale);
      if (msg) setBanner({ tone: 'danger', message: msg });
    },
  });

  const removeTaskMutation = useMutation({
    mutationFn: (vars: { sprintId: string; taskId: string }) =>
      agileApi.removeSprintTask(vars.sprintId, vars.taskId),
    onSuccess: () => {
      setBanner({ tone: 'info', message: copy.planning.removedFromSprintToast });
      void invalidatePlanning();
    },
    onError: (error) => {
      const msg = resolveAgileErrorMessage(error, locale);
      if (msg) setBanner({ tone: 'danger', message: msg });
    },
  });

  const openCreateSprint = () => {
    setEditingSprint(null);
    setSprintFormError(null);
    setSprintFormOpen(true);
  };

  const openEditSprint = (sprint: SprintResponse) => {
    setEditingSprint(sprint);
    setSprintFormError(null);
    setSprintFormOpen(true);
  };

  const openStartSprint = (sprint: SprintResponse) => {
    setLifecycleMode('start');
    setLifecycleSprint(sprint);
    setLifecycleError(null);
    setLifecycleOpen(true);
  };

  const openCompleteSprint = (sprint: SprintResponse) => {
    setLifecycleMode('complete');
    setLifecycleSprint(sprint);
    setLifecycleError(null);
    setLifecycleOpen(true);
  };

  const isLoading =
    ctx.isLoadingBoard || sprintsQuery.isLoading || backlogQuery.isLoading;
  const isRefreshing = sprintsQuery.isRefetching || backlogQuery.isRefetching;
  const loadError = sprintsQuery.error ?? backlogQuery.error;

  const availableTargetSprints = useMemo(
    () => (activeSprint ? [activeSprint, ...plannedSprints] : [...plannedSprints]),
    [activeSprint, plannedSprints],
  );

  const pullRefresh = usePullRefresh(isRefreshing, () => {
    void sprintsQuery.refetch();
    void backlogQuery.refetch();
  });

  if (!effectiveBoardId) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bgCanvas }]}>
        <TopAppBar variant="subpage" title={copy.planning.title} onBack={ctx.onBackToBoard} />
        <View style={styles.centerState}>
          <Icon name="Kanban" size={32} color={colors.textMuted} />
          <AppText variant="headingSmall" tone="primary">
            {copy.common.noBoardTitle}
          </AppText>
          <AppText variant="bodySmall" tone="muted" style={styles.centerText}>
            {copy.common.noBoardBody}
          </AppText>
          <Button variant="primary" label={copy.common.goToBoard} onPress={ctx.onBackToBoard} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.bgCanvas }]} testID="planning-screen">
      <TopAppBar
        variant="subpage"
        title={ctx.board?.name ? `${ctx.board.name} · ${copy.planning.title}` : copy.planning.title}
        onBack={ctx.onBackToBoard}
        rightActions={
          ctx.isBoardArchived
            ? []
            : [
                {
                  key: 'new-sprint',
                  icon: 'Plus',
                  tone: 'brand',
                  accessibilityLabel: copy.planning.createSprint,
                  onPress: openCreateSprint,
                  testID: 'planning-header-create-sprint',
                },
              ]
        }
      />

      <View style={styles.subNavWrap}>
        <BoardSubNav
          activeSection="plan"
          onSelect={ctx.onSelectSubNav}
          testID="planning-sub-nav"
        />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 88, 108) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }>
        {ctx.isBoardArchived ? (
          <View
            style={[
              styles.banner,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="Archive" size={16} color={colors.warningFg} />
            <AppText variant="labelSmall" color={colors.warningFg} style={styles.flexOne}>
              {copy.common.readOnlyArchived}
            </AppText>
          </View>
        ) : null}

        {banner ? (
          <Pressable
            onPress={() => setBanner(null)}
            testID="planning-banner"
            style={[
              styles.banner,
              {
                backgroundColor:
                  banner.tone === 'success'
                    ? colors.successBg
                    : banner.tone === 'warning'
                      ? colors.warningBg
                      : banner.tone === 'danger'
                        ? colors.dangerBg
                        : colors.infoBg,
                borderColor:
                  banner.tone === 'success'
                    ? colors.successFg
                    : banner.tone === 'warning'
                      ? colors.warningFg
                      : banner.tone === 'danger'
                        ? colors.dangerFg
                        : colors.infoFg,
              },
            ]}>
            <AppText
              variant="labelSmall"
              color={
                banner.tone === 'success'
                  ? colors.successFg
                  : banner.tone === 'warning'
                    ? colors.warningFg
                    : banner.tone === 'danger'
                      ? colors.dangerFg
                      : colors.infoFg
              }
              style={styles.flexOne}>
              {banner.message}
            </AppText>
            <Icon name="X" size={14} color={colors.textMuted} />
          </Pressable>
        ) : null}

        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="muted">
              {copy.common.loading}
            </AppText>
          </View>
        ) : loadError ? (
          <View style={styles.centerState}>
            <Icon name="AlertTriangle" size={28} color={colors.dangerFg} />
            <AppText variant="bodySmall" tone="danger" style={styles.centerText}>
              {resolveAgileErrorMessage(loadError, locale)}
            </AppText>
            <Button
              variant="secondary"
              label={copy.common.retry}
              onPress={() => {
                void sprintsQuery.refetch();
                void backlogQuery.refetch();
              }}
            />
          </View>
        ) : (
          <>
            {/* Active Sprint Card */}
            {activeSprint ? (
              <View
                testID="planning-active-sprint-card"
                style={[
                  styles.sprintCard,
                  {
                    backgroundColor: colors.bgSurface,
                    borderColor: colors.brandPrimary,
                  },
                ]}>
                <View style={styles.sprintHeader}>
                  <View style={styles.flexOne}>
                    <View style={styles.badgeRow}>
                      <Badge label={copy.planning.activeSprint} tone="brand" size="sm" dot />
                      <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                        {formatSprintCountdown(activeSprint.startDate, activeSprint.endDate, copy, locale)}
                      </AppText>
                    </View>
                    <AppText variant="headingSmall" tone="primary" style={styles.sprintTitle}>
                      {activeSprint.name}
                    </AppText>
                    {activeSprint.goal ? (
                      <AppText variant="bodySmall" tone="secondary">
                        {activeSprint.goal}
                      </AppText>
                    ) : null}
                  </View>
                </View>

                <View style={styles.progressWrap}>
                  <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                    {copy.planning.progressLabel(
                      activeSprint.doneTaskCount,
                      activeSprint.totalTaskCount,
                      activeSprint.doneStoryPoints,
                      activeSprint.totalStoryPoints,
                    )}
                  </AppText>
                  <View
                    style={[styles.progressTrack, { backgroundColor: colors.bgSurfaceColumn }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${
                            activeSprint.totalTaskCount > 0
                              ? Math.round(
                                  (activeSprint.doneTaskCount /
                                    activeSprint.totalTaskCount) *
                                    100,
                                )
                              : 0
                          }%`,
                          backgroundColor: colors.statusDone,
                        },
                      ]}
                    />
                  </View>
                </View>

                {!ctx.isBoardArchived ? (
                  <View style={styles.actionRow}>
                    <Button
                      variant="secondary"
                      size="sm"
                      label={copy.planning.manageSprint}
                      onPress={() => openEditSprint(activeSprint)}
                      testID="active-sprint-manage"
                    />
                    <Button
                      variant="primary"
                      size="sm"
                      label={copy.planning.completeSprint}
                      onPress={() => openCompleteSprint(activeSprint)}
                      testID="active-sprint-complete"
                    />
                  </View>
                ) : null}

                {activeSprint.tasks.length === 0 ? (
                  <AppText variant="microCaption" tone="muted">
                    {copy.planning.emptySprintTasks}
                  </AppText>
                ) : (
                  <View style={styles.taskList}>
                    {activeSprint.tasks.map((task) => (
                      <View
                        key={task.id}
                        style={[
                          styles.sprintTaskRow,
                          {
                            backgroundColor: colors.bgSurfaceColumn,
                            borderColor: colors.borderSubtle,
                          },
                        ]}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => ctx.onOpenTask(task.id)}
                          testID={`active-sprint-task-${task.id}`}
                          style={styles.flexOne}>
                          <View style={styles.taskMeta}>
                            <AppText variant="monoKey" tone="muted">
                              {task.taskKey}
                            </AppText>
                            <Badge
                              label={enumLabels.status(task.statusCategory)}
                              tone={task.statusCategory === 'DONE' ? 'success' : 'info'}
                              size="sm"
                            />
                            <AppText variant="microCaption" tone="muted">
                              {task.storyPoints ?? 0} {copy.common.pointsShort}
                            </AppText>
                          </View>
                          <AppText variant="bodySmall" tone="primary" numberOfLines={1}>
                            {task.title}
                          </AppText>
                        </Pressable>
                        {!ctx.isBoardArchived ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${copy.planning.removeFromSprint} ${task.taskKey}`}
                            onPress={() =>
                              removeTaskMutation.mutate({
                                sprintId: activeSprint.id,
                                taskId: task.id,
                              })
                            }
                            style={styles.iconBtn}>
                            <Icon name="X" size={16} color={colors.textMuted} />
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ) : null}

            {/* Planned Sprints */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <AppText variant="cardTitle" tone="primary">
                  {copy.planning.plannedSprints} ({plannedSprints.length})
                </AppText>
                {!ctx.isBoardArchived ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon="Plus"
                    label={copy.planning.createSprint}
                    onPress={openCreateSprint}
                    testID="planning-create-sprint-btn"
                  />
                ) : null}
              </View>

              {sprints.length === 0 ? (
                <View
                  style={[
                    styles.emptyCard,
                    { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  ]}>
                  <AppText variant="bodySmall" tone="muted">
                    {copy.planning.emptySprints}
                  </AppText>
                </View>
              ) : plannedSprints.length === 0 ? (
                <AppText variant="microCaption" tone="muted">
                  {copy.planning.noPlannedSprintTarget}
                </AppText>
              ) : (
                plannedSprints.map((sprint) => (
                  <View
                    key={sprint.id}
                    testID={`planned-sprint-card-${sprint.id}`}
                    style={[
                      styles.sprintCard,
                      {
                        backgroundColor: colors.bgSurface,
                        borderColor: colors.borderSubtle,
                      },
                    ]}>
                    <View style={styles.sprintHeader}>
                      <View style={styles.flexOne}>
                        <AppText variant="cardTitle" tone="primary">
                          {sprint.name}
                        </AppText>
                        <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                          {formatSprintCountdown(sprint.startDate, sprint.endDate, copy, locale)} ·{' '}
                          {sprint.totalTaskCount} {copy.common.tasksShort} ·{' '}
                          {sprint.totalStoryPoints} {copy.common.pointsShort}
                        </AppText>
                        {sprint.goal ? (
                          <AppText variant="microCaption" tone="secondary" numberOfLines={2}>
                            {sprint.goal}
                          </AppText>
                        ) : null}
                      </View>
                    </View>

                    {!ctx.isBoardArchived ? (
                      <View style={styles.actionRow}>
                        <Button
                          variant="secondary"
                          size="sm"
                          label={copy.planning.editSprint}
                          onPress={() => openEditSprint(sprint)}
                          testID={`planned-sprint-edit-${sprint.id}`}
                        />
                        <Button
                          variant="primary"
                          size="sm"
                          label={copy.planning.startSprint}
                          disabled={Boolean(activeSprint)}
                          onPress={() => openStartSprint(sprint)}
                          testID={`planned-sprint-start-${sprint.id}`}
                        />
                      </View>
                    ) : null}
                  </View>
                ))
              )}
            </View>

            {/* Collapsible Completed Sprints */}
            {completedSprints.length > 0 ? (
              <View style={styles.section}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: completedExpanded }}
                  onPress={() => setCompletedExpanded((prev) => !prev)}
                  testID="completed-sprints-toggle"
                  style={[
                    styles.collapseHeader,
                    {
                      backgroundColor: colors.bgSurface,
                      borderColor: colors.borderSubtle,
                    },
                  ]}>
                  <AppText variant="cardTitle" tone="secondary">
                    {copy.planning.completedSprints} ({completedSprints.length})
                  </AppText>
                  <View style={completedExpanded ? styles.rotateUp : undefined}>
                    <Icon name="ChevronDown" size={18} color={colors.textMuted} />
                  </View>
                </Pressable>

                {completedExpanded
                  ? completedSprints.map((sprint) => (
                      <View
                        key={sprint.id}
                        testID={`completed-sprint-card-${sprint.id}`}
                        style={[
                          styles.sprintCard,
                          {
                            backgroundColor: colors.bgSurface,
                            borderColor: colors.borderSubtle,
                          },
                        ]}>
                        <View style={styles.badgeRow}>
                          <Badge label={copy.planning.completedSprints} tone="success" size="sm" />
                          <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                            {copy.planning.progressLabel(
                              sprint.doneTaskCount,
                              sprint.totalTaskCount,
                              sprint.doneStoryPoints,
                              sprint.totalStoryPoints,
                            )}
                          </AppText>
                        </View>
                        <AppText variant="cardTitle" tone="primary">
                          {sprint.name}
                        </AppText>
                      </View>
                    ))
                  : null}
              </View>
            ) : null}

            {/* Product Backlog */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <AppText variant="cardTitle" tone="primary">
                  {copy.planning.backlogTitle} ({backlogItems.length})
                </AppText>
                <Badge
                  label={`${backlogQuery.data?.totalStoryPoints ?? 0} ${copy.common.pointsShort}`}
                  tone="neutral"
                  size="sm"
                />
              </View>

              <BacklogReorderList
                items={backlogItems}
                members={ctx.members}
                readOnly={ctx.isBoardArchived}
                onReorder={(fromIndex, toIndex, request) =>
                  reorderMutation.mutate({ fromIndex, toIndex, request })
                }
                onPressTask={ctx.onOpenTask}
                onMoveToSprint={(item) => setMoveTaskTarget(item)}
              />
            </View>
          </>
        )}
      </ScrollView>

      {/* MOD-29 Create/Edit Sprint */}
      <SprintFormSheet
        visible={sprintFormOpen}
        onClose={() => {
          setSprintFormOpen(false);
          setEditingSprint(null);
          setSprintFormError(null);
        }}
        sprint={editingSprint}
        backlogItems={backlogItems}
        submitting={saveSprintMutation.isPending}
        serverError={sprintFormError}
        onSubmit={(payload) => saveSprintMutation.mutate(payload)}
      />

      {/* MOD-30 Start / Complete Sprint */}
      <SprintLifecycleModal
        visible={lifecycleOpen}
        mode={lifecycleMode}
        sprint={lifecycleSprint}
        activeSprint={activeSprint}
        plannedSprints={plannedSprints}
        submitting={startSprintMutation.isPending || completeSprintMutation.isPending}
        serverError={lifecycleError}
        onClose={() => {
          setLifecycleOpen(false);
          setLifecycleError(null);
        }}
        onConfirmStart={(payload) => startSprintMutation.mutate(payload)}
        onConfirmComplete={(payload) => completeSprintMutation.mutate(payload)}
      />

      {/* Quick Move-to-Sprint picker */}
      <BottomSheetShell
        visible={moveTaskTarget !== null}
        onClose={() => setMoveTaskTarget(null)}
        title={copy.planning.moveToSprint}
        subtitle={moveTaskTarget ? `${moveTaskTarget.taskKey} · ${moveTaskTarget.title}` : undefined}
        testID="move-to-sprint-sheet">
        {availableTargetSprints.length === 0 ? (
          <View style={[styles.emptyCard, { borderColor: colors.borderSubtle }]}>
            <AppText variant="bodySmall" tone="muted">
              {copy.planning.emptySprints}
            </AppText>
          </View>
        ) : (
          availableTargetSprints.map((sprint) => (
            <Pressable
              key={sprint.id}
              accessibilityRole="button"
              onPress={() => {
                if (moveTaskTarget) {
                  assignTaskMutation.mutate({
                    sprintId: sprint.id,
                    taskId: moveTaskTarget.id,
                  });
                }
              }}
              testID={`move-to-sprint-option-${sprint.id}`}
              style={[
                styles.sprintOptionRow,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <View style={styles.flexOne}>
                <AppText variant="cardTitle" tone="primary">
                  {sprint.name}
                </AppText>
                <AppText variant="microCaption" tone="muted">
                  {sprint.status === 'ACTIVE'
                    ? copy.planning.activeSprint
                    : copy.planning.plannedSprints}
                </AppText>
              </View>
              <Icon name="ArrowRight" size={16} color={colors.textMuted} />
            </Pressable>
          ))
        )}
      </BottomSheetShell>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  subNavWrap: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.lg,
  },
  centerState: {
    flex: 1,
    minHeight: 240,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  centerText: {
    textAlign: 'center',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sprintCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  sprintHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  sprintTitle: {
    marginTop: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  progressWrap: {
    gap: 6,
  },
  progressTrack: {
    height: 8,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: 8,
    borderRadius: RADIUS.full,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  taskList: {
    gap: SPACING.xs,
  },
  sprintTaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm,
  },
  taskMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  iconBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  collapseHeader: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
  },
  rotateUp: {
    transform: [{ rotate: '180deg' }],
  },
  sprintOptionRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
    fontFamily: FONT_FAMILIES.sansMedium,
  },
});
