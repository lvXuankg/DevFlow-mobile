import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AiProposalStatus } from '@/components/ai-chat/ai-proposal-status';
import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useAiToolsCopy } from '@/i18n/ai-tools-copy';
import { requestChecklistProposal, saveReviewedChecklist, useAiProposal } from '@/lib/ai-tools-api';
import { getErrorMessage } from '@/lib/error-messages';
import { useLocaleStore } from '@/stores/locale-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import { AI_TOOLS_LIMITS } from '@/types/ai-tools';

interface AiChecklistSheetProps {
  taskId: string;
  /** How many more items the task accepts. */
  remainingSlots: number;
  /** Called after every save attempt that may have changed the checklist. */
  onChanged: () => void;
  onClose: () => void;
  testID?: string;
}

interface DraftItem {
  id: number;
  title: string;
  selected: boolean;
}

/** Mounted only while open: opening the sheet is what asks for suggestions. */
export function AiChecklistSheet({
  taskId,
  remainingSlots,
  onChanged,
  onClose,
  testID = 'ai-checklist',
}: AiChecklistSheetProps) {
  const copy = useAiToolsCopy();
  const locale = useLocaleStore((state) => state.locale);
  const { colors } = useDevFlowTheme();
  const query = useAiProposal('checklist', taskId, requestChecklistProposal);

  // `null` until the user touches the proposal; then this is the reviewed version.
  const [reviewed, setReviewed] = useState<DraftItem[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const ready = !query.isFetching && !query.isError;
  const items: DraftItem[] =
    reviewed ??
    (ready ? (query.data?.items ?? []) : [])
      .slice(0, AI_TOOLS_LIMITS.MAX_CHECKLIST_SUGGESTIONS)
      .map((title, index) => ({ id: index, title, selected: index < remainingSlots }));

  const chosen = [
    ...new Set(
      items
        .filter((item) => item.selected)
        .map((item) => item.title.trim())
        .filter((title) => title.length > 0),
    ),
  ];
  const overLimit = chosen.length > remainingSlots;

  const patch = (id: number, change: Partial<DraftItem>) => {
    setSaveError(null);
    setReviewed(items.map((item) => (item.id === id ? { ...item, ...change } : item)));
  };

  const regenerate = () => {
    setReviewed(null);
    setSaveError(null);
    void query.refetch();
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    const result = await saveReviewedChecklist(taskId, chosen);
    onChanged();
    setSaving(false);
    if (result.failed.length === 0) {
      onClose();
      return;
    }
    // Keep only what still needs saving, so a retry cannot add the rest twice.
    const done = new Set(result.saved);
    setReviewed(items.filter((item) => !done.has(item.title.trim())));
    const reason = getErrorMessage(result.error, locale) ?? copy.genericError;
    setSaveError(
      result.saved.length > 0
        ? `${copy.checklist.partial(result.saved.length, result.failed.length)} ${reason}`
        : reason,
    );
  };

  return (
    <BottomSheetShell
      visible
      onClose={onClose}
      title={copy.checklist.title}
      subtitle={copy.checklist.subtitle}
      closeAccessibilityLabel={copy.close}
      dismissOnBackdropPress={!saving}
      testID={testID}
      footer={
        ready ? (
          <View style={styles.footer}>
            {saveError || overLimit ? (
              <AppText
                selectable
                accessibilityRole="alert"
                variant="bodySmall"
                tone="danger"
                testID={`${testID}-save-error`}>
                {saveError ?? copy.checklist.slotsLeft(remainingSlots)}
              </AppText>
            ) : null}
            <Button
              label={copy.checklist.save(chosen.length)}
              size="lg"
              fullWidth
              loading={saving}
              disabled={saving || chosen.length === 0 || overLimit}
              onPress={() => void save()}
              testID={`${testID}-save`}
            />
            <Button
              label={copy.regenerate}
              variant="ghost"
              size="sm"
              fullWidth
              disabled={saving}
              onPress={regenerate}
              testID={`${testID}-regenerate`}
            />
          </View>
        ) : null
      }>
      <AiProposalStatus
        loading={query.isFetching}
        loadingLabel={copy.checklist.loading}
        error={query.error}
        onRetry={() => void query.refetch()}
        testID={testID}
      />
      {items.map((item, index) => (
        <View key={item.id} style={styles.row}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.selected, disabled: saving }}
            accessibilityLabel={copy.checklist.select(index + 1)}
            disabled={saving}
            hitSlop={10}
            onPress={() => patch(item.id, { selected: !item.selected })}
            testID={`${testID}-select-${item.id}`}
            style={[
              styles.checkbox,
              {
                borderColor: item.selected ? colors.brandPrimary : colors.borderStrong,
                backgroundColor: item.selected ? colors.brandPrimarySubtle : 'transparent',
              },
            ]}>
            {item.selected ? <Icon name="Check" size={16} color={colors.brandPrimary} /> : null}
          </Pressable>
          <View style={styles.flex}>
            <InputField
              label={copy.checklist.itemLabel(index + 1)}
              value={item.title}
              onChangeText={(title) => patch(item.id, { title })}
              maxLength={AI_TOOLS_LIMITS.MAX_CHECKLIST_TITLE_LENGTH}
              multiline
              textAlignVertical="top"
              disabled={saving}
              surfaceVariant="surface"
              testID={`${testID}-title-${item.id}`}
            />
          </View>
        </View>
      ))}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  footer: { gap: SPACING.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACING.md },
  checkbox: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.sm,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
});
