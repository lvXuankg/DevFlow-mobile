import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { WorkspaceSummary } from '@/types/auth';
import { normalizeWorkspaceRole } from '@/types/workspace-ops';

export interface WorkspaceSwitcherSheetProps {
  visible: boolean;
  onClose: () => void;
  workspaces: readonly WorkspaceSummary[];
  activeWorkspaceId: string | null;
  onSelect: (workspace: WorkspaceSummary) => void;
}

export function WorkspaceSwitcherSheet({
  visible,
  onClose,
  workspaces,
  activeWorkspaceId,
  onSelect,
}: WorkspaceSwitcherSheetProps) {
  const { colors } = useDevFlowTheme();
  const copy = useWorkspaceAccountCopy();

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.hub.switcherTitle}
      subtitle={copy.hub.switcherSubtitle}
      closeAccessibilityLabel={copy.common.close}
      testID="workspace-switcher-sheet">
      <View style={styles.list}>
        {workspaces.map((ws) => {
          const isSelected = ws.id === activeWorkspaceId;
          const role = normalizeWorkspaceRole(ws.role);
          return (
            <Pressable
              key={ws.id}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              testID={`workspace-switcher-item-${ws.id}`}
              onPress={() => {
                onSelect(ws);
                onClose();
              }}
              style={({ pressed }) => [
                styles.row,
                {
                  backgroundColor: isSelected
                    ? colors.brandPrimarySubtle
                    : pressed
                      ? colors.bgSurfaceInteractive
                      : colors.bgSurface,
                  borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                },
              ]}>
              <View style={styles.meta}>
                <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                  {ws.name}
                </AppText>
                <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                  {ws.slug}
                </AppText>
              </View>
              <View style={styles.right}>
                <Badge
                  label={
                    role === 'OWNER'
                      ? copy.common.owner
                      : role === 'ADMIN'
                        ? copy.common.admin
                        : copy.common.member
                  }
                  tone={role === 'OWNER' ? 'brand' : role === 'ADMIN' ? 'info' : 'neutral'}
                  size="sm"
                />
                {isSelected ? (
                  <Icon name="Check" size={18} color={colors.brandPrimary} />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    gap: SPACING.sm,
    minHeight: 56,
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
});
