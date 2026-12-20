import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ModalDialogShell } from '@/components/molecules';
import { Button } from '@/components/ui';
import { SPACING } from '@/theme';
import type { TaskConfirmDialogProps } from '@/types/phase3-contracts';

/**
 * `MOD-28` Confirmation dialogs for deleting a task, deleting a comment,
 * or discarding / archiving unsaved task drafts.
 */
export function TaskConfirmModal({
  visible,
  variant,
  taskKey,
  loading = false,
  onCancel,
  onConfirm,
  onSecondaryAction,
  testID = 'task-confirm-modal',
}: TaskConfirmDialogProps) {
  const { t } = useTranslation();

  if (variant === 'discard-or-archive') {
    return (
      <ModalDialogShell
        visible={visible}
        onCancel={onCancel}
        icon="AlertTriangle"
        tone="warning"
        title={t('taskDetail.confirms.discardTitle')}
        body={t('taskDetail.confirms.discardBody')}
        hideCancel
        dismissOnBackdropPress={!loading}
        testID={testID}>
        <View style={styles.discardActions}>
          <Button
            variant="ghost"
            size="md"
            label={t('taskDetail.confirms.keep')}
            disabled={loading}
            onPress={onCancel}
            testID={`${testID}-cancel`}
          />
          {onSecondaryAction ? (
            <Button
              variant="secondary"
              size="md"
              label={t('taskDetail.confirms.archiveCta')}
              loading={loading}
              onPress={onSecondaryAction}
              testID={`${testID}-secondary`}
            />
          ) : null}
          <Button
            variant="danger"
            size="md"
            label={t('taskDetail.confirms.discardCta')}
            disabled={loading}
            onPress={onConfirm}
            testID={`${testID}-confirm`}
          />
        </View>
      </ModalDialogShell>
    );
  }

  const isDeleteTask = variant === 'delete-task';
  const title = isDeleteTask
    ? t('taskDetail.confirms.deleteTaskTitle', { taskKey: taskKey ?? '' })
    : t('taskDetail.confirms.deleteCommentTitle');
  const body = isDeleteTask
    ? t('taskDetail.confirms.deleteTaskBody')
    : t('taskDetail.confirms.deleteCommentBody');
  const confirmLabel = isDeleteTask
    ? t('taskDetail.confirms.deleteTaskCta')
    : t('taskDetail.confirms.deleteCommentCta');

  return (
    <ModalDialogShell
      visible={visible}
      onCancel={onCancel}
      onConfirm={onConfirm}
      icon="AlertTriangle"
      tone="danger"
      title={title}
      body={body}
      cancelLabel={t('taskDetail.confirms.keep')}
      confirmLabel={confirmLabel}
      confirmVariant="danger"
      confirmLoading={loading}
      dismissOnBackdropPress={!loading}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  discardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
});
