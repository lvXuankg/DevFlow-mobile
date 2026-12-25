import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, type BadgeTone } from '@/components/ui';
import { resolveRetryAfterSeconds } from '@/lib/ai-chat-api';
import { getErrorMessage } from '@/lib/error-messages';
import { isSafeGitHubUrl, openSafeGitHubBrowserUrl } from '@/lib/gitci-url-guard';
import { queryKeys } from '@/lib/query-keys';
import { requestSuggestedFix } from '@/lib/suggested-fix-api';
import { useLocaleStore } from '@/stores/locale-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { SuggestedFix, SuggestedFixConfidence } from '@/types/gitci';

export interface SuggestedFixTarget {
  taskId: string;
  /** Provider run id of a failed run. Omit to analyze the newest failed attempt of the task. */
  pipelineId?: string | null;
  repositoryName?: string | null;
  commitSha?: string | null;
  actionsUrl?: string | null;
}

export interface SuggestedFixSheetProps {
  visible: boolean;
  onClose: () => void;
  target: SuggestedFixTarget | null;
  testID?: string;
}

const CONFIDENCE_TONE: Record<SuggestedFixConfidence, BadgeTone> = {
  LOW: 'warning',
  MEDIUM: 'info',
  HIGH: 'success',
};

/** Retry button that stays disabled while the server's `Retry-After` window is open. */
function RetryButton({
  waitSeconds,
  onRetry,
  testID,
}: {
  waitSeconds: number;
  onRetry: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const [remaining, setRemaining] = useState(waitSeconds);
  const waiting = remaining > 0;

  useEffect(() => {
    if (!waiting) {
      return undefined;
    }
    const timer = setInterval(() => {
      setRemaining((current) => Math.max(0, current - 1));
    }, 1_000);
    return () => clearInterval(timer);
  }, [waiting]);

  return (
    <Button
      variant="primary"
      size="md"
      leftIcon="Refresh"
      fullWidth
      disabled={waiting}
      label={
        waiting
          ? t('gitci.suggestedFix.retryIn', { seconds: remaining })
          : t('common.retry')
      }
      onPress={onRetry}
      testID={testID}
    />
  );
}

function SuggestedFixResult({ fix, testID }: { fix: SuggestedFix; testID: string }) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const diff = fix.diff?.trim() ? fix.diff : null;

  const handleCopyDiff = async () => {
    if (diff) {
      setCopied(await Clipboard.setStringAsync(diff));
    }
  };

  return (
    <>
      <Badge
        tone={CONFIDENCE_TONE[fix.confidence] ?? 'neutral'}
        size="md"
        label={t('gitci.suggestedFix.confidenceLabel', {
          level: t(`gitci.suggestedFix.confidence.${fix.confidence}`),
        })}
        testID={`${testID}-confidence`}
      />
      <AppText variant="bodyMedium" tone="primary" selectable testID={`${testID}-summary`}>
        {fix.summary}
      </AppText>

      <View style={styles.section} testID={`${testID}-steps`}>
        <AppText variant="labelSmall" tone="muted">
          {t('gitci.suggestedFix.stepsHeading')}
        </AppText>
        {fix.steps.map((step, index) => (
          <AppText key={`step-${index}`} variant="bodyMedium" tone="secondary" selectable>
            {`${index + 1}. ${step}`}
          </AppText>
        ))}
      </View>

      {fix.caveats.length > 0 ? (
        <View
          testID={`${testID}-caveats`}
          style={[styles.box, { backgroundColor: colors.warningBg }]}>
          <AppText variant="labelSmall" tone="warning">
            {t('gitci.suggestedFix.caveatsHeading')}
          </AppText>
          {fix.caveats.map((caveat, index) => (
            <AppText key={`caveat-${index}`} variant="bodySmall" tone="secondary">
              {`• ${caveat}`}
            </AppText>
          ))}
        </View>
      ) : null}

      {diff ? (
        <View style={styles.section}>
          <View style={styles.diffHeader}>
            <AppText variant="labelSmall" tone="muted" style={styles.flexOne}>
              {t('gitci.suggestedFix.diffHeading')}
            </AppText>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={copied ? 'Check' : 'Copy'}
              label={
                copied
                  ? t('gitci.suggestedFix.diffCopied')
                  : t('gitci.suggestedFix.copyDiff')
              }
              onPress={() => void handleCopyDiff()}
              testID={`${testID}-copy-diff`}
            />
          </View>
          <View
            style={[
              styles.box,
              styles.diffBox,
              { backgroundColor: colors.bgCanvas, borderColor: colors.borderSubtle },
            ]}>
            <AppText
              variant="monoCode"
              tone="secondary"
              selectable
              testID={`${testID}-diff`}>
              {diff}
            </AppText>
          </View>
        </View>
      ) : null}

      <AppText variant="microCaption" tone="muted">
        {t('gitci.suggestedFix.disclaimer')}
      </AppText>
    </>
  );
}

function SuggestedFixBody({
  target,
  onClose,
  testID,
}: {
  target: SuggestedFixTarget;
  onClose: () => void;
  testID: string;
}) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const [linkBlocked, setLinkBlocked] = useState(false);

  // Cached per attempt so reopening the sheet does not spend another AI request.
  // Closing the sheet unmounts this observer, which aborts a request still in flight.
  const query = useQuery({
    queryKey: queryKeys.ai.suggestedFix(target.taskId, target.pipelineId),
    queryFn: ({ signal }) =>
      requestSuggestedFix(target.taskId, target.pipelineId, signal),
    retry: false,
    staleTime: Infinity,
    networkMode: 'always',
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  const safeActionsUrl = isSafeGitHubUrl(target.actionsUrl) ? target.actionsUrl : null;
  const refLabel = [target.repositoryName, target.commitSha?.slice(0, 7)]
    .filter((part): part is string => Boolean(part))
    .join(' · ');

  const handleOpenActions = async () => {
    if (safeActionsUrl) {
      setLinkBlocked(!(await openSafeGitHubBrowserUrl(safeActionsUrl)));
    }
  };

  return (
    <View style={styles.content}>
      {refLabel ? (
        <AppText variant="monoCode" tone="cyan" selectable>
          {refLabel}
        </AppText>
      ) : null}

      {query.isFetching ? (
        <View style={styles.runningBox} testID={`${testID}-running`}>
          <ActivityIndicator color={colors.brandPrimary} />
          <AppText variant="bodyMedium" tone="secondary" accessibilityLiveRegion="polite">
            {t('gitci.suggestedFix.running')}
          </AppText>
          <Button
            variant="secondary"
            size="md"
            label={t('common.cancel')}
            onPress={onClose}
            testID={`${testID}-cancel`}
          />
        </View>
      ) : query.isError ? (
        <View style={styles.section}>
          <View
            accessibilityRole="alert"
            testID={`${testID}-error`}
            style={[styles.box, styles.errorRow, { backgroundColor: colors.dangerBg }]}>
            <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
            <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
              {getErrorMessage(query.error, locale)}
            </AppText>
          </View>
          <RetryButton
            key={query.errorUpdatedAt}
            waitSeconds={resolveRetryAfterSeconds(query.error) ?? 0}
            onRetry={() => void query.refetch()}
            testID={`${testID}-retry`}
          />
        </View>
      ) : query.data ? (
        <SuggestedFixResult fix={query.data} testID={testID} />
      ) : null}

      {linkBlocked ? (
        <AppText variant="bodySmall" tone="danger" accessibilityRole="alert">
          {t('gitci.unsafeGithubLink')}
        </AppText>
      ) : null}

      {safeActionsUrl ? (
        <Button
          variant="secondary"
          size="md"
          leftIcon="GitHub"
          rightIcon="ExternalLink"
          fullWidth
          label={t('gitci.openOnGithub')}
          onPress={() => void handleOpenActions()}
          testID={`${testID}-open-github`}
        />
      ) : null}
    </View>
  );
}

/** AI-suggested fix for a failed CI attempt linked to a task (`POST /ai/tasks/{id}/suggested-fix`). */
export function SuggestedFixSheet({
  visible,
  onClose,
  target,
  testID = 'suggested-fix-sheet',
}: SuggestedFixSheetProps) {
  const { t } = useTranslation();
  const open = visible && target !== null;

  return (
    <BottomSheetShell
      visible={open}
      onClose={onClose}
      title={t('gitci.suggestedFix.title')}
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      testID={testID}>
      {open ? (
        <SuggestedFixBody
          key={`${target.taskId}:${target.pipelineId ?? 'latest'}`}
          target={target}
          onClose={onClose}
          testID={testID}
        />
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  section: {
    gap: SPACING.sm,
  },
  box: {
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  diffBox: {
    borderWidth: 1,
  },
  diffHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  runningBox: {
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.lg,
  },
  flexOne: {
    flex: 1,
  },
});
