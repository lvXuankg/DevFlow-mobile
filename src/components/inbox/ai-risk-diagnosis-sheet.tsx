import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { formatShortDate } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';
import { SPACING, useDevFlowTheme } from '@/theme';
import type { TaskColumnStatus } from '@/types/notifications';

export interface AiRiskDiagnosisTarget {
  /** `null` when the alert references a task that could not be loaded. */
  taskId: string | null;
  taskKey: string | null;
  title: string;
  status: TaskColumnStatus | null;
  dueDate: string | null;
  workspaceId?: string | null;
  workspaceName?: string | null;
  boardName?: string | null;
  notificationId?: string | null;
  /** Plain-text `content` from a `risk.deadline_flagged` notification, when present. */
  diagnosisContent?: string | null;
  flaggedAt?: string | null;
  isOverdue: boolean;
  isDueSoon: boolean;
}

export interface AiRiskDiagnosisSheetProps {
  visible: boolean;
  onClose: () => void;
  target: AiRiskDiagnosisTarget | null;
  onViewTask: (taskId: string) => void;
  /** Omit to hide the snooze action. */
  onSnoozeAlert?: (target: AiRiskDiagnosisTarget) => void;
  testID?: string;
}

function formatTimeOnly(iso: string | null | undefined): string | null {
  if (!iso) {
    return null;
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  const hours = String(parsed.getHours()).padStart(2, '0');
  const minutes = String(parsed.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function AiRiskDiagnosisSheet({
  visible,
  onClose,
  target,
  onViewTask,
  onSnoozeAlert,
  testID = 'ai-risk-diagnosis-sheet',
}: AiRiskDiagnosisSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);

  const flaggedTime = formatTimeOnly(target?.flaggedAt);
  const dueDateFormatted = target?.dueDate ? formatShortDate(target.dueDate, locale) : null;

  const statusLabel = (() => {
    switch (target?.status) {
      case 'IN_PROGRESS':
        return t('board.columns.inProgress');
      case 'IN_REVIEW':
        return t('board.columns.inReview');
      case 'DONE':
        return t('board.columns.done');
      case 'TODO':
        return t('board.columns.todo');
      default:
        return null;
    }
  })();

  const statusColor = (() => {
    switch (target?.status) {
      case 'IN_PROGRESS':
        return colors.statusInProgress;
      case 'IN_REVIEW':
        return colors.statusInReview;
      case 'DONE':
        return colors.statusDone;
      default:
        return colors.warningFg;
    }
  })();

  const serverDiagnosis =
    target?.diagnosisContent && target.diagnosisContent.trim().length > 0
      ? target.diagnosisContent.trim()
      : null;
  const diagnosisText =
    serverDiagnosis ??
    (target?.isOverdue || target?.isDueSoon
      ? t('inbox.riskModal.fallbackSummary')
      : t('inbox.riskModal.atRiskSummary'));

  const badgeLabel = (() => {
    const taskKey = target?.taskKey;
    if (!taskKey) {
      return t('inbox.riskModal.atRiskBadgeNoKey');
    }
    if (target.isOverdue) {
      return t('inbox.riskModal.overdueBadge', { taskKey });
    }
    return target.isDueSoon
      ? t('inbox.riskModal.dueBadge', { taskKey })
      : t('inbox.riskModal.atRiskBadge', { taskKey });
  })();

  return (
    <BottomSheetShell
      visible={visible && target !== null}
      onClose={onClose}
      title={t('inbox.riskModal.title')}
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      testID={testID}>
      {target ? (
        <>
          <View style={styles.metaRow}>
            <Badge
              tone={target.isOverdue ? 'danger' : 'warning'}
              size="md"
              dot
              label={badgeLabel}
              testID={`${testID}-badge`}
            />
            {flaggedTime ? (
              <AppText variant="labelSmall" tone="muted">
                {t('inbox.riskModal.atTime', { time: flaggedTime })}
              </AppText>
            ) : null}
          </View>

          <AppText variant="cardTitle" tone="primary" numberOfLines={2}>
            {target.title}
          </AppText>

          <View
            testID={`${testID}-diagnosis`}
            style={[
              styles.diagnosisBox,
              {
                backgroundColor: target.isOverdue ? colors.dangerBg : colors.warningBg,
              },
            ]}>
            <View style={styles.diagnosisHeader}>
              <Icon
                name="Zap"
                size={15}
                color={target.isOverdue ? colors.dangerFg : colors.warningFg}
              />
              <AppText
                variant="bodySmall"
                color={target.isOverdue ? colors.dangerFg : colors.warningFg}
                style={styles.flexOne}>
                {diagnosisText}
              </AppText>
            </View>
            {serverDiagnosis === null ? (
              <AppText variant="microCaption" tone="muted">
                {t('inbox.riskModal.noServerDiagnosisNote')}
              </AppText>
            ) : null}
          </View>

          {statusLabel ? (
            <View style={styles.metricsRow}>
              <View
                style={[
                  styles.metricTile,
                  { backgroundColor: colors.bgSurfaceElevated },
                ]}>
                <AppText
                  variant="headingSmall"
                  tone="primary"
                  numberOfLines={1}
                  testID={`${testID}-due-date`}>
                  {dueDateFormatted ?? t('inbox.riskModal.noDueDate')}
                </AppText>
                <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                  {t('inbox.riskModal.dueDateLabel')}
                </AppText>
              </View>

              <View
                style={[
                  styles.metricTile,
                  { backgroundColor: colors.bgSurfaceElevated },
                ]}>
                <AppText
                  variant="headingSmall"
                  color={statusColor}
                  numberOfLines={1}
                  testID={`${testID}-status`}>
                  {statusLabel}
                </AppText>
                <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                  {t('inbox.riskModal.metricStatusLabel')}
                </AppText>
              </View>
            </View>
          ) : null}

          <View style={styles.actions}>
            {target.taskId ? (
              <Button
                label={t('inbox.riskModal.viewTaskAction')}
                variant="primary"
                size="lg"
                leftIcon="ArrowRight"
                fullWidth
                onPress={() => {
                  if (target.taskId) {
                    onClose();
                    onViewTask(target.taskId);
                  }
                }}
                testID={`${testID}-view-task`}
              />
            ) : null}
            {onSnoozeAlert ? (
              <Button
                label={t('inbox.riskModal.snoozeAction')}
                variant="secondary"
                size="md"
                leftIcon="Clock"
                fullWidth
                onPress={() => onSnoozeAlert(target)}
                testID={`${testID}-snooze`}
              />
            ) : null}
          </View>
        </>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  diagnosisBox: {
    borderRadius: 13,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  diagnosisHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  metricTile: {
    flex: 1,
    minHeight: 78,
    borderRadius: 14,
    paddingHorizontal: SPACING.md,
    paddingVertical: 14,
    justifyContent: 'space-between',
    gap: SPACING.xs,
  },
  actions: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  flexOne: {
    flex: 1,
  },
});
