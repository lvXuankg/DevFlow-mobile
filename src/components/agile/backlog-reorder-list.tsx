import * as Haptics from 'expo-haptics';
import { memo, useDeferredValue, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { AppText, AvatarGroup, Badge, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useStableCallback } from '@/hooks/use-stable-callback';
import { useAgileCopy } from '@/i18n/agile-copy';
import { buildAssigneeAvatars } from '@/lib/assignee-avatars';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import type { BacklogTaskItem, ReorderBacklogTaskRequest } from '@/types/agile';
import type { WorkspaceMemberSummary } from '@/types/task';

const ROW_GAP = SPACING.sm;
/** Rows mounted with the screen; the rest follow right after, so a long backlog opens fast. */
const FIRST_PAINT_ROWS = 10;
const DRAG_LONG_PRESS_MS = 250;
const SETTLE_MS = 160;
/** Clears a dropped card that the parent never moved, for example after a rejected request. */
const DROP_RESET_MS = 600;
/** Grows the 28px arrow buttons to a comfortable target without overlapping each other. */
const ARROW_HIT_SLOP = { top: 10, bottom: 3, left: 2, right: 2 } as const;
const SPRINT_HIT_SLOP = { top: 3, bottom: 12, left: 8, right: 8 } as const;

/** Row the dragged card lands on once it has passed the middle of each neighbour. */
export function resolveDropIndex(
  heights: readonly number[],
  fromIndex: number,
  offsetY: number,
  gap: number,
): number {
  'worklet';
  let target = fromIndex;
  let travelled = 0;
  if (offsetY > 0) {
    for (let index = fromIndex + 1; index < heights.length; index += 1) {
      const span = heights[index] + gap;
      if (offsetY < travelled + span / 2) {
        break;
      }
      travelled += span;
      target = index;
    }
  } else {
    for (let index = fromIndex - 1; index >= 0; index -= 1) {
      const span = heights[index] + gap;
      if (-offsetY < travelled + span / 2) {
        break;
      }
      travelled += span;
      target = index;
    }
  }
  return target;
}

/** Distance from a card's slot to its drop slot, given the heights of the cards in between. */
export function resolveDropOffset(
  heights: readonly number[],
  fromIndex: number,
  toIndex: number,
  gap: number,
): number {
  'worklet';
  let offset = 0;
  for (let index = fromIndex + 1; index <= toIndex; index += 1) {
    offset += heights[index] + gap;
  }
  for (let index = toIndex; index < fromIndex; index += 1) {
    offset -= heights[index] + gap;
  }
  return offset;
}

interface DragState {
  /** Row heights in list order, measured on layout. */
  heights: SharedValue<number[]>;
  /** Index of the lifted card, or -1 while nothing moves. */
  fromIndex: SharedValue<number>;
  toIndex: SharedValue<number>;
  offsetY: SharedValue<number>;
  /** Number of drops whose new order is on screen. */
  dropCount: SharedValue<number>;
}

interface DropHistory {
  count: number;
  /** Last drop that moved each card. */
  byTask: Record<string, number>;
}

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
  /** Last drop that moved this card; also part of its key, see `BacklogReorderList`. */
  movedInDrop: number;
  drag: DragState;
  onDragStart: (taskId: string) => void;
  onDragEnd: (fromIndex: number, toIndex: number) => void;
  onRowLayout: (taskId: string, height: number) => void;
  onReorderIndices: (fromIndex: number, toIndex: number) => void;
  onPressTask: (taskId: string) => void;
  onMoveToSprint: (item: BacklogTaskItem) => void;
  testID?: string;
}

const BacklogTaskRow = memo(function BacklogTaskRow({
  item,
  members,
  index,
  total,
  readOnly,
  isDragging,
  movedInDrop,
  drag,
  onDragStart,
  onDragEnd,
  onRowLayout,
  onReorderIndices,
  onPressTask,
  onMoveToSprint,
  testID,
}: BacklogRowProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const copy = useAgileCopy();

  // Long press anywhere on the card lifts it, so a plain swipe still scrolls the page.
  const panGesture = Gesture.Pan()
    .enabled(!readOnly && total > 1)
    .activateAfterLongPress(DRAG_LONG_PRESS_MS)
    .onStart(() => {
      'worklet';
      if (drag.fromIndex.get() !== -1) {
        return;
      }
      drag.offsetY.set(0);
      drag.toIndex.set(index);
      drag.fromIndex.set(index);
      runOnJS(onDragStart)(item.id);
    })
    .onUpdate((event) => {
      'worklet';
      if (drag.fromIndex.get() !== index) {
        return;
      }
      drag.offsetY.set(event.translationY);
      const target = resolveDropIndex(drag.heights.get(), index, event.translationY, ROW_GAP);
      if (target !== drag.toIndex.get()) {
        drag.toIndex.set(target);
      }
    })
    .onFinalize((_event, success) => {
      'worklet';
      const from = drag.fromIndex.get();
      if (from !== index) {
        // The order changed under the finger and already ended this drag.
        if (from === -1 && success) {
          runOnJS(onDragEnd)(index, index);
        }
        return;
      }
      if (!success) {
        drag.toIndex.set(index);
      }
      const target = drag.toIndex.get();
      const slotOffset = resolveDropOffset(drag.heights.get(), index, target, ROW_GAP);
      drag.offsetY.set(
        withTiming(slotOffset, { duration: SETTLE_MS }, () => {
          runOnJS(onDragEnd)(index, target);
        }),
      );
    });

  const animatedStyle = useAnimatedStyle(() => {
    const from = drag.fromIndex.get();
    // A card mounted by the latest drop starts in its new slot, so the old offsets skip it.
    if (from === -1 || movedInDrop > drag.dropCount.get()) {
      return { transform: [{ translateY: 0 }], zIndex: 1 };
    }
    if (from === index) {
      return { transform: [{ translateY: drag.offsetY.get() }], zIndex: 20 };
    }
    // Neighbours step aside to show where the card will land.
    const to = drag.toIndex.get();
    const span = (drag.heights.get()[from] ?? 0) + ROW_GAP;
    const shift = index > from && index <= to ? -span : index < from && index >= to ? span : 0;
    return {
      transform: [{ translateY: withTiming(shift, { duration: SETTLE_MS }) }],
      zIndex: 1,
    };
  });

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
    <GestureDetector gesture={panGesture}>
      <Animated.View
        collapsable={false}
        onLayout={(event) => onRowLayout(item.id, event.nativeEvent.layout.height)}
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
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => onPressTask(item.id)}
          testID={`${testID}-open-${item.id}`}
          style={({ pressed }) => [styles.rowBody, pressed ? styles.pressed : null]}>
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
                hitSlop={ARROW_HIT_SLOP}
                testID={`${testID}-move-up-${item.id}`}
                style={({ pressed }) => [
                  styles.smallBtn,
                  {
                    backgroundColor: pressed ? colors.bgSurfaceInteractive : colors.bgSurfaceColumn,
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
                hitSlop={ARROW_HIT_SLOP}
                testID={`${testID}-move-down-${item.id}`}
                style={({ pressed }) => [
                  styles.smallBtn,
                  {
                    backgroundColor: pressed ? colors.bgSurfaceInteractive : colors.bgSurfaceColumn,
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
              hitSlop={SPRINT_HIT_SLOP}
              testID={`${testID}-to-sprint-${item.id}`}
              style={({ pressed }) => [
                pressed ? styles.pressed : null,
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
    </GestureDetector>
  );
});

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
  // Order shown from the drop until the parent delivers it, which takes at least one more render.
  const [dropped, setDropped] = useState<{
    source: readonly BacklogTaskItem[];
    rows: readonly BacklogTaskItem[];
  } | null>(null);
  const [drops, setDrops] = useState<DropHistory>({ count: 0, byTask: {} });
  if (dropped && dropped.source !== items) {
    setDropped(null);
  }
  const rows = dropped?.source === items ? dropped.rows : items;
  const showAllRows = useDeferredValue(true, false);
  const mountedRows = showAllRows ? rows : rows.slice(0, FIRST_PAINT_ROWS);
  const orderKey = rows.map((item) => item.id).join();

  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Rows report their height one by one within a frame, and a shared value read back on the JS
  // thread misses writes that are still queued. Collect here, then publish the whole list.
  const measuredHeights = useRef(new Map<string, number>());
  const heights = useSharedValue<number[]>([]);
  const fromIndex = useSharedValue(-1);
  const toIndex = useSharedValue(-1);
  const offsetY = useSharedValue(0);
  const dropCount = useSharedValue(0);
  const [drag] = useState<DragState>(() => ({ heights, fromIndex, toIndex, offsetY, dropCount }));

  const publishHeights = useStableCallback(() => {
    heights.set(rows.map((item) => measuredHeights.current.get(item.id) ?? 0));
  });

  // Every card already sits in its final slot here, so the drag can end without moving anything.
  useLayoutEffect(() => {
    fromIndex.set(-1);
    dropCount.set(drops.count);
    publishHeights();
  }, [dropCount, drops.count, fromIndex, orderKey, publishHeights]);

  useEffect(
    () => () => {
      if (resetTimer.current !== null) {
        clearTimeout(resetTimer.current);
      }
    },
    [],
  );

  const handleRowLayout = useStableCallback((taskId: string, height: number) => {
    measuredHeights.current.set(taskId, height);
    publishHeights();
  });

  const handleReorderIndices = useStableCallback((from: number, to: number) => {
    const request = buildReorderRequest(rows, from, to);
    if (request) {
      onReorder(from, to, request);
    }
  });

  const handleDragStart = useStableCallback((taskId: string) => {
    if (process.env.EXPO_OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setDraggingId(taskId);
  });

  const handleDragEnd = useStableCallback((from: number, to: number) => {
    setDraggingId(null);
    if (from === to || !rows[from] || !rows[to]) {
      fromIndex.set(-1);
      return;
    }
    const next = [...rows];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    const count = drops.count + 1;
    const byTask = { ...drops.byTask };
    for (const item of next.slice(Math.min(from, to), Math.max(from, to) + 1)) {
      byTask[item.id] = count;
    }
    setDropped({ source: items, rows: next });
    setDrops({ count, byTask });
    handleReorderIndices(from, to);
    if (resetTimer.current !== null) {
      clearTimeout(resetTimer.current);
    }
    resetTimer.current = setTimeout(() => setDropped(null), DROP_RESET_MS);
  });

  const handlePressTask = useStableCallback(onPressTask);
  const handleMoveToSprint = useStableCallback(onMoveToSprint);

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
      {/* Cards moved by a drop remount: a reused view would show its old offset for one frame. */}
      {mountedRows.map((item, idx) => (
        <BacklogTaskRow
          key={`${item.id}:${drops.byTask[item.id] ?? 0}`}
          movedInDrop={drops.byTask[item.id] ?? 0}
          item={item}
          members={members}
          index={idx}
          total={rows.length}
          readOnly={readOnly}
          isDragging={draggingId === item.id}
          drag={drag}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onRowLayout={handleRowLayout}
          onReorderIndices={handleReorderIndices}
          onPressTask={handlePressTask}
          onMoveToSprint={handleMoveToSprint}
          testID={testID}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: ROW_GAP,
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
  pressed: {
    opacity: 0.7,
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
