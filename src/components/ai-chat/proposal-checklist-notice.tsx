import { StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { useDiscoveryAiCopy } from '@/i18n/discovery-ai-copy';
import { SPACING } from '@/theme';
import type { ProposalTaskState } from '@/types/ai-chat';

export interface ProposalChecklistNoticeProps {
  proposal: ProposalTaskState;
  onRetry: () => void;
  testID: string;
}

/** Tells the user which part of a created task was not saved, with a way to save it again. */
export function ProposalChecklistNotice({
  proposal,
  onRetry,
  testID,
}: ProposalChecklistNoticeProps) {
  const copy = useDiscoveryAiCopy();

  if (proposal.status !== 'created' || proposal.failedChecklist.length === 0) {
    return null;
  }

  return (
    <View style={styles.row} testID={testID} accessibilityLiveRegion="polite">
      <AppText variant="bodySmall" tone="warning" style={styles.message}>
        {copy.aiChat.proposal.checklistFailed(proposal.failedChecklist.length)}
      </AppText>
      <Button
        label={copy.aiChat.proposal.checklistRetry}
        variant="secondary"
        size="sm"
        leftIcon="Refresh"
        loading={proposal.checklistRetrying}
        disabled={proposal.checklistRetrying}
        onPress={onRetry}
        testID={`${testID}-retry`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  message: {
    flex: 1,
  },
});
