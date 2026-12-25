import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';

import {
  NotificationCard,
  type NotificationCardType,
} from '@/components/molecules/notification-card';
import { SyncBanner } from '@/components/molecules/sync-banner';
import { TaskCard } from '@/components/molecules/task-card';
import { TaskListRow } from '@/components/molecules/task-list-row';
import { UndoToast } from '@/components/molecules/undo-toast';
import { DARK_COLORS, DevFlowThemeProvider, LIGHT_COLORS } from '@/theme';

describe('DevFlow Dawn Data & Feedback Molecules', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('SyncBanner', () => {
    it('renders online, offline (with pendingCount + retry), and error states with exact semantic colors', async () => {
      const onOfflineRetry = jest.fn();
      const onErrorRetry = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            <SyncBanner state="online" testID="banner-online" />
            <SyncBanner
              state="offline"
              pendingCount={3}
              onRetry={onOfflineRetry}
              testID="banner-offline"
            />
            <SyncBanner
              state="offline"
              lastSyncedAt="21:40"
              testID="banner-offline-time"
            />
            <SyncBanner
              state="error"
              onRetry={onErrorRetry}
              testID="banner-error"
            />
          </View>
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Đã đồng bộ')).toBeOnTheScreen();
      expect(screen.queryByTestId('banner-online-retry')).toBeNull();
      expect(
        StyleSheet.flatten(screen.getByTestId('banner-online').props.style),
      ).toMatchObject({
        minHeight: 34,
        backgroundColor: DARK_COLORS.successBg,
      });

      expect(screen.getByText('Mất mạng · 3 mục chờ đồng bộ')).toBeOnTheScreen();
      expect(
        StyleSheet.flatten(screen.getByTestId('banner-offline').props.style),
      ).toMatchObject({
        backgroundColor: DARK_COLORS.warningBg,
      });

      expect(screen.getByText('Mất mạng · Dữ liệu lúc 21:40')).toBeOnTheScreen();

      expect(screen.getByText('Đang kết nối lại…')).toBeOnTheScreen();
      expect(
        StyleSheet.flatten(screen.getByTestId('banner-error').props.style),
      ).toMatchObject({
        backgroundColor: DARK_COLORS.dangerBg,
      });

      await fireEvent.press(screen.getByTestId('banner-offline-retry'));
      expect(onOfflineRetry).toHaveBeenCalledTimes(1);

      await fireEvent.press(screen.getByTestId('banner-error-retry'));
      expect(onErrorRetry).toHaveBeenCalledTimes(1);
    });

    it('hides when state is online and hideWhenOnline is true, but renders when offline', async () => {
      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="light">
          <SyncBanner state="online" hideWhenOnline testID="banner-auto" />
        </DevFlowThemeProvider>,
      );

      expect(screen.queryByTestId('banner-auto')).toBeNull();

      await rerender(
        <DevFlowThemeProvider forcedScheme="light">
          <SyncBanner state="offline" hideWhenOnline testID="banner-auto" />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByTestId('banner-auto')).toBeOnTheScreen();
      expect(
        StyleSheet.flatten(screen.getByTestId('banner-auto').props.style),
      ).toMatchObject({
        backgroundColor: LIGHT_COLORS.warningBg,
      });
    });
  });

  describe('UndoToast', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('is hidden when visible is false', async () => {
      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <UndoToast
            visible={false}
            message="Đã chuyển T-104 sang Hoàn thành"
            onUndo={jest.fn()}
            testID="undo-toast"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.queryByTestId('undo-toast')).toBeNull();
    });

    it('renders message, countdown label, ticks down, and auto-dismisses after durationMs', async () => {
      const onUndo = jest.fn();
      const onDismiss = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <UndoToast
            visible
            message="Đã chuyển T-104 sang Hoàn thành"
            durationMs={5000}
            onUndo={onUndo}
            onDismiss={onDismiss}
            testID="undo-toast"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Đã chuyển T-104 sang Hoàn thành')).toBeOnTheScreen();
      expect(screen.getByText('Hoàn tác (5s)')).toBeOnTheScreen();
      expect(screen.getByTestId('undo-toast-progress-track')).toBeOnTheScreen();
      expect(screen.getByTestId('undo-toast-progress-bar')).toBeOnTheScreen();
      expect(
        StyleSheet.flatten(screen.getByTestId('undo-toast').props.style),
      ).toMatchObject({
        borderRadius: 16,
        backgroundColor: DARK_COLORS.bgSurfaceElevated,
        borderColor: DARK_COLORS.borderStrong,
      });

      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
      expect(screen.getByText('Hoàn tác (4s)')).toBeOnTheScreen();
      expect(onDismiss).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(4000);
      });
      expect(onDismiss).toHaveBeenCalledTimes(1);
      expect(onUndo).not.toHaveBeenCalled();
    });

    it('invokes onUndo on press and cancels pending auto-dismiss timer', async () => {
      const onUndo = jest.fn();
      const onDismiss = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="light">
          <UndoToast
            visible
            message="Đã lưu trữ thẻ T-112"
            durationMs={4000}
            onUndo={onUndo}
            onDismiss={onDismiss}
            testID="undo-toast"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Hoàn tác (4s)')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('undo-toast-undo'));
      expect(onUndo).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(onDismiss).not.toHaveBeenCalled();
    });

    it('cleans up timers on unmount and supports durationMs=0 without countdown suffix', async () => {
      const onDismiss = jest.fn();

      const { unmount } = await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <UndoToast
            visible
            message="Đã xóa bình luận"
            durationMs={3000}
            onUndo={jest.fn()}
            onDismiss={onDismiss}
            testID="undo-unmount"
          />
        </DevFlowThemeProvider>,
      );

      await unmount();

      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      expect(onDismiss).not.toHaveBeenCalled();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <UndoToast
            visible
            message="Chế độ thủ công"
            durationMs={0}
            onUndo={jest.fn()}
            onDismiss={onDismiss}
            testID="undo-manual"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Hoàn tác')).toBeOnTheScreen();
      await act(async () => {
        jest.advanceTimersByTime(10000);
      });
      expect(onDismiss).not.toHaveBeenCalled();
    });
  });

  describe('TaskCard', () => {
    it('renders normal, high, and urgent variants including blocked, overdue, and DevOps pills', async () => {
      const onUrgentPress = jest.fn();
      const onUrgentLongPress = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            <TaskCard
              taskKey="DF-101"
              title="Thiết kế màn hình đăng nhập Dawn"
              urgency="normal"
              assignees={[{ name: 'Nguyễn Minh Anh', tone: 'indigo' }]}
              checklist={{ completed: 3, total: 4 }}
              dueDateLabel="18/12"
              testID="card-normal"
            />
            <TaskCard
              taskKey="DF-102"
              title="Đồng bộ bảng Kanban realtime qua STOMP"
              urgency="high"
              storyPoints={5}
              labels={[
                { label: 'Bảo mật', tone: 'brand' },
                { label: 'Di động', tone: 'info' },
              ]}
              testID="card-high"
            />
            <TaskCard
              taskKey="DF-103"
              title="Xử lý lỗi xung đột 412 ETag khi kéo thả thẻ"
              urgency="urgent"
              storyPoints={8}
              isBlocked
              assignees={[{ name: 'Lê Xuân', tone: 'emerald' }]}
              checklist="2/5"
              dueDateLabel="15/12 · Trễ"
              isOverdue
              pullRequest={{ label: 'PR #48 · Đã gộp' }}
              ciStatus={{ label: '2 lỗi kiểm thử', state: 'danger' }}
              onPress={onUrgentPress}
              onLongPress={onUrgentLongPress}
              testID="card-urgent"
            />
          </View>
        </DevFlowThemeProvider>,
      );

      // Normal card has no left priority stripe
      expect(screen.queryByTestId('card-normal-urgency-stripe')).toBeNull();
      expect(screen.getByText('DF-101')).toBeOnTheScreen();
      expect(screen.getByText('Trung bình')).toBeOnTheScreen();
      expect(screen.getByText('3/4')).toBeOnTheScreen();
      expect(screen.getByText('18/12')).toBeOnTheScreen();

      // High card has 4px warningFg stripe + story points + labels
      expect(
        StyleSheet.flatten(screen.getByTestId('card-high-urgency-stripe').props.style),
      ).toMatchObject({
        width: 4,
        backgroundColor: DARK_COLORS.warningFg,
      });
      expect(screen.getByText('Cao')).toBeOnTheScreen();
      expect(screen.getByText('5 điểm')).toBeOnTheScreen();
      expect(screen.getByText('Bảo mật')).toBeOnTheScreen();
      expect(screen.getByText('Di động')).toBeOnTheScreen();

      // Urgent card has 4px dangerFg stripe, blocked badge, overdue date, PR & CI badges
      expect(
        StyleSheet.flatten(screen.getByTestId('card-urgent').props.style),
      ).toMatchObject({
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: DARK_COLORS.bgSurface,
        borderColor: DARK_COLORS.borderSubtle,
      });
      expect(
        StyleSheet.flatten(screen.getByTestId('card-urgent-urgency-stripe').props.style),
      ).toMatchObject({
        width: 4,
        backgroundColor: DARK_COLORS.dangerFg,
      });
      expect(screen.getByText('Khẩn cấp')).toBeOnTheScreen();
      expect(screen.getByText('8 điểm')).toBeOnTheScreen();
      expect(screen.getByText('Bị chặn')).toBeOnTheScreen();
      expect(screen.getByText('2/5')).toBeOnTheScreen();
      expect(screen.getByText('15/12 · Trễ')).toBeOnTheScreen();
      expect(screen.getByText('PR #48 · Đã gộp')).toBeOnTheScreen();
      expect(screen.getByText('2 lỗi kiểm thử')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('card-urgent'));
      expect(onUrgentPress).toHaveBeenCalledTimes(1);

      await fireEvent(screen.getByTestId('card-urgent'), 'longPress');
      expect(onUrgentLongPress).toHaveBeenCalledTimes(1);
    });
  });

  describe('TaskListRow', () => {
    it('renders key, status and priority badges, title, subtitle, assignee, and fires onPress', async () => {
      const onPress = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="light">
          <TaskListRow
            taskKey="DF-204"
            title="Hoàn thiện quy trình tải tệp lên S3 presigned URL"
            statusLabel="Đang làm"
            statusTone="info"
            priorityLabel="Cao"
            priorityTone="warning"
            subtitle="Hạn 16/12"
            assignees={[{ name: 'Trần Bảo', tone: 'sky' }]}
            onPress={onPress}
            testID="task-row"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('DF-204')).toBeOnTheScreen();
      expect(screen.getByText('Đang làm')).toBeOnTheScreen();
      expect(screen.getByText('Cao')).toBeOnTheScreen();
      expect(
        screen.getByText('Hoàn thiện quy trình tải tệp lên S3 presigned URL'),
      ).toBeOnTheScreen();
      expect(screen.getByText('Hạn 16/12')).toBeOnTheScreen();
      expect(screen.getByText('TB')).toBeOnTheScreen();
      expect(
        StyleSheet.flatten(screen.getByTestId('task-row').props.style),
      ).toMatchObject({
        minHeight: 80,
        borderRadius: 12,
        backgroundColor: LIGHT_COLORS.bgSurface,
        borderColor: LIGHT_COLORS.borderSubtle,
      });

      await fireEvent.press(screen.getByTestId('task-row'));
      expect(onPress).toHaveBeenCalledTimes(1);
    });

    it('supports selectable checkbox mode for List and MyTasks reuse', async () => {
      const onToggleSelect = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <TaskListRow
            taskKey="DF-205"
            title="Kiểm tra luồng làm mới token 401"
            statusLabel="Chờ duyệt"
            statusTone="violet"
            selectable
            selected
            onToggleSelect={onToggleSelect}
            testID="task-row-select"
          />
        </DevFlowThemeProvider>,
      );

      const checkbox = screen.getByTestId('task-row-select-checkbox');
      expect(checkbox.props.accessibilityRole).toBe('checkbox');
      expect(checkbox.props.accessibilityState).toEqual({
        checked: true,
        disabled: false,
      });
      expect(
        StyleSheet.flatten(screen.getByTestId('task-row-select').props.style),
      ).toMatchObject({
        borderColor: DARK_COLORS.brandPrimary,
      });

      await fireEvent.press(checkbox);
      expect(onToggleSelect).toHaveBeenCalledWith(false);
    });
  });

  describe('NotificationCard', () => {
    it('shows unread indicator dot when unread and hides it when read', async () => {
      const onPress = jest.fn();

      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <NotificationCard
            type="ci_fail"
            title="CI thất bại trên nhánh feature/auth"
            body="2 bài kiểm thử đơn vị thất bại tại AuthServiceTest."
            meta="T-104 · 4 phút trước"
            unread
            onPress={onPress}
            testID="notif-card"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('CI thất bại trên nhánh feature/auth')).toBeOnTheScreen();
      expect(
        screen.getByText('2 bài kiểm thử đơn vị thất bại tại AuthServiceTest.'),
      ).toBeOnTheScreen();
      expect(screen.getByText('T-104 · 4 phút trước')).toBeOnTheScreen();

      const unreadDot = screen.getByTestId('notif-card-unread-dot');
      expect(unreadDot).toBeOnTheScreen();
      expect(StyleSheet.flatten(unreadDot.props.style)).toMatchObject({
        width: 8,
        height: 8,
        backgroundColor: DARK_COLORS.brandPrimary,
      });

      await fireEvent.press(screen.getByTestId('notif-card'));
      expect(onPress).toHaveBeenCalledTimes(1);

      await rerender(
        <DevFlowThemeProvider forcedScheme="dark">
          <NotificationCard
            type="ci_fail"
            title="CI thất bại trên nhánh feature/auth"
            body="2 bài kiểm thử đơn vị thất bại tại AuthServiceTest."
            meta="T-104 · 4 phút trước"
            unread={false}
            onPress={onPress}
            testID="notif-card"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.queryByTestId('notif-card-unread-dot')).toBeNull();
    });

    it('renders contextual icon-box semantic tints across all notification event types', async () => {
      const cases: Array<{
        type: NotificationCardType;
        expectedDarkBg: string;
        expectedLightBg: string;
      }> = [
        {
          type: 'ci_fail',
          expectedDarkBg: DARK_COLORS.dangerBg,
          expectedLightBg: LIGHT_COLORS.dangerBg,
        },
        {
          type: 'deadline',
          expectedDarkBg: DARK_COLORS.warningBg,
          expectedLightBg: LIGHT_COLORS.warningBg,
        },
        {
          type: 'mention',
          expectedDarkBg: DARK_COLORS.brandPrimarySubtle,
          expectedLightBg: LIGHT_COLORS.brandPrimarySubtle,
        },
        {
          type: 'pr',
          expectedDarkBg: DARK_COLORS.brandVioletSubtle,
          expectedLightBg: LIGHT_COLORS.brandVioletSubtle,
        },
        {
          type: 'comment',
          expectedDarkBg: DARK_COLORS.infoBg,
          expectedLightBg: LIGHT_COLORS.infoBg,
        },
        {
          type: 'system',
          expectedDarkBg: DARK_COLORS.bgSurfaceInteractive,
          expectedLightBg: LIGHT_COLORS.bgSurfaceInteractive,
        },
      ];

      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            {cases.map((item) => (
              <NotificationCard
                key={item.type}
                type={item.type}
                title={`Thông báo ${item.type}`}
                body={`Chi tiết sự kiện ${item.type}`}
                meta="Vừa xong"
                testID={`notif-${item.type}`}
              />
            ))}
          </View>
        </DevFlowThemeProvider>,
      );

      for (const item of cases) {
        expect(
          StyleSheet.flatten(
            screen.getByTestId(`notif-${item.type}-icon-box`).props.style,
          ),
        ).toMatchObject({
          width: 34,
          height: 34,
          borderRadius: 8,
          backgroundColor: item.expectedDarkBg,
        });
      }

      await rerender(
        <DevFlowThemeProvider forcedScheme="light">
          <View>
            {cases.map((item) => (
              <NotificationCard
                key={item.type}
                type={item.type}
                title={`Thông báo ${item.type}`}
                body={`Chi tiết sự kiện ${item.type}`}
                meta="Vừa xong"
                testID={`notif-${item.type}`}
              />
            ))}
          </View>
        </DevFlowThemeProvider>,
      );

      for (const item of cases) {
        expect(
          StyleSheet.flatten(
            screen.getByTestId(`notif-${item.type}-icon-box`).props.style,
          ),
        ).toMatchObject({
          backgroundColor: item.expectedLightBg,
        });
      }
    });
  });
});
