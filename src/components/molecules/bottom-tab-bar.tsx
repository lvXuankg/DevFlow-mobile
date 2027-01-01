import * as Haptics from 'expo-haptics';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { useShellCopy } from '@/i18n/shell-copy';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { COMPONENT_RADIUS, RADIUS, SPACING } from '@/theme/tokens';

export type BottomTabKey = 'inbox' | 'board' | 'my-tasks' | 'workspace';

export interface BottomTabBarItem {
  key: BottomTabKey;
  label: string;
  icon: IconName;
  unreadCount?: number;
  accessibilityLabel?: string;
  /** Localized unread text read after the label, e.g. `3 unread notifications`. */
  unreadAccessibilityLabel?: string;
  testID?: string;
}

export const DEFAULT_BOTTOM_TAB_ITEMS: readonly BottomTabBarItem[] = [
  { key: 'inbox', label: 'Hộp thư', icon: 'Inbox' },
  { key: 'board', label: 'Bảng việc', icon: 'Kanban' },
  { key: 'my-tasks', label: 'Việc của tôi', icon: 'CheckSquare' },
  { key: 'workspace', label: 'Không gian', icon: 'LayoutGrid' },
] as const;

export interface BottomTabBarProps {
  items?: readonly BottomTabBarItem[];
  activeTab: BottomTabKey;
  onSelectTab: (key: BottomTabKey) => void;
  /** Unread badge count applied to the `inbox` tab unless overridden on the item itself. */
  unreadCount?: number;
  /** Apply bottom safe-area inset padding via `useSafeAreaInsets().bottom`. Defaults to `true`. */
  includeBottomInset?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function BottomTabBar({
  items = DEFAULT_BOTTOM_TAB_ITEMS,
  activeTab,
  onSelectTab,
  unreadCount = 0,
  includeBottomInset = true,
  testID,
  style,
}: BottomTabBarProps) {
  const copy = useShellCopy();
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const resolvedBottomPadding = Math.max(
    includeBottomInset ? insets.bottom : 0,
    SPACING.md,
  );

  const handleSelect = (key: BottomTabKey) => {
    if (key !== activeTab && process.env.EXPO_OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    onSelectTab(key);
  };

  return (
    <View
      testID={testID ?? 'bottom-tab-bar'}
      style={[
        styles.outerWrapper,
        {
          backgroundColor: colors.bgCanvas,
          paddingBottom: resolvedBottomPadding,
        },
        style,
      ]}>
      <View
        accessibilityRole="tablist"
        testID={testID ? `${testID}-capsule` : 'bottom-tab-bar-capsule'}
        style={[
          styles.capsule,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        {items.map((item) => {
          const isActive = item.key === activeTab;
          const itemUnread =
            item.unreadCount ?? (item.key === 'inbox' ? unreadCount : 0);
          const hasUnread = itemUnread > 0;
          const foregroundColor = isActive ? colors.textOnBrand : colors.textMuted;
          const baseLabel = item.accessibilityLabel ?? item.label;
          const tabAccessibilityLabel = hasUnread
            ? `${baseLabel}, ${item.unreadAccessibilityLabel ?? copy.common.unreadCount(itemUnread)}`
            : baseLabel;

          return (
            <Pressable
              key={item.key}
              accessibilityRole="tab"
              accessibilityLabel={tabAccessibilityLabel}
              accessibilityState={{ selected: isActive }}
              onPress={() => handleSelect(item.key)}
              testID={
                item.testID ??
                (testID ? `${testID}-tab-${item.key}` : `bottom-tab-${item.key}`)
              }
              style={({ pressed }) => [
                styles.tabItem,
                {
                  backgroundColor: isActive
                    ? colors.brandPrimary
                    : pressed
                      ? colors.bgSurfaceInteractive
                      : 'transparent',
                },
              ]}>
              <View style={styles.iconRow}>
                <Icon
                  name={item.icon}
                  size={20}
                  color={foregroundColor}
                  strokeWidth={1.85}
                />
                {hasUnread ? (
                  <View
                    testID={
                      testID
                        ? `${testID}-unread-${item.key}`
                        : `bottom-tab-unread-${item.key}`
                    }
                    style={[
                      styles.unreadDot,
                      { backgroundColor: colors.dangerFg },
                    ]}
                  />
                ) : null}
              </View>
              <AppText
                variant="microCaption"
                color={foregroundColor}
                align="center"
                numberOfLines={1}
                ellipsizeMode="tail"
                maxFontSizeMultiplier={1.3}
                style={styles.tabLabel}>
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrapper: {
    width: '100%',
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    alignItems: 'center',
  },
  capsule: {
    width: '100%',
    height: 58,
    borderRadius: COMPONENT_RADIUS.capsule,
    padding: 5,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  tabItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    height: 48,
    borderRadius: COMPONENT_RADIUS.tabPill,
    paddingHorizontal: SPACING.xxs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabLabel: {
    width: '100%',
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.full,
  },
});
