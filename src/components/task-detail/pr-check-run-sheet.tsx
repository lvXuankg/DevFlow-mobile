import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, type BadgeTone } from '@/components/ui';
import {
  openScopedGitHubCheckUrl,
  scopedGitHubCheckLink,
} from '@/lib/gitci-url-guard';
import {
  FONT_FAMILIES,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';
import type { SuggestedFixTarget } from '@/components/task-detail/suggested-fix-sheet';
import type { PullRequestCheck, PullRequestSummary } from '@/types/gitci';

export interface PrCheckRunSheetProps {
  visible: boolean;
  onClose: () => void;
  check: PullRequestCheck | null;
  pr: Pick<
    PullRequestSummary,
    'id' | 'prNumber' | 'title' | 'url' | 'repositoryName'
  > | null;
  headSha?: string | null;
  branchName?: string | null;
  attemptCount?: number | null;
  taskId: string;
  /** Failed CI run of the PR head commit, when known. Check ids are not workflow run ids. */
  pipelineId?: string | null;
  onOpenSuggestedFix?: (target: SuggestedFixTarget) => void;
  testID?: string;
}

interface ScopedLinkMatch {
  url: string;
  kind: 'check' | 'job';
}

function resolveScopedCheckLink(
  check: PullRequestCheck,
  pr: Pick<PullRequestSummary, 'url' | 'prNumber'>,
): ScopedLinkMatch | null {
  const candidates: readonly {
    raw: string | null | undefined;
    kind: 'check' | 'job';
  }[] = [
    { raw: check.checkUrl, kind: 'check' },
    { raw: check.checkUrl, kind: 'job' },
    { raw: check.logUrl, kind: 'job' },
    { raw: check.logUrl, kind: 'check' },
  ];

  for (const candidate of candidates) {
    const validated = scopedGitHubCheckLink(
      candidate.raw,
      pr,
      check.id,
      candidate.kind,
    );
    if (validated) {
      return { url: validated, kind: candidate.kind };
    }
  }

  return null;
}

function resolveCheckBadge(
  status: string,
  conclusion: string | null,
  t: TFunction,
): { tone: BadgeTone; label: string; isFailure: boolean } {
  const normalized = (conclusion ?? status).toUpperCase();

  switch (normalized) {
    case 'SUCCESS':
      return {
        tone: 'success',
        label: t('gitci.checkPassed'),
        isFailure: false,
      };
    case 'FAILURE':
    case 'FAILED':
    case 'TIMED_OUT':
    case 'ACTION_REQUIRED':
    case 'STARTUP_FAILURE':
      return {
        tone: 'danger',
        label: t('gitci.checkFailed'),
        isFailure: true,
      };
    case 'RUNNING':
    case 'IN_PROGRESS':
    case 'QUEUED':
    case 'PENDING':
    case 'WAITING':
      return {
        tone: 'info',
        label: t('gitci.checkRunning'),
        isFailure: false,
      };
    case 'CANCELLED':
    case 'SKIPPED':
    case 'NEUTRAL':
    case 'STALE':
      return {
        tone: 'neutral',
        label: normalized,
        isFailure: false,
      };
    default:
      return {
        tone: 'neutral',
        label: conclusion ?? status,
        isFailure: false,
      };
  }
}

/**
 * `MOD-27` PR Check Run detail sheet with strict SEC-10 scoped GitHub URL validation.
 * Invalid or cross-repo URLs disable the external link button and display a security note.
 */
export function PrCheckRunSheet({
  visible,
  onClose,
  check,
  pr,
  headSha,
  branchName,
  attemptCount,
  taskId,
  pipelineId,
  onOpenSuggestedFix,
  testID = 'pr-check-run-sheet',
}: PrCheckRunSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  const [openingGithub, setOpeningGithub] = useState(false);
  const [openError, setOpenError] = useState(false);

  const safeLink = useMemo(() => {
    if (!check || !pr) {
      return null;
    }
    return resolveScopedCheckLink(check, pr);
  }, [check, pr]);

  const badgeInfo = check
    ? resolveCheckBadge(check.status, check.conclusion, t)
    : null;

  const canSuggestFix = Boolean(badgeInfo?.isFailure && onOpenSuggestedFix);

  const resolvedAttempt =
    typeof attemptCount === 'number' && Number.isFinite(attemptCount) && attemptCount > 0
      ? Math.trunc(attemptCount)
      : null;

  const durationSeconds =
    typeof check?.durationMillis === 'number' && Number.isFinite(check.durationMillis)
      ? Math.max(0, Math.round(check.durationMillis / 1_000))
      : null;

  const attemptDurationText = [
    resolvedAttempt !== null ? t('gitci.attempt', { attempt: resolvedAttempt }) : null,
    durationSeconds !== null ? t('gitci.duration', { seconds: durationSeconds }) : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  const shortSha = headSha ? headSha.slice(0, 7) : null;
  const refParts = [shortSha, branchName].filter(
    (part): part is string => typeof part === 'string' && part.trim().length > 0,
  );
  const refLabel = refParts.join(' · ');

  const handleOpenGitHub = async () => {
    if (!check || !pr || !safeLink) {
      return;
    }
    setOpenError(false);
    setOpeningGithub(true);
    try {
      const opened = await openScopedGitHubCheckUrl(
        safeLink.url,
        pr,
        check.id,
        safeLink.kind,
      );
      if (!opened) {
        setOpenError(true);
      }
    } finally {
      setOpeningGithub(false);
    }
  };

  const handleSuggestFix = () => {
    if (!check || !pr || !onOpenSuggestedFix) {
      return;
    }
    onClose();
    onOpenSuggestedFix({
      taskId,
      pipelineId: pipelineId ?? null,
      repositoryName: pr.repositoryName,
      commitSha: headSha ?? null,
    });
  };

  return (
    <BottomSheetShell
      visible={visible && check !== null && pr !== null}
      onClose={onClose}
      title={check?.name ?? ''}
      subtitle={pr ? `PR #${pr.prNumber} · ${pr.repositoryName}` : undefined}
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      testID={testID}>
      {check && pr && badgeInfo ? (
        <View style={styles.content}>
          <View style={styles.metaRow}>
            <Badge
              tone={badgeInfo.tone}
              size="md"
              dot
              label={badgeInfo.label}
              testID={`${testID}-status-badge`}
            />
            {attemptDurationText ? (
              <AppText
                variant="bodySmall"
                tone="muted"
                style={styles.tabularText}
                testID={`${testID}-attempt-duration`}>
                {attemptDurationText}
              </AppText>
            ) : null}
          </View>

          {refLabel.length > 0 ? (
            <View
              testID={`${testID}-ref-box`}
              style={[
                styles.refBox,
                {
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <Icon name="GitBranch" size={16} color={colors.brandCyan} />
              <AppText
                variant="monoCode"
                tone="cyan"
                selectable
                style={styles.monoRef}>
                {refLabel}
              </AppText>
            </View>
          ) : null}

          {safeLink === null ? (
            <View
              accessibilityRole="alert"
              testID={`${testID}-security-note`}
              style={[
                styles.securityBanner,
                {
                  backgroundColor: colors.warningBg,
                  borderColor: colors.warningFg,
                },
              ]}>
              <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
              <AppText variant="bodySmall" tone="warning" style={styles.flexOne}>
                {t('gitci.unsafeGithubLink')}
              </AppText>
            </View>
          ) : null}

          {openError ? (
            <View
              accessibilityRole="alert"
              testID={`${testID}-open-error`}
              style={[
                styles.securityBanner,
                {
                  backgroundColor: colors.dangerBg,
                  borderColor: colors.dangerFg,
                },
              ]}>
              <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
              <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
                {t('gitci.unsafeGithubLink')}
              </AppText>
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            {canSuggestFix ? (
              <Button
                variant="primary"
                size="lg"
                leftIcon="Sparkles"
                label={t('gitci.suggestFix')}
                onPress={handleSuggestFix}
                style={styles.actionButton}
                testID={`${testID}-suggest-fix`}
              />
            ) : null}

            <Button
              variant={canSuggestFix ? 'secondary' : 'primary'}
              size="lg"
              leftIcon="GitHub"
              rightIcon="ExternalLink"
              label={t('gitci.openOnGithub')}
              loading={openingGithub}
              disabled={safeLink === null}
              onPress={() => {
                void handleOpenGitHub();
              }}
              style={styles.actionButton}
              testID={`${testID}-open-github`}
            />
          </View>
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
  refBox: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  monoRef: {
    flex: 1,
    fontFamily: FONT_FAMILIES.monoRegular,
  },
  securityBanner: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
  },
  actionButton: {
    flex: 1,
  },
});
