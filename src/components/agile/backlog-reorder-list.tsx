import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { AppText, AvatarGroup, Badge, Icon } from '@/components/ui';
import { useAgileCopy } from '@/i18n/agile-copy';
import { buildAssigneeAvatars } from '@/lib/assignee-avatars';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import type { BacklogTaskItem, ReorderBacklogTaskRequest } from '@/types/agile';
import type { WorkspaceMemberSummary } from '@/types/task';

const ESTIMATED_ROW_HEIGHT = 82;

export function buildReorderRequest(
  items: readonly BacklogTaskItem[],
  fromIndex: number,
  toIndex: number,
): ReorderBacklogTaskRequest | null {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return null;
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);

  return {
    taskId: moved.id,
    previousTaskId: toIndex > 0 ? next[toIndex - 1].id : null,
    nextTaskId: toIndex < next.length - 1 ? next[toIndex + 1].id : null,
  };
}

interface BacklogRowProps {
  item: BacklogTaskItem;
  members: readonly WorkspaceMemberSummary[];
  index: number;
  total: number;
  readOnly: boolean;
  isDragging: boolean;
  onDragActiveChange: (taskId: string | null) => void;
  onReorderIndices: (fromIndex: number, toIndex: number) => void;
  onPressTask: (taskId: string) => void;
  onMoveToSprint: (item: BacklogTaskItem) => void;
  testID?: string;
}

function BacklogTaskRow({
  item,
  members,
  index,
  total,
  readOnly,
  isDragging,
  onDragActiveChange,
  onReorderIndices,
  onPressTask,
  onMoveToSprint,
  testID,
}: BacklogRowProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const copy = useAgileCopy();
  const translateY = useSharedValue(0);

  const commitDragOffset = useCallback(
    (offsetY: number) => {
      onDragActiveChange(null);
      const deltaRows = Math.round(offsetY / ESTIMATED_ROW_HEIGHT);
      if (deltaRows === 0) {
        return;
      }
      const targetIndex = Math.max(0, Math.min(total - 1, index + deltaRows));
      if (targetIndex !== index) {
        onReorderIndices(index, targetIndex);
      }
    },
    [index, onDragActiveChange, onReorderIndices, total],
  );

  const setDragging = useCallback(
    (active: boolean) => {
      onDragActiveChange(active ? item.id : null);
    },
    [item.id, onDragActiveChange],
  );

  const panGesture = Gesture.Pan()
    .enabled(!readOnly && total > 1)
    .onBegin(() => {
      runOnJS(setDragging)(true);
    })
    .onUpdate((event) => {
      translateY.value = event.translationY;
    })
    .onEnd((event) => {
      const finalY = event.translationY;
      translateY.value = withSpring(0, { damping: 20, stiffness: 220 });
      runOnJS(commitDragOffset)(finalY);
    })
    .onFinalize(() => {
      translateY.value = withSpring(0, { damping: 20, stiffness: 220 });
      runOnJS(setDragging)(false);
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    zIndex: isDragging ? 20 : 1,
  }));

  const priorityTone =
    item.priority === 'URGENT'
      ? 'danger'
      : item.priority === 'HIGH'
        ? 'warning'
        : item.priority === 'MEDIUM'
          ? 'info'
          : 'neutral';
  const priorityLabel =
    item.priority === 'URGENT'
      ? t('taskDetail.priority.urgent')
      : item.priority === 'HIGH'
        ? t('taskDetail.priority.high')
        : item.priority === 'LOW'
          ? t('taskDetail.priority.low')
          : t('taskDetail.priority.medium');

  return (
    <Animated.View
      testID={`${testID}-row-${item.id}`}
      style={[
        styles.row,
        {
          backgroundColor: isDragging
            ? colors.bgSurfaceElevated
            : colors.bgSurface,
          borderColor: isDragging ? colors.brandPrimary : colors.borderSubtle,
        },
        animatedStyle,
      ]}>
      {!readOnly ? (
        <GestureDetector gesture={panGesture}>
          <View
            accessible
            accessibilityLabel={copy.planning.dragHint}
            testID={`${testID}-drag-handle-${item.id}`}
            style={[
              styles.dragHandle,
              { backgroundColor: colors.bgSurfaceColumn },
            ]}>
            <View style={[styles.gripBar, { backgroundColor: colors.textMuted }]} />
            <View style={[styles.gripBar, { backgroundColor: colors.textMuted }]} />
            <View style={[styles.gripBar, { backgroundColor: colors.textMuted }]} />
          </View>
        </GestureDetector>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => onPressTask(item.id)}
        testID={`${testID}-open-${item.id}`}
        style={styles.rowBody}>
        <View style={styles.titleRow}>
          <AppText variant="monoKey" tone="muted">
            {item.taskKey}
          </AppText>
          <Badge label={priorityLabel} tone={priorityTone} size="sm" />
          <Badge
            label={`${item.storyPoints ?? 0} ${copy.common.pointsShort}`}
            tone="info"
            size="sm"
          />
          {item.blocked ? (
            <Badge label={t('taskDetail.blocked')} tone="danger" size="sm" icon="Ban" />
          ) : null}
          <AvatarGroup
            people={buildAssigneeAvatars(item, (userId) =>
              members.find((member) => member.userId === userId),
            )}
            size="xs"
            testID={`${testID}-assignees-${item.id}`}
          />
        </View>
        <AppText variant="bodySmall" tone="primary" numberOfLines={2}>
          {item.title}
        </AppText>
      </Pressable>

      {!readOnly ? (
        <View style={styles.actionsCol}>
          <View style={styles.moveBtnsRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${copy.planning.moveUp} ${item.taskKey}`}
              disabled={index === 0}
              onPress={() => onReorderIndices(index, index - 1)}
              testID={`${testID}-move-up-${item.id}`}
              style={[
                styles.smallBtn,
                {
                  backgroundColor: colors.bgSurfaceColumn,
                  opacity: index === 0 ? 0.35 : 1,
                },
              ]}>
              <View style={styles.rotateUp}>
                <Icon name="ChevronDown" size={14} color={colors.textSecondary} />
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${copy.planning.moveDown} ${item.taskKey}`}
              disabled={index === total - 1}
              onPress={() => onReorderIndices(index, index + 1)}
              testID={`${testID}-move-down-${item.id}`}
              style={[
                styles.smallBtn,
                {
                  backgroundColor: colors.bgSurfaceColumn,
                  opacity: index === total - 1 ? 0.35 : 1,
                },
              ]}>
              <Icon name="ChevronDown" size={14} color={colors.textSecondary} />
            </Pressable>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${copy.planning.moveToSprint} ${item.taskKey}`}
            onPress={() => onMoveToSprint(item)}
            testID={`${testID}-to-sprint-${item.id}`}
            style={[
              styles.toSprintBtn,
              {
                backgroundColor: colors.brandPrimarySubtle,
                borderColor: colors.brandPrimary,
              },
            ]}>
            <AppText variant="microCaption" color={colors.brandPrimary}>
              + Sprint
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </Animated.View>
  );
}

export interface BacklogReorderListProps {
  items: readonly BacklogTaskItem[];
  members: readonly WorkspaceMemberSummary[];
  readOnly?: boolean;
  onReorder: (fromIndex: number, toIndex: number, request: ReorderBacklogTaskRequest) => void;
  onPressTask: (taskId: string) => void;
  onMoveToSprint: (item: BacklogTaskItem) => void;
  testID?: string;
}

export function BacklogReorderList({
  items,
  members,
  readOnly = false,
  onReorder,
  onPressTask,
  onMoveToSprint,
  testID = 'backlog-reorder-list',
}: BacklogReorderListProps) {
  const copy = useAgileCopy();
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const handleReorderIndices = useCallback(
    (fromIndex: number, toIndex: number) => {
      const request = buildReorderRequest(items, fromIndex, toIndex);
      if (!request) {
        return;
      }
      onReorder(fromIndex, toIndex, request);
    },
    [items, onReorder],
  );

  if (items.length === 0) {
    return (
      <View testID={`${testID}-empty`} style={styles.emptyBox}>
        <AppText variant="bodySmall" tone="muted">
          {copy.planning.emptyBacklog}
        </AppText>
      </View>
    );
  }

  return (
    <View testID={testID} style={styles.list}>
      {!readOnly ? (
        <AppText variant="microCaption" tone="muted">
          {copy.planning.dragHint}
        </AppText>
      ) : null}
      {items.map((item, idx) => (
        <BacklogTaskRow
          key={item.id}
          item={item}
          members={members}
          index={idx}
          total={items.length}
          readOnly={readOnly}
          isDragging={draggingId === item.id}
          onDragActiveChange={setDraggingId}
          onReorderIndices={handleReorderIndices}
          onPressTask={onPressTask}
          onMoveToSprint={onMoveToSprint}
          testID={testID}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: SPACING.sm,
  },
  emptyBox: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm,
  },
  dragHandle: {
    width: 24,
    height: 44,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  gripBar: {
    width: 12,
    height: 2,
    borderRadius: 1,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  actionsCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  moveBtnsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  smallBtn: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rotateUp: {
    transform: [{ rotate: '180deg' }],
  },
  toSprintBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
});
