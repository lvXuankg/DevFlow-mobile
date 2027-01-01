import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheetShell } from '@/components/molecules/bottom-sheet-shell';
import { ModalDialogShell } from '@/components/molecules/modal-dialog-shell';
import { TopAppBar } from '@/components/molecules/top-app-bar';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { InputField } from '@/components/ui/input-field';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { useBoardAdminCopy, type BoardAdminCopy } from '@/i18n/board-admin-copy';
import { boardApi } from '@/lib/board-api';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import { resolveErrorDescriptor } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { COMPONENT_RADIUS, RADIUS, SPACING } from '@/theme/tokens';
import {
  BOARD_LIMITS,
  type BoardCustomFieldResponse,
  type CustomFieldType,
} from '@/types/board';

export interface BoardCustomFieldsScreenProps {
  boardId: string;
  userRole?: string | null;
  onBack?: () => void;
  testID?: string;
}

const DISPLAY_FIELD_TYPES: readonly CustomFieldType[] = [
  'SELECT',
  'NUMBER',
  'DATE',
  'TEXT',
] as const;

function isRestrictedRole(role: string | null | undefined): boolean {
  if (!role) {
    return false;
  }
  const normalized = role.trim().toUpperCase();
  return normalized === 'MEMBER' || normalized === 'VIEWER';
}

function fieldTypeTone(fieldType: CustomFieldType): BadgeTone {
  switch (fieldType) {
    case 'SELECT':
      return 'violet';
    case 'NUMBER':
      return 'info';
    case 'DATE':
      return 'brand';
    case 'TEXT':
      return 'neutral';
  }
}

function fieldTypeDescription(field: BoardCustomFieldResponse, copy: BoardAdminCopy): string {
  switch (field.fieldType) {
    case 'SELECT': {
      const count = field.options?.length ?? 0;
      return copy.customFields.optionCount(count);
    }
    case 'NUMBER':
      return copy.customFields.numberDescription;
    case 'DATE':
      return copy.customFields.dateDescription;
    case 'TEXT':
      return copy.customFields.textDescription(BOARD_LIMITS.MAX_CUSTOM_FIELD_TEXT_LENGTH);
  }
}

function fieldTypeHint(fieldType: CustomFieldType, copy: BoardAdminCopy): string {
  switch (fieldType) {
    case 'SELECT':
      return copy.customFields.selectHint(BOARD_LIMITS.MAX_CUSTOM_FIELD_OPTIONS);
    case 'NUMBER':
      return copy.customFields.numberHint;
    case 'DATE':
      return copy.customFields.dateHint;
    case 'TEXT':
      return copy.customFields.textHint(BOARD_LIMITS.MAX_CUSTOM_FIELD_TEXT_LENGTH);
  }
}

function formatCustomFieldError(error: unknown, fallback: string, copy: BoardAdminCopy): string {
  if (error instanceof ApiError) {
    if (error.code === 'CUSTOM_FIELD_FORBIDDEN' || error.status === 403) {
      return copy.customFields.forbidden;
    }
    if (error.code === 'CUSTOM_FIELD_LIMIT_REACHED') {
      return copy.customFields.limitReached;
    }
  }
  return resolveErrorDescriptor(error)?.message ?? fallback;
}

export function BoardCustomFieldsScreen({
  boardId,
  userRole,
  onBack,
  testID = 'board-custom-fields-screen',
}: BoardCustomFieldsScreenProps) {
  const copy = useBoardAdminCopy();
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((state) => state.user?.id ?? null);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [editingField, setEditingField] = useState<BoardCustomFieldResponse | null>(null);
  const [fieldName, setFieldName] = useState('');
  const [fieldType, setFieldType] = useState<CustomFieldType>('TEXT');
  const [required, setRequired] = useState(false);
  const [selectOptions, setSelectOptions] = useState<string[]>([]);
  const [optionInput, setOptionInput] = useState('');
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [deletingField, setDeletingField] = useState<BoardCustomFieldResponse | null>(null);

  useEffect(() => {
    if (!boardId) {
      return;
    }
    return subscribeToBoardRealtime(queryClient, boardId, {
      onBoardDeleted: () => {
        onBack?.();
      },
    });
  }, [boardId, onBack, queryClient]);

  const fieldsQuery = useQuery({
    queryKey: queryKeys.boards.customFields(boardId),
    queryFn: ({ signal }) => boardApi.listBoardCustomFields(boardId, signal),
    enabled: Boolean(boardId),
  });

  const boardQuery = useQuery({
    queryKey: queryKeys.boards.detail(boardId),
    queryFn: ({ signal }) => boardApi.getBoard(boardId, signal),
    enabled: Boolean(boardId) && userRole === undefined,
    retry: false,
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.workspaces.membersSearch(
      boardQuery.data?.workspaceId ?? '',
      '',
      0,
      100,
    ),
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(
        boardQuery.data!.workspaceId,
        { page: 0, size: 100 },
        signal,
      ),
    enabled:
      userRole === undefined &&
      Boolean(boardQuery.data?.workspaceId) &&
      Boolean(currentUserId),
    staleTime: 60_000,
    retry: false,
  });

  const resolvedRole = (() => {
    if (userRole !== undefined) {
      return userRole;
    }
    if (!currentUserId || !membersQuery.data?.items) {
      return null;
    }
    return membersQuery.data.items.find((m) => m.userId === currentUserId)?.role ?? null;
  })();

  const isReadOnly = isRestrictedRole(resolvedRole);
  const fields = fieldsQuery.data ?? [];
  const isAtLimit = fields.length >= BOARD_LIMITS.MAX_CUSTOM_FIELDS_PER_BOARD;

  const createMutation = useMutation({
    mutationFn: (payload: {
      name: string;
      fieldType: CustomFieldType;
      required: boolean;
      options?: string[];
    }) =>
      boardApi.createBoardCustomField(boardId, {
        name: payload.name,
        fieldType: payload.fieldType,
        required: payload.required,
        ...(payload.fieldType === 'SELECT' ? { options: payload.options ?? [] } : {}),
      }),
    onSuccess: () => {
      setSheetVisible(false);
      setSheetError(null);
      setFeedbackError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.customFields(boardId) });
    },
    onError: (error) => {
      setSheetError(formatCustomFieldError(error, copy.customFields.createFailed, copy));
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: {
      fieldId: string;
      name: string;
      fieldType: CustomFieldType;
      required: boolean;
      options?: string[] | null;
    }) =>
      boardApi.updateBoardCustomField(boardId, payload.fieldId, {
        name: payload.name,
        fieldType: payload.fieldType,
        required: payload.required,
        ...(payload.fieldType === 'SELECT' ? { options: payload.options ?? [] } : {}),
      }),
    onSuccess: () => {
      setSheetVisible(false);
      setEditingField(null);
      setSheetError(null);
      setFeedbackError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.customFields(boardId) });
    },
    onError: (error) => {
      setSheetError(formatCustomFieldError(error, copy.customFields.updateFailed, copy));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (fieldId: string) => boardApi.deleteBoardCustomField(boardId, fieldId),
    onSuccess: () => {
      setDeletingField(null);
      setFeedbackError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.customFields(boardId) });
    },
    onError: (error) => {
      setDeletingField(null);
      setFeedbackError(formatCustomFieldError(error, copy.customFields.deleteFailed, copy));
    },
  });

  const openCreateSheet = () => {
    if (isAtLimit || isReadOnly) {
      return;
    }
    setEditingField(null);
    setFieldName('');
    setFieldType('SELECT');
    setRequired(false);
    setSelectOptions([]);
    setOptionInput('');
    setSheetError(null);
    setSheetVisible(true);
  };

  const openEditSheet = (field: BoardCustomFieldResponse) => {
    setEditingField(field);
    setFieldName(field.name);
    setFieldType(field.fieldType);
    setRequired(field.required);
    setSelectOptions(field.options ? [...field.options] : []);
    setOptionInput('');
    setSheetError(null);
    setSheetVisible(true);
  };

  const handleAddOption = () => {
    const trimmed = optionInput.trim();
    if (trimmed.length === 0) {
      setSheetError(copy.customFields.optionRequired);
      return;
    }
    if (trimmed.length > BOARD_LIMITS.MAX_CUSTOM_FIELD_OPTION_LENGTH) {
      setSheetError(copy.customFields.optionTooLong(BOARD_LIMITS.MAX_CUSTOM_FIELD_OPTION_LENGTH));
      return;
    }
    if (selectOptions.length >= BOARD_LIMITS.MAX_CUSTOM_FIELD_OPTIONS) {
      setSheetError(copy.customFields.optionLimit(BOARD_LIMITS.MAX_CUSTOM_FIELD_OPTIONS));
      return;
    }
    const lower = trimmed.toLowerCase();
    if (selectOptions.some((opt) => opt.trim().toLowerCase() === lower)) {
      setSheetError(copy.customFields.optionDuplicate);
      return;
    }
    setSheetError(null);
    setSelectOptions((prev) => [...prev, trimmed]);
    setOptionInput('');
  };

  const handleRemoveOption = (index: number) => {
    setSelectOptions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmitSheet = () => {
    const trimmedName = fieldName.trim();
    if (trimmedName.length === 0) {
      setSheetError(copy.customFields.nameRequired);
      return;
    }

    let cleanedOptions: string[] | undefined;
    if (fieldType === 'SELECT') {
      const seen = new Set<string>();
      const deduped: string[] = [];
      for (const opt of selectOptions) {
        const trimmedOpt = opt.trim();
        if (trimmedOpt.length === 0) {
          continue;
        }
        const key = trimmedOpt.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          deduped.push(trimmedOpt);
        }
      }
      if (deduped.length === 0) {
        setSheetError(copy.customFields.selectNeedsOption);
        return;
      }
      cleanedOptions = deduped;
    }

    setSheetError(null);

    if (editingField) {
      updateMutation.mutate({
        fieldId: editingField.id,
        name: trimmedName,
        fieldType,
        required,
        options: cleanedOptions,
      });
    } else {
      createMutation.mutate({
        name: trimmedName,
        fieldType,
        required,
        options: cleanedOptions,
      });
    }
  };

  const isSaving = createMutation.isPending || updateMutation.isPending;
  const screenTitle = copy.customFields.titleCount(fields.length, BOARD_LIMITS.MAX_CUSTOM_FIELDS_PER_BOARD);
  const loadError = fieldsQuery.error ? resolveErrorDescriptor(fieldsQuery.error) : null;

  const pullRefresh = usePullRefresh(fieldsQuery.isRefetching, () => fieldsQuery.refetch());

  if (!boardId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
        <TopAppBar variant="subpage" title={copy.customFields.titleEmpty} onBack={onBack} />
        <View style={styles.centeredState}>
          <AppText variant="bodyMedium" tone="muted">
            {copy.common.invalidBoardId}
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
      <TopAppBar variant="subpage" title={screenTitle} onBack={onBack} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.content,
          { paddingBottom: SPACING['3xl'] },
        ]}>
        {isReadOnly ? (
          <View
            testID={`${testID}-readonly-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="Lock" size={16} color={colors.warningFg} />
            <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
              {copy.customFields.readOnly}
            </AppText>
          </View>
        ) : null}

        {isAtLimit ? (
          <View
            testID={`${testID}-limit-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
            <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
              {copy.customFields.limitReached}
            </AppText>
          </View>
        ) : null}

        {feedbackError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-error-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
            <AppText
              variant="bodySmall"
              color={colors.dangerFg}
              selectable
              style={styles.flexOne}>
              {feedbackError}
            </AppText>
          </View>
        ) : null}

        {fieldsQuery.isLoading ? (
          <View style={styles.centeredState}>
            <ActivityIndicator color={colors.brandPrimary} />
            <AppText variant="bodySmall" tone="muted">
              {copy.customFields.loading}
            </AppText>
          </View>
        ) : loadError ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.banner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
            <View style={styles.flexOne}>
              <AppText variant="cardTitle" color={colors.dangerFg}>
                {loadError.title}
              </AppText>
              <AppText variant="bodySmall" color={colors.dangerFg} selectable>
                {loadError.message}
              </AppText>
            </View>
            <Button
              variant="secondary"
              size="sm"
              label={copy.common.retry}
              onPress={() => void fieldsQuery.refetch()}
            />
          </View>
        ) : fields.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <Icon name="CheckSquare" size={28} color={colors.textMuted} />
            <AppText variant="bodyMedium" tone="muted">
              {copy.customFields.empty}
            </AppText>
          </View>
        ) : (
          <View testID={`${testID}-list`} style={styles.listStack}>
            {fields.map((field) => (
              <View
                key={field.id}
                testID={`${testID}-item-${field.id}`}
                style={[
                  styles.fieldCard,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                ]}>
                <View style={styles.fieldInfo}>
                  <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                    {field.name}
                  </AppText>
                  <View style={styles.badgeRow}>
                    <Badge
                      label={field.fieldType}
                      tone={fieldTypeTone(field.fieldType)}
                      size="sm"
                    />
                    {field.required ? (
                      <Badge label={copy.customFields.required} tone="warning" size="sm" />
                    ) : (
                      <Badge label={copy.customFields.optional} tone="neutral" size="sm" />
                    )}
                  </View>
                  <AppText variant="microCaption" tone="muted">
                    {fieldTypeDescription(field, copy)}
                  </AppText>
                </View>

                {!isReadOnly ? (
                  <View style={styles.rowActions}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={copy.customFields.editField(field.name)}
                      onPress={() => openEditSheet(field)}
                      testID={`${testID}-edit-${field.id}`}
                      style={({ pressed }) => [
                        styles.iconActionBtn,
                        pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
                      ]}>
                      <Icon name="Settings" size={16} color={colors.textSecondary} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={copy.customFields.deleteField(field.name)}
                      onPress={() => setDeletingField(field)}
                      testID={`${testID}-delete-${field.id}`}
                      style={({ pressed }) => [
                        styles.iconActionBtn,
                        pressed ? { backgroundColor: colors.dangerBg } : null,
                      ]}>
                      <Icon name="Trash" size={16} color={colors.dangerFg} />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Sticky Footer Create CTA */}
      <View
        style={[
          styles.stickyFooter,
          {
            backgroundColor: colors.bgCanvas,
            borderTopColor: colors.borderSubtle,
            paddingBottom: Math.max(insets.bottom, SPACING.lg),
          },
        ]}>
        <Button
          variant="primary"
          size="lg"
          fullWidth
          leftIcon="Plus"
          label={copy.customFields.addCta}
          disabled={isAtLimit || isReadOnly}
          onPress={openCreateSheet}
          testID={`${testID}-create-button`}
        />
      </View>

      {/* Add / Edit Custom Field Sheet */}
      <BottomSheetShell
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        title={editingField ? copy.customFields.editTitle : copy.customFields.addTitle}
        testID={`${testID}-sheet`}
        footer={
          <Button
            variant="primary"
            size="lg"
            fullWidth
            label={editingField ? copy.common.saveChanges : copy.customFields.createCta}
            loading={isSaving}
            disabled={isSaving}
            onPress={handleSubmitSheet}
            testID={`${testID}-sheet-submit`}
          />
        }>
        {sheetError ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-sheet-error`}
            style={[
              styles.banner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
            <AppText variant="bodySmall" color={colors.dangerFg} style={styles.flexOne}>
              {sheetError}
            </AppText>
          </View>
        ) : null}

        <InputField
          label={copy.customFields.nameLabel}
          placeholder={copy.customFields.namePlaceholder}
          value={fieldName}
          onChangeText={setFieldName}
          surfaceVariant="surface"
          testID={`${testID}-sheet-name-input`}
        />

        <View style={styles.typeSection}>
          <AppText variant="labelSmall" tone="secondary">
            {copy.customFields.typeLabel}
          </AppText>
          <View style={styles.typeChipRow}>
            {DISPLAY_FIELD_TYPES.map((typeOption) => {
              const selected = fieldType === typeOption;
              return (
                <Pressable
                  key={typeOption}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setFieldType(typeOption);
                    setSheetError(null);
                  }}
                  testID={`${testID}-type-${typeOption}`}
                  style={[
                    styles.typeChip,
                    {
                      backgroundColor: selected
                        ? colors.brandPrimarySubtle
                        : colors.bgSurface,
                      borderColor: selected
                        ? colors.brandPrimary
                        : colors.borderSubtle,
                    },
                  ]}>
                  <AppText
                    variant="labelSmall"
                    color={selected ? colors.brandPrimary : colors.textSecondary}>
                    {typeOption}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <AppText variant="microCaption" tone="muted">
            {fieldTypeHint(fieldType, copy)}
          </AppText>
        </View>

        {fieldType === 'SELECT' ? (
          <View style={styles.optionsSection}>
            <AppText variant="labelSmall" tone="secondary">
              {copy.customFields.optionsHeading}{selectOptions.length}/{BOARD_LIMITS.MAX_CUSTOM_FIELD_OPTIONS})
            </AppText>
            <View style={styles.optionAddRow}>
              <View style={styles.flexOne}>
                <InputField
                  placeholder={copy.customFields.optionPlaceholder}
                  value={optionInput}
                  onChangeText={setOptionInput}
                  maxLength={BOARD_LIMITS.MAX_CUSTOM_FIELD_OPTION_LENGTH}
                  surfaceVariant="surface"
                  onSubmitEditing={handleAddOption}
                  returnKeyType="done"
                  testID={`${testID}-option-input`}
                />
              </View>
              <Button
                variant="secondary"
                size="md"
                label={copy.common.add}
                onPress={handleAddOption}
                testID={`${testID}-option-add-button`}
                style={styles.optionAddButton}
              />
            </View>

            {selectOptions.length > 0 ? (
              <View style={styles.optionChipList}>
                {selectOptions.map((opt, idx) => (
                  <View
                    key={`${opt}-${idx}`}
                    style={[
                      styles.optionChip,
                      {
                        backgroundColor: colors.bgSurface,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <AppText variant="bodySmall" tone="primary" numberOfLines={1}>
                      {opt}
                    </AppText>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={copy.customFields.removeOption(opt)}
                      onPress={() => handleRemoveOption(idx)}
                      testID={`${testID}-option-remove-${idx}`}>
                      <Icon name="X" size={14} color={colors.textMuted} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        <View
          style={[
            styles.toggleCard,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <View style={styles.flexOne}>
            <AppText variant="cardTitle" tone="primary">
              {copy.customFields.required}
            </AppText>
            <AppText variant="microCaption" tone="muted">
              {copy.customFields.requiredHint}
            </AppText>
          </View>
          <ToggleSwitch
            value={required}
            onValueChange={setRequired}
            accessibilityLabel={copy.customFields.requiredToggleLabel}
            testID={`${testID}-required-toggle`}
          />
        </View>
      </BottomSheetShell>

      {/* Delete Confirm Dialog */}
      <ModalDialogShell
        visible={deletingField !== null}
        title={copy.customFields.deleteTitle}
        body={
          deletingField
            ? copy.customFields.deleteBody(deletingField.name)
            : undefined
        }
        tone="danger"
        cancelLabel={copy.common.cancel}
        confirmLabel={copy.customFields.deleteCta}
        confirmLoading={deleteMutation.isPending}
        onCancel={() => setDeletingField(null)}
        onConfirm={() => {
          if (deletingField) {
            deleteMutation.mutate(deletingField.id);
          }
        }}
        testID={`${testID}-delete-dialog`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  listStack: {
    gap: SPACING.sm,
  },
  fieldCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  fieldInfo: {
    flex: 1,
    gap: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
  typeSection: {
    gap: SPACING.xs,
  },
  typeChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  typeChip: {
    minHeight: 34,
    paddingHorizontal: SPACING.md,
    borderRadius: COMPONENT_RADIUS.chip,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsSection: {
    gap: SPACING.sm,
  },
  optionAddRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  optionAddButton: {
    minHeight: 46,
  },
  optionChipList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.md,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  emptyCard: {
    padding: SPACING['2xl'],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  centeredState: {
    paddingVertical: SPACING['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
});
