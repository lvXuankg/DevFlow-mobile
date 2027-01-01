import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  BurndownChartCard,
  CfdChartCard,
  DurationReportCard,
  WorkloadCard,
} from '@/components/agile/agile-charts';
import { ReportsFilterSheet } from '@/components/agile/reports-filter-sheet';
import { useAgileBoardContext } from '@/components/agile/use-agile-board-context';
import { BoardSubNav, TopAppBar } from '@/components/molecules';
import { AppText, Button, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { resolveAgileErrorMessage, useAgileCopy } from '@/i18n/agile-copy';
import { agileApi } from '@/lib/agile-api';
import { agileQueryKeys } from '@/lib/agile-query-keys';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import {
  AGILE_LIMITS,
  REPORT_WINDOW_OPTIONS,
  type BurndownMetricMode,
  type ReportsFilterState,
  type SprintResponse,
} from '@/types/agile';

export interface ReportsScreenProps {
  boardId?: string;
}

/** `SCR-22` Agile Reports & Analytics screen. */
export function ReportsScreen({ boardId }: ReportsScreenProps) {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const locale = useLocaleStore((s) => s.locale);
  const copy = useAgileCopy();

  const ctx = useAgileBoardContext(boardId, { invalidateReportsOnRealtime: true });
  const effectiveBoardId = ctx.effectiveBoardId;

  const [filters, setFilters] = useState<ReportsFilterState>({
    sprintId: null,
    windowDays: AGILE_LIMITS.DEFAULT_CFD_WINDOW_DAYS,
    maxTasks: AGILE_LIMITS.DEFAULT_MAX_TASKS_THRESHOLD,
    maxPoints: AGILE_LIMITS.DEFAULT_MAX_POINTS_THRESHOLD,
  });
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [burndownMode, setBurndownMode] = useState<BurndownMetricMode>('points');
  const [durationTab, setDurationTab] = useState<'cycle' | 'lead'>('cycle');

  const sprintsQuery = useQuery<SprintResponse[]>({
    queryKey: effectiveBoardId
      ? agileQueryKeys.sprints(effectiveBoardId)
      : ['sprints', 'board', '__none__'],
    queryFn: ({ signal }) => agileApi.listSprints(effectiveBoardId!, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const burndownQuery = useQuery({
    queryKey: effectiveBoardId
      ? agileQueryKeys.reports.burndown(effectiveBoardId, filters.sprintId)
      : ['boards', '__none__', 'reports', 'burndown'],
    queryFn: ({ signal }) =>
      agileApi.getBurndownReport(effectiveBoardId!, filters.sprintId, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const cfdQuery = useQuery({
    queryKey: effectiveBoardId
      ? agileQueryKeys.reports.cfd(effectiveBoardId, filters.windowDays, filters.sprintId)
      : ['boards', '__none__', 'reports', 'cfd'],
    queryFn: ({ signal }) =>
      agileApi.getCfdReport(effectiveBoardId!, filters.windowDays, filters.sprintId, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const cycleTimeQuery = useQuery({
    queryKey: effectiveBoardId
      ? agileQueryKeys.reports.cycleTime(
          effectiveBoardId,
          filters.windowDays,
          filters.sprintId,
        )
      : ['boards', '__none__', 'reports', 'cycle-time'],
    queryFn: ({ signal }) =>
      agileApi.getCycleTimeReport(
        effectiveBoardId!,
        filters.windowDays,
        filters.sprintId,
        signal,
      ),
    enabled: Boolean(effectiveBoardId),
  });

  const leadTimeQuery = useQuery({
    queryKey: effectiveBoardId
      ? agileQueryKeys.reports.leadTime(
          effectiveBoardId,
          filters.windowDays,
          filters.sprintId,
        )
      : ['boards', '__none__', 'reports', 'lead-time'],
    queryFn: ({ signal }) =>
      agileApi.getLeadTimeReport(
        effectiveBoardId!,
        filters.windowDays,
        filters.sprintId,
        signal,
      ),
    enabled: Boolean(effectiveBoardId),
  });

  const workloadQuery = useQuery({
    queryKey: effectiveBoardId
      ? agileQueryKeys.reports.workload(
          effectiveBoardId,
          filters.maxTasks,
          filters.maxPoints,
          filters.sprintId,
        )
      : ['boards', '__none__', 'reports', 'workload'],
    queryFn: ({ signal }) =>
      agileApi.getWorkloadReport(
        effectiveBoardId!,
        {
          sprintId: filters.sprintId,
          maxTasks: filters.maxTasks,
          maxPoints: filters.maxPoints,
        },
        signal,
      ),
    enabled: Boolean(effectiveBoardId),
  });

  const sprints = useMemo(() => sprintsQuery.data ?? [], [sprintsQuery.data]);
  const selectedSprintName = useMemo(() => {
    if (!filters.sprintId) return copy.common.allSprints;
    return sprints.find((s) => s.id === filters.sprintId)?.name ?? copy.common.allSprints;
  }, [copy.common.allSprints, filters.sprintId, sprints]);

  const isLoading =
    ctx.isLoadingBoard ||
    burndownQuery.isLoading ||
    cfdQuery.isLoading ||
    cycleTimeQuery.isLoading ||
    leadTimeQuery.isLoading ||
    workloadQuery.isLoading;

  const isRefreshing =
    burndownQuery.isRefetching ||
    cfdQuery.isRefetching ||
    cycleTimeQuery.isRefetching ||
    leadTimeQuery.isRefetching ||
    workloadQuery.isRefetching;

  const firstError =
    burndownQuery.error ??
    cfdQuery.error ??
    cycleTimeQuery.error ??
    leadTimeQuery.error ??
    workloadQuery.error;

  const refetchAll = () => {
    void sprintsQuery.refetch();
    void burndownQuery.refetch();
    void cfdQuery.refetch();
    void cycleTimeQuery.refetch();
    void leadTimeQuery.refetch();
    void workloadQuery.refetch();
  };

  const pullRefresh = usePullRefresh(isRefreshing, refetchAll);

  if (!effectiveBoardId) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bgCanvas }]}>
        <TopAppBar variant="subpage" title={copy.reports.title} onBack={ctx.onBackToBoard} />
        <View style={styles.centerState}>
          <Icon name="BarChart" size={32} color={colors.textMuted} />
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
    <View style={[styles.root, { backgroundColor: colors.bgCanvas }]} testID="reports-screen">
      <TopAppBar
        variant="subpage"
        title={ctx.board?.name ? `${ctx.board.name} · ${copy.reports.title}` : copy.reports.title}
        onBack={ctx.onBackToBoard}
        rightActions={[
          {
            key: 'filter',
            icon: 'Filter',
            tone: 'brand',
            accessibilityLabel: copy.reports.filterModalTitle,
            onPress: () => setFilterSheetOpen(true),
            testID: 'reports-header-filter',
          },
        ]}
      />

      <View style={styles.subNavWrap}>
        <BoardSubNav
          activeSection="reports"
          onSelect={ctx.onSelectSubNav}
          testID="reports-sub-nav"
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
        {/* Horizontal Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilterSheetOpen(true)}
            testID="reports-chip-sprint"
            style={[
              styles.chip,
              {
                backgroundColor: colors.bgSurface,
                borderColor: filters.sprintId ? colors.brandPrimary : colors.borderSubtle,
              },
            ]}>
            <AppText
              variant="microCaption"
              color={filters.sprintId ? colors.brandPrimary : colors.textSecondary}>
              {selectedSprintName}
            </AppText>
            <Icon name="ChevronDown" size={12} color={colors.textMuted} />
          </Pressable>

          {REPORT_WINDOW_OPTIONS.map((days) => {
            const active = filters.windowDays === days;
            return (
              <Pressable
                key={days}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setFilters((prev) => ({ ...prev, windowDays: days }))}
                testID={`reports-chip-window-${days}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: active
                      ? colors.brandPrimary
                      : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {copy.reports.windowDays(days)}
                </AppText>
              </Pressable>
            );
          })}

          <Pressable
            accessibilityRole="button"
            onPress={() => setFilterSheetOpen(true)}
            testID="reports-chip-thresholds"
            style={[
              styles.chip,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="Settings" size={12} color={colors.textMuted} />
            <AppText variant="microCaption" tone="secondary">
              {copy.reports.filterChipThresholds(filters.maxTasks, filters.maxPoints)}
            </AppText>
          </Pressable>
        </ScrollView>

        {isLoading ? (
          <View style={styles.centerState}>
            <ActivityIndicator color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="muted">
              {copy.common.loading}
            </AppText>
          </View>
        ) : firstError ? (
          <View style={styles.centerState}>
            <Icon name="AlertTriangle" size={28} color={colors.dangerFg} />
            <AppText variant="bodySmall" tone="danger" style={styles.centerText}>
              {resolveAgileErrorMessage(firstError, locale)}
            </AppText>
            <Button variant="secondary" label={copy.common.retry} onPress={refetchAll} />
          </View>
        ) : (
          <>
            <BurndownChartCard
              report={burndownQuery.data ?? null}
              mode={burndownMode}
              onChangeMode={setBurndownMode}
            />

            <CfdChartCard
              report={cfdQuery.data ?? null}
              windowDays={filters.windowDays}
            />

            <DurationReportCard
              cycleTime={cycleTimeQuery.data ?? null}
              leadTime={leadTimeQuery.data ?? null}
              windowDays={filters.windowDays}
              activeTab={durationTab}
              onChangeTab={setDurationTab}
            />

            <WorkloadCard
              report={workloadQuery.data ?? null}
              maxTasksThreshold={filters.maxTasks}
              maxPointsThreshold={filters.maxPoints}
            />
          </>
        )}
      </ScrollView>

      <ReportsFilterSheet
        visible={filterSheetOpen}
        filters={filters}
        sprints={sprints}
        onClose={() => setFilterSheetOpen(false)}
        onApply={setFilters}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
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
  chipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
    borderWidth: 1,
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
});
