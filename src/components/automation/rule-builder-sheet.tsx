import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import {
  validateRuleForm,
  type ActionDraftValues,
  type TriggerDraftValues,
} from '@/components/automation/automation-helpers';
import { BottomSheetShell } from '@/components/molecules';
import {
  AppText,
  Button,
  Icon,
  InputField,
  ToggleSwitch,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useAgileCopy } from '@/i18n/agile-copy';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import {
  AUTOMATION_ACTION_TYPES,
  AUTOMATION_LIMITS,
  AUTOMATION_TRIGGER_TYPES,
  type AutomationActionConfig,
  type AutomationActionType,
  type AutomationTriggerConfig,
  type AutomationTriggerType,
  type BoardAutomationRuleResponse,
} from '@/types/automation';
import {
  COLUMN_STATUS_CATEGORIES,
  TASK_PRIORITIES,
  type BoardLabelResponse,
  type ColumnResponse,
} from '@/types/board';
import type { WorkspaceMemberSummary } from '@/types/task';

export interface RuleBuilderSubmitPayload {
  ruleId: string | null;
  name: string;
  enabled: boolean;
  triggerType: AutomationTriggerType;
  triggerConfig: AutomationTriggerConfig;
  actionType: AutomationActionType;
  actionConfig: AutomationActionConfig;
}

export interface RuleBuilderSheetProps {
  visible: boolean;
  rule: BoardAutomationRuleResponse | null;
  existingRuleCount: number;
  columns: readonly ColumnResponse[];
  labels: readonly BoardLabelResponse[];
  members: readonly WorkspaceMemberSummary[];
  submitting?: boolean;
  serverError?: string | null;
  onClose: () => void;
  onSubmit: (payload: RuleBuilderSubmitPayload) => void;
  testID?: string;
}

/** `MOD-32` Butler-lite Automation Rule Builder Sheet (6 triggers × 5 actions). */
export function RuleBuilderSheet(props: RuleBuilderSheetProps) {
  if (!props.visible) {
    return null;
  }
  const sessionKey = props.rule ? `edit-${props.rule.id}-${props.rule.updatedAt}` : 'create';
  return <RuleBuilderSheetContent key={sessionKey} {...props} />;
}

function RuleBuilderSheetContent({
  visible,
  rule,
  existingRuleCount,
  columns,
  labels,
  members,
  submitting = false,
  serverError = null,
  onClose,
  onSubmit,
  testID = 'rule-builder-sheet',
}: RuleBuilderSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const copy = useAgileCopy();
  const priorityLabel = (priority: string) =>
    priority === 'URGENT'
      ? t('taskDetail.priority.urgent')
      : priority === 'HIGH'
        ? t('taskDetail.priority.high')
        : priority === 'LOW'
          ? t('taskDetail.priority.low')
          : t('taskDetail.priority.medium');

  const [name, setName] = useState(rule?.name ?? '');
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [triggerType, setTriggerType] = useState<AutomationTriggerType>(
    rule?.triggerType ?? 'TASK_CREATED',
  );
  const [triggerDraft, setTriggerDraft] = useState<TriggerDraftValues>(() =>
    rule
      ? {
          columnId: rule.triggerConfig?.columnId ?? null,
          statusCategory: rule.triggerConfig?.statusCategory ?? null,
          priority: rule.triggerConfig?.priority ?? null,
          assigneeId: rule.triggerConfig?.assigneeId ?? null,
        }
      : {
          columnId: columns[0]?.id ?? null,
          statusCategory: 'IN_REVIEW',
          priority: 'HIGH',
          assigneeId: null,
        },
  );
  const [actionType, setActionType] = useState<AutomationActionType>(
    rule?.actionType ?? 'SET_PRIORITY',
  );
  const [actionDraft, setActionDraft] = useState<ActionDraftValues>(() =>
    rule
      ? {
          columnId: rule.actionConfig?.columnId ?? null,
          priority: rule.actionConfig?.priority ?? null,
          assigneeId: rule.actionConfig?.assigneeId ?? null,
          labelId: rule.actionConfig?.labelId ?? null,
          content: rule.actionConfig?.content ?? '',
        }
      : {
          columnId: columns[0]?.id ?? null,
          priority: 'HIGH',
          assigneeId: members[0]?.userId ?? null,
          labelId: labels[0]?.id ?? null,
          content: '',
        },
  );
  const [validationError, setValidationError] = useState<string | null>(null);

  const existingLabelIds = useMemo(
    () => new Set(labels.map((l) => l.id)),
    [labels],
  );

  const isAtRuleLimit =
    !rule && existingRuleCount >= AUTOMATION_LIMITS.MAX_RULES_PER_BOARD;

  const handleSave = () => {
    if (isAtRuleLimit) {
      setValidationError(copy.automation.ruleLimitReached);
      return;
    }
    const result = validateRuleForm(
      {
        name,
        triggerType,
        triggerDraft,
        actionType,
        actionDraft,
        existingLabelIds,
      },
      copy,
    );
    if (!result.ok) {
      setValidationError(result.error);
      return;
    }
    setValidationError(null);
    onSubmit({
      ruleId: rule?.id ?? null,
      name: result.name,
      enabled,
      triggerType,
      triggerConfig: result.triggerConfig,
      actionType,
      actionConfig: result.actionConfig,
    });
  };

  const renderChip = (
    key: string,
    label: string,
    active: boolean,
    onPress: () => void,
    chipTestId: string,
  ) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={() => {
        setValidationError(null);
        onPress();
      }}
      testID={chipTestId}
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
        {label}
      </AppText>
    </Pressable>
  );

  const errorText = validationError ?? serverError;

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={
        rule
          ? copy.automation.ruleBuilderEditTitle
          : copy.automation.ruleBuilderCreateTitle
      }
      testID={testID}
      footer={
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
            label={copy.automation.saveRule}
            onPress={handleSave}
            loading={submitting}
            disabled={isAtRuleLimit}
            style={styles.flexOne}
            testID={`${testID}-save`}
          />
        </View>
      }>
      {isAtRuleLimit ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-limit-banner`}
          style={[
            styles.infoBox,
            { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
          ]}>
          <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
          <AppText variant="labelSmall" color={colors.warningFg} style={styles.flexOne}>
            {copy.automation.ruleLimitReached}
          </AppText>
        </View>
      ) : null}

      {errorText ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[
            styles.infoBox,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="labelSmall" color={colors.dangerFg} style={styles.flexOne}>
            {errorText}
          </AppText>
        </View>
      ) : null}

      <InputField
        label={copy.automation.ruleNameLabel}
        placeholder={copy.automation.ruleNamePlaceholder}
        value={name}
        onChangeText={(text) => {
          setName(text);
          if (validationError) setValidationError(null);
        }}
        maxLength={AUTOMATION_LIMITS.MAX_RULE_NAME_LENGTH}
        helperText={`${Array.from(name).length}/${AUTOMATION_LIMITS.MAX_RULE_NAME_LENGTH}`}
        surfaceVariant="surface"
        testID={`${testID}-name-input`}
      />

      <View style={styles.toggleRow}>
        <AppText variant="bodySmall" tone="primary">
          {copy.automation.ruleEnabledToggle}
        </AppText>
        <ToggleSwitch
          value={enabled}
          onValueChange={setEnabled}
          accessibilityLabel={copy.automation.ruleEnabledToggle}
          testID={`${testID}-enabled-toggle`}
        />
      </View>

      {/* Trigger Section */}
      <View style={styles.section}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.whenLabel} (Trigger)
        </AppText>
        <View style={styles.chipRow}>
          {AUTOMATION_TRIGGER_TYPES.map((t) =>
            renderChip(
              t,
              copy.automation.triggers[t] ?? t,
              triggerType === t,
              () => setTriggerType(t),
              `${testID}-trigger-${t}`,
            ),
          )}
        </View>

        {triggerType === 'TASK_MOVED_TO_COLUMN' ? (
          <View style={styles.subGroup}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.selectColumnLabel}
            </AppText>
            <View style={styles.chipRow}>
              {columns.map((col) =>
                renderChip(
                  col.id,
                  col.name,
                  triggerDraft.columnId === col.id,
                  () => setTriggerDraft((prev) => ({ ...prev, columnId: col.id })),
                  `${testID}-trigger-col-${col.id}`,
                ),
              )}
            </View>
          </View>
        ) : null}

        {triggerType === 'TASK_MOVED_TO_CATEGORY' ? (
          <View style={styles.subGroup}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.selectCategoryLabel}
            </AppText>
            <View style={styles.chipRow}>
              {COLUMN_STATUS_CATEGORIES.map((cat) =>
                renderChip(
                  cat,
                  cat,
                  triggerDraft.statusCategory === cat,
                  () => setTriggerDraft((prev) => ({ ...prev, statusCategory: cat })),
                  `${testID}-trigger-cat-${cat}`,
                ),
              )}
            </View>
          </View>
        ) : null}

        {triggerType === 'TASK_PRIORITY_CHANGED' ? (
          <View style={styles.subGroup}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.selectPriorityLabel}
            </AppText>
            <View style={styles.chipRow}>
              {TASK_PRIORITIES.map((p) =>
                renderChip(
                  p,
                  priorityLabel(p),
                  triggerDraft.priority === p,
                  () => setTriggerDraft((prev) => ({ ...prev, priority: p })),
                  `${testID}-trigger-priority-${p}`,
                ),
              )}
            </View>
          </View>
        ) : null}

        {triggerType === 'TASK_ASSIGNED' ? (
          <View style={styles.subGroup}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.selectAssigneeLabel}
            </AppText>
            <View style={styles.chipRow}>
              {renderChip(
                'any',
                copy.automation.optionalAnyAssignee,
                triggerDraft.assigneeId === null,
                () => setTriggerDraft((prev) => ({ ...prev, assigneeId: null })),
                `${testID}-trigger-assignee-any`,
              )}
              {members.map((m) =>
                renderChip(
                  m.userId,
                  m.fullName,
                  triggerDraft.assigneeId === m.userId,
                  () => setTriggerDraft((prev) => ({ ...prev, assigneeId: m.userId })),
                  `${testID}-trigger-assignee-${m.userId}`,
                ),
              )}
            </View>
          </View>
        ) : null}
      </View>

      {/* Action Section */}
      <View style={styles.section}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.automation.thenLabel} (Action)
        </AppText>
        <View style={styles.chipRow}>
          {AUTOMATION_ACTION_TYPES.map((a) =>
            renderChip(
              a,
              copy.automation.actions[a] ?? a,
              actionType === a,
              () => setActionType(a),
              `${testID}-action-${a}`,
            ),
          )}
        </View>

        {actionType === 'MOVE_TO_COLUMN' ? (
          <View style={styles.subGroup}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.selectColumnLabel}
            </AppText>
            <View style={styles.chipRow}>
              {columns.map((col) =>
                renderChip(
                  col.id,
                  col.name,
                  actionDraft.columnId === col.id,
                  () => setActionDraft((prev) => ({ ...prev, columnId: col.id })),
                  `${testID}-action-col-${col.id}`,
                ),
              )}
            </View>
          </View>
        ) : null}

        {actionType === 'SET_PRIORITY' ? (
          <View style={styles.subGroup}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.selectPriorityLabel}
            </AppText>
            <View style={styles.chipRow}>
              {TASK_PRIORITIES.map((p) =>
                renderChip(
                  p,
                  priorityLabel(p),
                  actionDraft.priority === p,
                  () => setActionDraft((prev) => ({ ...prev, priority: p })),
                  `${testID}-action-priority-${p}`,
                ),
              )}
            </View>
          </View>
        ) : null}

        {actionType === 'ASSIGN_USER' ? (
          <View style={styles.subGroup}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.selectAssigneeLabel}
            </AppText>
            <View style={styles.chipRow}>
              {members.map((m) =>
                renderChip(
                  m.userId,
                  m.fullName,
                  actionDraft.assigneeId === m.userId,
                  () => setActionDraft((prev) => ({ ...prev, assigneeId: m.userId })),
                  `${testID}-action-assignee-${m.userId}`,
                ),
              )}
            </View>
          </View>
        ) : null}

        {actionType === 'ADD_LABEL' ? (
          <View style={styles.subGroup}>
            <AppText variant="microCaption" tone="muted">
              {copy.automation.selectLabelLabel}
            </AppText>
            <View style={styles.chipRow}>
              {labels.map((lbl) =>
                renderChip(
                  lbl.id,
                  lbl.name,
                  actionDraft.labelId === lbl.id,
                  () => setActionDraft((prev) => ({ ...prev, labelId: lbl.id })),
                  `${testID}-action-label-${lbl.id}`,
                ),
              )}
            </View>
          </View>
        ) : null}

        {actionType === 'ADD_COMMENT' ? (
          <InputField
            label={copy.automation.commentContentLabel}
            placeholder={copy.automation.commentContentPlaceholder}
            value={actionDraft.content}
            onChangeText={(text) => {
              setActionDraft((prev) => ({ ...prev, content: text }));
              if (validationError) setValidationError(null);
            }}
            multiline
            numberOfLines={4}
            maxLength={AUTOMATION_LIMITS.MAX_COMMENT_LENGTH}
            helperText={`${Array.from(actionDraft.content).length}/${AUTOMATION_LIMITS.MAX_COMMENT_LENGTH}`}
            surfaceVariant="surface"
            inputStyle={styles.commentInput}
            testID={`${testID}-action-comment`}
          />
        ) : null}
      </View>

      {/* Loop guard note */}
      <View
        testID={`${testID}-loop-guard-note`}
        style={[
          styles.infoBox,
          { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
        ]}>
        <Icon name="ShieldCheck" size={16} color={colors.infoFg} />
        <AppText variant="microCaption" color={colors.infoFg} style={styles.flexOne}>
          {copy.automation.loopGuardNote}
        </AppText>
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
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
  },
  section: {
    gap: SPACING.sm,
  },
  subGroup: {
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
  commentInput: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
});
