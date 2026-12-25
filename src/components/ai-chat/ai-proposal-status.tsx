import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText, Button } from '@/components/ui';
import { useAiToolsCopy } from '@/i18n/ai-tools-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { useLocaleStore } from '@/stores/locale-store';
import { SPACING, useDevFlowTheme } from '@/theme';

interface AiProposalStatusProps {
  loading: boolean;
  loadingLabel: string;
  error: unknown;
  onRetry: () => void;
  testID: string;
}

/** Waiting and error states shared by the AI proposal sheets. */
export function AiProposalStatus({
  loading,
  loadingLabel,
  error,
  onRetry,
  testID,
}: AiProposalStatusProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAiToolsCopy();
  const locale = useLocaleStore((state) => state.locale);

  if (loading) {
    return (
      <View accessibilityLiveRegion="polite" style={styles.row} testID={`${testID}-loading`}>
        <ActivityIndicator color={colors.brandPrimary} />
        <AppText variant="bodySmall" tone="muted" style={styles.flex}>
          {loadingLabel}
        </AppText>
      </View>
    );
  }
  if (!error) {
    return null;
  }
  return (
    <View accessibilityRole="alert" style={styles.stack} testID={`${testID}-error`}>
      <AppText selectable variant="bodySmall" tone="danger">
        {getErrorMessage(error, locale) ?? copy.genericError}
      </AppText>
      <Button
        label={copy.retry}
        variant="secondary"
        size="sm"
        onPress={onRetry}
        testID={`${testID}-retry`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  stack: { gap: SPACING.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
