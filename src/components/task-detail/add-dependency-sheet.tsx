import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules/bottom-sheet-shell';
import { AppText, Badge, Button, Icon, InputField, type BadgeTone } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { translate } from '@/i18n';
import { useTaskFilesCopy } from '@/i18n/task-files-copy';
import { validateSearchQuery } from '@/lib/discovery-api';
import { getErrorMessage } from '@/lib/error-messages';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';
import type { ColumnStatusCategory } from '@/types/board';
import type {
  TaskLinkDirection,
  TaskLinkResponse,
  TaskLinksResponse,
  WorkspaceTaskSearchItem,
} from '@/types/task';

export interface AddDependencySheetProps {
  visible: boolean;
  onClose: () => void;
  taskId: string;
  boardId: string;
  workspaceId: string;
  existingLinks: TaskLinksResponse | null | undefined;
  initialDirection?: TaskLinkDirection;
  onLinked?: (response: TaskLinkResponse) => void;
  testID?: string;
}

const STATUS_TONE: Record<ColumnStatusCategory, BadgeTone> = {
  TODO: 'neutral',
  IN_PROGRESS: 'info',
  IN_REVIEW: 'violet',
  DONE: 'success',
};

export function mapTaskLinkErrorMessage(error: unknown): string {
  return getErrorMessage(error) ?? translate('taskDetail.errors.linkFailed');
}

export function AddDependencySheet(props: AddDependencySheetProps) {
  if (!props.visible) {
    return null;
  }
  return (
    <AddDependencySheetBody
      key={`${props.taskId}-${props.initialDirection ?? 'BLOCKED_BY'}`}
      {...props}
    />
  );
}

function AddDependencySheetBody({
  visible,
  onClose,
  taskId,
  boardId,
  workspaceId,
  existingLinks,
  initialDirection = 'BLOCKED_BY',
  onLinked,
  testID = 'mod-24-add-dependency-sheet',
}: AddDependencySheetProps) {
  const copy = useTaskFilesCopy();
  const { colors } = useDevFlowTheme();
  const queryClient = useQueryClient();

  const [direction, setDirection] = useState<TaskLinkDirection>(initialDirection);
  const [searchText, setSearchText] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = searchText.trim();
    if (trimmed.length === 0) {
      return;
    }
    const handle = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 250);
    return () => clearTimeout(handle);
  }, [searchText]);

  // The search endpoint rejects anything shorter than 3 characters, so an empty or
  // short query shows a hint instead of a request that can only fail.
  const canSearch = validateSearchQuery(searchText).valid;
  const effectiveQuery = canSearch ? debouncedQuery : '';
  const canRunQuery = canSearch && validateSearchQuery(effectiveQuery).valid;

  const searchQuery = useQuery({
    queryKey: queryKeys.tasks.search(workspaceId, effectiveQuery, 0, 20),
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceTasks(workspaceId, effectiveQuery, { page: 0, size: 20 }, signal),
    enabled: visible && workspaceId.trim().length > 0 && canRunQuery,
    staleTime: 15_000,
  });

  const excludedTaskIds = useMemo(() => {
    const ids = new Set<string>([taskId]);
    for (const item of existingLinks?.blockedBy ?? []) {
      ids.add(item.taskId);
    }
    for (const item of existingLinks?.blocks ?? []) {
      ids.add(item.taskId);
    }
    return ids;
  }, [existingLinks, taskId]);

  const candidates = useMemo<WorkspaceTaskSearchItem[]>(() => {
    const rawItems = searchQuery.data?.items ?? [];
    return rawItems.filter((item) => !excludedTaskIds.has(item.taskId));
  }, [excludedTaskIds, searchQuery.data?.items]);

  const createLinkMutation = useMutation({
    mutationFn: ({ targetTaskId, targetDirection }: { targetTaskId: string; targetDirection: TaskLinkDirection; targetBoardId: string }) =>
      taskApi.createTaskLink(taskId, {
        direction: targetDirection,
        targetTaskId,
      }),
    onMutate: ({ targetTaskId }) => {
      setInlineError(null);
      setPendingTaskId(targetTaskId);
    },
    onSuccess: (response, variables) => {
      setPendingTaskId(null);
      setInlineError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.links(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(taskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.links(variables.targetTaskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tasks.detail(variables.targetTaskId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.columnTasksRoot(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.scheduleRoot(boardId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.progressRoot(boardId) });
      if (variables.targetBoardId && variables.targetBoardId !== boardId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.boards.columnTasksRoot(variables.targetBoardId),
        });
      }
      onLinked?.(response);
      onClose();
    },
    onError: (error) => {
      // Keep the sheet OPEN so the user can choose another task.
      setPendingTaskId(null);
      setInlineError(mapTaskLinkErrorMessage(error));
    },
  });

  const handleSelectDirection = (nextDirection: TaskLinkDirection) => {
    setDirection(nextDirection);
    setInlineError(null);
  };

  const handlePickTask = (item: WorkspaceTaskSearchItem) => {
    if (createLinkMutation.isPending) {
      return;
    }
    createLinkMutation.mutate({
      targetTaskId: item.taskId,
      targetDirection: direction,
      targetBoardId: item.boardId,
    });
  };

  const directionOptions: readonly { key: TaskLinkDirection; label: string; icon: 'Ban' | 'ArrowRight' }[] = [
    { key: 'BLOCKED_BY', label: copy.dependency.directionBlockedBy, icon: 'Ban' },
    { key: 'BLOCKS', label: copy.dependency.directionBlocks, icon: 'ArrowRight' },
  ];

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.dependency.title}
      subtitle={
        direction === 'BLOCKED_BY'
          ? copy.dependency.blockedByHint
          : copy.dependency.blocksHint
      }
      surfaceVariant="elevated"
      testID={testID}>
      <View
        accessibilityRole="radiogroup"
        testID={`${testID}-directions`}
        style={styles.directionRow}>
        {directionOptions.map((option) => {
          const active = direction === option.key;
          return (
            <Pressable
              key={option.key}
              accessibilityRole="radio"
              accessibilityState={{ selected: active }}
              onPress={() => handleSelectDirection(option.key)}
              testID={`${testID}-direction-${option.key}`}
              style={({ pressed }) => [
                styles.directionChip,
                {
                  backgroundColor: active
                    ? colors.brandPrimarySubtle
                    : pressed
                      ? colors.bgSurfaceInteractive
                      : colors.bgSurface,
                  borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}>
              <Icon
                name={option.icon}
                size={14}
                color={active ? colors.brandPrimary : colors.textSecondary}
              />
              <AppText
                variant="labelSmall"
                color={active ? colors.brandPrimary : colors.textSecondary}
                numberOfLines={1}>
                {option.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <InputField
        value={searchText}
        onChangeText={(value) => {
          setSearchText(value);
          if (inlineError) {
            setInlineError(null);
          }
        }}
        placeholder={copy.dependency.searchPlaceholder}
        leftIcon="Search"
        surfaceVariant="surface"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        testID={`${testID}-search`}
      />

      {inlineError ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          testID={`${testID}-error-banner`}
          style={[
            styles.errorBanner,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertTriangle" size={16} color={colors.dangerFg} />
          <AppText
            variant="bodySmall"
            color={colors.dangerFg}
            selectable
            style={styles.flexOne}>
            {inlineError}
          </AppText>
        </View>
      ) : null}

      {!canSearch ? (
        <View testID={`${testID}-hint`} style={styles.stateBox}>
          <Icon name="Search" size={20} color={colors.textMuted} />
          <AppText variant="bodySmall" tone="muted" align="center">
            {copy.dependency.minChars}
          </AppText>
        </View>
      ) : searchQuery.isLoading || !canRunQuery ? (
        <View testID={`${testID}-loading`} style={styles.stateBox}>
          <ActivityIndicator size="small" color={colors.brandPrimary} />
          <AppText variant="bodySmall" tone="muted">
            {copy.dependency.searching}
          </AppText>
        </View>
      ) : searchQuery.isError ? (
        <View testID={`${testID}-search-error`} style={styles.stateBox}>
          <Icon name="AlertCircle" size={20} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="secondary" align="center" selectable>
            {copy.dependency.loadFailed}
          </AppText>
          <Button
            variant="secondary"
            size="sm"
            label={copy.common.retry}
            onPress={() => void searchQuery.refetch()}
            style={styles.retryButton}
            testID={`${testID}-retry-search`}
          />
        </View>
      ) : candidates.length === 0 ? (
        <View testID={`${testID}-empty`} style={styles.stateBox}>
          <Icon name="Search" size={20} color={colors.textMuted} />
          <AppText variant="bodySmall" tone="muted" align="center">
            {copy.dependency.noMatch}
          </AppText>
        </View>
      ) : (
        <View testID={`${testID}-results`} style={styles.resultsList}>
          {candidates.map((item) => {
            const status = item.status in STATUS_TONE ? item.status : 'TODO';
            const isLinkingThis = pendingTaskId === item.taskId && createLinkMutation.isPending;

            return (
              <Pressable
                key={item.taskId}
                accessibilityRole="button"
                accessibilityLabel={`${item.taskKey} ${item.title}`}
                accessibilityState={{ busy: isLinkingThis, disabled: createLinkMutation.isPending }}
                disabled={createLinkMutation.isPending}
                onPress={() => handlePickTask(item)}
                testID={`${testID}-item-${item.taskId}`}
                style={({ pressed }) => [
                  styles.resultRow,
                  {
                    backgroundColor: pressed ? colors.bgSurfaceInteractive : colors.bgSurface,
                    borderColor: colors.borderSubtle,
                    opacity: createLinkMutation.isPending && !isLinkingThis ? 0.6 : 1,
                  },
                ]}>
                <View style={styles.resultContent}>
                  <View style={styles.resultHeader}>
                    <AppText variant="monoKey" tone="brand" selectable>
                      {item.taskKey}
                    </AppText>
                    <Badge label={copy.status[status]} tone={STATUS_TONE[status]} size="sm" />
                    {item.boardId !== boardId && item.boardName ? (
                      <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                        {item.boardName}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="bodySmall" tone="primary" numberOfLines={2}>
                    {item.title}
                  </AppText>
                </View>

                {isLinkingThis ? (
                  <ActivityIndicator size="small" color={colors.brandPrimary} />
                ) : (
                  <Icon name="Plus" size={18} color={colors.brandPrimary} />
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  directionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  directionChip: {
    minHeight: 36,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  errorBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
  stateBox: {
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  retryButton: {
    alignSelf: 'center',
  },
  resultsList: {
    gap: SPACING.sm,
  },
  resultRow: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  resultContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
});
