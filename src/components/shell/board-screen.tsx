import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import '@/i18n';
import { DawnFirstBoard } from '@/components/illustrations';
import {
  BoardSubNav,
  TaskCard,
  TaskListRow,
  TopAppBar,
  type BoardSubNavKey,
} from '@/components/molecules';
import { AppText, Badge, Icon, type IconName } from '@/components/ui';
import { useLocaleStore } from '@/stores/locale-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import {
  COMPONENT_RADIUS,
  FONT_FAMILIES,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';

export type BoardViewMode = 'kanban' | 'list' | 'timeline' | 'calendar';

const BOARD_VIEW_MODES: readonly {
  readonly key: BoardViewMode;
  readonly labelKey:
    | 'nav.boardViews.kanban'
    | 'nav.boardViews.list'
    | 'nav.boardViews.timeline'
    | 'nav.boardViews.calendar';
}[] = [
  { key: 'kanban', labelKey: 'nav.boardViews.kanban' },
  { key: 'list', labelKey: 'nav.boardViews.list' },
  { key: 'timeline', labelKey: 'nav.boardViews.timeline' },
  { key: 'calendar', labelKey: 'nav.boardViews.calendar' },
];

export interface BoardShellScreenProps {
  boardId?: string;
  onOpenTask?: (taskId: string) => void;
}

export function BoardShellScreen({
  boardId,
  onOpenTask,
}: BoardShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const activeBoardId = useWorkspaceStore((state) => state.activeBoardId);
  const setActiveBoard = useWorkspaceStore((state) => state.setActiveBoard);

  const [activeSection, setActiveSection] = useState<BoardSubNavKey>('board');
  const [viewMode, setViewMode] = useState<BoardViewMode>('kanban');

  useEffect(() => {
    if (boardId && boardId.trim().length > 0) {
      setActiveBoard(boardId.trim());
    }
  }, [boardId, setActiveBoard]);

  const boardTitle = activeBoardId
    ? `DevFlow · ${activeBoardId}`
    : `${t('common.appName')} Mobile`;

  const handleSelectView = (nextView: BoardViewMode) => {
    if (nextView !== viewMode && process.env.EXPO_OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    setViewMode(nextView);
  };

  const renderSubSectionPlaceholder = (
    icon: IconName,
    title: string,
    description: string,
    sectionKey: Exclude<BoardSubNavKey, 'board'>,
  ) => (
    <View
      testID={`board-section-${sectionKey}`}
      style={[
        styles.sectionPlaceholderCard,
        shadows.card,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
      ]}>
      <View
        style={[
          styles.sectionIconBox,
          { backgroundColor: colors.brandPrimarySubtle },
        ]}>
        <Icon name={icon} size={24} color={colors.brandPrimary} />
      </View>
      <Badge label={t('common.comingSoon')} tone="brand" size="sm" />
      <AppText variant="displayMedium" tone="primary" align="center">
        {title}
      </AppText>
      <AppText variant="bodySmall" tone="muted" align="center">
        {description}
      </AppText>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="board"
        title={boardTitle}
        titleAccessibilityLabel={t('nav.actions.openBoardSwitcher')}
        testID="board-top-bar"
      />

      <View style={styles.subNavContainer}>
        <BoardSubNav
          activeSection={activeSection}
          onSelect={setActiveSection}
          testID="board-screen-sub-nav"
        />
      </View>

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}>
        {activeSection === 'board' ? (
          <>
            <View
              accessibilityRole="tablist"
              testID="board-view-switcher"
              style={[
                styles.viewSwitcher,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              {BOARD_VIEW_MODES.map((mode) => {
                const isSelected = viewMode === mode.key;
                const label = t(mode.labelKey);

                return (
                  <Pressable
                    key={mode.key}
                    accessibilityRole="tab"
                    accessibilityLabel={label}
                    accessibilityState={{ selected: isSelected }}
                    hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
                    onPress={() => handleSelectView(mode.key)}
                    testID={`board-view-tab-${mode.key}`}
                    style={({ pressed }) => [
                      styles.viewTab,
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
                      color={isSelected ? colors.brandPrimary : colors.textSecondary}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.25}
                      style={styles.viewTabLabel}>
                      {label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.filterStrip}>
              <View
                style={[
                  styles.searchPill,
                  {
                    backgroundColor: colors.bgSurface,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <Icon name="Search" size={16} color={colors.textMuted} />
                <AppText variant="bodySmall" tone="muted" numberOfLines={1}>
                  {t('board.searchPlaceholder')}
                </AppText>
              </View>
              <View
                style={[
                  styles.filterPill,
                  { backgroundColor: colors.brandPrimarySubtle },
                ]}>
                <Icon name="Filter" size={15} color={colors.brandPrimary} />
                <AppText variant="labelSmall" tone="brand" numberOfLines={1}>
                  {t('board.filterLabel')}
                </AppText>
              </View>
            </View>

            {viewMode === 'kanban' ? (
              <View
                testID="board-kanban-preview"
                style={[
                  styles.kanbanColumn,
                  {
                    backgroundColor: colors.bgSurfaceColumn,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <View style={styles.columnHeader}>
                  <View style={styles.columnTitleRow}>
                    <View
                      style={[
                        styles.columnDot,
                        { backgroundColor: colors.statusInProgress },
                      ]}
                    />
                    <AppText variant="cardTitle" tone="primary">
                      {t('board.columns.inProgress')}
                    </AppText>
                    <Badge label="2" tone="info" size="sm" />
                  </View>
                  <Badge label={t('board.addColumn')} tone="neutral" size="sm" />
                </View>

                <TaskCard
                  taskKey="DEV-101"
                  title={
                    locale === 'en'
                      ? 'Wire 4-tab navigation shell and devflow:// deep links'
                      : 'Hoàn thiện khung 4 tab và deep link devflow://'
                  }
                  urgency="high"
                  priorityLabel={t('taskDetail.priority.high')}
                  storyPoints={t('taskDetail.storyPoints', { count: 5 })}
                  labels={[
                    { label: locale === 'en' ? 'Mobile' : 'Di động', tone: 'info' },
                    { label: locale === 'en' ? 'Auth' : 'Bảo mật', tone: 'brand' },
                  ]}
                  assignee={{ name: 'Minh Anh', tone: 'indigo' }}
                  checklist={{ completed: 3, total: 4 }}
                  dueDateLabel="18/12"
                  pullRequest={{ label: 'PR #48' }}
                  ciStatus={{
                    label: locale === 'en' ? 'Checks passed' : 'Đã kiểm tra',
                    state: 'success',
                  }}
                  onPress={() => onOpenTask?.('DEV-101')}
                  testID="board-sample-task-DEV-101"
                />

                <TaskCard
                  taskKey="DEV-104"
                  title={
                    locale === 'en'
                      ? 'Handle HTTP 412 ETag conflict banner on task save'
                      : 'Xử lý xung đột ETag HTTP 412 khi lưu thẻ việc'
                  }
                  urgency="urgent"
                  priorityLabel={t('taskDetail.priority.urgent')}
                  blockedLabel={t('taskDetail.blocked')}
                  isBlocked
                  storyPoints={t('taskDetail.storyPoints', { count: 3 })}
                  assignee={{ name: 'Xuân Lê', tone: 'emerald' }}
                  dueDateLabel={`15/12 · ${t('taskDetail.overdueTag')}`}
                  isOverdue
                  ciStatus={{
                    label: locale === 'en' ? '2 failed' : '2 lỗi kiểm thử',
                    state: 'danger',
                  }}
                  onPress={() => onOpenTask?.('DEV-104')}
                  testID="board-sample-task-DEV-104"
                />
              </View>
            ) : (
              <View style={styles.listStack} testID={`board-view-panel-${viewMode}`}>
                <TaskListRow
                  taskKey="DEV-101"
                  title={
                    locale === 'en'
                      ? 'Wire 4-tab navigation shell and devflow:// deep links'
                      : 'Hoàn thiện khung 4 tab và deep link devflow://'
                  }
                  statusLabel={t('board.columns.inProgress')}
                  statusTone="info"
                  priorityLabel={t('taskDetail.priority.high')}
                  priorityTone="warning"
                  subtitle={t('taskDetail.dueDate', { date: '18/12' })}
                  assignee={{ name: 'Minh Anh', tone: 'indigo' }}
                  onPress={() => onOpenTask?.('DEV-101')}
                />
                <TaskListRow
                  taskKey="DEV-104"
                  title={
                    locale === 'en'
                      ? 'Handle HTTP 412 ETag conflict banner on task save'
                      : 'Xử lý xung đột ETag HTTP 412 khi lưu thẻ việc'
                  }
                  statusLabel={t('board.columns.inReview')}
                  statusTone="violet"
                  priorityLabel={t('taskDetail.priority.urgent')}
                  priorityTone="danger"
                  subtitle={`${t('taskDetail.dueDate', { date: '15/12' })} · ${t('taskDetail.overdueTag')}`}
                  isOverdue
                  assignee={{ name: 'Xuân Lê', tone: 'emerald' }}
                  onPress={() => onOpenTask?.('DEV-104')}
                />
              </View>
            )}

            <View
              style={[
                styles.emptyPreviewCard,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <DawnFirstBoard
                borderRadius={18}
                height={148}
                testID="board-dawn-first-board"
              />
              <View style={styles.emptyPreviewCopy}>
                <AppText variant="cardTitle" tone="primary">
                  {t('board.emptyTitle')}
                </AppText>
                <AppText variant="bodySmall" tone="muted">
                  {t('board.emptySubtitle')}
                </AppText>
              </View>
            </View>
          </>
        ) : null}

        {activeSection === 'plan'
          ? renderSubSectionPlaceholder(
              'Kanban',
              t('nav.boardSubNav.plan'),
              t('board.sections.planPlaceholder'),
              'plan',
            )
          : null}

        {activeSection === 'reports'
          ? renderSubSectionPlaceholder(
              'BarChart',
              t('nav.boardSubNav.reports'),
              t('board.sections.reportsPlaceholder'),
              'reports',
            )
          : null}

        {activeSection === 'automation'
          ? renderSubSectionPlaceholder(
              'Zap',
              t('nav.boardSubNav.automation'),
              t('board.sections.automationPlaceholder'),
              'automation',
            )
          : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  subNavContainer: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING['2xl'],
    gap: SPACING.md,
  },
  viewSwitcher: {
    width: '100%',
    height: 44,
    borderRadius: COMPONENT_RADIUS.switcher,
    padding: SPACING.xs,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xxs,
  },
  viewTab: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: COMPONENT_RADIUS.pill,
    paddingHorizontal: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewTabLabel: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  filterStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: COMPONENT_RADIUS.chip,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  filterPill: {
    minHeight: 40,
    borderRadius: COMPONENT_RADIUS.chip,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kanbanColumn: {
    borderRadius: COMPONENT_RADIUS.column,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 10,
  },
  columnHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  columnTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  columnDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
  },
  listStack: {
    gap: SPACING.sm,
  },
  emptyPreviewCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  emptyPreviewCopy: {
    gap: SPACING.xs,
  },
  sectionPlaceholderCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING['2xl'],
    alignItems: 'center',
    gap: SPACING.md,
  },
  sectionIconBox: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
