import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ProposalChecklistNotice } from '@/components/ai-chat/proposal-checklist-notice';
import { BottomSheetShell } from '@/components/molecules';
import {
  AppText,
  Badge,
  Button,
  Icon,
  InputField,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useDiscoveryAiCopy } from '@/i18n/discovery-ai-copy';
import {
  createConfirmedProposalTask,
  invalidateCachesAfterProposalCreate,
  isAiRateLimitCode,
  requestTaskBreakdown,
  resolveRetryAfterSeconds,
  saveProposalChecklist,
} from '@/lib/ai-chat-api';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';
import { FONT_FAMILIES, RADIUS, SPACING, TYPOGRAPHY, useDevFlowTheme } from '@/theme';
import {
  AI_CHAT_LIMITS,
  type ProposalTaskState,
} from '@/types/ai-chat';
import {
  STORY_POINT_OPTIONS,
  TASK_PRIORITIES,
  type BoardSummary,
  type ColumnResponse,
  type TaskPriority,
} from '@/types/board';

export interface AiTaskBreakdownSheetProps {
  visible: boolean;
  onClose: () => void;
  workspaceId: string | null;
  boards: readonly BoardSummary[];
  selectedBoardId: string | null;
  onSelectBoard: (boardId: string) => void;
  columns: readonly ColumnResponse[];
  selectedColumnId: string | null;
  onSelectColumn: (columnId: string) => void;
  initialDescription?: string;
  onRateLimited?: (seconds: number) => void;
  onTaskCreated?: (taskId: string, taskKey: string) => void;
  testID?: string;
}

const POINTS_CHOICES: readonly (number | null)[] = [
  null,
  ...STORY_POINT_OPTIONS.slice(0, 5),
];

export function AiTaskBreakdownSheet(props: AiTaskBreakdownSheetProps) {
  if (!props.visible) {
    return null;
  }
  return <AiTaskBreakdownSheetContent {...props} />;
}

function AiTaskBreakdownSheetContent({
  visible,
  onClose,
  workspaceId,
  boards,
  selectedBoardId,
  onSelectBoard,
  columns,
  selectedColumnId,
  onSelectColumn,
  initialDescription = '',
  onRateLimited,
  onTaskCreated,
  testID = 'ai-breakdown-sheet',
}: AiTaskBreakdownSheetProps) {
  const { colors } = useDevFlowTheme();
  const copy = useDiscoveryAiCopy();
  const locale = useLocaleStore((state) => state.locale);
  const queryClient = useQueryClient();

  const [description, setDescription] = useState(initialDescription);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [proposals, setProposals] = useState<ProposalTaskState[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
    ok: number;
    failed: number;
  } | null>(null);

  const inFlightRef = useRef<Set<string>>(new Set());
  const analyzeAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      analyzeAbortRef.current?.abort();
    };
  }, []);

  const handleAnalyze = async () => {
    if (!workspaceId) {
      setErrorMessage(copy.aiChat.breakdown.missingWorkspaceError);
      return;
    }
    const trimmed = description.trim();
    if (trimmed.length === 0) {
      setErrorMessage(copy.aiChat.breakdown.emptyDescriptionError);
      return;
    }

    analyzeAbortRef.current?.abort();
    const controller = new AbortController();
    analyzeAbortRef.current = controller;

    setAnalyzing(true);
    setErrorMessage(null);
    setBatchProgress(null);

    try {
      const response = await requestTaskBreakdown(
        { workspaceId, description: trimmed },
        controller.signal,
      );
      const next: ProposalTaskState[] = (response.subtasks ?? []).map(
        (subtask, idx) => ({
          id: `breakdown-${Date.now()}-${idx}`,
          title: subtask.title,
          description: subtask.description ?? '',
          checklist: Array.isArray(subtask.checklist) ? [...subtask.checklist] : [],
          priority: 'MEDIUM',
          storyPoints: null,
          status: 'idle',
          createdTaskId: null,
          createdTaskKey: null,
          errorMessage: null,
          failedChecklist: [],
          checklistRetrying: false,
        }),
      );
      setProposals(next);
    } catch (error) {
      if (controller.signal.aborted) {
        return;
      }
      if (error instanceof ApiError) {
        if (error.status === 429 || isAiRateLimitCode(error.code)) {
          const seconds =
            resolveRetryAfterSeconds(error) ??
            AI_CHAT_LIMITS.RATE_LIMIT_FALLBACK_SECONDS;
          onRateLimited?.(seconds);
          setErrorMessage(copy.aiChat.errorMessages.RATE_LIMITED(seconds));
        } else if (error.code === 'WORKSPACE_ACCESS_DENIED') {
          setErrorMessage(copy.aiChat.errorMessages.WORKSPACE_ACCESS_DENIED);
        } else if (error.code === 'AI_PROVIDER_UNAVAILABLE') {
          setErrorMessage(copy.aiChat.errorMessages.AI_PROVIDER_UNAVAILABLE);
        } else {
          setErrorMessage(copy.aiChat.errorMessages.AI_CHAT_FAILED);
        }
      } else {
        setErrorMessage(copy.aiChat.errorMessages.AI_CHAT_FAILED);
      }
    } finally {
      if (analyzeAbortRef.current === controller) {
        analyzeAbortRef.current = null;
      }
      setAnalyzing(false);
    }
  };

  const updateProposal = (
    id: string,
    patch: Partial<ProposalTaskState>,
  ) => {
    setProposals((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const createSingleProposal = async (
    proposal: ProposalTaskState,
    skipInvalidate = false,
  ): Promise<boolean> => {
    if (!selectedColumnId) {
      setErrorMessage(copy.aiChat.breakdown.missingColumnError);
      return false;
    }
    if (
      proposal.status === 'creating' ||
      proposal.status === 'created' ||
      inFlightRef.current.has(proposal.id)
    ) {
      return proposal.status === 'created';
    }
    const trimmedTitle = proposal.title.trim();
    if (trimmedTitle.length === 0) {
      updateProposal(proposal.id, {
        status: 'error',
        errorMessage: copy.aiChat.breakdown.taskTitleLabel,
      });
      return false;
    }

    inFlightRef.current.add(proposal.id);
    updateProposal(proposal.id, { status: 'creating', errorMessage: null });

    try {
      const { task: created, failedChecklist } = await createConfirmedProposalTask({
        columnId: selectedColumnId,
        title: trimmedTitle,
        description: proposal.description,
        priority: proposal.priority,
        storyPoints: proposal.storyPoints,
        checklist: proposal.checklist,
      });
      updateProposal(proposal.id, {
        status: 'created',
        createdTaskId: created.id,
        createdTaskKey: created.taskKey,
        errorMessage: null,
        failedChecklist,
      });
      onTaskCreated?.(created.id, created.taskKey);
      if (!skipInvalidate) {
        await invalidateCachesAfterProposalCreate(queryClient, selectedBoardId);
      }
      return true;
    } catch (error) {
      updateProposal(proposal.id, {
        status: 'error',
        errorMessage:
          getErrorMessage(error, locale) ?? copy.aiChat.proposal.createFailed,
      });
      return false;
    } finally {
      inFlightRef.current.delete(proposal.id);
    }
  };

  const handleRetryChecklist = async (proposal: ProposalTaskState) => {
    if (!proposal.createdTaskId) {
      return;
    }
    updateProposal(proposal.id, { checklistRetrying: true });
    const failedChecklist = await saveProposalChecklist(
      proposal.createdTaskId,
      proposal.failedChecklist,
    );
    updateProposal(proposal.id, { checklistRetrying: false, failedChecklist });
    await invalidateCachesAfterProposalCreate(queryClient, selectedBoardId);
  };

  const pendingProposals = proposals.filter((item) => item.status !== 'created');
  const failedProposals = proposals.filter((item) => item.status === 'error');

  const handleCreateBatch = async (targets: readonly ProposalTaskState[]) => {
    if (!selectedColumnId) {
      setErrorMessage(copy.aiChat.breakdown.missingColumnError);
      return;
    }
    if (targets.length === 0 || batchRunning) {
      return;
    }

    setBatchRunning(true);
    setErrorMessage(null);
    let ok = 0;
    let failed = 0;
    setBatchProgress({ done: 0, total: targets.length, ok: 0, failed: 0 });

    for (let i = 0; i < targets.length; i += 1) {
      const success = await createSingleProposal(targets[i], true);
      if (success) {
        ok += 1;
      } else {
        failed += 1;
      }
      setBatchProgress({
        done: i + 1,
        total: targets.length,
        ok,
        failed,
      });
    }

    await invalidateCachesAfterProposalCreate(queryClient, selectedBoardId);
    setBatchRunning(false);
  };

  const handleRetryFailedPress = () => {
    void handleCreateBatch(failedProposals);
  };

  const handleCreateAllPress = () => {
    void handleCreateBatch(pendingProposals);
  };

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.aiChat.breakdown.title}
      subtitle={copy.aiChat.breakdown.subtitle}
      closeAccessibilityLabel={copy.aiChat.closeA11y}
      testID={testID}
      footer={
        proposals.length > 0 ? (
          <View style={styles.footerStack}>
            {batchProgress ? (
              <AppText
                variant="microCaption"
                color={batchProgress.failed > 0 ? colors.warningFg : colors.successFg}
                testID={`${testID}-batch-summary`}>
                {batchRunning
                  ? copy.aiChat.breakdown.creatingAll(
                      batchProgress.done,
                      batchProgress.total,
                    )
                  : copy.aiChat.breakdown.batchSummary(
                      batchProgress.ok,
                      batchProgress.failed,
                    )}
              </AppText>
            ) : null}
            <View style={styles.footerButtons}>
              {failedProposals.length > 0 && !batchRunning ? (
                <Button
                  label={copy.aiChat.breakdown.retryFailed}
                  variant="secondary"
                  size="md"
                  onPress={handleRetryFailedPress}
                  testID={`${testID}-retry-failed`}
                  style={styles.flexOne}
                />
              ) : null}
              <Button
                label={
                  batchRunning && batchProgress
                    ? copy.aiChat.breakdown.creatingAll(
                        batchProgress.done,
                        batchProgress.total,
                      )
                    : copy.aiChat.breakdown.createAll(pendingProposals.length)
                }
                variant="primary"
                size="md"
                loading={batchRunning}
                disabled={batchRunning || pendingProposals.length === 0}
                onPress={handleCreateAllPress}
                testID={`${testID}-create-all`}
                style={styles.flexOne}
              />
            </View>
          </View>
        ) : undefined
      }>
      {/* Description composer */}
      <View style={styles.section}>
        <AppText variant="labelSmall" tone="muted">
          {copy.aiChat.breakdown.descriptionLabel}
        </AppText>
        <TextInput
          multiline
          value={description}
          onChangeText={(text) => {
            setDescription(text);
            if (errorMessage) setErrorMessage(null);
          }}
          maxLength={AI_CHAT_LIMITS.MAX_BREAKDOWN_DESCRIPTION_LENGTH}
          placeholder={copy.aiChat.breakdown.descriptionPlaceholder}
          placeholderTextColor={colors.textMuted}
          textAlignVertical="top"
          testID={`${testID}-description-input`}
          style={[
            TYPOGRAPHY.bodyMedium,
            styles.descInput,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderStrong,
              color: colors.textPrimary,
            },
          ]}
        />
        <AppText variant="microCaption" tone="muted" align="right" style={styles.tabular}>
          {`${description.length}/${AI_CHAT_LIMITS.MAX_BREAKDOWN_DESCRIPTION_LENGTH}`}
        </AppText>
      </View>

      {/* Target board picker */}
      {boards.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="labelSmall" tone="muted">
            {copy.aiChat.breakdown.boardLabel}
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipScroll}>
            {boards.map((board) => {
              const active = board.id === selectedBoardId;
              return (
                <Pressable
                  key={board.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => onSelectBoard(board.id)}
                  testID={`${testID}-board-${board.id}`}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active
                        ? colors.brandPrimarySubtle
                        : colors.bgSurface,
                      borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                    },
                  ]}>
                  <AppText
                    variant="microCaption"
                    color={active ? colors.brandPrimary : colors.textSecondary}>
                    {board.name}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Target column picker */}
      {columns.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="labelSmall" tone="muted">
            {copy.aiChat.breakdown.columnLabel}
          </AppText>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipScroll}>
            {columns.map((column) => {
              const active = column.id === selectedColumnId;
              return (
                <Pressable
                  key={column.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => onSelectColumn(column.id)}
                  testID={`${testID}-column-${column.id}`}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.infoBg : colors.bgSurface,
                      borderColor: active ? colors.infoFg : colors.borderSubtle,
                    },
                  ]}>
                  <AppText
                    variant="microCaption"
                    color={active ? colors.infoFg : colors.textSecondary}>
                    {column.name}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <Button
        label={
          analyzing
            ? copy.aiChat.breakdown.analyzing
            : copy.aiChat.breakdown.analyzeCta
        }
        variant="primary"
        size="md"
        fullWidth
        leftIcon="Sparkles"
        loading={analyzing}
        disabled={analyzing || batchRunning}
        onPress={() => {
          void handleAnalyze();
        }}
        testID={`${testID}-analyze-button`}
      />

      {errorMessage ? (
        <View
          testID={`${testID}-error`}
          style={[
            styles.errorBanner,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne} selectable>
            {errorMessage}
          </AppText>
        </View>
      ) : null}

      {proposals.length > 0 ? (
        <View style={styles.proposalsList} testID={`${testID}-proposals-list`}>
          <View style={styles.proposalsHeader}>
            <AppText variant="cardTitle" tone="primary">
              {copy.aiChat.breakdown.proposalsHeading(proposals.length)}
            </AppText>
            <Badge
              label={copy.aiChat.breakdown.confirmNotice}
              tone="info"
              size="sm"
            />
          </View>

          {proposals.map((item, idx) => {
            const isCreated = item.status === 'created';
            const isCreating = item.status === 'creating';
            const hasError = item.status === 'error';

            return (
              <View
                key={item.id}
                testID={`${testID}-item-${idx}`}
                style={[
                  styles.proposalCard,
                  {
                    backgroundColor: colors.bgSurface,
                    borderColor: isCreated
                      ? colors.successFg
                      : hasError
                        ? colors.dangerFg
                        : colors.borderSubtle,
                  },
                ]}>
                <InputField
                  label={copy.aiChat.breakdown.taskTitleLabel}
                  value={item.title}
                  disabled={isCreated || isCreating || batchRunning}
                  maxLength={AI_CHAT_LIMITS.MAX_PROPOSED_TITLE_LENGTH}
                  onChangeText={(nextTitle) =>
                    updateProposal(item.id, { title: nextTitle })
                  }
                  surfaceVariant="elevated"
                  testID={`${testID}-title-${idx}`}
                />

                {item.description.length > 0 ? (
                  <AppText variant="bodySmall" tone="muted">
                    {item.description}
                  </AppText>
                ) : null}

                {/* Priority chips */}
                <View style={styles.inlineGroup}>
                  <AppText variant="microCaption" tone="muted">
                    {copy.aiChat.breakdown.priorityLabel}
                  </AppText>
                  <View style={styles.chipWrap}>
                    {TASK_PRIORITIES.map((priority: TaskPriority) => {
                      const active = item.priority === priority;
                      return (
                        <Pressable
                          key={priority}
                          disabled={isCreated || isCreating || batchRunning}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => updateProposal(item.id, { priority })}
                          testID={`${testID}-priority-${idx}-${priority}`}
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: active
                                ? colors.brandPrimarySubtle
                                : colors.bgSurfaceElevated,
                              borderColor: active
                                ? colors.brandPrimary
                                : colors.borderSubtle,
                            },
                          ]}>
                          <AppText
                            variant="microCaption"
                            color={
                              active ? colors.brandPrimary : colors.textSecondary
                            }>
                            {copy.myTasks.priorities[priority]}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Story points chips */}
                <View style={styles.inlineGroup}>
                  <AppText variant="microCaption" tone="muted">
                    {copy.aiChat.breakdown.pointsLabel}
                  </AppText>
                  <View style={styles.chipWrap}>
                    {POINTS_CHOICES.map((pts) => {
                      const active = item.storyPoints === pts;
                      return (
                        <Pressable
                          key={String(pts)}
                          disabled={isCreated || isCreating || batchRunning}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => updateProposal(item.id, { storyPoints: pts })}
                          testID={`${testID}-points-${idx}-${pts ?? 'none'}`}
                          style={[
                            styles.miniChip,
                            {
                              backgroundColor: active
                                ? colors.infoBg
                                : colors.bgSurfaceElevated,
                              borderColor: active
                                ? colors.infoFg
                                : colors.borderSubtle,
                            },
                          ]}>
                          <AppText
                            variant="microCaption"
                            color={active ? colors.infoFg : colors.textSecondary}
                            style={styles.tabular}>
                            {pts === null
                              ? copy.aiChat.breakdown.noPoints
                              : String(pts)}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {item.errorMessage ? (
                  <AppText
                    variant="microCaption"
                    tone="danger"
                    testID={`${testID}-item-error-${idx}`}>
                    {item.errorMessage}
                  </AppText>
                ) : null}

                <ProposalChecklistNotice
                  proposal={item}
                  onRetry={() => {
                    void handleRetryChecklist(item);
                  }}
                  testID={`${testID}-checklist-failed-${idx}`}
                />

                <View style={styles.cardFooter}>
                  {item.checklist.length > 0 ? (
                    <Badge
                      label={copy.aiChat.proposal.checklistCount(
                        item.checklist.length,
                      )}
                      tone="violet"
                      size="sm"
                    />
                  ) : (
                    <View />
                  )}

                  {isCreated ? (
                    <Badge
                      label={copy.aiChat.breakdown.addedBadge(
                        item.createdTaskKey ?? item.title,
                      )}
                      tone="success"
                      size="md"
                      icon="CheckCircle"
                      testID={`${testID}-added-${idx}`}
                    />
                  ) : (
                    <Button
                      label={
                        isCreating
                          ? copy.aiChat.breakdown.adding
                          : copy.aiChat.breakdown.addSingle
                      }
                      variant="secondary"
                      size="sm"
                      leftIcon="Plus"
                      loading={isCreating}
                      disabled={isCreating || batchRunning}
                      onPress={() => {
                        void createSingleProposal(item);
                      }}
                      testID={`${testID}-add-${idx}`}
                    />
                  )}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.xs,
  },
  flexOne: {
    flex: 1,
  },
  descInput: {
    minHeight: 88,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  chipScroll: {
    gap: SPACING.xs,
  },
  chip: {
    minHeight: 32,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  proposalsList: {
    gap: SPACING.sm,
  },
  proposalsHeader: {
    gap: 4,
  },
  proposalCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  inlineGroup: {
    gap: 4,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    minHeight: 28,
    minWidth: 34,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingTop: 2,
  },
  footerStack: {
    gap: SPACING.xs,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
    fontFamily: FONT_FAMILIES.sansMedium,
  },
});
