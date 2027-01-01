import { useQuery } from '@tanstack/react-query';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { formatShortTimestamp } from '@/components/automation/automation-helpers';
import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { resolveAgileErrorMessage, useAgileCopy } from '@/i18n/agile-copy';
import { agileQueryKeys } from '@/lib/agile-query-keys';
import { automationApi } from '@/lib/automation-api';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import type {
  AutomationExecutionStatus,
  BoardAutomationExecutionResponse,
} from '@/types/automation';

export interface ExecutionLogSheetProps {
  visible: boolean;
  boardId: string;
  onClose: () => void;
  onOpenTask?: (taskId: string) => void;
  testID?: string;
}

function getStatusBadgeProps(
  status: AutomationExecutionStatus,
  copy: ReturnType<typeof useAgileCopy>,
): { label: string; tone: 'success' | 'warning' | 'danger' } {
  switch (status) {
    case 'SUCCEEDED':
      return { label: copy.automation.execStatusSuccess, tone: 'success' };
    case 'SKIPPED_DEPTH_LIMIT':
      return { label: copy.automation.execStatusLoopGuard, tone: 'warning' };
    case 'FAILED':
      return { label: copy.automation.execStatusFailed, tone: 'danger' };
  }
}

/**
 * `MOD-33` Automation Execution Log Sheet.
 * Calls exact board-level endpoint `GET /api/v1/boards/{boardId}/automation-rules/executions`.
 */
export function ExecutionLogSheet({
  visible,
  boardId,
  onClose,
  onOpenTask,
  testID = 'execution-log-sheet',
}: ExecutionLogSheetProps) {
  const { colors } = useDevFlowTheme();
  const locale = useLocaleStore((s) => s.locale);
  const copy = useAgileCopy();

  const executionsQuery = useQuery<BoardAutomationExecutionResponse[]>({
    queryKey: agileQueryKeys.automation.executions(boardId),
    queryFn: ({ signal }) => automationApi.listAutomationExecutions(boardId, signal),
    enabled: visible && Boolean(boardId),
  });

  const items = executionsQuery.data ?? [];

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.automation.executionLogTitle}
      subtitle={copy.automation.executionLogSubtitle}
      testID={testID}>
      {executionsQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.brandPrimary} />
          <AppText variant="bodySmall" tone="muted">
            {copy.common.loading}
          </AppText>
        </View>
      ) : executionsQuery.error ? (
        <View style={styles.centerBox}>
          <Icon name="AlertTriangle" size={24} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger">
            {resolveAgileErrorMessage(executionsQuery.error, locale)}
          </AppText>
          <Button
            variant="secondary"
            size="sm"
            label={copy.common.retry}
            onPress={() => void executionsQuery.refetch()}
          />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.centerBox} testID={`${testID}-empty`}>
          <AppText variant="bodySmall" tone="muted">
            {copy.automation.emptyExecutions}
          </AppText>
        </View>
      ) : (
        <View style={styles.list}>
          {items.map((exec) => {
            const badge = getStatusBadgeProps(exec.status, copy);
            return (
              <View
                key={exec.id}
                testID={`${testID}-item-${exec.id}`}
                style={[
                  styles.itemCard,
                  {
                    backgroundColor: colors.bgSurface,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <View style={styles.itemHeader}>
                  <Badge
                    label={badge.label}
                    tone={badge.tone}
                    size="sm"
                    testID={`${testID}-status-${exec.id}`}
                  />
                  <AppText variant="microCaption" tone="muted">
                    {formatShortTimestamp(exec.executedAt)}
                  </AppText>
                </View>

                <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                  {exec.ruleName ?? '—'}
                </AppText>

                <View style={styles.metaRow}>
                  <AppText variant="microCaption" tone="muted">
                    {copy.automation.execDepthLabel(exec.depth)}
                  </AppText>
                  {exec.triggerTaskId && onOpenTask ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        onClose();
                        onOpenTask(exec.triggerTaskId!);
                      }}>
                      <AppText variant="monoKey" color={colors.infoFg}>
                        {copy.automation.execTaskPrefix}: {exec.triggerTaskId.slice(0, 8)}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>

                {exec.reason ? (
                  <AppText
                    variant="microCaption"
                    tone={exec.status === 'FAILED' ? 'danger' : 'secondary'}
                    testID={`${testID}-reason-${exec.id}`}>
                    {exec.reason}
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    minHeight: 140,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    paddingVertical: SPACING.lg,
  },
  list: {
    gap: SPACING.sm,
  },
  itemCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
});
