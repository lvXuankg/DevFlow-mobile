import * as Haptics from 'expo-haptics';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge } from '@/components/ui/badge';
import { BrandMark } from '@/components/ui/brand-mark';
import { Icon, type IconName } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { useShellCopy } from '@/i18n/shell-copy';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING, type DevFlowColors } from '@/theme/tokens';

export type TopAppBarVariant = 'board' | 'subpage' | 'triage';

export type TopAppBarActionTone =
  | 'primary'
  | 'secondary'
  | 'brand'
  | 'muted'
  | 'danger';

export interface TopAppBarAction {
  key?: string;
  icon: IconName;
  accessibilityLabel: string;
  onPress?: () => void;
  tone?: TopAppBarActionTone;
  /** Render a compact unread dot on the action button when true or when `unreadCount > 0`. */
  showDot?: boolean;
  unreadCount?: number;
  disabled?: boolean;
  testID?: string;
}

export interface TopAppBarProps {
  variant: TopAppBarVariant;
  title: string;
  /** Optional status dot color in `variant="board"` (defaults to `colors.statusDone`). */
  statusDotColor?: string;
  /** Handler for board/workspace selector pill in `variant="board"`. */
  onPressTitle?: () => void;
  titleAccessibilityLabel?: string;
  /** Back button handler in `variant="subpage"`. */
  onBack?: () => void;
  backAccessibilityLabel?: string;
  /** Optional filter pill label in `variant="triage"` (e.g. `"Tất cả ▾"`). */
  filterLabel?: string;
  onPressFilter?: () => void;
  filterAccessibilityLabel?: string;
  /** Unread badge count used by default `Bell` action in `variant="triage"`. */
  unreadCount?: number;
  /** Default action handlers used when `rightActions` is omitted on `board` / `triage`. */
  onPressAi?: () => void;
  onPressMore?: () => void;
  onPressNotifications?: () => void;
  /** Explicit right-side circular icon actions (44x44pt each). Pass `[]` to hide default actions. */
  rightActions?: readonly TopAppBarAction[];
  /**
   * Apply top safe-area inset padding via `useSafeAreaInsets().top`.
   * When omitted, automatically applies `insets.top` while online and skips it
   * when `GlobalSyncBannerHost` (`selectIsGlobalSyncBannerVisible`) already consumes the top inset.
   */
  includeTopInset?: boolean;
  backgroundColor?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const ACTION_TONE_COLOR_KEY: Record<TopAppBarActionTone, keyof DevFlowColors> = {
  primary: 'textPrimary',
  secondary: 'textSecondary',
  brand: 'brandPrimary',
  muted: 'textMuted',
  danger: 'dangerFg',
};

function triggerLightHaptic() {
  if (process.env.EXPO_OS !== 'web') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }
}

export function TopAppBar({
  variant,
  title,
  statusDotColor,
  onPressTitle,
  titleAccessibilityLabel,
  onBack,
  backAccessibilityLabel: backAccessibilityLabelProp,
  filterLabel,
  onPressFilter,
  filterAccessibilityLabel,
  unreadCount = 0,
  onPressAi,
  onPressMore,
  onPressNotifications,
  rightActions,
  includeTopInset,
  backgroundColor,
  testID,
  style,
}: TopAppBarProps) {
  const copy = useShellCopy();
  const backAccessibilityLabel = backAccessibilityLabelProp ?? copy.common.back;
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const isGlobalSyncBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);
  const shouldApplyTopInset =
    includeTopInset !== undefined ? includeTopInset : !isGlobalSyncBannerVisible;
  const resolvedBackground = backgroundColor ?? colors.bgCanvas;

  const resolvedRightActions: readonly TopAppBarAction[] = (() => {
    if (rightActions !== undefined) {
      return rightActions;
    }

    if (variant === 'board') {
      return [
        {
          key: 'ai',
          icon: 'Sparkles',
          tone: 'brand',
          accessibilityLabel: copy.topBar.assistant,
          onPress: onPressAi,
          testID: testID ? `${testID}-action-ai` : 'top-app-bar-action-ai',
        },
        {
          key: 'more',
          icon: 'MoreHorizontal',
          tone: 'secondary',
          accessibilityLabel: copy.topBar.more,
          onPress: onPressMore,
          testID: testID ? `${testID}-action-more` : 'top-app-bar-action-more',
        },
      ];
    }

    if (variant === 'triage') {
      return [
        {
          key: 'notifications',
          icon: 'Bell',
          tone: 'secondary',
          accessibilityLabel:
            unreadCount > 0 ? copy.topBar.notificationsUnread(unreadCount) : copy.topBar.notifications,
          unreadCount,
          showDot: unreadCount > 0,
          onPress: onPressNotifications,
          testID: testID
            ? `${testID}-action-notifications`
            : 'top-app-bar-action-notifications',
        },
        {
          key: 'ai',
          icon: 'Sparkles',
          tone: 'brand',
          accessibilityLabel: copy.topBar.assistant,
          onPress: onPressAi,
          testID: testID ? `${testID}-action-ai` : 'top-app-bar-action-ai',
        },
      ];
    }

    return [];
  })();

  const handleBackPress = () => {
    triggerLightHaptic();
    onBack?.();
  };

  const handleTitlePress = () => {
    triggerLightHaptic();
    onPressTitle?.();
  };

  const handleFilterPress = () => {
    triggerLightHaptic();
    onPressFilter?.();
  };

  return (
    <View
      testID={testID ?? `top-app-bar-${variant}`}
      style={[
        styles.wrapper,
        {
          backgroundColor: resolvedBackground,
          paddingTop: shouldApplyTopInset ? insets.top : 0,
        },
        style,
      ]}>
      <View style={styles.bar}>
        {variant === 'board' ? (
          <View style={styles.leftBoard}>
            <BrandMark size="sm" testID={testID ? `${testID}-brand` : undefined} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={titleAccessibilityLabel ?? title}
              accessibilityState={{ disabled: !onPressTitle }}
              disabled={!onPressTitle}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
              onPress={handleTitlePress}
              testID={testID ? `${testID}-board-selector` : 'top-app-bar-board-selector'}
              style={({ pressed }) => [
                styles.boardPill,
                pressed && onPressTitle
                  ? { backgroundColor: colors.bgSurfaceInteractive }
                  : null,
              ]}>
              <View
                testID={testID ? `${testID}-status-dot` : 'top-app-bar-status-dot'}
                style={[
                  styles.statusDot,
                  { backgroundColor: statusDotColor ?? colors.statusDone },
                ]}
              />
              <AppText
                variant="labelSmall"
                tone="primary"
                numberOfLines={1}
                ellipsizeMode="tail"
                style={styles.shrinkText}>
                {title}
              </AppText>
              <Icon name="ChevronDown" size={14} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}

        {variant === 'subpage' ? (
          <View style={styles.leftSubpage}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={backAccessibilityLabel}
              onPress={handleBackPress}
              testID={testID ? `${testID}-back` : 'top-app-bar-back'}
              style={({ pressed }) => [
                styles.iconButton,
                styles.backButtonOffset,
                pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
              ]}>
              <Icon name="ChevronLeft" size={20} color={colors.textPrimary} />
            </Pressable>
            <AppText
              variant="headingSmall"
              tone="primary"
              numberOfLines={1}
              ellipsizeMode="tail"
              style={styles.shrinkText}>
              {title}
            </AppText>
          </View>
        ) : null}

        {variant === 'triage' ? (
          <View style={styles.leftTriage}>
            <AppText
              variant="triageTitle"
              tone="primary"
              numberOfLines={1}
              ellipsizeMode="tail"
              style={styles.shrinkText}>
              {title}
            </AppText>
            {filterLabel ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={filterAccessibilityLabel ?? filterLabel}
                accessibilityState={{ disabled: !onPressFilter }}
                disabled={!onPressFilter}
                hitSlop={{ top: 11, bottom: 11, left: 6, right: 6 }}
                onPress={handleFilterPress}
                testID={testID ? `${testID}-filter` : 'top-app-bar-filter'}
                style={({ pressed }) => (pressed && onPressFilter ? styles.pressedOpacity : null)}>
                <Badge label={filterLabel} tone="neutral" size="sm" />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {resolvedRightActions.length > 0 ? (
          <View style={styles.rightActions}>
            {resolvedRightActions.map((action, index) => {
              const iconColor = colors[ACTION_TONE_COLOR_KEY[action.tone ?? 'secondary']];
              const hasDot = Boolean(action.showDot || (action.unreadCount ?? 0) > 0);
              const actionKey = action.key ?? `${action.icon}-${index}`;

              return (
                <Pressable
                  key={actionKey}
                  accessibilityRole="button"
                  accessibilityLabel={action.accessibilityLabel}
                  accessibilityState={{ disabled: Boolean(action.disabled) }}
                  disabled={action.disabled}
                  onPress={() => {
                    if (action.disabled) {
                      return;
                    }
                    triggerLightHaptic();
                    action.onPress?.();
                  }}
                  testID={action.testID}
                  style={({ pressed }) => [
                    styles.iconButton,
                    pressed && !action.disabled
                      ? { backgroundColor: colors.bgSurfaceInteractive }
                      : null,
                    action.disabled ? styles.disabledOpacity : null,
                  ]}>
                  <View style={styles.actionIconFrame}>
                    <Icon name={action.icon} size={18} color={iconColor} />
                    {hasDot ? (
                      <View
                        testID={
                          action.testID
                            ? `${action.testID}-dot`
                            : `top-app-bar-action-dot-${actionKey}`
                        }
                        style={[
                          styles.actionUnreadDot,
                          {
                            backgroundColor: colors.dangerFg,
                            borderColor: resolvedBackground,
                          },
                        ]}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  bar: {
    height: 54,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  leftBoard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  boardPill: {
    minHeight: 28,
    maxWidth: '100%',
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: RADIUS.micro,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: RADIUS.full,
  },
  leftSubpage: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  backButtonOffset: {
    marginLeft: -10,
  },
  leftTriage: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  shrinkText: {
    flexShrink: 1,
    // Room for glyph overhang, which is not part of the measured width.
    paddingRight: 4,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconFrame: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionUnreadDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
    borderWidth: 1.5,
  },
  pressedOpacity: {
    opacity: 0.75,
  },
  disabledOpacity: {
    opacity: 0.45,
  },
});
