import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import '@/i18n';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { COMPONENT_RADIUS, FONT_FAMILIES, SPACING } from '@/theme/tokens';

export type BoardSubNavKey = 'board' | 'plan' | 'reports' | 'automation';

export interface BoardSubNavItem {
  key: BoardSubNavKey;
  label: string;
  accessibilityLabel?: string;
  testID?: string;
}

export const BOARD_SUB_NAV_KEYS: readonly BoardSubNavKey[] = [
  'board',
  'plan',
  'reports',
  'automation',
] as const;

export const DEFAULT_BOARD_SUB_NAV_ITEMS: readonly BoardSubNavItem[] = [
  { key: 'board', label: 'Bảng' },
  { key: 'plan', label: 'Kế hoạch' },
  { key: 'reports', label: 'Báo cáo' },
  { key: 'automation', label: 'Tự động hóa' },
] as const;

export interface BoardSubNavProps {
  activeSection: BoardSubNavKey;
  onSelect: (section: BoardSubNavKey) => void;
  items?: readonly BoardSubNavItem[];
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const SUB_NAV_TRANSLATION_KEYS = {
  board: 'nav.boardSubNav.board',
  plan: 'nav.boardSubNav.plan',
  reports: 'nav.boardSubNav.reports',
  automation: 'nav.boardSubNav.automation',
} as const;

export function BoardSubNav({
  activeSection,
  onSelect,
  items,
  accessibilityLabel,
  testID,
  style,
}: BoardSubNavProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  const resolvedItems: readonly BoardSubNavItem[] =
    items ??
    BOARD_SUB_NAV_KEYS.map((key) => ({
      key,
      label: t(SUB_NAV_TRANSLATION_KEYS[key]),
    }));

  const handleSelect = (section: BoardSubNavKey) => {
    if (section !== activeSection && process.env.EXPO_OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    onSelect(section);
  };

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel ?? t('nav.boardSubNav.accessibilityLabel')}
      testID={testID ?? 'board-sub-nav'}
      style={[
        styles.container,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
        style,
      ]}>
      {resolvedItems.map((item) => {
        const isSelected = item.key === activeSection;
        const textColor = isSelected ? colors.brandPrimary : colors.textSecondary;

        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityLabel={item.accessibilityLabel ?? item.label}
            accessibilityState={{ selected: isSelected }}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
            onPress={() => handleSelect(item.key)}
            testID={
              item.testID ??
              (testID ? `${testID}-tab-${item.key}` : `board-sub-nav-tab-${item.key}`)
            }
            style={({ pressed }) => [
              styles.segment,
              {
                backgroundColor: isSelected
                  ? colors.bgSurfaceInteractive
                  : pressed
                    ? colors.bgSurfaceElevated
                    : 'transparent',
              },
            ]}>
            <AppText
              variant="bodySmall"
              color={textColor}
              numberOfLines={1}
              ellipsizeMode="tail"
              maxFontSizeMultiplier={1.25}
              style={styles.segmentLabel}>
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: 44,
    borderRadius: COMPONENT_RADIUS.switcher,
    padding: SPACING.xs,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xxs,
  },
  segment: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    height: 36,
    borderRadius: COMPONENT_RADIUS.pill,
    paddingHorizontal: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentLabel: {
    alignSelf: 'stretch',
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
});
