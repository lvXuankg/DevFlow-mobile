import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ProposalChecklistNotice } from '@/components/ai-chat/proposal-checklist-notice';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useDiscoveryAiCopy } from '@/i18n/discovery-ai-copy';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { ProposalTaskState } from '@/types/ai-chat';
import type { ColumnResponse } from '@/types/board';

export interface TaskProposalCardProps {
  messageId: string;
  proposals: readonly ProposalTaskState[];
  columns: readonly ColumnResponse[];
  targetColumnId: string | null;
  onSelectTargetColumn: (columnId: string) => void;
  onCreateTask: (
    messageId: string,
    proposal: ProposalTaskState,
    columnId: string,
  ) => Promise<void>;
  onRetryChecklist: (messageId: string, proposal: ProposalTaskState) => void;
  onOpenTask?: (taskId: string) => void;
  onOpenBreakdown: (seedDescription?: string) => void;
  testID?: string;
}

export function TaskProposalCard({
  messageId,
  proposals,
  columns,
  targetColumnId,
  onSelectTargetColumn,
  onCreateTask,
  onRetryChecklist,
  onOpenTask,
  onOpenBreakdown,
  testID = 'task-proposal-card',
}: TaskProposalCardProps) {
  const { colors } = useDevFlowTheme();
  const copy = useDiscoveryAiCopy();

  // Synchronous ref lock prevents double-tap duplicate creation before React re-renders.
  const inFlightRef = useRef<Set<string>>(new Set());
  const [columnPickerOpen, setColumnPickerOpen] = useState(false);

  const selectedColumn =
    columns.find((col) => col.id === targetColumnId) ?? null;

  const handleCreate = async (proposal: ProposalTaskState) => {
    if (
      proposal.status === 'creating' ||
      proposal.status === 'created' ||
      inFlightRef.current.has(proposal.id)
    ) {
      return;
    }
    if (!selectedColumn) {
      setColumnPickerOpen(true);
      return;
    }

    inFlightRef.current.add(proposal.id);
    try {
      await onCreateTask(messageId, proposal, selectedColumn.id);
    } finally {
      inFlightRef.current.delete(proposal.id);
    }
  };

  if (proposals.length === 0) {
    return null;
  }

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderStrong,
        },
      ]}>
      <View style={styles.headerRow}>
        <View style={styles.headerTitle}>
          <Icon name="Sparkles" size={16} color={colors.brandPrimary} />
          <AppText variant="cardTitle" tone="primary" style={styles.flexOne}>
            {copy.aiChat.proposal.heading(proposals.length)}
          </AppText>
        </View>
        <Badge label={copy.aiChat.proposal.confirmNotice} tone="info" size="sm" />
      </View>

      {/* Target column selector */}
      <View style={styles.columnSection}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setColumnPickerOpen((open) => !open)}
          testID={`${testID}-column-selector`}
          style={[
            styles.columnPill,
            {
              backgroundColor: selectedColumn
                ? colors.bgSurfaceElevated
                : colors.warningBg,
              borderColor: selectedColumn ? colors.borderSubtle : colors.warningFg,
            },
          ]}>
          <Icon
            name="Kanban"
            size={14}
            color={selectedColumn ? colors.textSecondary : colors.warningFg}
          />
          <AppText
            variant="labelSmall"
            color={selectedColumn ? colors.textPrimary : colors.warningFg}
            numberOfLines={1}
            style={styles.flexOne}>
            {selectedColumn
              ? `${copy.aiChat.proposal.targetColumnLabel}: ${selectedColumn.name}`
              : copy.aiChat.proposal.pickColumnHint}
          </AppText>
          <Icon name="ChevronDown" size={14} color={colors.textMuted} />
        </Pressable>

        {(columnPickerOpen || !selectedColumn) && columns.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.columnChipRow}
            testID={`${testID}-column-chips`}>
            {columns.map((col) => {
              const active = col.id === selectedColumn?.id;
              return (
                <Pressable
                  key={col.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    onSelectTargetColumn(col.id);
                    setColumnPickerOpen(false);
                  }}
                  testID={`${testID}-column-option-${col.id}`}
                  style={[
                    styles.columnChip,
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
                    color={active ? colors.brandPrimary : colors.textSecondary}>
                    {col.name}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      {/* Proposal items */}
      <View style={styles.list}>
        {proposals.map((proposal) => {
          const isCreated = proposal.status === 'created';
          const isCreating = proposal.status === 'creating';
          const hasError = proposal.status === 'error';

          return (
            <View
              key={proposal.id}
              testID={`${testID}-item-${proposal.id}`}
              style={[
                styles.itemCard,
                {
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor: isCreated
                    ? colors.successFg
                    : hasError
                      ? colors.dangerFg
                      : colors.borderSubtle,
                },
              ]}>
              <View style={styles.itemContent}>
                <AppText variant="cardTitle" tone="primary" numberOfLines={2}>
                  {proposal.title}
                </AppText>
                {proposal.description.length > 0 ? (
                  <AppText variant="bodySmall" tone="muted" numberOfLines={3}>
                    {proposal.description}
                  </AppText>
                ) : null}
                <View style={styles.metaBadges}>
                  <Badge
                    label={copy.myTasks.priorities[proposal.priority]}
                    tone={
                      proposal.priority === 'URGENT'
                        ? 'danger'
                        : proposal.priority === 'HIGH'
                          ? 'warning'
                          : 'info'
                    }
                    size="sm"
                  />
                  {proposal.storyPoints !== null ? (
                    <Badge
                      label={`${proposal.storyPoints} SP`}
                      tone="neutral"
                      size="sm"
                    />
                  ) : null}
                  {proposal.checklist.length > 0 ? (
                    <Badge
                      label={copy.aiChat.proposal.checklistCount(
                        proposal.checklist.length,
                      )}
                      tone="violet"
                      size="sm"
                    />
                  ) : null}
                </View>

                {hasError && proposal.errorMessage ? (
                  <AppText variant="microCaption" tone="danger">
                    {proposal.errorMessage}
                  </AppText>
                ) : null}
                <ProposalChecklistNotice
                  proposal={proposal}
                  onRetry={() => onRetryChecklist(messageId, proposal)}
                  testID={`${testID}-checklist-failed-${proposal.id}`}
                />
              </View>

              <View style={styles.itemFooter}>
                {isCreated ? (
                  <View style={styles.createdRow}>
                    <Badge
                      label={copy.aiChat.proposal.createdBadge(
                        proposal.createdTaskKey ?? proposal.title,
                      )}
                      tone="success"
                      size="md"
                      icon="CheckCircle"
                      testID={`${testID}-created-${proposal.id}`}
                    />
                    {proposal.createdTaskId && onOpenTask ? (
                      <Button
                        label={copy.aiChat.proposal.openTask}
                        variant="ghost"
                        size="sm"
                        rightIcon="ArrowRight"
                        onPress={() => onOpenTask(proposal.createdTaskId!)}
                        testID={`${testID}-open-${proposal.id}`}
                      />
                    ) : null}
                  </View>
                ) : (
                  <Button
                    label={
                      isCreating
                        ? copy.aiChat.proposal.creating
                        : copy.aiChat.proposal.createTask
                    }
                    variant="primary"
                    size="sm"
                    leftIcon="Plus"
                    loading={isCreating}
                    disabled={isCreating}
                    onPress={() => {
                      void handleCreate(proposal);
                    }}
                    testID={`${testID}-create-${proposal.id}`}
                  />
                )}
              </View>
            </View>
          );
        })}
      </View>

      <Button
        label={copy.aiChat.proposal.openBreakdown}
        variant="secondary"
        size="sm"
        fullWidth
        leftIcon="LayoutGrid"
        onPress={() =>
          onOpenBreakdown(proposals.map((item) => `- ${item.title}`).join('\n'))
        }
        testID={`${testID}-open-breakdown`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
  headerRow: {
    gap: SPACING.xs,
  },
  headerTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  columnSection: {
    gap: SPACING.xs,
  },
  columnPill: {
    minHeight: 36,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  columnChipRow: {
    gap: SPACING.xs,
    paddingTop: 2,
  },
  columnChip: {
    minHeight: 30,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: SPACING.sm,
  },
  itemCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  itemContent: {
    gap: 4,
  },
  metaBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 4,
  },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  createdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
});
