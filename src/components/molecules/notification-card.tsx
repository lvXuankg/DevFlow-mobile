import {
  StyleSheet,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { AppText, Icon, type IconName } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useShellCopy } from '@/i18n/shell-copy';
import {
  RADIUS,
  SPACING,
  useDevFlowTheme,
  type DevFlowColors,
} from '@/theme';

export type NotificationCardType =
  | 'mention'
  | 'ci_fail'
  | 'deadline'
  | 'pr'
  | 'comment'
  | 'system';

export interface NotificationCardProps {
  type: NotificationCardType;
  title: string;
  body: string;
  meta?: string;
  unread?: boolean;
  onPress?: (event: GestureResponderEvent) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const NOTIFICATION_TYPE_META: Record<
  NotificationCardType,
  {
    bgKey: keyof DevFlowColors;
    fgKey: keyof DevFlowColors;
    icon: IconName;
  }
> = {
  ci_fail: {
    bgKey: 'dangerBg',
    fgKey: 'dangerFg',
    icon: 'AlertTriangle',
  },
  deadline: {
    bgKey: 'warningBg',
    fgKey: 'warningFg',
    icon: 'Clock',
  },
  mention: {
    bgKey: 'brandPrimarySubtle',
    fgKey: 'brandPrimary',
    icon: 'MessageSquare',
  },
  pr: {
    bgKey: 'brandVioletSubtle',
    fgKey: 'brandViolet',
    icon: 'GitPullRequest',
  },
  comment: {
    bgKey: 'infoBg',
    fgKey: 'infoFg',
    icon: 'MessageSquare',
  },
  system: {
    bgKey: 'bgSurfaceInteractive',
    fgKey: 'textSecondary',
    icon: 'Bell',
  },
};

export function NotificationCard({
  type,
  title,
  body,
  meta,
  unread = false,
  onPress,
  onLongPress,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  className,
  style,
}: NotificationCardProps) {
  const copy = useShellCopy();
  const { colors } = useDevFlowTheme();
  const typeMeta = NOTIFICATION_TYPE_META[type];
  const iconBgColor = colors[typeMeta.bgKey];
  const iconFgColor = colors[typeMeta.fgKey];
  const isInteractive = Boolean((onPress || onLongPress) && !disabled);

  const composedAccessibilityLabel =
    accessibilityLabel ??
    [unread ? copy.common.unread : null, title, body, meta]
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
        styles.container,
        {
          backgroundColor: colors.bgSurface,
          borderColor: pressed && isInteractive ? colors.borderStrong : colors.borderSubtle,
          opacity: disabled ? 0.6 : pressed && isInteractive ? 0.94 : 1,
        },
        style,
      ]}>
      <View
        testID={testID ? `${testID}-icon-box` : undefined}
        style={[styles.iconBox, { backgroundColor: iconBgColor }]}>
        <Icon
          name={typeMeta.icon}
          size={18}
          color={iconFgColor}
          testID={testID ? `${testID}-icon` : undefined}
        />
      </View>

      <View style={styles.content}>
        <View style={styles.headerRow}>
          <AppText
            variant="labelSmall"
            tone="primary"
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.title}>
            {title}
          </AppText>

          {unread ? (
            <View
              testID={testID ? `${testID}-unread-dot` : undefined}
              style={[
                styles.unreadDot,
                { backgroundColor: colors.brandPrimary },
              ]}
            />
          ) : null}
        </View>

        <AppText
          variant="bodySmall"
          tone="secondary"
          numberOfLines={2}
          ellipsizeMode="tail">
          {body}
        </AppText>

        {meta ? (
          <AppText
            variant="microCaption"
            tone="muted"
            numberOfLines={1}
            ellipsizeMode="tail">
            {meta}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 76,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: SPACING.md,
    gap: 10,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  content: {
    flex: 1,
    gap: SPACING.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  title: {
    flex: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
    flexShrink: 0,
  },
});
