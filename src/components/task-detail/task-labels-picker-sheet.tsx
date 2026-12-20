import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { boardApi } from '@/lib/board-api';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useLocaleStore } from '@/stores/locale-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { TaskLabelRef } from '@/types/board';
import { TASK_LIMITS } from '@/types/task';

const SAFE_HEX_RE = /^#[0-9A-Fa-f]{6}$/;

function resolveLabelColor(raw: string, fallback: string): string {
  return SAFE_HEX_RE.test(raw.trim()) ? raw.trim().toUpperCase() : fallback;
}

export interface TaskLabelsPickerSheetProps {
  visible: boolean;
  onClose: () => void;
  taskId: string;
  boardId: string;
  selectedLabels: readonly TaskLabelRef[];
  readOnly?: boolean;
  onSaved?: (labels: TaskLabelRef[]) => void;
  testID?: string;
}

/**
 * `MOD-22` Task labels picker sheet enforcing `MAX_LABELS_PER_TASK = 10`
 * and diffing label additions/removals (`PUT`/`DELETE /tasks/{id}/labels/{labelId}`).
 */
export function TaskLabelsPickerSheet(props: TaskLabelsPickerSheetProps) {
  if (!props.visible) {
    return null;
  }
  return <TaskLabelsPickerSheetOpen {...props} />;
}

function TaskLabelsPickerSheetOpen({
  visible,
  onClose,
  taskId,
  boardId,
  selectedLabels,
  readOnly = false,
  onSaved,
  testID = 'task-labels-picker-sheet',
}: TaskLabelsPickerSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const queryClient = useQueryClient();

  const [searchText, setSearchText] = useState('');
  const [draftIds, setDraftIds] = useState<string[]>(() =>
    selectedLabels.slice(0, TASK_LIMITS.MAX_LABELS_PER_TASK).map((label) => label.id),
  );
  const [limitWarning, setLimitWarning] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const labelsQuery = useQuery({
    queryKey: queryKeys.boards.labels(boardId),
    queryFn: ({ signal }) => boardApi.listBoardLabels(boardId, signal),
    enabled: visible && boardId.trim().length > 0,
    staleTime: 30_000,
  });

  const catalog = useMemo(() => {
    const serverLabels = labelsQuery.data ?? [];
    const seen = new Set(serverLabels.map((item) => item.id));
    const merged: TaskLabelRef[] = serverLabels.map((item) => ({
      id: item.id,
      name: item.name,
      color: item.color,
    }));
    // Preserve labels already attached to the task even before catalog refreshes.
    for (const attached of selectedLabels) {
      if (!seen.has(attached.id)) {
        seen.add(attached.id);
        merged.push(attached);
      }
    }
    return merged;
  }, [labelsQuery.data, selectedLabels]);

  const filteredLabels = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (query.length === 0) {
      return catalog;
    }
    return catalog.filter((label) => label.name.toLowerCase().includes(query));
  }, [catalog, searchText]);

  const draftIdSet = useMemo(() => new Set(draftIds), [draftIds]);

  const handleToggleLabel = (labelId: string) => {
    if (readOnly || saving) {
      return;
    }
    setSaveError(null);
    if (draftIdSet.has(labelId)) {
      setDraftIds((prev) => prev.filter((id) => id !== labelId));
      setLimitWarning(false);
      return;
    }
    if (draftIds.length >= TASK_LIMITS.MAX_LABELS_PER_TASK) {
      setLimitWarning(true);
      return;
    }
    setLimitWarning(false);
    setDraftIds((prev) => [...prev, labelId]);
  };

  const handleSave = async () => {
    if (readOnly || saving) {
      return;
    }
    const initialSet = new Set(selectedLabels.map((label) => label.id));
    const nextSet = new Set(draftIds);

    const toAttach = draftIds.filter((id) => !initialSet.has(id));
    const toDetach = [...initialSet].filter((id) => !nextSet.has(id));

    if (toAttach.length === 0 && toDetach.length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      for (const labelId of toAttach) {
        await taskApi.attachTaskLabel(taskId, labelId);
      }
      for (const labelId of toDetach) {
        await taskApi.detachTaskLabel(taskId, labelId);
      }

      const nextRefs = catalog.filter((item) => nextSet.has(item.id));
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      onSaved?.(nextRefs);
      onClose();
    } catch (error) {
      setSaveError(
        error instanceof Error && error.message
          ? error.message
          : locale === 'en'
            ? 'Unable to update task labels.'
            : 'Không thể cập nhật nhãn thẻ.',
      );
    } finally {
      setSaving(false);
    }
  };

  const emptyMessage =
    locale === 'en' ? 'No labels match your search.' : 'Không có nhãn phù hợp.';
  const errorMessage =
    locale === 'en' ? 'Unable to load board labels.' : 'Không tải được danh sách nhãn.';

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={t('taskDetail.labelsPicker.title', { count: draftIds.length })}
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      testID={testID}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          loading={saving}
          disabled={readOnly}
          label={t('common.save')}
          onPress={() => void handleSave()}
          testID={`${testID}-save`}
        />
      }>
      <InputField
        value={searchText}
        onChangeText={setSearchText}
        placeholder={t('taskDetail.labelsPicker.searchPlaceholder')}
        leftIcon="Search"
        surfaceVariant="elevated"
        autoCapitalize="none"
        autoCorrect={false}
        testID={`${testID}-search`}
      />

      {limitWarning ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-limit-warning`}
          style={[styles.warningBox, { backgroundColor: colors.warningBg }]}>
          <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
          <AppText variant="bodySmall" tone="warning" style={styles.flexOne}>
            {t('taskDetail.labelsPicker.limitReached')}
          </AppText>
        </View>
      ) : null}

      {saveError ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-save-error`}
          style={[styles.errorBox, { backgroundColor: colors.dangerBg }]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {saveError}
          </AppText>
        </View>
      ) : null}

      {labelsQuery.isLoading && catalog.length === 0 ? (
        <View style={styles.stateBox} testID={`${testID}-loading`}>
          <ActivityIndicator size="small" color={colors.brandPrimary} />
        </View>
      ) : labelsQuery.isError && catalog.length === 0 ? (
        <View
          style={[styles.errorBox, { backgroundColor: colors.dangerBg }]}
          testID={`${testID}-error`}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {labelsQuery.error instanceof Error && labelsQuery.error.message
              ? labelsQuery.error.message
              : errorMessage}
          </AppText>
          <Button
            variant="ghost"
            size="sm"
            label={t('common.retry')}
            onPress={() => void labelsQuery.refetch()}
            testID={`${testID}-retry`}
          />
        </View>
      ) : filteredLabels.length === 0 ? (
        <View style={styles.stateBox} testID={`${testID}-empty`}>
          <AppText variant="bodySmall" tone="muted">
            {emptyMessage}
          </AppText>
        </View>
      ) : (
        <View style={styles.list}>
          {filteredLabels.map((label) => {
            const isSelected = draftIdSet.has(label.id);
            const isAtCap = !isSelected && draftIds.length >= TASK_LIMITS.MAX_LABELS_PER_TASK;
            const dotColor = resolveLabelColor(label.color, colors.brandViolet);

            return (
              <Pressable
                key={label.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected, disabled: readOnly || saving }}
                disabled={readOnly || saving}
                onPress={() => handleToggleLabel(label.id)}
                testID={`${testID}-label-${label.id}`}
                style={({ pressed }) => [
                  styles.labelRow,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : pressed
                        ? colors.bgSurfaceInteractive
                        : colors.bgSurfaceElevated,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                    opacity: isAtCap ? 0.65 : 1,
                  },
                ]}>
                <View style={styles.labelInfo}>
                  <View style={[styles.colorDot, { backgroundColor: dotColor }]} />
                  <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                    {label.name}
                  </AppText>
                </View>

                <Icon
                  name={isSelected ? 'CheckSquare' : 'Plus'}
                  size={18}
                  color={isSelected ? colors.brandPrimary : colors.textMuted}
                  testID={`${testID}-label-${label.id}-${isSelected ? 'checked' : 'unchecked'}`}
                />
              </Pressable>
            );
          })}
        </View>
      )}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: SPACING.sm,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  labelInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flex: 1,
    minWidth: 0,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: RADIUS.full,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  stateBox: {
    paddingVertical: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexOne: {
    flex: 1,
  },
});
