import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AiBoardDraftSheet } from '@/components/board/ai-board-draft-sheet';
import { BottomSheetShell } from '@/components/molecules/bottom-sheet-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { InputField } from '@/components/ui/input-field';
import { AppText } from '@/components/ui/text';
import { useAiToolsCopy } from '@/i18n/ai-tools-copy';
import { boardApi } from '@/lib/board-api';
import { resolveErrorDescriptor } from '@/lib/error-messages';
import { isAbortError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';
import { BOARD_LIMITS } from '@/types/board';
import type { CreateBoardModalProps } from '@/types/phase3-contracts';

type BoardLayoutOption = 'four-columns' | 'empty';

export function CreateBoardModal({
  visible,
  onClose,
  workspaceId,
  workspaceName,
  onCreated,
  testID = 'create-board-modal',
}: CreateBoardModalProps) {
  const { colors } = useDevFlowTheme();
  const queryClient = useQueryClient();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [layout, setLayout] = useState<BoardLayoutOption>('four-columns');
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [aiDraftOpen, setAiDraftOpen] = useState(false);
  const aiCopy = useAiToolsCopy();

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!visible) {
      abortRef.current?.abort();
      abortRef.current = null;
    }
  }, [visible]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const resetForm = () => {
    setName('');
    setDescription('');
    setLayout('four-columns');
    setNameError(null);
    setSubmitError(null);
    setIsSubmitting(false);
  };

  const trimmedName = name.trim();
  const isNameValid =
    trimmedName.length > 0 && trimmedName.length <= BOARD_LIMITS.MAX_BOARD_NAME_LENGTH;

  const handleClose = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    if (trimmedName.length === 0) {
      setNameError('Vui lòng nhập tên bảng.');
      return;
    }
    if (trimmedName.length > BOARD_LIMITS.MAX_BOARD_NAME_LENGTH) {
      setNameError(`Tên bảng tối đa ${BOARD_LIMITS.MAX_BOARD_NAME_LENGTH} ký tự.`);
      return;
    }
    const trimmedDescription = description.trim();
    if (trimmedDescription.length > BOARD_LIMITS.MAX_BOARD_DESCRIPTION_LENGTH) {
      setSubmitError(
        `Mô tả bảng tối đa ${BOARD_LIMITS.MAX_BOARD_DESCRIPTION_LENGTH} ký tự.`,
      );
      return;
    }

    setNameError(null);
    setSubmitError(null);
    setIsSubmitting(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const created = await boardApi.createBoardWithOptionalDefaults(
        {
          workspaceId,
          name: trimmedName,
          description: trimmedDescription.length > 0 ? trimmedDescription : null,
        },
        layout === 'four-columns',
        controller.signal,
      );

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.boards.byWorkspace(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.boards.all }),
      ]);

      resetForm();
      onCreated?.(created.id);
      onClose();
    } catch (error) {
      if (isAbortError(error)) {
        return;
      }
      const descriptor = resolveErrorDescriptor(error);
      setSubmitError(descriptor?.message ?? 'Không thể tạo bảng mới. Vui lòng thử lại.');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsSubmitting(false);
    }
  };

  if (visible && aiDraftOpen) {
    return (
      <AiBoardDraftSheet
        workspaceId={workspaceId}
        onCreated={(boardId) => onCreated?.(boardId)}
        onClose={() => {
          setAiDraftOpen(false);
          handleClose();
        }}
      />
    );
  }

  return (
    <BottomSheetShell
      visible={visible}
      onClose={handleClose}
      title="Tạo bảng"
      surfaceVariant="elevated"
      dismissOnBackdropPress={!isSubmitting}
      testID={testID}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          label="Tạo bảng"
          loading={isSubmitting}
          disabled={!isNameValid || !workspaceId || isSubmitting}
          onPress={() => void handleSubmit()}
          testID={`${testID}-submit`}
        />
      }>
      <View style={styles.workspaceRow}>
        <Badge
          label={workspaceName}
          tone="violet"
          size="md"
          icon="LayoutGrid"
          testID={`${testID}-workspace-badge`}
        />
        <Button
          label={aiCopy.board.open}
          variant="ghost"
          size="sm"
          leftIcon="Sparkles"
          disabled={!workspaceId || isSubmitting}
          onPress={() => setAiDraftOpen(true)}
          testID={`${testID}-ai-draft`}
        />
      </View>

      {submitError ? (
        <View
          accessibilityRole="alert"
          testID={`${testID}-error`}
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" color={colors.dangerFg} selectable style={styles.flexText}>
            {submitError}
          </AppText>
        </View>
      ) : null}

      <InputField
        label="Tên bảng *"
        placeholder="Ví dụ: Sprint 15 · Thanh toán"
        value={name}
        onChangeText={(value) => {
          setName(value);
          if (nameError) {
            setNameError(null);
          }
        }}
        maxLength={BOARD_LIMITS.MAX_BOARD_NAME_LENGTH}
        helperText={`${trimmedName.length}/${BOARD_LIMITS.MAX_BOARD_NAME_LENGTH} ký tự`}
        errorText={nameError ?? undefined}
        surfaceVariant="surface"
        disabled={isSubmitting}
        returnKeyType="next"
        testID={`${testID}-name-input`}
      />

      <InputField
        label="Mô tả"
        placeholder="Mục tiêu hoặc phạm vi công việc của bảng…"
        value={description}
        onChangeText={setDescription}
        maxLength={BOARD_LIMITS.MAX_BOARD_DESCRIPTION_LENGTH}
        multiline
        numberOfLines={3}
        textAlignVertical="top"
        surfaceVariant="surface"
        disabled={isSubmitting}
        inputStyle={styles.multilineInput}
        testID={`${testID}-description-input`}
      />

      <View style={styles.layoutSection}>
        <AppText variant="labelSmall" tone="secondary">
          Bố cục
        </AppText>

        <View accessibilityRole="radiogroup" style={styles.radioList}>
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: layout === 'four-columns', disabled: isSubmitting }}
            accessibilityLabel="Tạo sẵn 4 cột"
            disabled={isSubmitting}
            onPress={() => setLayout('four-columns')}
            testID={`${testID}-layout-four-columns`}
            style={({ pressed }) => [
              styles.radioCard,
              {
                backgroundColor:
                  layout === 'four-columns' ? colors.brandPrimarySubtle : colors.bgSurface,
                borderColor:
                  layout === 'four-columns' ? colors.brandPrimary : colors.borderSubtle,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <View
              style={[
                styles.radioOuter,
                {
                  borderColor:
                    layout === 'four-columns' ? colors.brandPrimary : colors.borderStrong,
                },
              ]}>
              {layout === 'four-columns' ? (
                <View style={[styles.radioInner, { backgroundColor: colors.brandPrimary }]} />
              ) : null}
            </View>
            <View style={styles.radioTextGroup}>
              <AppText variant="cardTitle" tone="primary">
                Tạo sẵn 4 cột
              </AppText>
              <AppText variant="microCaption" tone="muted">
                Cần làm · Đang làm · Chờ duyệt · Hoàn thành
              </AppText>
            </View>
            {layout === 'four-columns' ? (
              <Icon name="Check" size={16} color={colors.brandPrimary} />
            ) : null}
          </Pressable>

          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: layout === 'empty', disabled: isSubmitting }}
            accessibilityLabel="Bảng trống"
            disabled={isSubmitting}
            onPress={() => setLayout('empty')}
            testID={`${testID}-layout-empty`}
            style={({ pressed }) => [
              styles.radioCard,
              {
                backgroundColor:
                  layout === 'empty' ? colors.brandPrimarySubtle : colors.bgSurface,
                borderColor: layout === 'empty' ? colors.brandPrimary : colors.borderSubtle,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <View
              style={[
                styles.radioOuter,
                {
                  borderColor: layout === 'empty' ? colors.brandPrimary : colors.borderStrong,
                },
              ]}>
              {layout === 'empty' ? (
                <View style={[styles.radioInner, { backgroundColor: colors.brandPrimary }]} />
              ) : null}
            </View>
            <View style={styles.radioTextGroup}>
              <AppText variant="cardTitle" tone="primary">
                Bảng trống
              </AppText>
              <AppText variant="microCaption" tone="muted">
                Tự thêm cột theo quy trình của đội ngũ.
              </AppText>
            </View>
            {layout === 'empty' ? (
              <Icon name="Check" size={16} color={colors.brandPrimary} />
            ) : null}
          </Pressable>
        </View>
      </View>
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  workspaceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  flexText: {
    flex: 1,
  },
  multilineInput: {
    minHeight: 72,
  },
  layoutSection: {
    gap: SPACING.sm,
  },
  radioList: {
    gap: SPACING.sm,
  },
  radioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.md,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: RADIUS.full,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: RADIUS.full,
  },
  radioTextGroup: {
    flex: 1,
    gap: 2,
  },
});
