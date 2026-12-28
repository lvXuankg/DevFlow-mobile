import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AiProposalStatus } from '@/components/ai-chat/ai-proposal-status';
import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button } from '@/components/ui';
import { useAiToolsCopy } from '@/i18n/ai-tools-copy';
import { requestTaskSummary, useAiProposal } from '@/lib/ai-tools-api';
import { resolveCiStatusMeta } from '@/lib/ci-status-meta';
import { SPACING } from '@/theme';
import type { AiSummaryGitContext, AiTaskSummary } from '@/types/ai-tools';

interface AiTaskSummarySheetProps {
  taskId: string;
  onClose: () => void;
  testID?: string;
}

/** Mounted only while open: opening the sheet is what asks for the summary. */
export function AiTaskSummarySheet({
  taskId,
  onClose,
  testID = 'ai-task-summary',
}: AiTaskSummarySheetProps) {
  const copy = useAiToolsCopy();
  const query = useAiProposal('summary', taskId, requestTaskSummary);
  const summary = query.isFetching || query.isError ? undefined : query.data;

  return (
    <BottomSheetShell
      visible
      onClose={onClose}
      title={copy.summary.title}
      subtitle={copy.summary.subtitle}
      closeAccessibilityLabel={copy.close}
      testID={testID}>
      <AiProposalStatus
        loading={query.isFetching}
        loadingLabel={copy.summary.loading}
        error={query.error}
        onRetry={() => void query.refetch()}
        testID={testID}
      />
      {summary ? (
        <>
          <SummaryBody summary={summary} testID={testID} />
          <Button
            label={copy.regenerate}
            variant="secondary"
            size="sm"
            leftIcon="Refresh"
            onPress={() => void query.refetch()}
            testID={`${testID}-regenerate`}
          />
        </>
      ) : null}
    </BottomSheetShell>
  );
}

function SummaryBody({ summary, testID }: { summary: AiTaskSummary; testID: string }) {
  const { summary: copy } = useAiToolsCopy();
  const { t } = useTranslation();
  const notes = [
    copy.comments(summary.includedCommentCount, summary.totalCommentCount),
    summary.selectionStrategy === 'NEWEST_FIRST' ? copy.newestOnly : null,
    summary.truncated ? copy.truncated : null,
  ].filter((note) => note !== null);

  return (
    <View style={styles.stack} testID={`${testID}-result`}>
      <Section title={copy.overview} lines={[summary.overview]} />
      <Section title={copy.decisions} lines={summary.decisions} bulleted />
      <Section title={copy.openQuestions} lines={summary.openQuestions} bulleted />
      <Section title={copy.nextActions} lines={summary.nextActions} bulleted />
      {summary.gitContext ? (
        <Section title={copy.git} lines={gitLines(summary.gitContext, copy, t)} />
      ) : null}
      <AppText variant="microCaption" tone="muted" testID={`${testID}-coverage`}>
        {notes.join(' ')}
      </AppText>
    </View>
  );
}

function gitLines(
  git: AiSummaryGitContext,
  copy: ReturnType<typeof useAiToolsCopy>['summary'],
  t: TFunction,
): string[] {
  const lines = [`${copy.commits(git.commitCount)} · ${copy.pullRequests(git.prCount, git.openPrCount)}`];
  if (git.latestCommitShortSha) {
    lines.push(`${git.latestCommitShortSha} ${git.latestCommitMessagePreview ?? ''}`.trim());
  }
  if (git.primaryPrNumber !== null) {
    lines.push(`PR #${git.primaryPrNumber} ${git.primaryPrTitle ?? ''}`.trim());
  }
  if (git.ciConclusion ?? git.ciStatus) {
    const ci = resolveCiStatusMeta(git.ciStatus, git.ciConclusion, t).label;
    lines.push(`CI: ${ci}${git.ciStaleForLatestCommit ? `. ${copy.staleCi}` : ''}`);
  }
  return lines;
}

function Section({
  title,
  lines,
  bulleted = false,
}: {
  title: string;
  lines: readonly string[];
  bulleted?: boolean;
}) {
  if (lines.length === 0) {
    return null;
  }
  return (
    <View style={styles.section}>
      <AppText variant="labelSmall" tone="muted">
        {title}
      </AppText>
      {lines.map((line, index) => (
        <AppText key={`${index}-${line}`} selectable variant="bodySmall" tone="primary">
          {bulleted ? `•  ${line}` : line}
        </AppText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.lg },
  section: { gap: SPACING.xs },
});
