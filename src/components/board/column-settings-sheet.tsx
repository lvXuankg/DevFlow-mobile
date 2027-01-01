import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { boardApi } from '@/lib/board-api';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  BOARD_LIMITS,
  COLUMN_STATUS_CATEGORIES,
  type ColumnResponse,
  type ColumnStatusCategory,
} from '@/types/board';
import type { ColumnEditSheetProps } from '@/types/phase3-contracts';

export interface ColumnSettingsSheetProps extends ColumnEditSheetProps {
  /** Required when creating a new column (`column === null`). */
  boardId?: string;
  /** Current zero-based column index used for left/right reorder controls. */
  columnIndex?: number;
  onReordered?: (columns: ColumnResponse[]) => void;
}

const STATUS_LABEL_KEYS: Record<
  ColumnStatusCategory,
  | 'board.columns.todo'
  | 'board.columns.inProgress'
  | 'board.columns.inReview'
  | 'board.columns.done'
> = {
  TODO: 'board.columns.todo',
  IN_PROGRESS: 'board.columns.inProgress',
  IN_REVIEW: 'board.columns.inReview',
  DONE: 'board.columns.done',
};

export function ColumnSettingsSheet(props: ColumnSettingsSheetProps) {
  if (!props.visible) {
    return null;
  }
  return (
    <ColumnSettingsSheetContent
      key={props.column?.id ?? `create-${props.boardId ?? 'none'}`}
      {...props}
    />
  );
}

function ColumnSettingsSheetContent({
  visible,
  onClose,
  boardId,
  column,
  columnCount,
  columnIndex,
  taskCount,
  readOnly = false,
  onSaved,
  onDeleted,
  onReordered,
  testID,
}: ColumnSettingsSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const isCreateMode = column === null;
  const currentPosition = column ? (columnIndex ?? column.position) : columnCount;

  const [name, setName] = useState(column?.name ?? '');
  const [statusCategory, setStatusCategory] = useState<ColumnStatusCategory>(
    column?.statusCategory ?? 'TODO',
  );
  const [wipText, setWipText] = useState(
    column?.wipLimit !== null && column?.wipLimit !== undefined
      ? String(column.wipLimit)
      : '',
  );
  const [saving, setSaving] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [wipError, setWipError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const resolvedBoardId = column?.boardId ?? boardId ?? null;

  const invalidateBoardColumns = () => {
    if (!resolvedBoardId) {
      return;
    }
    void queryClient.invalidateQueries({
      queryKey: queryKeys.boards.columns(resolvedBoardId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.boards.detail(resolvedBoardId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.boards.scheduleRoot(resolvedBoardId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.boards.progressRoot(resolvedBoardId),
    });
  };

  const parseWipLimit = (): { valid: boolean; value: number | null } => {
    const trimmed = wipText.trim();
    if (trimmed.length === 0) {
      return { valid: true, value: null };
    }
    if (!/^\d+$/.test(trimmed)) {
      return { valid: false, value: null };
    }
    const parsed = Number.parseInt(trimmed, 10);
    if (
      !Number.isInteger(parsed) ||
      parsed < BOARD_LIMITS.MIN_WIP_LIMIT ||
      parsed > BOARD_LIMITS.MAX_WIP_LIMIT
    ) {
      return { valid: false, value: null };
    }
    return { valid: true, value: parsed };
  };

  const handleSave = async () => {
    if (readOnly) {
      return;
    }
    const trimmedName = name.trim();
    let hasError = false;

    if (
      trimmedName.length === 0 ||
      trimmedName.length > BOARD_LIMITS.MAX_COLUMN_NAME_LENGTH
    ) {
      setNameError(t('board.columnEdit.nameLabel'));
      hasError = true;
    } else {
      setNameError(null);
    }

    const parsedWip = parseWipLimit();
    if (!parsedWip.valid) {
      setWipError(t('board.columnEdit.wipLabel'));
      hasError = true;
    } else {
      setWipError(null);
    }

    if (hasError) {
      return;
    }

    setSaving(true);
    setActionError(null);

    try {
      const saved = isCreateMode
        ? await boardApi.createColumn(resolvedBoardId ?? '', {
            name: trimmedName,
            statusCategory,
            wipLimit: parsedWip.value,
          })
        : await boardApi.updateColumn(column.id, {
            name: trimmedName,
            statusCategory,
            wipLimit: parsedWip.value,
          });

      invalidateBoardColumns();
      onSaved?.(saved);
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'INVALID_WIP_LIMIT') {
        setWipError(t('board.columnEdit.wipLabel'));
      } else {
        setActionError(getErrorMessage(error) ?? t('errors.unknown'));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (delta: -1 | 1) => {
    if (!column || readOnly) {
      return;
    }
    const targetPosition = currentPosition + delta;
    if (targetPosition < 0 || targetPosition >= columnCount) {
      return;
    }

    setReordering(true);
    setActionError(null);
    try {
      const reordered = await boardApi.reorderColumn(column.id, {
        position: targetPosition,
      });
      invalidateBoardColumns();
      onReordered?.(reordered);
    } catch (error) {
      setActionError(getErrorMessage(error) ?? t('errors.unknown'));
    } finally {
      setReordering(false);
    }
  };

  const handleDelete = async () => {
    if (!column || readOnly) {
      return;
    }
    if (typeof taskCount === 'number' && taskCount > 0) {
      setActionError(t('board.columnEdit.deleteBlockedWithTasks'));
      return;
    }

    setDeleting(true);
    setActionError(null);
    try {
      await boardApi.deleteColumn(column.id);
      invalidateBoardColumns();
      onDeleted?.(column.id);
      onClose();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === 'COLUMN_NOT_EMPTY' ||
          error.status === 409 ||
          error.status === 400)
      ) {
        setActionError(
          error.code === 'COLUMN_NOT_EMPTY' || error.status === 409
            ? t('board.columnEdit.deleteBlockedWithTasks')
            : getErrorMessage(error) ?? t('board.columnEdit.deleteBlockedWithTasks'),
        );
      } else {
        setActionError(getErrorMessage(error) ?? t('errors.unknown'));
      }
    } finally {
      setDeleting(false);
    }
  };

  const prefix = testID ?? 'column-settings-sheet';
  const busy = saving || reordering || deleting;
  const canMoveLeft = !isCreateMode && !readOnly && currentPosition > 0;
  const canMoveRight = !isCreateMode && !readOnly && currentPosition < columnCount - 1;
  const subtitle =
    !isCreateMode && typeof taskCount === 'number'
      ? t('board.columnEdit.statusTaskCount', {
          status: t(STATUS_LABEL_KEYS[statusCategory]),
          count: taskCount,
        })
      : undefined;

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={isCreateMode ? t('board.addColumn') : t('board.columnEdit.title')}
      subtitle={subtitle}
      closeAccessibilityLabel={t('common.close')}
      testID={prefix}
      footer={
        <View style={styles.footerRow}>
          {!isCreateMode && !readOnly ? (
            <Button
              label={t('board.columnEdit.delete')}
              variant="danger"
              size="lg"
              leftIcon="Trash"
              loading={deleting}
              disabled={busy}
              onPress={() => {
                void handleDelete();
              }}
              testID={`${prefix}-delete`}
            />
          ) : null}
          <Button
            label={t('board.columnEdit.save')}
            variant="primary"
            size="lg"
            loading={saving}
            disabled={busy || readOnly || (isCreateMode && !resolvedBoardId)}
            onPress={() => {
              void handleSave();
            }}
            testID={`${prefix}-save`}
            style={styles.flexOne}
          />
        </View>
      }>
      {actionError ? (
        <View
          accessibilityRole="alert"
          testID={`${prefix}-error`}
          style={[
            styles.errorBanner,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <AppText selectable variant="bodySmall" tone="danger">
            {actionError}
          </AppText>
        </View>
      ) : null}

      <InputField
        label={t('board.columnEdit.nameLabel')}
        value={name}
        onChangeText={(value) => {
          setName(value);
          if (nameError) {
            setNameError(null);
          }
        }}
        errorText={nameError ?? undefined}
        disabled={readOnly || busy}
        maxLength={BOARD_LIMITS.MAX_COLUMN_NAME_LENGTH}
        surfaceVariant="surface"
        testID={`${prefix}-name`}
      />

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.columnEdit.statusLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          {COLUMN_STATUS_CATEGORIES.map((category) => {
            const selected = statusCategory === category;
            return (
              <Pressable
                key={category}
                accessibilityRole="button"
                accessibilityState={{ selected, disabled: readOnly || busy }}
                disabled={readOnly || busy}
                onPress={() => setStatusCategory(category)}
                testID={`${prefix}-status-${category}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: selected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  color={selected ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {t(STATUS_LABEL_KEYS[category])}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <InputField
        label={t('board.columnEdit.wipLabel')}
        helperText={t('board.columnEdit.wipHelper')}
        errorText={wipError ?? undefined}
        value={wipText}
        onChangeText={(value) => {
          setWipText(value.replace(/[^\d]/g, ''));
          if (wipError) {
            setWipError(null);
          }
        }}
        keyboardType="number-pad"
        placeholder="1–500"
        disabled={readOnly || busy}
        surfaceVariant="surface"
        testID={`${prefix}-wip`}
      />

      {!isCreateMode ? (
        <View
          style={[
            styles.reorderCard,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <AppText variant="labelSmall" tone="secondary" style={styles.tabular}>
            {t('board.columnEdit.positionLabel', {
              current: currentPosition + 1,
              total: Math.max(1, columnCount),
            })}
          </AppText>
          <View style={styles.reorderButtons}>
            <Button
              label={t('board.columnEdit.moveLeft')}
              variant="secondary"
              size="sm"
              leftIcon="ChevronLeft"
              loading={reordering}
              disabled={!canMoveLeft || busy}
              onPress={() => {
                void handleReorder(-1);
              }}
              testID={`${prefix}-move-left`}
            />
            <Button
              label={t('board.columnEdit.moveRight')}
              variant="secondary"
              size="sm"
              rightIcon="ChevronRight"
              loading={reordering}
              disabled={!canMoveRight || busy}
              onPress={() => {
                void handleReorder(1);
              }}
              testID={`${prefix}-move-right`}
            />
          </View>
        </View>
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
  chip: {
    minHeight: 36,
    paddingHorizontal: SPACING.md,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  reorderCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    borderCurve: 'continuous',
  },
  reorderButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  errorBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    borderCurve: 'continuous',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
});
