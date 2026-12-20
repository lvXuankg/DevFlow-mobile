import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { DevKitPreview } from '@/components/dev-kit-preview';
import {
  AppStatusBar,
  BottomSheetShell,
  BottomTabBar,
  DEFAULT_BOTTOM_TAB_ITEMS,
  ModalDialogShell,
  NotificationCard,
  resolveAppStatusBarStyle,
  SyncBanner,
  TaskCard,
  TaskListRow,
  TopAppBar,
  UndoToast,
  type BottomTabBarItem,
} from '@/components/molecules';
import { AppText, Button } from '@/components/ui';
import {
  COMPONENT_RADIUS,
  DARK_COLORS,
  DAWN_ARTWORK_PALETTE,
  DevFlowThemeProvider,
  LIGHT_COLORS,
  RADIUS,
  TYPOGRAPHY,
} from '@/theme';

describe('DevFlow Dawn Chrome & Overlay Molecules', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('AppStatusBar', () => {
    it('resolves status bar icon style for dark, light, and forced dark hero modes', () => {
      expect(resolveAppStatusBarStyle(true, false)).toBe('light');
      expect(resolveAppStatusBarStyle(false, false)).toBe('dark');
      expect(resolveAppStatusBarStyle(false, true)).toBe('light');
      expect(resolveAppStatusBarStyle(true, true)).toBe('light');
    });

    it('mounts cleanly in both dark and light themes and adapts top inset color', async () => {
      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <AppStatusBar includeTopInset testID="status-bar" />
        </DevFlowThemeProvider>,
      );

      expect(StyleSheet.flatten(screen.getByTestId('status-bar').props.style)).toMatchObject({
        backgroundColor: DARK_COLORS.bgCanvas,
      });

      await rerender(
        <DevFlowThemeProvider forcedScheme="light">
          <AppStatusBar includeTopInset testID="status-bar" />
        </DevFlowThemeProvider>,
      );

      expect(StyleSheet.flatten(screen.getByTestId('status-bar').props.style)).toMatchObject({
        backgroundColor: LIGHT_COLORS.bgCanvas,
      });

      await rerender(
        <DevFlowThemeProvider forcedScheme="light">
          <AppStatusBar forceDarkHero includeTopInset testID="status-bar" />
        </DevFlowThemeProvider>,
      );

      expect(StyleSheet.flatten(screen.getByTestId('status-bar').props.style)).toMatchObject({
        backgroundColor: DAWN_ARTWORK_PALETTE.nightSky,
      });
    });
  });

  describe('TopAppBar', () => {
    it('renders board mode with BrandMark, status dot, selector pill, and default actions', async () => {
      const onPressTitle = jest.fn();
      const onPressAi = jest.fn();
      const onPressMore = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <TopAppBar
            variant="board"
            title="Sprint 14 · Mobile"
            onPressTitle={onPressTitle}
            onPressAi={onPressAi}
            onPressMore={onPressMore}
            testID="board-bar"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByTestId('board-bar-brand')).toBeOnTheScreen();
      expect(screen.getByText('Sprint 14 · Mobile')).toBeOnTheScreen();
      expect(
        StyleSheet.flatten(screen.getByTestId('board-bar-status-dot').props.style),
      ).toMatchObject({
        width: 7,
        height: 7,
        backgroundColor: DARK_COLORS.statusDone,
      });

      await fireEvent.press(screen.getByTestId('board-bar-board-selector'));
      await fireEvent.press(screen.getByTestId('board-bar-action-ai'));
      await fireEvent.press(screen.getByTestId('board-bar-action-more'));

      expect(onPressTitle).toHaveBeenCalledTimes(1);
      expect(onPressAi).toHaveBeenCalledTimes(1);
      expect(onPressMore).toHaveBeenCalledTimes(1);
    });

    it('renders subpage mode with >=44pt back button, headingSmall title, and custom actions', async () => {
      const onBack = jest.fn();
      const onShare = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="light">
          <TopAppBar
            variant="subpage"
            title="Chi tiết công việc"
            onBack={onBack}
            rightActions={[
              {
                key: 'share',
                icon: 'ExternalLink',
                accessibilityLabel: 'Chia sẻ công việc',
                onPress: onShare,
                testID: 'subpage-share',
              },
            ]}
            testID="subpage-bar"
          />
        </DevFlowThemeProvider>,
      );

      const backButton = screen.getByTestId('subpage-bar-back');
      expect(backButton.props.accessibilityRole).toBe('button');
      expect(StyleSheet.flatten(backButton.props.style)).toMatchObject({
        width: 44,
        height: 44,
      });

      const titleNode = screen.getByText('Chi tiết công việc');
      expect(StyleSheet.flatten(titleNode.props.style)).toMatchObject({
        fontSize: TYPOGRAPHY.headingSmall.fontSize,
        fontFamily: TYPOGRAPHY.headingSmall.fontFamily,
      });

      await fireEvent.press(backButton);
      await fireEvent.press(screen.getByTestId('subpage-share'));

      expect(onBack).toHaveBeenCalledTimes(1);
      expect(onShare).toHaveBeenCalledTimes(1);
    });

    it('renders triage mode with large triageTitle, filter badge press, and unread notification dot', async () => {
      const onPressFilter = jest.fn();
      const onPressNotifications = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <TopAppBar
            variant="triage"
            title="Cho bạn"
            filterLabel="Tất cả ▾"
            onPressFilter={onPressFilter}
            unreadCount={4}
            onPressNotifications={onPressNotifications}
            testID="triage-bar"
          />
        </DevFlowThemeProvider>,
      );

      const titleNode = screen.getByText('Cho bạn');
      expect(StyleSheet.flatten(titleNode.props.style)).toMatchObject({
        fontSize: TYPOGRAPHY.triageTitle.fontSize,
        lineHeight: TYPOGRAPHY.triageTitle.lineHeight,
      });

      expect(screen.getByText('Tất cả ▾')).toBeOnTheScreen();
      expect(screen.getByTestId('triage-bar-action-notifications-dot')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('triage-bar-filter'));
      await fireEvent.press(screen.getByTestId('triage-bar-action-notifications'));

      expect(onPressFilter).toHaveBeenCalledTimes(1);
      expect(onPressNotifications).toHaveBeenCalledTimes(1);
    });
  });

  describe('BottomTabBar', () => {
    it('renders all 4 Vietnamese tabs, highlights active tab, shows unread dot, and fires onSelectTab', async () => {
      const onSelectTab = jest.fn();

      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <BottomTabBar
            activeTab="board"
            onSelectTab={onSelectTab}
            unreadCount={3}
            testID="main-tabs"
          />
        </DevFlowThemeProvider>,
      );

      expect(DEFAULT_BOTTOM_TAB_ITEMS).toHaveLength(4);
      expect(screen.getByText('Hộp thư')).toBeOnTheScreen();
      expect(screen.getByText('Bảng việc')).toBeOnTheScreen();
      expect(screen.getByText('Việc của tôi')).toBeOnTheScreen();
      expect(screen.getByText('Không gian')).toBeOnTheScreen();

      expect(
        StyleSheet.flatten(screen.getByTestId('main-tabs').props.style),
      ).toMatchObject({
        paddingHorizontal: 12,
      });

      expect(
        StyleSheet.flatten(screen.getByTestId('main-tabs-capsule').props.style),
      ).toMatchObject({
        height: 58,
        borderRadius: COMPONENT_RADIUS.capsule,
        backgroundColor: DARK_COLORS.bgSurface,
      });

      const boardTab = screen.getByTestId('main-tabs-tab-board');
      const inboxTab = screen.getByTestId('main-tabs-tab-inbox');

      expect(boardTab.props.accessibilityRole).toBe('tab');
      expect(boardTab.props.accessibilityState).toEqual({ selected: true });
      expect(StyleSheet.flatten(boardTab.props.style)).toMatchObject({
        backgroundColor: DARK_COLORS.brandPrimary,
        borderRadius: COMPONENT_RADIUS.tabPill,
        paddingHorizontal: 2,
      });

      expect(inboxTab.props.accessibilityState).toEqual({ selected: false });
      expect(inboxTab.props.accessibilityLabel).toContain('3 chưa đọc');
      expect(screen.getByTestId('main-tabs-unread-inbox')).toBeOnTheScreen();

      const inboxLabel = screen.getByText('Hộp thư');
      expect(inboxLabel.props.numberOfLines).toBe(1);
      expect(inboxLabel.props.ellipsizeMode).toBe('tail');

      await fireEvent.press(screen.getByTestId('main-tabs-tab-my-tasks'));
      expect(onSelectTab).toHaveBeenCalledWith('my-tasks');

      await rerender(
        <DevFlowThemeProvider forcedScheme="light">
          <BottomTabBar
            activeTab="my-tasks"
            onSelectTab={onSelectTab}
            unreadCount={0}
            testID="main-tabs"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.queryByTestId('main-tabs-unread-inbox')).toBeNull();
      expect(
        StyleSheet.flatten(screen.getByTestId('main-tabs-tab-my-tasks').props.style),
      ).toMatchObject({
        backgroundColor: LIGHT_COLORS.brandPrimary,
      });
    });

    it('accepts custom localized tab items for i18n reuse', async () => {
      const englishItems: readonly BottomTabBarItem[] = [
        { key: 'inbox', label: 'Inbox', icon: 'Inbox' },
        { key: 'board', label: 'Board', icon: 'Kanban' },
        { key: 'my-tasks', label: 'My Tasks', icon: 'CheckSquare' },
        { key: 'workspace', label: 'Workspace', icon: 'LayoutGrid' },
      ];

      await render(
        <DevFlowThemeProvider forcedScheme="light">
          <BottomTabBar
            items={englishItems}
            activeTab="workspace"
            onSelectTab={jest.fn()}
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Inbox')).toBeOnTheScreen();
      expect(screen.getByText('Workspace')).toBeOnTheScreen();
    });
  });

  describe('BottomSheetShell', () => {
    it('renders sheet header, drag handle, body, and sticky footer when visible and fires onClose', async () => {
      const onClose = jest.fn();
      const onApply = jest.fn();

      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <BottomSheetShell
            visible={false}
            onClose={onClose}
            title="Bộ lọc bảng"
            testID="filter-sheet">
            <AppText>Chọn trạng thái</AppText>
          </BottomSheetShell>
        </DevFlowThemeProvider>,
      );

      expect(screen.queryByText('Bộ lọc bảng')).toBeNull();

      await rerender(
        <DevFlowThemeProvider forcedScheme="dark">
          <BottomSheetShell
            visible
            onClose={onClose}
            title="Bộ lọc bảng"
            subtitle="Áp dụng cho sprint hiện tại"
            footer={
              <Button
                label="Áp dụng bộ lọc"
                onPress={onApply}
                fullWidth
                testID="sheet-apply"
              />
            }
            testID="filter-sheet">
            <AppText>Chọn trạng thái</AppText>
          </BottomSheetShell>
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Bộ lọc bảng')).toBeOnTheScreen();
      expect(screen.getByText('Áp dụng cho sprint hiện tại')).toBeOnTheScreen();
      expect(screen.getByText('Chọn trạng thái')).toBeOnTheScreen();
      expect(screen.getByTestId('filter-sheet-handle')).toBeOnTheScreen();
      expect(screen.getByTestId('filter-sheet-footer')).toBeOnTheScreen();

      expect(
        StyleSheet.flatten(screen.getByTestId('filter-sheet').props.style),
      ).toMatchObject({
        borderTopLeftRadius: RADIUS.xl,
        borderTopRightRadius: RADIUS.xl,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        backgroundColor: DARK_COLORS.bgSurfaceElevated,
      });

      await fireEvent.press(screen.getByTestId('sheet-apply'));
      expect(onApply).toHaveBeenCalledTimes(1);

      await fireEvent.press(screen.getByTestId('filter-sheet-close'));
      expect(onClose).toHaveBeenCalledTimes(1);

      await fireEvent.press(screen.getByTestId('filter-sheet-backdrop'));
      expect(onClose).toHaveBeenCalledTimes(2);
    });
  });

  describe('ModalDialogShell', () => {
    it('renders title, body, and fires onCancel and onConfirm callbacks', async () => {
      const onCancel = jest.fn();
      const onConfirm = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <ModalDialogShell
            visible
            title="Xóa thẻ công việc?"
            body="Thao tác này không thể hoàn tác sau khi xác nhận."
            cancelLabel="Huỷ"
            confirmLabel="Xóa thẻ"
            onCancel={onCancel}
            onConfirm={onConfirm}
            testID="delete-dialog"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Xóa thẻ công việc?')).toBeOnTheScreen();
      expect(
        screen.getByText('Thao tác này không thể hoàn tác sau khi xác nhận.'),
      ).toBeOnTheScreen();
      expect(screen.getByTestId('delete-dialog-icon')).toBeOnTheScreen();

      expect(
        StyleSheet.flatten(screen.getByTestId('delete-dialog').props.style),
      ).toMatchObject({
        maxWidth: 342,
        borderRadius: RADIUS.xl,
        backgroundColor: DARK_COLORS.bgSurfaceElevated,
        borderColor: DARK_COLORS.borderStrong,
      });

      await fireEvent.press(screen.getByTestId('delete-dialog-cancel'));
      expect(onCancel).toHaveBeenCalledTimes(1);

      await fireEvent.press(screen.getByTestId('delete-dialog-confirm'));
      expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    it('does not render dialog content when visible is false and supports brand primary confirm', async () => {
      const onCancel = jest.fn();
      const onConfirm = jest.fn();

      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="light">
          <ModalDialogShell
            visible={false}
            title="Hoàn thành sprint"
            body="Chuyển các thẻ chưa xong sang backlog?"
            tone="brand"
            onCancel={onCancel}
            onConfirm={onConfirm}
            testID="brand-dialog"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.queryByText('Hoàn thành sprint')).toBeNull();

      await rerender(
        <DevFlowThemeProvider forcedScheme="light">
          <ModalDialogShell
            visible
            title="Hoàn thành sprint"
            body="Chuyển các thẻ chưa xong sang backlog?"
            tone="brand"
            onCancel={onCancel}
            onConfirm={onConfirm}
            testID="brand-dialog"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Hoàn thành sprint')).toBeOnTheScreen();
      expect(
        StyleSheet.flatten(screen.getByTestId('brand-dialog-confirm').props.style),
      ).toMatchObject({
        backgroundColor: LIGHT_COLORS.brandPrimary,
      });
    });
  });

  describe('Molecules barrel & DevKitPreview', () => {
    it('exports all 10 molecules from @/components/molecules', () => {
      expect(AppStatusBar).toBeDefined();
      expect(TopAppBar).toBeDefined();
      expect(BottomTabBar).toBeDefined();
      expect(TaskCard).toBeDefined();
      expect(TaskListRow).toBeDefined();
      expect(NotificationCard).toBeDefined();
      expect(SyncBanner).toBeDefined();
      expect(UndoToast).toBeDefined();
      expect(BottomSheetShell).toBeDefined();
      expect(ModalDialogShell).toBeDefined();
    });

    it('renders DevKitPreview with theme switcher and interactive overlays', async () => {
      await render(
        <DevFlowThemeProvider>
          <DevKitPreview />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByTestId('dev-kit-preview')).toBeOnTheScreen();
      expect(screen.getByText('Bảng màu ngữ nghĩa (20 DS-01)')).toBeOnTheScreen();
      expect(screen.getByText('4 minh họa SVG DevFlow Dawn')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('dev-kit-theme-light'));
      await fireEvent.press(screen.getByTestId('dev-kit-theme-dark'));
      await fireEvent.press(screen.getByTestId('dev-kit-theme-system'));
      await fireEvent.press(screen.getByTestId('dev-kit-open-sheet'));
      expect(screen.getByTestId('dev-kit-sheet')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('dev-kit-sheet-close'));

      await fireEvent.press(screen.getByTestId('dev-kit-open-dialog'));
      expect(screen.getByTestId('dev-kit-dialog')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('dev-kit-dialog-cancel'));

      await fireEvent.press(screen.getByTestId('dev-kit-open-toast'));
      expect(screen.getByTestId('dev-kit-toast')).toBeOnTheScreen();
      await fireEvent.press(screen.getByTestId('dev-kit-toast-undo'));
    }, 15_000);
  });
});
