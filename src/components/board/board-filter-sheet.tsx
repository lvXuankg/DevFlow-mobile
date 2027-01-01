import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Avatar, Badge, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useShellCopy } from '@/i18n/shell-copy';
import {
  countActiveBoardFilters,
  normalizeBoardFilters,
} from '@/lib/board-filters';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  BOARD_LIMITS,
  TASK_ISSUE_TYPES,
  TASK_PRIORITIES,
  type ActiveBoardFilters,
  type FilterDueOption,
  type FilterPresetScope,
  type TaskIssueType,
  type TaskPriority,
} from '@/types/board';
import type { BoardFilterSheetProps } from '@/types/phase3-contracts';

const DUE_OPTIONS: readonly {
  readonly key: FilterDueOption;
  readonly labelKey:
    | 'board.filters.overdueOnly'
    | 'board.filters.dueToday'
    | 'board.filters.dueThisWeek';
}[] = [
  { key: 'OVERDUE', labelKey: 'board.filters.overdueOnly' },
  { key: 'TODAY', labelKey: 'board.filters.dueToday' },
  { key: 'THIS_WEEK', labelKey: 'board.filters.dueThisWeek' },
];

const PRIORITY_LABEL_KEYS: Record<
  TaskPriority,
  | 'taskDetail.priority.low'
  | 'taskDetail.priority.medium'
  | 'taskDetail.priority.high'
  | 'taskDetail.priority.urgent'
> = {
  LOW: 'taskDetail.priority.low',
  MEDIUM: 'taskDetail.priority.medium',
  HIGH: 'taskDetail.priority.high',
  URGENT: 'taskDetail.priority.urgent',
};

const ISSUE_TYPE_LABEL_KEYS: Record<
  TaskIssueType,
  | 'taskDetail.issueType.TASK'
  | 'taskDetail.issueType.BUG'
  | 'taskDetail.issueType.FEATURE'
  | 'taskDetail.issueType.CHORE'
> = {
  TASK: 'taskDetail.issueType.TASK',
  BUG: 'taskDetail.issueType.BUG',
  FEATURE: 'taskDetail.issueType.FEATURE',
  CHORE: 'taskDetail.issueType.CHORE',
};

function FilterChip({
  label,
  selected,
  onPress,
  accentColor,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  accentColor?: string;
  testID?: string;
}) {
  const { colors } = useDevFlowTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected
            ? colors.brandPrimarySubtle
            : pressed
              ? colors.bgSurfaceInteractive
              : colors.bgSurface,
          borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
        },
      ]}>
      {accentColor ? (
        <View style={[styles.colorDot, { backgroundColor: accentColor }]} />
      ) : null}
      <AppText
        variant="labelSmall"
        color={selected ? colors.brandPrimary : colors.textSecondary}
        numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function BoardFilterSheet(props: BoardFilterSheetProps) {
  if (!props.visible) {
    return null;
  }
  return <BoardFilterSheetContent {...props} />;
}

function BoardFilterSheetContent({
  visible,
  onClose,
  columns,
  labels,
  members,
  currentUserId,
  filters,
  presets,
  canManageBoardPresets,
  onApplyFilters,
  onResetFilters,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
  testID,
}: BoardFilterSheetProps) {
  const copy = useShellCopy();
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  const [draft, setDraft] = useState<ActiveBoardFilters>(() => normalizeBoardFilters(filters));
  const [presetName, setPresetName] = useState('');
  const [presetScope, setPresetScope] = useState<FilterPresetScope>('USER');
  const [presetError, setPresetError] = useState<string | null>(null);

  const activeCount = countActiveBoardFilters(draft);

  const toggleLabel = (labelId: string) => {
    setDraft((prev) => {
      const current = prev.labelIds ?? [];
      if (current.includes(labelId)) {
        return { ...prev, labelIds: current.filter((id) => id !== labelId) };
      }
      if (current.length >= BOARD_LIMITS.MAX_FILTER_LABEL_IDS) {
        return prev;
      }
      return { ...prev, labelIds: [...current, labelId] };
    });
  };

  const handleSavePreset = () => {
    const trimmed = presetName.trim();
    if (trimmed.length === 0) {
      setPresetError(t('board.filters.presetNamePlaceholder'));
      return;
    }
    const effectiveScope: FilterPresetScope =
      presetScope === 'BOARD' && canManageBoardPresets ? 'BOARD' : 'USER';
    onSavePreset?.(trimmed, effectiveScope, normalizeBoardFilters(draft));
    setPresetName('');
    setPresetError(null);
  };

  const handleApply = () => {
    onApplyFilters(normalizeBoardFilters(draft));
    onClose();
  };

  const handleReset = () => {
    setDraft(
      normalizeBoardFilters({
        text: null,
        columnId: null,
        assigneeId: null,
        priority: null,
        labelIds: [],
        due: null,
        issueType: null,
        blockedOnly: false,
      }),
    );
    onResetFilters();
  };

  const prefix = testID ?? 'board-filter-sheet';

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={t('board.filters.title')}
      closeAccessibilityLabel={t('common.close')}
      testID={prefix}
      footer={
        <View style={styles.footerRow}>
          <Button
            label={t('board.filters.reset')}
            variant="ghost"
            size="lg"
            onPress={handleReset}
            testID={`${prefix}-reset`}
            style={styles.footerReset}
          />
          <Button
            label={
              activeCount > 0
                ? t('board.filters.applyCount', { count: activeCount })
                : t('board.filters.apply')
            }
            variant="primary"
            size="lg"
            onPress={handleApply}
            testID={`${prefix}-apply`}
            style={styles.footerApply}
          />
        </View>
      }>
      {/* 1. Keyword Search */}
      <InputField
        value={draft.text ?? ''}
        onChangeText={(text) => setDraft((prev) => ({ ...prev, text }))}
        placeholder={t('board.filters.searchPlaceholder')}
        leftIcon="Search"
        surfaceVariant="surface"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        testID={`${prefix}-search`}
      />

      {/* Quick Toggle Filters */}
      <View style={styles.chipWrap}>
        <FilterChip
          label={t('board.filters.assignedToMe')}
          selected={draft.assigneeId === 'me'}
          onPress={() =>
            setDraft((prev) => ({
              ...prev,
              assigneeId: prev.assigneeId === 'me' ? null : 'me',
            }))
          }
          testID={`${prefix}-assigned-to-me`}
        />
        <FilterChip
          label={t('board.filters.blockedOnly')}
          selected={Boolean(draft.blockedOnly)}
          onPress={() =>
            setDraft((prev) => ({
              ...prev,
              blockedOnly: !prev.blockedOnly,
            }))
          }
          testID={`${prefix}-blocked-only`}
        />
      </View>

      {/* 2. Column */}
      {columns.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="eyebrow" tone="muted">
            {t('board.filters.columnLabel')}
          </AppText>
          <View style={styles.chipWrap}>
            {columns.map((column) => (
              <FilterChip
                key={column.id}
                label={column.name}
                selected={draft.columnId === column.id}
                onPress={() =>
                  setDraft((prev) => ({
                    ...prev,
                    columnId: prev.columnId === column.id ? null : column.id,
                  }))
                }
                testID={`${prefix}-column-${column.id}`}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* 3. Priority */}
      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.quickCreate.priorityLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          {TASK_PRIORITIES.map((priority) => (
            <FilterChip
              key={priority}
              label={t(PRIORITY_LABEL_KEYS[priority])}
              selected={draft.priority === priority}
              onPress={() =>
                setDraft((prev) => ({
                  ...prev,
                  priority: prev.priority === priority ? null : priority,
                }))
              }
              testID={`${prefix}-priority-${priority}`}
            />
          ))}
        </View>
      </View>

      {/* 4. Due Date */}
      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.quickCreate.dueLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          {DUE_OPTIONS.map((option) => (
            <FilterChip
              key={option.key}
              label={t(option.labelKey)}
              selected={draft.due === option.key}
              onPress={() =>
                setDraft((prev) => ({
                  ...prev,
                  due: prev.due === option.key ? null : option.key,
                }))
              }
              testID={`${prefix}-due-${option.key}`}
            />
          ))}
        </View>
      </View>

      {/* 5. Issue Type */}
      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.filters.issueTypeLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          {TASK_ISSUE_TYPES.map((issueType) => (
            <FilterChip
              key={issueType}
              label={t(ISSUE_TYPE_LABEL_KEYS[issueType])}
              selected={draft.issueType === issueType}
              onPress={() =>
                setDraft((prev) => ({
                  ...prev,
                  issueType: prev.issueType === issueType ? null : issueType,
                }))
              }
              testID={`${prefix}-type-${issueType}`}
            />
          ))}
        </View>
      </View>

      {/* 6. Labels */}
      {labels.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="eyebrow" tone="muted">
            {t('board.filters.labelsAndPriority')}
          </AppText>
          <View style={styles.chipWrap}>
            {labels.map((label) => (
              <FilterChip
                key={label.id}
                label={label.name}
                accentColor={label.color}
                selected={(draft.labelIds ?? []).includes(label.id)}
                onPress={() => toggleLabel(label.id)}
                testID={`${prefix}-label-${label.id}`}
              />
            ))}
          </View>
        </View>
      ) : null}

      {/* 7. Assignee */}
      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.filters.assigneeLabel')}
        </AppText>
        <View style={styles.chipWrap}>
          <FilterChip
            label={t('board.filters.unassigned')}
            selected={draft.assigneeId === 'unassigned'}
            onPress={() =>
              setDraft((prev) => ({
                ...prev,
                assigneeId: prev.assigneeId === 'unassigned' ? null : 'unassigned',
              }))
            }
            testID={`${prefix}-assignee-unassigned`}
          />
          {members.map((member) => {
            const isSelected = draft.assigneeId === member.userId;
            return (
              <Pressable
                key={member.userId}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() =>
                  setDraft((prev) => ({
                    ...prev,
                    assigneeId: prev.assigneeId === member.userId ? null : member.userId,
                  }))
                }
                testID={`${prefix}-assignee-${member.userId}`}
                style={[
                  styles.memberChip,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <Avatar name={member.fullName} uri={member.avatarUrl} size="xs" />
                <AppText
                  variant="labelSmall"
                  color={isSelected ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {member.userId === currentUserId
                    ? copy.task.memberIsMe(member.fullName)
                    : member.fullName}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Saved Presets CRUD */}
      <View
        style={[
          styles.presetsCard,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.filters.savedPresets')}
        </AppText>

        {presets.length > 0 ? (
          <View style={styles.presetList}>
            {presets.map((preset) => {
              const canDelete =
                Boolean(onDeletePreset) &&
                (preset.scope === 'USER' || canManageBoardPresets);
              return (
                <View
                  key={preset.id}
                  style={[
                    styles.presetRow,
                    {
                      backgroundColor: colors.bgSurfaceElevated,
                      borderColor: colors.borderSubtle,
                    },
                  ]}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={preset.name}
                    onPress={() => {
                      onApplyPreset(preset);
                      onClose();
                    }}
                    testID={`${prefix}-preset-${preset.id}`}
                    style={styles.presetPressArea}>
                    <AppText variant="bodySmall" tone="primary" numberOfLines={1} style={styles.flexShrink}>
                      {preset.name}
                    </AppText>
                    <Badge
                      label={
                        preset.scope === 'BOARD'
                          ? t('board.filters.scopeBoard')
                          : t('board.filters.scopeUser')
                      }
                      tone={preset.scope === 'BOARD' ? 'violet' : 'neutral'}
                      size="sm"
                    />
                  </Pressable>

                  {canDelete ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${t('common.delete')} ${preset.name}`}
                      onPress={() => onDeletePreset?.(preset.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      testID={`${prefix}-delete-preset-${preset.id}`}
                      style={styles.presetDeleteButton}>
                      <Icon name="Trash" size={16} color={colors.dangerFg} />
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {onSavePreset ? (
          <View style={styles.savePresetBox}>
            <InputField
              value={presetName}
              onChangeText={(value) => {
                setPresetName(value);
                if (presetError) {
                  setPresetError(null);
                }
              }}
              placeholder={t('board.filters.presetNamePlaceholder')}
              errorText={presetError ?? undefined}
              maxLength={80}
              surfaceVariant="elevated"
              testID={`${prefix}-preset-name`}
            />

            <View style={styles.savePresetControls}>
              <View style={styles.chipWrap}>
                <FilterChip
                  label={t('board.filters.scopeUser')}
                  selected={presetScope === 'USER'}
                  onPress={() => setPresetScope('USER')}
                  testID={`${prefix}-scope-user`}
                />
                {canManageBoardPresets ? (
                  <FilterChip
                    label={t('board.filters.scopeBoard')}
                    selected={presetScope === 'BOARD'}
                    onPress={() => setPresetScope('BOARD')}
                    testID={`${prefix}-scope-board`}
                  />
                ) : null}
              </View>

              <Button
                label={t('board.filters.savePresetCta')}
                variant="secondary"
                size="sm"
                leftIcon="Plus"
                onPress={handleSavePreset}
                testID={`${prefix}-save-preset`}
              />
            </View>
          </View>
        ) : null}
      </View>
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
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderCurve: 'continuous',
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
  },
  memberChip: {
    minHeight: 34,
    paddingLeft: 6,
    paddingRight: SPACING.md,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderCurve: 'continuous',
  },
  presetsCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.md,
    borderCurve: 'continuous',
  },
  presetList: {
    gap: SPACING.sm,
  },
  presetRow: {
    minHeight: 42,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    gap: SPACING.xs,
    borderCurve: 'continuous',
  },
  presetPressArea: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  presetDeleteButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savePresetBox: {
    gap: SPACING.sm,
  },
  savePresetControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  footerReset: {
    flex: 1,
  },
  footerApply: {
    flex: 2,
  },
  flexShrink: {
    flexShrink: 1,
  },
});
