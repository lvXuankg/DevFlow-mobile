import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Icon, type IconName } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { readAssigneeIds } from '@/lib/assignees';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { CardQuickActionsSheetProps } from '@/types/phase3-contracts';

interface ActionRowProps {
  icon: IconName;
  label: string;
  tone?: 'default' | 'brand' | 'danger';
  disabled?: boolean;
  onPress: () => void;
  testID?: string;
}

function ActionRow({
  icon,
  label,
  tone = 'default',
  disabled = false,
  onPress,
  testID,
}: ActionRowProps) {
  const { colors } = useDevFlowTheme();
  const iconColor =
    tone === 'danger'
      ? colors.dangerFg
      : tone === 'brand'
        ? colors.brandPrimary
        : colors.textSecondary;
  const textTone =
    tone === 'danger' ? 'danger' : tone === 'brand' ? 'brand' : 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.actionRow,
        {
          backgroundColor:
            pressed && !disabled ? colors.bgSurfaceInteractive : colors.bgSurface,
          borderColor: colors.borderSubtle,
          opacity: disabled ? 0.45 : 1,
        },
      ]}>
      <Icon name={icon} size={18} color={iconColor} />
      <AppText variant="bodyMedium" tone={textTone} style={styles.flexOne}>
        {label}
      </AppText>
      <Icon name="ChevronRight" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

export function CardQuickActionsSheet({
  visible,
  onClose,
  task,
  columns,
  currentUserId,
  isWatching,
  readOnly = false,
  onMoveToColumn,
  onAssignToMe,
  onToggleWatch,
  onCopyLink,
  onArchiveTask,
  testID,
}: CardQuickActionsSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  const prefix = testID ?? 'card-quick-actions-sheet';
  const alreadyAssignedToMe = Boolean(
    task && currentUserId && readAssigneeIds(task).includes(currentUserId),
  );

  return (
    <BottomSheetShell
      visible={visible && task !== null}
      onClose={onClose}
      title={task ? t('board.quickActions.title', { taskKey: task.taskKey }) : ''}
      subtitle={task?.title}
      closeAccessibilityLabel={t('common.close')}
      testID={prefix}>
      {task ? (
        <>
          <View style={styles.section}>
            <AppText variant="eyebrow" tone="muted">
              {t('board.quickActions.moveColumnHeading')}
            </AppText>
            <View style={styles.chipWrap}>
              {columns.map((column) => {
                const isCurrent = column.id === task.columnId;
                const disabled = readOnly || isCurrent;
                return (
                  <Pressable
                    key={column.id}
                    accessibilityRole="button"
                    accessibilityLabel={column.name}
                    accessibilityState={{ selected: isCurrent, disabled }}
                    disabled={disabled}
                    onPress={() => {
                      onMoveToColumn(task, column.id);
                      onClose();
                    }}
                    testID={`${prefix}-move-${column.id}`}
                    style={({ pressed }) => [
                      styles.moveChip,
                      {
                        backgroundColor: isCurrent
                          ? colors.brandPrimarySubtle
                          : pressed && !disabled
                            ? colors.bgSurfaceInteractive
                            : colors.bgSurface,
                        borderColor: isCurrent
                          ? colors.brandPrimary
                          : colors.borderSubtle,
                        opacity: readOnly && !isCurrent ? 0.45 : 1,
                      },
                    ]}>
                    {isCurrent ? (
                      <Icon name="Check" size={14} color={colors.brandPrimary} />
                    ) : null}
                    <AppText
                      variant="labelSmall"
                      color={isCurrent ? colors.brandPrimary : colors.textSecondary}
                      numberOfLines={1}>
                      {column.name}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.actionsList}>
            <ActionRow
              icon="Users"
              label={t('board.quickActions.assignToMe')}
              tone="brand"
              disabled={readOnly || !currentUserId || alreadyAssignedToMe}
              onPress={() => {
                onAssignToMe(task);
                onClose();
              }}
              testID={`${prefix}-assign-me`}
            />

            <ActionRow
              icon={isWatching ? 'EyeOff' : 'Eye'}
              label={
                isWatching
                  ? t('board.quickActions.unwatchTask')
                  : t('board.quickActions.watchTask')
              }
              tone={isWatching ? 'brand' : 'default'}
              onPress={() => {
                onToggleWatch(task);
                onClose();
              }}
              testID={`${prefix}-toggle-watch`}
            />

            <ActionRow
              icon="Copy"
              label={t('board.quickActions.copyKeyAndLink')}
              onPress={() => {
                onCopyLink(task);
                onClose();
              }}
              testID={`${prefix}-copy-link`}
            />

            <ActionRow
              icon="Archive"
              label={t('board.quickActions.archiveTask')}
              tone="danger"
              disabled={readOnly}
              onPress={() => {
                onArchiveTask(task);
                onClose();
              }}
              testID={`${prefix}-archive`}
            />
          </View>
        </>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  moveChip: {
    minHeight: 36,
    paddingHorizontal: SPACING.md,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderCurve: 'continuous',
  },
  actionsList: {
    gap: SPACING.sm,
  },
  actionRow: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderCurve: 'continuous',
  },
  flexOne: {
    flex: 1,
  },
});
