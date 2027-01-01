import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Path, Polyline, Rect } from 'react-native-svg';

import { AppText, Badge } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useAgileCopy, type AgileCopy } from '@/i18n/agile-copy';
import { useDevFlowTheme } from '@/theme';
import { FONT_FAMILIES, RADIUS, SPACING } from '@/theme/tokens';
import type {
  BurndownMetricMode,
  BurndownReportResponse,
  CfdReportResponse,
  DurationReportResponse,
  WorkloadReportResponse,
} from '@/types/agile';

const CHART_WIDTH = 320;
const CHART_HEIGHT = 170;
const PAD_LEFT = 28;
const PAD_RIGHT = 12;
const PAD_TOP = 12;
const PAD_BOTTOM = 24;
const PLOT_W = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_H = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;

function safeRatio(value: number, max: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, value / max));
}

function formatHours(hours: number, labels: AgileCopy['reports']): string {
  if (!Number.isFinite(hours) || hours <= 0) {
    return labels.durationInHours('0');
  }
  if (hours >= 48) {
    return labels.durationInDays((hours / 24).toFixed(1));
  }
  return labels.durationInHours(hours.toFixed(1));
}

function shortDate(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) {
    return isoDate;
  }
  return `${parts[2]}/${parts[1]}`;
}

export interface BurndownChartCardProps {
  report: BurndownReportResponse | null;
  mode: BurndownMetricMode;
  onChangeMode: (next: BurndownMetricMode) => void;
  testID?: string;
}

export function BurndownChartCard({
  report,
  mode,
  onChangeMode,
  testID = 'burndown-chart-card',
}: BurndownChartCardProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();

  const series = useMemo(() => report?.series ?? [], [report?.series]);
  const isZeroPoints =
    mode === 'points' &&
    report !== null &&
    report.totalStoryPoints === 0;

  const { maxVal, idealPoints, actualPoints } = useMemo(() => {
    if (series.length === 0) {
      return { maxVal: 0, idealPoints: '', actualPoints: '' };
    }
    let max = 0;
    for (const pt of series) {
      const ideal = mode === 'points' ? pt.idealRemainingPoints : pt.idealRemainingTasks;
      const actual =
        mode === 'points' ? pt.actualRemainingPoints : pt.actualRemainingTasks;
      if (Number.isFinite(ideal) && ideal > max) max = ideal;
      if (actual !== null && Number.isFinite(actual) && actual > max) max = actual;
    }
    const safeMax = max > 0 ? max : 1;
    const xStep = series.length > 1 ? PLOT_W / (series.length - 1) : 0;

    const idealCoords: string[] = [];
    const actualCoords: string[] = [];

    series.forEach((pt, idx) => {
      const x = series.length === 1 ? PAD_LEFT + PLOT_W / 2 : PAD_LEFT + idx * xStep;
      const idealVal = mode === 'points' ? pt.idealRemainingPoints : pt.idealRemainingTasks;
      const yIdeal = PAD_TOP + PLOT_H * (1 - safeRatio(idealVal, safeMax));
      idealCoords.push(`${x.toFixed(1)},${yIdeal.toFixed(1)}`);

      const actualVal =
        mode === 'points' ? pt.actualRemainingPoints : pt.actualRemainingTasks;
      if (actualVal !== null && Number.isFinite(actualVal)) {
        const yActual = PAD_TOP + PLOT_H * (1 - safeRatio(actualVal, safeMax));
        actualCoords.push(`${x.toFixed(1)},${yActual.toFixed(1)}`);
      }
    });

    return {
      maxVal: max,
      idealPoints: idealCoords.join(' '),
      actualPoints: actualCoords.join(' '),
    };
  }, [mode, series]);

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
      ]}>
      <View style={styles.cardHeader}>
        <View style={styles.flexOne}>
          <AppText variant="cardTitle" tone="primary">
            {copy.reports.burndownTitle}
          </AppText>
          <AppText variant="microCaption" tone="muted">
            {report?.sprintName ?? copy.reports.burndownSubtitle}
          </AppText>
        </View>

        <View
          style={[
            styles.toggleTrack,
            { backgroundColor: colors.bgSurfaceColumn, borderColor: colors.borderSubtle },
          ]}>
          {(['points', 'tasks'] as const).map((item) => {
            const active = mode === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => onChangeMode(item)}
                testID={`${testID}-mode-${item}`}
                style={[
                  styles.togglePill,
                  active ? { backgroundColor: colors.bgSurfaceInteractive } : null,
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textMuted}>
                  {item === 'points'
                    ? copy.reports.metricPoints
                    : copy.reports.metricTasks}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {series.length === 0 ? (
        <View style={styles.emptyBox} testID={`${testID}-empty`}>
          <AppText variant="bodySmall" tone="muted">
            {copy.reports.burndownEmpty}
          </AppText>
        </View>
      ) : (
        <>
          {isZeroPoints ? (
            <View
              style={[styles.zeroPointsNote, { backgroundColor: colors.warningBg }]}
              testID={`${testID}-zero-points`}>
              <AppText variant="microCaption" tone="warning">
                {copy.reports.burndownZeroPointsHint}
              </AppText>
            </View>
          ) : null}

          <View style={styles.svgWrap} testID={`${testID}-svg-wrap`}>
            <Svg
              width="100%"
              height={CHART_HEIGHT}
              viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
              {[0, 0.5, 1].map((frac) => {
                const y = PAD_TOP + PLOT_H * frac;
                return (
                  <Line
                    key={frac}
                    x1={PAD_LEFT}
                    y1={y}
                    x2={CHART_WIDTH - PAD_RIGHT}
                    y2={y}
                    stroke={colors.borderSubtle}
                    strokeWidth={1}
                    strokeDasharray={frac === 1 ? undefined : '4,4'}
                  />
                );
              })}
              {idealPoints.length > 0 ? (
                <Polyline
                  points={idealPoints}
                  fill="none"
                  stroke={colors.textMuted}
                  strokeWidth={2}
                  strokeDasharray="6,4"
                />
              ) : null}
              {actualPoints.length > 0 ? (
                <Polyline
                  points={actualPoints}
                  fill="none"
                  stroke={colors.brandPrimary}
                  strokeWidth={2.5}
                />
              ) : null}
            </Svg>
          </View>

          <View style={styles.axisRow}>
            <AppText variant="microCaption" tone="muted" style={styles.tabular}>
              {shortDate(series[0].date)}
            </AppText>
            <AppText variant="microCaption" tone="muted" style={styles.tabular}>
              {copy.reports.axisMax(Math.round(maxVal))}
            </AppText>
            <AppText variant="microCaption" tone="muted" style={styles.tabular}>
              {shortDate(series[series.length - 1].date)}
            </AppText>
          </View>

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendSwatch, { backgroundColor: colors.textMuted }]} />
              <AppText variant="microCaption" tone="secondary">
                {copy.reports.legendIdeal}
              </AppText>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendSwatch, { backgroundColor: colors.brandPrimary }]} />
              <AppText variant="microCaption" tone="secondary">
                {copy.reports.legendActual}
              </AppText>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

export interface CfdChartCardProps {
  report: CfdReportResponse | null;
  windowDays: number;
  testID?: string;
}

function buildStackedAreaPath(
  points: readonly { x: number; yTop: number; yBottom: number }[],
): string {
  if (points.length === 0) {
    return '';
  }
  const forward = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yTop.toFixed(1)}`)
    .join(' ');
  const backward = [...points]
    .reverse()
    .map((p) => `L ${p.x.toFixed(1)} ${p.yBottom.toFixed(1)}`)
    .join(' ');
  return `${forward} ${backward} Z`;
}

export function CfdChartCard({
  report,
  windowDays,
  testID = 'cfd-chart-card',
}: CfdChartCardProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();
  const series = useMemo(() => report?.series ?? [], [report?.series]);

  const bands = useMemo(() => {
    if (series.length === 0) {
      return null;
    }
    let maxTotal = 0;
    for (const pt of series) {
      const total = pt.todoCount + pt.inProgressCount + pt.inReviewCount + pt.doneCount;
      if (total > maxTotal) maxTotal = total;
    }
    const safeMax = maxTotal > 0 ? maxTotal : 1;
    const xStep = series.length > 1 ? PLOT_W / (series.length - 1) : 0;

    const toY = (val: number) => PAD_TOP + PLOT_H * (1 - safeRatio(val, safeMax));

    const donePts = series.map((pt, i) => ({
      x: series.length === 1 ? PAD_LEFT + PLOT_W / 2 : PAD_LEFT + i * xStep,
      yBottom: toY(0),
      yTop: toY(pt.doneCount),
    }));
    const reviewPts = series.map((pt, i) => {
      const base = pt.doneCount;
      return {
        x: series.length === 1 ? PAD_LEFT + PLOT_W / 2 : PAD_LEFT + i * xStep,
        yBottom: toY(base),
        yTop: toY(base + pt.inReviewCount),
      };
    });
    const inProgPts = series.map((pt, i) => {
      const base = pt.doneCount + pt.inReviewCount;
      return {
        x: series.length === 1 ? PAD_LEFT + PLOT_W / 2 : PAD_LEFT + i * xStep,
        yBottom: toY(base),
        yTop: toY(base + pt.inProgressCount),
      };
    });
    const todoPts = series.map((pt, i) => {
      const base = pt.doneCount + pt.inReviewCount + pt.inProgressCount;
      return {
        x: series.length === 1 ? PAD_LEFT + PLOT_W / 2 : PAD_LEFT + i * xStep,
        yBottom: toY(base),
        yTop: toY(base + pt.todoCount),
      };
    });

    return {
      maxTotal,
      donePath: buildStackedAreaPath(donePts),
      reviewPath: buildStackedAreaPath(reviewPts),
      inProgPath: buildStackedAreaPath(inProgPts),
      todoPath: buildStackedAreaPath(todoPts),
    };
  }, [series]);

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
      ]}>
      <View style={styles.cardHeader}>
        <View style={styles.flexOne}>
          <AppText variant="cardTitle" tone="primary">
            {copy.reports.cfdTitle}
          </AppText>
          <AppText variant="microCaption" tone="muted">
            {copy.reports.cfdSubtitle(windowDays)}
          </AppText>
        </View>
      </View>

      {!bands || bands.maxTotal === 0 ? (
        <View style={styles.emptyBox} testID={`${testID}-empty`}>
          <AppText variant="bodySmall" tone="muted">
            {copy.reports.cfdEmpty}
          </AppText>
        </View>
      ) : (
        <>
          <Svg
            width="100%"
            height={CHART_HEIGHT}
            viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}>
            <Path d={bands.todoPath} fill={colors.statusTodo} opacity={0.42} />
            <Path d={bands.inProgPath} fill={colors.statusInProgress} opacity={0.55} />
            <Path d={bands.reviewPath} fill={colors.warningFg} opacity={0.62} />
            <Path d={bands.donePath} fill={colors.statusDone} opacity={0.78} />
          </Svg>

          <View style={styles.axisRow}>
            <AppText variant="microCaption" tone="muted" style={styles.tabular}>
              {shortDate(series[0].date)}
            </AppText>
            <AppText variant="microCaption" tone="muted" style={styles.tabular}>
              {copy.reports.axisMax(bands.maxTotal)}
            </AppText>
            <AppText variant="microCaption" tone="muted" style={styles.tabular}>
              {shortDate(series[series.length - 1].date)}
            </AppText>
          </View>

          <View style={styles.legendRow}>
            {[
              { label: copy.reports.statusTodo, color: colors.statusTodo },
              { label: copy.reports.statusInProgress, color: colors.statusInProgress },
              { label: copy.reports.statusInReview, color: colors.warningFg },
              { label: copy.reports.statusDone, color: colors.statusDone },
            ].map((item) => (
              <View key={item.label} style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: item.color }]} />
                <AppText variant="microCaption" tone="secondary">
                  {item.label}
                </AppText>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

export interface DurationReportCardProps {
  cycleTime: DurationReportResponse | null;
  leadTime: DurationReportResponse | null;
  windowDays: number;
  activeTab: 'cycle' | 'lead';
  onChangeTab: (tab: 'cycle' | 'lead') => void;
  testID?: string;
}

export function DurationReportCard({
  cycleTime,
  leadTime,
  windowDays,
  activeTab,
  onChangeTab,
  testID = 'duration-report-card',
}: DurationReportCardProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();

  const activeReport = activeTab === 'cycle' ? cycleTime : leadTime;
  const buckets = useMemo(() => {
    const raw = activeReport?.histogram ?? [];
    if (raw.length > 0) {
      return raw;
    }
    return [
      { label: '<8h', minHours: 0, maxHours: 8, count: 0 },
      { label: '8-24h', minHours: 8, maxHours: 24, count: 0 },
      { label: '24-48h', minHours: 24, maxHours: 48, count: 0 },
      { label: '>48h', minHours: 48, maxHours: null, count: 0 },
    ];
  }, [activeReport?.histogram]);

  const maxBucket = Math.max(1, ...buckets.map((b) => b.count));
  const hasCompleted =
    (cycleTime?.completedCount ?? 0) > 0 || (leadTime?.completedCount ?? 0) > 0;

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
      ]}>
      <View style={styles.cardHeader}>
        <View style={styles.flexOne}>
          <AppText variant="cardTitle" tone="primary">
            {copy.reports.durationTitle}
          </AppText>
          <AppText variant="microCaption" tone="muted">
            {copy.reports.durationSubtitle(windowDays)}
          </AppText>
        </View>
      </View>

      <View style={styles.kpiGrid}>
        {[
          { label: copy.reports.avgCycle, value: formatHours(cycleTime?.averageHours ?? 0, copy.reports) },
          { label: copy.reports.medianCycle, value: formatHours(cycleTime?.medianHours ?? 0, copy.reports) },
          { label: copy.reports.p85Cycle, value: formatHours(cycleTime?.p85Hours ?? 0, copy.reports) },
          { label: copy.reports.p85Lead, value: formatHours(leadTime?.p85Hours ?? 0, copy.reports) },
        ].map((kpi) => (
          <View
            key={kpi.label}
            style={[
              styles.kpiCell,
              { backgroundColor: colors.bgSurfaceColumn, borderColor: colors.borderSubtle },
            ]}>
            <AppText variant="microCaption" tone="muted" numberOfLines={1}>
              {kpi.label}
            </AppText>
            <AppText variant="headingSmall" tone="primary" style={styles.tabular}>
              {kpi.value}
            </AppText>
          </View>
        ))}
      </View>

      <View
        style={[
          styles.toggleTrack,
          styles.fullToggle,
          { backgroundColor: colors.bgSurfaceColumn, borderColor: colors.borderSubtle },
        ]}>
        {(['cycle', 'lead'] as const).map((tab) => {
          const active = activeTab === tab;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChangeTab(tab)}
              testID={`${testID}-tab-${tab}`}
              style={[
                styles.togglePill,
                styles.flexOne,
                active ? { backgroundColor: colors.bgSurfaceInteractive } : null,
              ]}>
              <AppText
                variant="microCaption"
                color={active ? colors.brandPrimary : colors.textMuted}>
                {tab === 'cycle' ? copy.reports.cycleTab : copy.reports.leadTab}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {!hasCompleted ? (
        <View style={styles.emptyBox} testID={`${testID}-empty`}>
          <AppText variant="bodySmall" tone="muted">
            {copy.reports.durationEmpty}
          </AppText>
        </View>
      ) : (
        <View>
          <Svg width="100%" height={110} viewBox={`0 0 ${CHART_WIDTH} 110`}>
            {buckets.map((bucket, idx) => {
              const slotW = CHART_WIDTH / Math.max(1, buckets.length);
              const barW = Math.min(48, slotW - 18);
              const barH = Math.max(2, safeRatio(bucket.count, maxBucket) * 76);
              const x = idx * slotW + (slotW - barW) / 2;
              const y = 92 - barH;
              return (
                <Rect
                  key={bucket.label}
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx={6}
                  fill={activeTab === 'cycle' ? colors.brandCyan : colors.brandViolet}
                />
              );
            })}
          </Svg>
          <View style={styles.histLabelsRow}>
            {buckets.map((bucket) => (
              <View key={bucket.label} style={styles.histLabelCell}>
                <AppText variant="microCaption" tone="primary" style={styles.tabular}>
                  {bucket.count}
                </AppText>
                <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                  {bucket.label}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

export interface WorkloadCardProps {
  report: WorkloadReportResponse | null;
  maxTasksThreshold: number;
  maxPointsThreshold: number;
  testID?: string;
}

export function WorkloadCard({
  report,
  maxTasksThreshold,
  maxPointsThreshold,
  testID = 'workload-card',
}: WorkloadCardProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();

  const members = report?.members ?? [];
  const effectiveMaxTasks = report?.maxTasksThreshold ?? maxTasksThreshold;
  const effectiveMaxPoints = report?.maxPointsThreshold ?? maxPointsThreshold;

  const scaleMax = Math.max(
    effectiveMaxTasks,
    ...members.map((m) => m.taskCount),
    report?.unassignedTaskCount ?? 0,
    1,
  );

  return (
    <View
      testID={testID}
      style={[
        styles.card,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
      ]}>
      <View style={styles.cardHeader}>
        <View style={styles.flexOne}>
          <AppText variant="cardTitle" tone="primary">
            {copy.reports.workloadTitle}
          </AppText>
          <AppText variant="microCaption" tone="muted">
            {copy.reports.workloadSubtitle(effectiveMaxTasks, effectiveMaxPoints)}
          </AppText>
        </View>
      </View>

      {members.length === 0 && (report?.unassignedTaskCount ?? 0) === 0 ? (
        <View style={styles.emptyBox} testID={`${testID}-empty`}>
          <AppText variant="bodySmall" tone="muted">
            {copy.reports.workloadEmpty}
          </AppText>
        </View>
      ) : (
        <View style={styles.workloadList}>
          {members.map((member) => {
            const isOverloaded =
              member.overloaded ||
              member.taskCount > effectiveMaxTasks ||
              member.storyPoints > effectiveMaxPoints;
            const widthPct = `${Math.round(safeRatio(member.taskCount, scaleMax) * 100)}%` as const;
            return (
              <View
                key={member.assigneeId}
                testID={`${testID}-member-${member.assigneeId}`}
                style={styles.workloadRow}>
                <View style={styles.workloadMeta}>
                  <View style={styles.workloadNameRow}>
                    <AppText variant="bodySmall" tone="primary" numberOfLines={1} style={styles.shrink}>
                      {member.assigneeName}
                    </AppText>
                    {isOverloaded ? (
                      <Badge
                        label={copy.reports.overloadBadge}
                        tone="danger"
                        size="sm"
                        icon="AlertTriangle"
                        testID={`${testID}-overload-${member.assigneeId}`}
                      />
                    ) : null}
                  </View>
                  <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                    {member.taskCount} {copy.common.tasksShort} · {member.storyPoints}{' '}
                    {copy.common.pointsShort}
                    {member.overdueCount > 0
                      ? ` · ${copy.reports.overdueCount(member.overdueCount)}`
                      : ''}
                  </AppText>
                </View>

                <View
                  style={[
                    styles.barTrack,
                    { backgroundColor: colors.bgSurfaceColumn },
                  ]}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: widthPct,
                        backgroundColor: isOverloaded
                          ? colors.dangerFg
                          : colors.brandPrimary,
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}

          {(report?.unassignedTaskCount ?? 0) > 0 ? (
            <View style={styles.workloadRow} testID={`${testID}-unassigned`}>
              <View style={styles.workloadMeta}>
                <AppText variant="bodySmall" tone="muted">
                  {copy.common.unassigned}
                </AppText>
                <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                  {report?.unassignedTaskCount ?? 0} {copy.common.tasksShort} ·{' '}
                  {report?.unassignedStoryPoints ?? 0} {copy.common.pointsShort}
                </AppText>
              </View>
              <View
                style={[styles.barTrack, { backgroundColor: colors.bgSurfaceColumn }]}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.round(
                        safeRatio(report?.unassignedTaskCount ?? 0, scaleMax) * 100,
                      )}%`,
                      backgroundColor: colors.statusTodo,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  shrink: {
    flexShrink: 1,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  toggleTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 2,
    gap: 2,
  },
  fullToggle: {
    width: '100%',
  },
  togglePill: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  svgWrap: {
    width: '100%',
  },
  zeroPointsNote: {
    alignSelf: 'stretch',
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.sm,
  },
  emptyBox: {
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  kpiCell: {
    flexGrow: 1,
    minWidth: '45%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm,
    gap: 2,
  },
  histLabelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  histLabelCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  workloadList: {
    gap: SPACING.md,
  },
  workloadRow: {
    gap: 6,
  },
  workloadMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  workloadNameRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  barTrack: {
    height: 8,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  barFill: {
    height: 8,
    borderRadius: RADIUS.full,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
    fontFamily: FONT_FAMILIES.sansSemiBold,
  },
});
