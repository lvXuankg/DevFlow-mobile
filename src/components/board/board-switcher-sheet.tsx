import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { BoardSummary } from '@/types/board';
import type { BoardSwitcherSheetProps } from '@/types/phase3-contracts';

export function BoardSwitcherSheet({
  visible,
  onClose,
  workspaceName,
  memberCount,
  boards,
  activeBoardId,
  onSelectBoard,
  onOpenCreateBoard,
  onSwitchWorkspace,
  testID,
}: BoardSwitcherSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const [showArchived, setShowArchived] = useState(false);

  const activeBoards = boards.filter((board) => !board.archived);
  const archivedBoards = boards.filter((board) => board.archived);

  const subtitle =
    typeof memberCount === 'number'
      ? t('board.switcher.summary', {
          boards: activeBoards.length,
          members: memberCount,
        })
      : workspaceName;

  const renderBoardRow = (board: BoardSummary) => {
    const isActive = board.id === activeBoardId;
    return (
      <Pressable
        key={board.id}
        accessibilityRole="button"
        accessibilityLabel={board.name}
        accessibilityState={{ selected: isActive }}
        onPress={() => {
          onSelectBoard(board.id);
          onClose();
        }}
        testID={testID ? `${testID}-board-${board.id}` : `board-switcher-item-${board.id}`}
        style={({ pressed }) => [
          styles.boardRow,
          {
            backgroundColor: isActive
              ? colors.brandPrimarySubtle
              : pressed
                ? colors.bgSurfaceInteractive
                : colors.bgSurface,
            borderColor: isActive ? colors.brandPrimary : colors.borderSubtle,
          },
        ]}>
        <View
          style={[
            styles.boardIconBox,
            {
              backgroundColor: isActive
                ? colors.bgSurface
                : colors.bgSurfaceInteractive,
            },
          ]}>
          <Icon
            name={board.archived ? 'Archive' : 'Kanban'}
            size={18}
            color={isActive ? colors.brandPrimary : colors.textSecondary}
          />
        </View>

        <View style={styles.boardMeta}>
          <View style={styles.boardNameRow}>
            <AppText
              variant="cardTitle"
              tone={board.archived ? 'secondary' : 'primary'}
              numberOfLines={1}
              style={styles.flexOneShrink}>
              {board.name}
            </AppText>
            {board.archived ? (
              <Badge label={t('board.switcher.archivedSection')} tone="warning" size="sm" />
            ) : null}
          </View>
          {board.description ? (
            <AppText variant="microCaption" tone="muted" numberOfLines={1}>
              {board.description}
            </AppText>
          ) : null}
        </View>

        {isActive ? (
          <Icon name="Check" size={18} color={colors.brandPrimary} />
        ) : (
          <Icon name="ChevronRight" size={16} color={colors.textMuted} />
        )}
      </Pressable>
    );
  };

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={t('board.switcher.title')}
      subtitle={subtitle}
      closeAccessibilityLabel={t('common.close')}
      testID={testID ?? 'board-switcher-sheet'}
      footer={
        <Button
          label={t('board.switcher.createBoard')}
          variant="primary"
          size="lg"
          leftIcon="Plus"
          fullWidth
          onPress={() => {
            onClose();
            onOpenCreateBoard();
          }}
          testID={testID ? `${testID}-create-board` : 'board-switcher-create-board'}
        />
      }>
      <View
        style={[
          styles.workspaceBar,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
        ]}>
        <View style={styles.workspaceInfo}>
          <Icon name="LayoutGrid" size={18} color={colors.brandPrimary} />
          <AppText variant="cardTitle" tone="primary" numberOfLines={1} style={styles.flexOneShrink}>
            {workspaceName}
          </AppText>
        </View>
        <Button
          label={t('board.switcher.switchWorkspace')}
          variant="ghost"
          size="sm"
          onPress={() => {
            onClose();
            onSwitchWorkspace();
          }}
          testID={testID ? `${testID}-switch-workspace` : 'board-switcher-switch-workspace'}
        />
      </View>

      <View style={styles.section}>
        <AppText variant="eyebrow" tone="muted">
          {t('board.switcher.activeSection')}
        </AppText>
        {activeBoards.length === 0 ? (
          <View
            style={[
              styles.emptyRow,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <AppText variant="bodySmall" tone="muted">
              {t('board.states.noBoardsBadge')}
            </AppText>
          </View>
        ) : (
          <View style={styles.listGap}>{activeBoards.map(renderBoardRow)}</View>
        )}
      </View>

      {archivedBoards.length > 0 ? (
        <View style={styles.section}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showArchived }}
            onPress={() => setShowArchived((prev) => !prev)}
            testID={testID ? `${testID}-toggle-archived` : 'board-switcher-toggle-archived'}
            style={styles.archivedHeader}>
            <AppText variant="eyebrow" tone="muted">
              {`${t('board.switcher.archivedSection')} (${archivedBoards.length})`}
            </AppText>
            <Icon
              name={showArchived ? 'ChevronDown' : 'ChevronRight'}
              size={16}
              color={colors.textMuted}
            />
          </Pressable>
          {showArchived ? (
            <View style={styles.listGap}>{archivedBoards.map(renderBoardRow)}</View>
          ) : null}
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  workspaceBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingVertical: SPACING.xs,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    borderCurve: 'continuous',
  },
  workspaceInfo: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  section: {
    gap: SPACING.sm,
  },
  listGap: {
    gap: SPACING.sm,
  },
  boardRow: {
    minHeight: 56,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderCurve: 'continuous',
  },
  boardIconBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  boardMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  boardNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexOneShrink: {
    flexShrink: 1,
  },
  emptyRow: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    alignItems: 'center',
    borderCurve: 'continuous',
  },
  archivedHeader: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
  },
});
