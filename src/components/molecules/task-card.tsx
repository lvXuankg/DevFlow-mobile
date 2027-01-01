import { memo } from 'react';
import {
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  AppText,
  AvatarGroup,
  Badge,
  Icon,
  type AvatarGroupPerson,
  type BadgeTone,
  type IconName,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useShellCopy, type ShellCopy } from '@/i18n/shell-copy';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

export type TaskCardUrgency = 'normal' | 'high' | 'urgent';

export interface TaskCardLabel {
  id?: string;
  label: string;
  tone?: BadgeTone;
}

export interface TaskCardChecklist {
  completed: number;
  total: number;
}

export interface TaskCardPullRequest {
  label: string;
  icon?: IconName;
  tone?: BadgeTone;
}

export type TaskCardCiState = 'success' | 'danger' | 'warning';

export interface TaskCardCiStatus {
  label: string;
  state: TaskCardCiState;
  icon?: IconName;
}

export interface TaskCardProps {
  taskKey: string;
  title: string;
  urgency?: TaskCardUrgency;
  /** Override default Vietnamese priority label derived from `urgency`, or pass `null` to hide the priority badge. */
  priorityLabel?: string | null;
  priorityTone?: BadgeTone;
  /** Story points count (formatted as `"<n> điểm"`) or custom localized label string. */
  storyPoints?: number | string;
  isBlocked?: boolean;
  blockedLabel?: string;
  labels?: readonly TaskCardLabel[];
  assignees?: readonly AvatarGroupPerson[];
  checklist?: TaskCardChecklist | string;
  dueDateLabel?: string;
  isOverdue?: boolean;
  pullRequest?: TaskCardPullRequest;
  ciStatus?: TaskCardCiStatus;
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_PRIORITY_META: Record<
  TaskCardUrgency,
  { labelKey: 'priorityNormal' | 'priorityHigh' | 'priorityUrgent'; tone: BadgeTone }
> = {
  normal: { labelKey: 'priorityNormal', tone: 'info' },
  high: { labelKey: 'priorityHigh', tone: 'warning' },
  urgent: { labelKey: 'priorityUrgent', tone: 'danger' },
};

const DEFAULT_CI_ICONS: Record<TaskCardCiState, IconName> = {
  success: 'CheckCircle',
  danger: 'AlertTriangle',
  warning: 'Clock',
};

function formatStoryPoints(
  storyPoints: number | string | undefined,
  copy: ShellCopy,
): string | null {
  if (storyPoints === undefined || storyPoints === '') {
    return null;
  }
  return typeof storyPoints === 'number' ? copy.task.points(storyPoints) : storyPoints;
}

function formatChecklist(checklist: TaskCardChecklist | string | undefined): string | null {
  if (!checklist) {
    return null;
  }
  if (typeof checklist === 'string') {
    return checklist;
  }
  return `${checklist.completed}/${checklist.total}`;
}

export const TaskCard = memo(function TaskCard({
  taskKey,
  title,
  urgency = 'normal',
  priorityLabel,
  priorityTone,
  storyPoints,
  isBlocked = false,
  blockedLabel: blockedLabelProp,
  labels,
  assignees = [],
  checklist,
  dueDateLabel,
  isOverdue = false,
  pullRequest,
  ciStatus,
  onPress,
  onLongPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  className,
  style,
}: TaskCardProps) {
  const { colors, shadows } = useDevFlowTheme();
  const copy = useShellCopy();
  const blockedLabel = blockedLabelProp ?? copy.task.blocked;

  const defaultPriority = DEFAULT_PRIORITY_META[urgency];
  const resolvedPriorityLabel =
    priorityLabel === null ? null : (priorityLabel ?? copy.task[defaultPriority.labelKey]);
  const resolvedPriorityTone = priorityTone ?? defaultPriority.tone;
  const resolvedStoryPoints = formatStoryPoints(storyPoints, copy);
  const resolvedChecklist = formatChecklist(checklist);

  const stripeColor =
    urgency === 'urgent'
      ? colors.dangerFg
      : urgency === 'high'
        ? colors.warningFg
        : null;

  const hasLabels = Boolean(labels && labels.length > 0);
  const hasFooter = Boolean(assignees.length > 0 || resolvedChecklist || dueDateLabel);
  const hasDevOps = Boolean(pullRequest || ciStatus);
  const isInteractive = Boolean((onPress || onLongPress) && !disabled);

  const composedAccessibilityLabel =
    accessibilityLabel ??
    [
      taskKey,
      title,
      resolvedPriorityLabel,
      resolvedStoryPoints,
      isBlocked ? blockedLabel : null,
      assignees.map((person) => person.name).filter(Boolean).join(', ') || null,
      dueDateLabel,
    ]
      .filter((part): part is string => Boolean(part))
      .join(', ');

  return (
    <Pressable
      accessible
      accessibilityRole={onPress || onLongPress ? 'button' : undefined}
      accessibilityLabel={composedAccessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={onPress || onLongPress ? { disabled } : undefined}
      disabled={!isInteractive}
      onPress={onPress}
      onLongPress={onLongPress}
      testID={testID}
      className={className}
      style={({ pressed }) => [
        styles.shell,
        shadows.card,
        {
          backgroundColor: colors.bgSurface,
          borderColor: pressed && isInteractive ? colors.borderStrong : colors.borderSubtle,
          opacity: disabled ? 0.6 : pressed && isInteractive ? 0.94 : 1,
        },
        style,
      ]}>
      {stripeColor ? (
        <View
          testID={testID ? `${testID}-urgency-stripe` : undefined}
          style={[styles.urgencyStripe, { backgroundColor: stripeColor }]}
        />
      ) : null}

      <View style={styles.body}>
        <View style={styles.metaRow}>
          <View
            testID={testID ? `${testID}-key-pill` : undefined}
            style={[
              styles.keyPill,
              { backgroundColor: colors.bgSurfaceInteractive },
            ]}>
            <AppText
              variant="monoKey"
              tone="secondary"
              numberOfLines={1}
              maxFontSizeMultiplier={1.25}>
              {taskKey}
            </AppText>
          </View>

          {resolvedPriorityLabel ? (
            <Badge
              label={resolvedPriorityLabel}
              tone={resolvedPriorityTone}
              size="sm"
              testID={testID ? `${testID}-priority-badge` : undefined}
            />
          ) : null}

          {resolvedStoryPoints ? (
            <Badge
              label={resolvedStoryPoints}
              tone="violet"
              size="sm"
              testID={testID ? `${testID}-points-badge` : undefined}
            />
          ) : null}

          {isBlocked ? (
            <Badge
              label={blockedLabel}
              tone="danger"
              size="sm"
              icon="Ban"
              testID={testID ? `${testID}-blocked-badge` : undefined}
            />
          ) : null}
        </View>

        <AppText
          variant="taskCardTitle"
          tone="primary"
          numberOfLines={2}
          ellipsizeMode="tail">
          {title}
        </AppText>

        {hasLabels && labels ? (
          <View style={styles.labelsRow}>
            {labels.map((item, index) => (
              <Badge
                key={item.id ?? `${item.label}-${index}`}
                label={item.label}
                tone={item.tone ?? 'neutral'}
                size="sm"
                dot
              />
            ))}
          </View>
        ) : null}

        {hasFooter ? (
          <View style={styles.footerRow}>
            <View style={styles.assigneeGroup}>
              <AvatarGroup
                people={assignees}
                size="xs"
                testID={testID ? `${testID}-assignees` : undefined}
              />
              {assignees.length === 1 && assignees[0].name ? (
                <AppText
                  variant="microCaption"
                  tone="secondary"
                  numberOfLines={1}
                  ellipsizeMode="tail"
                  style={styles.assigneeName}>
                  {assignees[0].name}
                </AppText>
              ) : null}
            </View>

            <View style={styles.statsGroup}>
              {resolvedChecklist ? (
                <View style={styles.statItem}>
                  <Icon
                    name="CheckSquare"
                    size={13}
                    color={colors.successFg}
                  />
                  <AppText
                    variant="microCaption"
                    tone="success"
                    numberOfLines={1}>
                    {resolvedChecklist}
                  </AppText>
                </View>
              ) : null}

              {dueDateLabel ? (
                <View
                  style={styles.statItem}
                  testID={testID ? `${testID}-due-date` : undefined}>
                  <Icon
                    name="Calendar"
                    size={13}
                    color={isOverdue ? colors.dangerFg : colors.textMuted}
                  />
                  <AppText
                    variant="microCaption"
                    tone={isOverdue ? 'danger' : 'muted'}
                    numberOfLines={1}>
                    {dueDateLabel}
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        {hasDevOps ? (
          <View style={styles.devOpsRow}>
            {pullRequest ? (
              <Badge
                label={pullRequest.label}
                tone={pullRequest.tone ?? 'violet'}
                size="sm"
                icon={pullRequest.icon ?? 'GitMerge'}
                testID={testID ? `${testID}-pr-badge` : undefined}
              />
            ) : null}

            {ciStatus ? (
              <Badge
                label={ciStatus.label}
                tone={ciStatus.state}
                size="sm"
                icon={ciStatus.icon ?? DEFAULT_CI_ICONS[ciStatus.state]}
                testID={testID ? `${testID}-ci-badge` : undefined}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  urgencyStripe: {
    width: 4,
    alignSelf: 'stretch',
  },
  body: {
    flex: 1,
    padding: SPACING.md,
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  keyPill: {
    minHeight: 20,
    borderRadius: RADIUS.micro,
    paddingVertical: 2,
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  labelsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    minHeight: 20,
  },
  assigneeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  assigneeName: {
    flexShrink: 1,
  },
  statsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  devOpsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
});
