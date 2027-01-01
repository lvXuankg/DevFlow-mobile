import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules/bottom-sheet-shell';
import { Badge } from '@/components/ui/badge';
import { Icon, type IconName } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { useBoardAdminCopy, type BoardAdminCopy } from '@/i18n/board-admin-copy';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';
import type {
  BoardMoreMenuDestination,
  BoardMoreMenuSheetProps,
} from '@/types/phase3-contracts';

export interface BoardMoreMenuItem {
  readonly key: BoardMoreMenuDestination;
  readonly label: string;
  readonly icon: IconName;
  readonly danger?: boolean;
}

/**
 * Exact 9-row menu order matching Figma `MOD-13` (`45:1077`).
 */
export const BOARD_MORE_MENU_ITEMS: readonly BoardMoreMenuItem[] = [
  { key: 'plan', label: 'Lên kế hoạch', icon: 'List' },
  { key: 'reports', label: 'Báo cáo', icon: 'BarChart' },
  { key: 'automation', label: 'Tự động hóa', icon: 'Zap' },
  { key: 'insights', label: 'Tiến độ và hoạt động', icon: 'Clock' },
  { key: 'archived', label: 'Thẻ đã lưu trữ', icon: 'Archive' },
  { key: 'labels', label: 'Nhãn', icon: 'Tag' },
  { key: 'custom-fields', label: 'Trường tùy chỉnh', icon: 'CheckSquare' },
  { key: 'export', label: 'Xuất dữ liệu', icon: 'Download' },
  { key: 'settings', label: 'Cài đặt bảng', icon: 'Settings' },
] as const;

function menuItemLabel(key: BoardMoreMenuDestination, copy: BoardAdminCopy): string {
  return copy.menu[key === 'custom-fields' ? 'customFields' : key];
}

export function BoardMoreMenuSheet({
  visible,
  onClose,
  boardId,
  boardName,
  archived = false,
  onSelectDestination,
  testID = 'board-more-menu-sheet',
}: BoardMoreMenuSheetProps) {
  const copy = useBoardAdminCopy();
  const { colors } = useDevFlowTheme();

  const handleSelect = (destination: BoardMoreMenuDestination) => {
    onSelectDestination(destination);
    onClose();
  };

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.menu.title}
      subtitle={boardName}
      surfaceVariant="elevated"
      framedContent={false}
      testID={testID}>
      {archived ? (
        <View style={styles.archivedBadgeRow}>
          <Badge
            label={copy.menu.archivedBadge}
            tone="warning"
            size="md"
            icon="Archive"
            testID={`${testID}-archived-badge`}
          />
        </View>
      ) : null}

      <View
        testID={`${testID}-list`}
        accessibilityLabel={copy.menu.listLabel(boardName ?? boardId)}
        style={[
          styles.menuCard,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        {BOARD_MORE_MENU_ITEMS.map((item, index) => {
          const isLast = index === BOARD_MORE_MENU_ITEMS.length - 1;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityLabel={menuItemLabel(item.key, copy)}
              testID={`${testID}-item-${item.key}`}
              onPress={() => handleSelect(item.key)}
              style={({ pressed }) => [
                styles.row,
                !isLast
                  ? {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.borderSubtle,
                    }
                  : null,
                pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
              ]}>
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: colors.bgSurfaceElevated },
                ]}>
                <Icon
                  name={item.icon}
                  size={18}
                  color={colors.textSecondary}
                />
              </View>

              <AppText
                variant="cardTitle"
                tone="primary"
                numberOfLines={1}
                style={styles.rowLabel}>
                {menuItemLabel(item.key, copy)}
              </AppText>

              <Icon
                name="ChevronRight"
                size={16}
                color={colors.textMuted}
              />
            </Pressable>
          );
        })}
      </View>
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  archivedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  menuCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.md,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: {
    flex: 1,
  },
});
