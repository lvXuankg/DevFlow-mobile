import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import {
  BOARD_SUB_NAV_KEYS,
  BoardSubNav,
  DEFAULT_BOARD_SUB_NAV_ITEMS,
  type BoardSubNavItem,
} from '@/components/molecules';
import { changeAppLanguage } from '@/i18n';
import {
  COMPONENT_RADIUS,
  DARK_COLORS,
  DevFlowThemeProvider,
  FONT_FAMILIES,
  LIGHT_COLORS,
} from '@/theme';

describe('BoardSubNav molecule', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await changeAppLanguage('vi');
  });

  afterAll(async () => {
    await changeAppLanguage('vi');
  });

  it('renders all 4 Vietnamese segments, highlights active segment, and invokes onSelect', async () => {
    const onSelect = jest.fn();

    await render(
      <DevFlowThemeProvider forcedScheme="dark">
        <BoardSubNav activeSection="board" onSelect={onSelect} testID="sub-nav" />
      </DevFlowThemeProvider>,
    );

    expect(BOARD_SUB_NAV_KEYS).toEqual(['board', 'plan', 'reports', 'automation']);
    expect(DEFAULT_BOARD_SUB_NAV_ITEMS).toHaveLength(4);

    const container = screen.getByTestId('sub-nav');
    expect(container.props.accessibilityRole).toBe('tablist');
    expect(StyleSheet.flatten(container.props.style)).toMatchObject({
      height: 44,
      borderRadius: COMPONENT_RADIUS.switcher,
      backgroundColor: DARK_COLORS.bgSurface,
      borderColor: DARK_COLORS.borderSubtle,
    });

    expect(screen.getByText('Bảng')).toBeOnTheScreen();
    expect(screen.getByText('Kế hoạch')).toBeOnTheScreen();
    expect(screen.getByText('Báo cáo')).toBeOnTheScreen();
    expect(screen.getByText('Tự động hóa')).toBeOnTheScreen();

    const boardTab = screen.getByTestId('sub-nav-tab-board');
    const reportsTab = screen.getByTestId('sub-nav-tab-reports');

    expect(boardTab.props.accessibilityRole).toBe('tab');
    expect(boardTab.props.accessibilityState).toEqual({ selected: true });
    expect(boardTab.props.hitSlop).toEqual({ top: 4, bottom: 4, left: 0, right: 0 });
    expect(StyleSheet.flatten(boardTab.props.style)).toMatchObject({
      height: 36,
      borderRadius: COMPONENT_RADIUS.pill,
      backgroundColor: DARK_COLORS.bgSurfaceInteractive,
    });

    expect(reportsTab.props.accessibilityRole).toBe('tab');
    expect(reportsTab.props.accessibilityState).toEqual({ selected: false });
    expect(StyleSheet.flatten(reportsTab.props.style)).toMatchObject({
      backgroundColor: 'transparent',
    });

    const boardLabel = screen.getByText('Bảng');
    expect(boardLabel.props.numberOfLines).toBe(1);
    expect(boardLabel.props.maxFontSizeMultiplier).toBe(1.25);
    expect(StyleSheet.flatten(boardLabel.props.style)).toMatchObject({
      color: DARK_COLORS.brandPrimary,
      fontFamily: FONT_FAMILIES.sansSemiBold,
    });

    const reportsLabel = screen.getByText('Báo cáo');
    expect(StyleSheet.flatten(reportsLabel.props.style)).toMatchObject({
      color: DARK_COLORS.textSecondary,
    });

    await fireEvent.press(reportsTab);
    expect(onSelect).toHaveBeenCalledWith('reports');
  });

  it('updates labels dynamically when switching to English and adapts Daylight Light theme tokens', async () => {
    const onSelect = jest.fn();

    await render(
      <DevFlowThemeProvider forcedScheme="light">
        <BoardSubNav activeSection="automation" onSelect={onSelect} testID="sub-nav" />
      </DevFlowThemeProvider>,
    );

    await act(async () => {
      await changeAppLanguage('en');
    });

    expect(screen.getByText('Board')).toBeOnTheScreen();
    expect(screen.getByText('Plan')).toBeOnTheScreen();
    expect(screen.getByText('Reports')).toBeOnTheScreen();
    expect(screen.getByText('Automation')).toBeOnTheScreen();

    const automationTab = screen.getByTestId('sub-nav-tab-automation');
    expect(automationTab.props.accessibilityState).toEqual({ selected: true });
    expect(StyleSheet.flatten(automationTab.props.style)).toMatchObject({
      backgroundColor: LIGHT_COLORS.bgSurfaceInteractive,
    });
    expect(StyleSheet.flatten(screen.getByText('Automation').props.style)).toMatchObject({
      color: LIGHT_COLORS.brandPrimary,
    });

    await fireEvent.press(screen.getByTestId('sub-nav-tab-plan'));
    expect(onSelect).toHaveBeenCalledWith('plan');
  });

  it('supports overriding segment labels via custom items prop', async () => {
    const customItems: readonly BoardSubNavItem[] = [
      { key: 'board', label: 'Cards' },
      { key: 'plan', label: 'Backlog' },
      { key: 'reports', label: 'Metrics' },
      { key: 'automation', label: 'Rules' },
    ];

    await render(
      <DevFlowThemeProvider forcedScheme="dark">
        <BoardSubNav activeSection="plan" onSelect={jest.fn()} items={customItems} />
      </DevFlowThemeProvider>,
    );

    expect(screen.getByText('Cards')).toBeOnTheScreen();
    expect(screen.getByText('Backlog')).toBeOnTheScreen();
    expect(screen.getByText('Metrics')).toBeOnTheScreen();
    expect(screen.getByText('Rules')).toBeOnTheScreen();
  });
});
