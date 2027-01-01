import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useAgileCopy } from '@/i18n/agile-copy';
import { useEnumLabels } from '@/i18n/enum-labels';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import { AUTOMATION_LIMITS, type TaskTemplateResponse } from '@/types/automation';
import {
  STORY_POINT_OPTIONS,
  TASK_ISSUE_TYPES,
  TASK_PRIORITIES,
  type TaskIssueType,
  type TaskPriority,
} from '@/types/board';

export interface TaskTemplateSubmitPayload {
  templateId: string | null;
  name: string;
  descriptionTemplate: string | null;
  defaultIssueType: TaskIssueType;
  defaultPriority: TaskPriority;
  defaultStoryPoints: number | null;
  checklistItems: string[];
}

export interface TaskTemplateEditorSheetProps {
  visible: boolean;
  template: TaskTemplateResponse | null;
  readOnly?: boolean;
  submitting?: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (payload: TaskTemplateSubmitPayload) => void;
  testID?: string;
}

/** `MOD-34` Task Template Editor Sheet (inline checklist add/remove, max 20 items). */
export function TaskTemplateEditorSheet(props: TaskTemplateEditorSheetProps) {
  if (!props.visible) {
    return null;
  }
  const sessionKey = props.template
    ? `edit-${props.template.id}-${props.template.updatedAt}`
    : 'create';
  return <TaskTemplateEditorSheetContent key={sessionKey} {...props} />;
}

function TaskTemplateEditorSheetContent({
  visible,
  template,
  readOnly = false,
  submitting = false,
  serverError = null,
  onClose,
  onSubmit,
  testID = 'task-template-editor-sheet',
}: TaskTemplateEditorSheetProps) {
  const { colors } = useDevFlowTheme();
  const copy = useAgileCopy();
  const enumLabels = useEnumLabels();

  const [name, setName] = useState(template?.name ?? '');
  const [description, setDescription] = useState(template?.descriptionTemplate ?? '');
  const [issueType, setIssueType] = useState<TaskIssueType>(
    template?.defaultIssueType ?? 'TASK',
  );
  const [priority, setPriority] = useState<TaskPriority>(
    template?.defaultPriority ?? 'MEDIUM',
  );
  const [storyPoints, setStoryPoints] = useState<number | null>(
    template?.defaultStoryPoints ?? null,
  );
  const [checklist, setChecklist] = useState<string[]>(() => [
    ...(template?.checklistItems ?? []),
  ]);
  const [draftItem, setDraftItem] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const isBuiltIn = Boolean(template?.builtIn);
  const effectiveReadOnly = readOnly || isBuiltIn;

  const handleAddChecklistItem = () => {
    if (effectiveReadOnly) return;
    const trimmed = draftItem.trim();
    if (trimmed.length === 0) return;
    if (checklist.length >= AUTOMATION_LIMITS.MAX_TEMPLATE_CHECKLIST_ITEMS) {
      setValidationError(copy.automation.validationChecklistLimit);
      return;
    }
    if (Array.from(trimmed).length > AUTOMATION_LIMITS.MAX_TEMPLATE_CHECKLIST_ITEM_LENGTH) {
      setValidationError(copy.automation.validationChecklistItemTooLong);
      return;
    }
    setChecklist((prev) => [...prev, trimmed]);
    setDraftItem('');
    setValidationError(null);
  };

  const handleRemoveChecklistItem = (index: number) => {
    if (effectiveReadOnly) return;
    setChecklist((prev) => prev.filter((_, idx) => idx !== index));
    if (validationError) setValidationError(null);
  };

  const handleSave = () => {
    if (effectiveReadOnly) return;
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setValidationError(copy.automation.validationTemplateNameRequired);
      return;
    }
    if (checklist.length > AUTOMATION_LIMITS.MAX_TEMPLATE_CHECKLIST_ITEMS) {
      setValidationError(copy.automation.validationChecklistLimit);
      return;
    }
    setValidationError(null);
    onSubmit({
      templateId: template?.id ?? null,
      name: trimmedName,
      descriptionTemplate: description.trim().length > 0 ? description.trim() : null,
      defaultIssueType: issueType,
      defaultPriority: priority,
      defaultStoryPoints: storyPoints,
      checklistItems: checklist,
    });
  };

  const atChecklistCap =
    checklist.length >= AUTOMATION_LIMITS.MAX_TEMPLATE_CHECKLIST_ITEMS;
  const errorText = validationError ?? serverError;

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={
        isBuiltIn
          ? copy.automation.templateViewTitle
          : template
            ? copy.automation.templateEditTitle
            : copy.automation.templateCreateTitle
      }
      testID={testID}
      footer={
        effectiveReadOnly ? (
          <Button
            variant="secondary"
            label={copy.common.close}
            onPress={onClose}
            fullWidth
            testID={`${testID}-close-btn`}
          />
        ) : (
          <View style={styles.footerRow}>
            <Button
              variant="secondary"
              label={copy.common.cancel}
              onPress={onClose}
              disabled={submitting}
              style={styles.flexOne}
              testID={`${testID}-cancel`}
            />
            <Button
              variant="primary"
              label={copy.automation.saveTemplate}
              onPress={handleSave}
              loading={submitting}
              style={styles.flexOne}
              testID={`${testID}-save`}
            />
          </View>
        )
      }>
      {isBuiltIn ? (
        <Badge
          label={copy.automation.builtInBadge}
          tone="info"
          size="md"
          testID={`${testID}-builtin-badge`}
        />
      ) : null}

      {errorText ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[
            styles.errorBox,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="labelSmall" color={colors.dangerFg} style={styles.flexOne}>
            {errorText}
          </AppText>
        </View>
      ) : null}

      <InputField
        label={copy.automation.templateNameLabel}
        placeholder={copy.automation.templateNamePlaceholder}
        value={name}
        onChangeText={setName}
        disabled={effectiveReadOnly}
        maxLength={AUTOMATION_LIMITS.MAX_TEMPLATE_NAME_LENGTH}
        surfaceVariant="surface"
        testID={`${testID}-name-input`}
      />

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.issueTypeLabel}
        </AppText>
        <View style={styles.chipRow}>
          {TASK_ISSUE_TYPES.map((t) => {
            const active = issueType === t;
            return (
              <Pressable
                key={t}
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled: effectiveReadOnly }}
                disabled={effectiveReadOnly}
                onPress={() => setIssueType(t)}
                testID={`${testID}-type-${t}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {enumLabels.issueType(t)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.priorityLabel}
        </AppText>
        <View style={styles.chipRow}>
          {TASK_PRIORITIES.map((p) => {
            const active = priority === p;
            return (
              <Pressable
                key={p}
                accessibilityRole="button"
                accessibilityState={{ selected: active, disabled: effectiveReadOnly }}
                disabled={effectiveReadOnly}
                onPress={() => setPriority(p)}
                testID={`${testID}-priority-${p}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {enumLabels.priority(p)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.storyPointsLabel}
        </AppText>
        <View style={styles.chipRow}>
          <Pressable
            accessibilityRole="button"
            disabled={effectiveReadOnly}
            onPress={() => setStoryPoints(null)}
            style={[
              styles.chip,
              {
                backgroundColor:
                  storyPoints === null ? colors.brandPrimarySubtle : colors.bgSurface,
                borderColor:
                  storyPoints === null ? colors.brandPrimary : colors.borderSubtle,
              },
            ]}>
            <AppText
              variant="microCaption"
              color={storyPoints === null ? colors.brandPrimary : colors.textSecondary}>
              {copy.common.none}
            </AppText>
          </Pressable>
          {STORY_POINT_OPTIONS.map((pt) => {
            const active = storyPoints === pt;
            return (
              <Pressable
                key={pt}
                accessibilityRole="button"
                disabled={effectiveReadOnly}
                onPress={() => setStoryPoints(pt)}
                testID={`${testID}-points-${pt}`}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.brandPrimarySubtle : colors.bgSurface,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {pt}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <InputField
        label={copy.automation.templateDescLabel}
        placeholder={copy.automation.templateDescPlaceholder}
        value={description}
        onChangeText={setDescription}
        disabled={effectiveReadOnly}
        multiline
        numberOfLines={4}
        surfaceVariant="surface"
        inputStyle={styles.descInput}
        testID={`${testID}-desc-input`}
      />

      {/* Checklist items (max 20) */}
      <View style={styles.group}>
        <AppText variant="labelSmall" tone="secondary" testID={`${testID}-checklist-counter`}>
          {copy.automation.checklistLabel(
            checklist.length,
            AUTOMATION_LIMITS.MAX_TEMPLATE_CHECKLIST_ITEMS,
          )}
        </AppText>

        {!effectiveReadOnly ? (
          <View style={styles.addRow}>
            <View style={styles.flexOne}>
              <InputField
                placeholder={copy.automation.checklistPlaceholder}
                value={draftItem}
                onChangeText={setDraftItem}
                disabled={atChecklistCap}
                maxLength={AUTOMATION_LIMITS.MAX_TEMPLATE_CHECKLIST_ITEM_LENGTH}
                onSubmitEditing={handleAddChecklistItem}
                surfaceVariant="surface"
                testID={`${testID}-checklist-input`}
              />
            </View>
            <Button
              variant="secondary"
              size="md"
              label={copy.automation.checklistAdd}
              disabled={atChecklistCap || draftItem.trim().length === 0}
              onPress={handleAddChecklistItem}
              testID={`${testID}-checklist-add`}
            />
          </View>
        ) : null}

        {atChecklistCap && !effectiveReadOnly ? (
          <AppText
            variant="microCaption"
            tone="warning"
            testID={`${testID}-checklist-max-warning`}>
            {copy.automation.checklistMaxReached}
          </AppText>
        ) : null}

        {checklist.map((item, idx) => (
          <View
            key={`${idx}-${item}`}
            testID={`${testID}-checklist-item-${idx}`}
            style={[
              styles.checklistRow,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="CheckSquare" size={16} color={colors.textMuted} />
            <AppText variant="bodySmall" tone="primary" style={styles.flexOne}>
              {item}
            </AppText>
            {!effectiveReadOnly ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${copy.common.delete} ${item}`}
                onPress={() => handleRemoveChecklistItem(idx)}
                testID={`${testID}-checklist-remove-${idx}`}
                style={styles.removeBtn}>
                <Icon name="X" size={16} color={colors.dangerFg} />
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  group: {
    gap: SPACING.xs,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  descInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  addRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  checklistRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
  },
  removeBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
