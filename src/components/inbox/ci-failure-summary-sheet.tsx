import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { openSafeGitHubUrl } from '@/lib/url-allowlist';
import { useLocaleStore } from '@/stores/locale-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

export interface CiFailureSummaryTarget {
  id: string;
  taskId?: string | null;
  taskKey?: string | null;
  repositoryName?: string | null;
  runNumber?: string | null;
  commitSha?: string | null;
  clusterLabel?: string | null;
  attemptCount?: number | null;
  method?: string | null;
  similarity?: number | null;
  /** Plain-text `content` from a `ci.failure_summarized` / `ci.task_failed` notification. */
  summaryText?: string | null;
  /** Plain-text cluster/log details displayed strictly inside JetBrains Mono `<AppText>`. */
  rawDetails?: string | null;
  /** Real attempt lines derived from `CiFailureClusterItem.attempts`. */
  attemptLines?: readonly string[];
  /** External GitHub Actions URL (strictly checked against `https://github.com/`). */
  actionsUrl?: string | null;
  occurredAt?: string | null;
}

export interface CiFailureSummarySheetProps {
  visible: boolean;
  onClose: () => void;
  target: CiFailureSummaryTarget | null;
  onViewPr?: (taskId: string) => void;
  testID?: string;
}

function toPlainLines(raw: string | null | undefined): string[] {
  if (!raw) {
    return [];
  }
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function CiFailureSummarySheet({
  visible,
  onClose,
  target,
  onViewPr,
  testID = 'ci-failure-summary-sheet',
}: CiFailureSummarySheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);

  const targetKey = `${visible ? '1' : '0'}:${target?.id ?? ''}:${target?.actionsUrl ?? ''}`;
  const [urlErrorState, setUrlErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const [openingGithub, setOpeningGithub] = useState(false);

  const urlError = urlErrorState?.key === targetKey ? urlErrorState.message : null;

  const causeLines = (() => {
    const fromSummary = toPlainLines(target?.summaryText);
    if (fromSummary.length > 0) {
      return fromSummary;
    }
    if (target?.attemptLines && target.attemptLines.length > 0) {
      return [...target.attemptLines];
    }
    return [];
  })();

  const rawLogText = (() => {
    if (target?.rawDetails && target.rawDetails.trim().length > 0) {
      return target.rawDetails.trim();
    }
    if (target?.attemptLines && target.attemptLines.length > 0) {
      return target.attemptLines.join('\n');
    }
    if (target?.clusterLabel && target.clusterLabel.trim().length > 0) {
      return target.clusterLabel.trim();
    }
    if (target?.summaryText && target.summaryText.trim().length > 0) {
      return target.summaryText.trim();
    }
    return t('inbox.ciModal.noSummaryFallback');
  })();

  const handleOpenGitHubActions = async () => {
    if (!target?.actionsUrl) {
      return;
    }
    setUrlErrorState(null);
    setOpeningGithub(true);
    try {
      const opened = await openSafeGitHubUrl(target.actionsUrl);
      if (!opened) {
        setUrlErrorState({
          key: targetKey,
          message: t('inbox.center.urlBlockedError'),
        });
      }
    } finally {
      setOpeningGithub(false);
    }
  };

  const viewPrLabel = locale === 'en' ? 'View PR' : 'Xem PR';
  const openActionsLabel =
    locale === 'en' ? 'Open GitHub Actions' : 'Mở GitHub Actions';

  const secondaryBadgeText = (() => {
    const shortSha = target?.commitSha ? target.commitSha.slice(0, 7) : null;
    if (target?.taskKey && shortSha) {
      return `${target.taskKey} · ${shortSha}`;
    }
    if (target?.taskKey) {
      return target.taskKey;
    }
    if (target?.repositoryName) {
      return target.repositoryName;
    }
    return target?.method ?? 'CI';
  })();

  const similarityPercent =
    typeof target?.similarity === 'number' && Number.isFinite(target.similarity)
      ? Math.round(target.similarity * 100)
      : null;

  return (
    <BottomSheetShell
      visible={visible && target !== null}
      onClose={onClose}
      title={t('inbox.ciModal.title')}
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      testID={testID}>
      {target ? (
        <>
          <View style={styles.badgeRow}>
            <Badge
              tone="danger"
              size="md"
              dot
              icon="AlertTriangle"
              label={
                target.runNumber
                  ? t('inbox.ciModal.runBadge', { run: target.runNumber })
                  : target.repositoryName ?? t('inbox.ciModal.title')
              }
              testID={`${testID}-run-badge`}
            />
            <Badge
              tone="brand"
              size="md"
              label={secondaryBadgeText}
              testID={`${testID}-ref-badge`}
            />
          </View>

          <View
            testID={`${testID}-causes`}
            style={[
              styles.causesBox,
              { backgroundColor: colors.bgSurfaceElevated },
            ]}>
            <View style={styles.causesHeader}>
              <Icon name="Sparkles" size={16} color={colors.brandPrimary} />
              <AppText variant="labelSmall" tone="brand">
                {t('inbox.ciModal.causesHeading')}
              </AppText>
            </View>

            {causeLines.length > 0 ? (
              <View style={styles.causesList}>
                {causeLines.map((line, index) => (
                  <AppText
                    key={`${target.id}-cause-${index}`}
                    variant="bodyMedium"
                    tone="secondary">
                    {causeLines.length > 1 ? `${index + 1}. ${line}` : line}
                  </AppText>
                ))}
              </View>
            ) : (
              <AppText variant="bodySmall" tone="muted">
                {t('inbox.ciModal.noSummaryFallback')}
              </AppText>
            )}

            {target.attemptCount || target.method || similarityPercent !== null ? (
              <View style={styles.metaFooter}>
                {target.attemptCount && target.method ? (
                  <AppText variant="microCaption" tone="muted">
                    {t('inbox.ciModal.clusterMeta', {
                      count: target.attemptCount,
                      method: target.method,
                    })}
                  </AppText>
                ) : null}
                {similarityPercent !== null ? (
                  <AppText variant="microCaption" tone="muted">
                    {t('inbox.ciModal.similarityMeta', { percent: similarityPercent })}
                  </AppText>
                ) : null}
              </View>
            ) : null}
          </View>

          <View style={styles.logSection}>
            <AppText variant="labelSmall" tone="muted">
              {t('inbox.ciModal.rawDetailsHeading')}
            </AppText>
            <View
              testID={`${testID}-log-box`}
              style={[
                styles.logBox,
                {
                  backgroundColor: colors.bgCanvas,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <AppText variant="monoCode" tone="secondary" selectable>
                {rawLogText}
              </AppText>
            </View>
          </View>

          {urlError ? (
            <View
              accessibilityRole="alert"
              testID={`${testID}-url-error`}
              style={[styles.errorBanner, { backgroundColor: colors.dangerBg }]}>
              <Icon name="AlertTriangle" size={16} color={colors.dangerFg} />
              <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
                {urlError}
              </AppText>
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            <View style={styles.actionCell}>
              <Button
                label={openActionsLabel}
                variant="secondary"
                size="md"
                leftIcon="ExternalLink"
                fullWidth
                loading={openingGithub}
                disabled={!target.actionsUrl}
                onPress={() => void handleOpenGitHubActions()}
                testID={`${testID}-open-github`}
              />
            </View>
            <View style={styles.actionCell}>
              <Button
                label={viewPrLabel}
                variant="primary"
                size="md"
                fullWidth
                disabled={!target.taskId || !onViewPr}
                onPress={() => {
                  if (target.taskId && onViewPr) {
                    onClose();
                    onViewPr(target.taskId);
                  }
                }}
                testID={`${testID}-view-pr`}
              />
            </View>
          </View>
        </>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
    alignItems: 'center',
  },
  causesBox: {
    borderRadius: 13,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  causesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  causesList: {
    gap: SPACING.xs,
  },
  metaFooter: {
    gap: 2,
    paddingTop: SPACING.xs,
  },
  logSection: {
    gap: SPACING.xs,
  },
  logBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  errorBanner: {
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  actionCell: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
});
