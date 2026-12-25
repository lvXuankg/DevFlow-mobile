import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules/bottom-sheet-shell';
import { AppText, Badge, Button, InputField } from '@/components/ui';
import { useAiToolsCopy } from '@/i18n/ai-tools-copy';
import { createBoardFromDraft, isUnknownOutcome, requestBoardDraft } from '@/lib/ai-tools-api';
import { getErrorMessage } from '@/lib/error-messages';
import { isAbortError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { createConversationUuid } from '@/stores/ai-chat-store';
import { useLocaleStore } from '@/stores/locale-store';
import { SPACING } from '@/theme';
import { AI_TOOLS_LIMITS, type AiBoardDraft, type CreateBoardFromDraftRequest } from '@/types/ai-tools';
import type { ColumnStatusCategory } from '@/types/board';

interface AiBoardDraftSheetProps {
  workspaceId: string;
  onCreated: (boardId: string) => void;
  onClose: () => void;
  testID?: string;
}

const STATUS_LABEL_KEYS = {
  TODO: 'board.columns.todo',
  IN_PROGRESS: 'board.columns.inProgress',
  IN_REVIEW: 'board.columns.inReview',
  DONE: 'board.columns.done',
} as const satisfies Record<ColumnStatusCategory, string>;

function toRequest(draft: AiBoardDraft): CreateBoardFromDraftRequest {
  return {
    name: draft.boardName.trim(),
    columns: draft.columns.map((column) => ({
      name: column.name.trim(),
      statusCategory: column.statusCategory,
    })),
    tasks: draft.tasks.map((task) => ({
      columnIndex: task.columnIndex,
      title: task.title.trim(),
      description: task.description?.trim() || null,
    })),
  };
}

/** Two steps: describe the project, then review the draft. Only the second one writes. */
export function AiBoardDraftSheet({
  workspaceId,
  onCreated,
  onClose,
  testID = 'ai-board-draft',
}: AiBoardDraftSheetProps) {
  const { t } = useTranslation();
  const { board: copy, close, genericError } = useAiToolsCopy();
  const locale = useLocaleStore((state) => state.locale);
  const queryClient = useQueryClient();

  const [brief, setBrief] = useState('');
  const [draft, setDraft] = useState<AiBoardDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showProblems, setShowProblems] = useState(false);
  // Set after a save whose result never arrived. Editing then would need a new key and could
  // create a second board, so the draft stays locked until the same request gets an answer.
  const [outcomeUnknown, setOutcomeUnknown] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const attemptRef = useRef<{ key: string; payload: string } | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);

  const generate = async () => {
    if (brief.trim().length === 0) {
      setError(copy.briefRequired);
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    try {
      const next = await requestBoardDraft(workspaceId, brief, controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setDraft(next);
      setShowProblems(false);
    } catch (cause) {
      if (controller.signal.aborted || isAbortError(cause)) {
        return;
      }
      setError(getErrorMessage(cause, locale) ?? genericError);
    }
    setBusy(false);
  };

  const columnKeys = draft?.columns.map((column) => column.name.trim().toLowerCase()) ?? [];
  const columnProblem = (index: number): string | undefined => {
    if (columnKeys[index] === '') {
      return copy.required;
    }
    return columnKeys.indexOf(columnKeys[index]) !== index ? copy.duplicateColumn : undefined;
  };
  const requiredProblem = (value: string) => (value.trim() === '' ? copy.required : undefined);

  const save = async () => {
    if (!draft) {
      return;
    }
    const invalid =
      requiredProblem(draft.boardName) !== undefined ||
      draft.columns.some((_, index) => columnProblem(index) !== undefined) ||
      draft.tasks.some((task) => requiredProblem(task.title) !== undefined);
    if (invalid) {
      setShowProblems(true);
      return;
    }

    const request = toRequest(draft);
    const payload = JSON.stringify(request);
    if (attemptRef.current?.payload !== payload) {
      attemptRef.current = { key: createConversationUuid(), payload };
    }
    setBusy(true);
    setError(null);
    try {
      const board = await createBoardFromDraft(workspaceId, request, attemptRef.current.key);
      await queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      onCreated(board.id);
      onClose();
    } catch (cause) {
      const unknown = isUnknownOutcome(cause);
      setOutcomeUnknown(unknown);
      setError(unknown ? copy.unknownOutcome : (getErrorMessage(cause, locale) ?? genericError));
      setBusy(false);
      if (unknown) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      }
    }
  };

  const locked = busy || outcomeUnknown;
  const edit = (change: Partial<AiBoardDraft>) => {
    setError(null);
    setDraft((current) => (current ? { ...current, ...change } : current));
  };

  return (
    <BottomSheetShell
      visible
      onClose={onClose}
      title={copy.title}
      subtitle={copy.subtitle}
      closeAccessibilityLabel={close}
      dismissOnBackdropPress={!locked}
      testID={testID}
      footer={
        <View style={styles.stack}>
          {error ? (
            <AppText
              selectable
              accessibilityRole="alert"
              variant="bodySmall"
              tone="danger"
              testID={`${testID}-error`}>
              {error}
            </AppText>
          ) : null}
          <Button
            label={draft ? (outcomeUnknown ? copy.retryCreate : copy.create) : copy.generate}
            size="lg"
            fullWidth
            loading={busy}
            disabled={busy}
            leftIcon={draft ? undefined : 'Sparkles'}
            onPress={() => void (draft ? save() : generate())}
            testID={draft ? `${testID}-create` : `${testID}-generate`}
          />
          {draft ? (
            <Button
              label={copy.back}
              variant="ghost"
              size="sm"
              fullWidth
              disabled={locked}
              onPress={() => {
                setDraft(null);
                setError(null);
              }}
              testID={`${testID}-back`}
            />
          ) : null}
        </View>
      }>
      {draft === null ? (
        <InputField
          label={copy.briefLabel}
          placeholder={copy.briefPlaceholder}
          value={brief}
          onChangeText={(value) => {
            setBrief(value);
            setError(null);
          }}
          maxLength={AI_TOOLS_LIMITS.MAX_BOARD_BRIEF_LENGTH}
          helperText={`${brief.length}/${AI_TOOLS_LIMITS.MAX_BOARD_BRIEF_LENGTH}`}
          multiline
          numberOfLines={6}
          textAlignVertical="top"
          inputStyle={styles.brief}
          surfaceVariant="surface"
          disabled={busy}
          testID={`${testID}-brief`}
        />
      ) : (
        <>
          <AppText selectable variant="bodySmall" tone="muted">
            {draft.sourceDescriptionSummary}
          </AppText>
          <InputField
            label={copy.nameLabel}
            value={draft.boardName}
            onChangeText={(boardName) => edit({ boardName })}
            maxLength={AI_TOOLS_LIMITS.MAX_DRAFT_BOARD_NAME_LENGTH}
            errorText={showProblems ? requiredProblem(draft.boardName) : undefined}
            surfaceVariant="surface"
            disabled={locked}
            testID={`${testID}-name`}
          />

          <AppText variant="labelSmall" tone="secondary">
            {copy.columnsHeading}
          </AppText>
          {draft.columns.map((column, index) => (
            <View key={index} style={styles.item}>
              <InputField
                label={copy.columnLabel(index + 1)}
                value={column.name}
                onChangeText={(name) =>
                  edit({
                    columns: draft.columns.map((entry, position) =>
                      position === index ? { ...entry, name } : entry,
                    ),
                  })
                }
                maxLength={AI_TOOLS_LIMITS.MAX_DRAFT_COLUMN_NAME_LENGTH}
                errorText={showProblems ? columnProblem(index) : undefined}
                surfaceVariant="surface"
                disabled={locked}
                testID={`${testID}-column-${index}`}
              />
              <Badge label={t(STATUS_LABEL_KEYS[column.statusCategory])} tone="neutral" size="sm" />
            </View>
          ))}

          <AppText variant="labelSmall" tone="secondary">
            {copy.tasksHeading(draft.tasks.length)}
          </AppText>
          {draft.tasks.map((task, index) => (
            <View key={index} style={styles.item}>
              <InputField
                label={copy.taskLabel(draft.columns[task.columnIndex]?.name ?? '')}
                value={task.title}
                onChangeText={(title) =>
                  edit({
                    tasks: draft.tasks.map((entry, position) =>
                      position === index ? { ...entry, title } : entry,
                    ),
                  })
                }
                maxLength={AI_TOOLS_LIMITS.MAX_DRAFT_TASK_TITLE_LENGTH}
                helperText={task.description ?? undefined}
                errorText={showProblems ? requiredProblem(task.title) : undefined}
                surfaceVariant="surface"
                disabled={locked}
                testID={`${testID}-task-${index}`}
              />
              <Button
                label={t('common.delete')}
                accessibilityLabel={copy.removeTask(task.title)}
                variant="ghost"
                size="sm"
                disabled={locked || draft.tasks.length === 1}
                onPress={() =>
                  edit({ tasks: draft.tasks.filter((_, position) => position !== index) })
                }
                testID={`${testID}-task-remove-${index}`}
              />
            </View>
          ))}
          {draft.tasks.length === 1 ? (
            <AppText variant="microCaption" tone="muted">
              {copy.needTask}
            </AppText>
          ) : null}
        </>
      )}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING.sm },
  item: { gap: SPACING.xs, alignItems: 'stretch' },
  brief: { minHeight: 140 },
});
