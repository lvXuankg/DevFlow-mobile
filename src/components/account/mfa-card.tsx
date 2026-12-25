import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText, Badge, Button, Icon } from '@/components/ui';
import { useMfaCopy } from '@/i18n/mfa-copy';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { accountApi, accountQueryKeys } from '@/lib/account-api';
import { getErrorMessage } from '@/lib/error-messages';
import { useMfaFlowStore } from '@/stores/mfa-flow-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

const LOW_RECOVERY_CODES = 3;

export function MfaCard() {
  const { colors, shadows } = useDevFlowTheme();
  const copy = useMfaCopy();
  const { common } = useWorkspaceAccountCopy();
  const startFlow = useMfaFlowStore((state) => state.start);

  const statusQuery = useQuery({
    queryKey: accountQueryKeys.mfa,
    queryFn: ({ signal }) => accountApi.getMfaStatus(signal),
    retry: false,
  });
  const methodsQuery = useQuery({
    queryKey: accountQueryKeys.signInMethods,
    queryFn: ({ signal }) => accountApi.getSignInMethods(signal),
    retry: false,
  });

  const status = statusQuery.data;
  const hasPassword = methodsQuery.data?.hasPassword !== false;

  return (
    <View
      testID="security-mfa-card"
      style={[
        styles.card,
        shadows.card,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
      ]}>
      <View style={styles.row}>
        <Icon name="Key" size={18} color={colors.brandPrimary} />
        <AppText variant="headingSmall" tone="primary" style={styles.flexOne}>
          {copy.cardTitle}
        </AppText>
        {status ? (
          <Badge
            label={status.enabled ? copy.statusOn : copy.statusOff}
            tone={status.enabled ? 'success' : 'neutral'}
            size="sm"
            testID="security-mfa-status"
          />
        ) : null}
      </View>

      {statusQuery.isPending ? (
        <ActivityIndicator color={colors.brandPrimary} />
      ) : statusQuery.isError || !status ? (
        <View style={styles.errorBlock} testID="security-mfa-error">
          <AppText selectable variant="bodySmall" tone="danger">
            {getErrorMessage(statusQuery.error)}
          </AppText>
          <Button
            label={common.retry}
            variant="secondary"
            size="sm"
            onPress={() => {
              void statusQuery.refetch();
            }}
            testID="security-mfa-retry"
          />
        </View>
      ) : status.enabled ? (
        <>
          <AppText variant="bodySmall" tone="secondary">
            {copy.codesLeft(status.unusedRecoveryCodes)}
          </AppText>
          {status.unusedRecoveryCodes < LOW_RECOVERY_CODES ? (
            <AppText variant="bodySmall" color={colors.warningFg} testID="security-mfa-low-codes">
              {copy.codesLow}
            </AppText>
          ) : null}
          <Button
            label={copy.replaceCta}
            variant="secondary"
            size="md"
            fullWidth
            onPress={() => startFlow('replace')}
            testID="security-mfa-replace"
          />
        </>
      ) : hasPassword ? (
        <>
          <AppText variant="bodySmall" tone="secondary">
            {copy.offBody}
          </AppText>
          <Button
            label={copy.enableCta}
            variant="primary"
            size="md"
            fullWidth
            onPress={() => startFlow('enroll')}
            testID="security-mfa-enable"
          />
        </>
      ) : (
        <AppText variant="bodySmall" tone="secondary" testID="security-mfa-github-only">
          {copy.githubOnlyNote}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  errorBlock: {
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
});
