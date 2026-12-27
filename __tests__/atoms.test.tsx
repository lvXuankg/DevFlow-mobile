import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, View } from 'react-native';

import { StatusBadge } from '@/components/status-badge';
import {
  AppText,
  Avatar,
  Badge,
  BrandMark,
  Button,
  getInitials,
  ICON_COMPONENTS,
  ICON_NAMES,
  Icon,
  InputField,
  ToggleSwitch,
  type BadgeTone,
  type ButtonSize,
  type ButtonVariant,
} from '@/components/ui';
import {
  DARK_COLORS,
  DevFlowThemeProvider,
  LIGHT_COLORS,
  TYPOGRAPHY,
  type TypographyVariant,
} from '@/theme';

describe('DevFlow Dawn Atoms & Primitives', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('AppText', () => {
    it('renders all 13 typography variants with exact Figma font families and sizes', async () => {
      const variants = Object.keys(TYPOGRAPHY) as TypographyVariant[];

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            {variants.map((variant) => (
              <AppText key={variant} variant={variant} testID={`text-${variant}`}>
                {`Tiếng Việt ${variant}`}
              </AppText>
            ))}
          </View>
        </DevFlowThemeProvider>,
      );

      for (const variant of variants) {
        const node = screen.getByTestId(`text-${variant}`);
        const flat = StyleSheet.flatten(node.props.style);
        expect(flat.fontFamily).toBe(TYPOGRAPHY[variant].fontFamily);
        expect(flat.fontSize).toBe(TYPOGRAPHY[variant].fontSize);
        expect(node.props.maxFontSizeMultiplier).toBe(1.35);
      }
    });
  });

  describe('Icon', () => {
    it('maps and renders all 53 verified Figma icons without throwing', async () => {
      expect(ICON_NAMES).toHaveLength(53);

      for (const name of ICON_NAMES) {
        expect(ICON_COMPONENTS[name]).toBeDefined();
      }

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            {ICON_NAMES.map((name) => (
              <Icon key={name} name={name} testID={`test-icon-${name}`} />
            ))}
          </View>
        </DevFlowThemeProvider>,
      );

      for (const name of ICON_NAMES) {
        expect(screen.getByTestId(`test-icon-${name}`)).toBeOnTheScreen();
      }
    });
  });

  describe('BrandMark', () => {
    it('renders sm, md, lg and transparentContainer variants with exact dimensions', async () => {
      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            <BrandMark size="sm" testID="bm-sm" />
            <BrandMark size="md" testID="bm-md" />
            <BrandMark size="lg" testID="bm-lg" />
            <BrandMark size="md" transparentContainer testID="bm-transparent" />
          </View>
        </DevFlowThemeProvider>,
      );

      expect(StyleSheet.flatten(screen.getByTestId('bm-sm').props.style)).toMatchObject({
        width: 32,
        height: 32,
      });
      expect(StyleSheet.flatten(screen.getByTestId('bm-md').props.style)).toMatchObject({
        width: 36,
        height: 36,
      });
      expect(StyleSheet.flatten(screen.getByTestId('bm-lg').props.style)).toMatchObject({
        width: 48,
        height: 48,
      });
      expect(screen.getByTestId('bm-transparent')).toBeOnTheScreen();
    });
  });

  describe('Avatar', () => {
    it('extracts initials accurately for single, multi-word, and empty names', () => {
      expect(getInitials('Nguyễn Minh Anh')).toBe('NA');
      expect(getInitials('Lê Xuân')).toBe('LX');
      expect(getInitials('An')).toBe('AN');
      expect(getInitials('Phone QA User (Tôi)')).toBe('PU');
      expect(getInitials('Ada Lovelace (You)')).toBe('AL');
      expect(getInitials('   ')).toBe('?');
    });

    it('renders initials fallback across sizes and tones', async () => {
      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            <Avatar name="Nguyễn Minh Anh" size="xs" tone="indigo" testID="av-xs" />
            <Avatar name="Trần Bảo" size="sm" tone="sky" testID="av-sm" />
            <Avatar name="Phạm Linh" size="md" tone="violet" testID="av-md" />
            <Avatar name="Đỗ Nam" size="lg" tone="emerald" testID="av-lg" />
          </View>
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('NA')).toBeOnTheScreen();
      expect(screen.getByText('TB')).toBeOnTheScreen();
      expect(screen.getByText('PL')).toBeOnTheScreen();
      expect(screen.getByText('ĐN')).toBeOnTheScreen();

      expect(StyleSheet.flatten(screen.getByTestId('av-xs').props.style)).toMatchObject({
        width: 20,
        height: 20,
        backgroundColor: DARK_COLORS.brandPrimarySubtle,
        borderColor: DARK_COLORS.brandPrimary,
      });
      expect(StyleSheet.flatten(screen.getByTestId('av-lg').props.style)).toMatchObject({
        width: 44,
        height: 44,
        backgroundColor: DARK_COLORS.successBg,
        borderColor: DARK_COLORS.successFg,
      });
    });
  });

  describe('Badge & StatusBadge', () => {
    const tones: BadgeTone[] = [
      'neutral',
      'brand',
      'violet',
      'info',
      'success',
      'warning',
      'danger',
    ];

    it('renders all 7 tones with exact Dark and Light semantic tokens', async () => {
      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            {tones.map((tone) => (
              <Badge
                key={tone}
                label={`Nhãn ${tone}`}
                tone={tone}
                dot
                testID={`badge-${tone}`}
              />
            ))}
          </View>
        </DevFlowThemeProvider>,
      );

      expect(StyleSheet.flatten(screen.getByTestId('badge-brand').props.style)).toMatchObject({
        backgroundColor: DARK_COLORS.brandPrimarySubtle,
      });
      expect(StyleSheet.flatten(screen.getByTestId('badge-danger').props.style)).toMatchObject({
        backgroundColor: DARK_COLORS.dangerBg,
      });
      expect(screen.getByTestId('badge-brand-dot')).toBeOnTheScreen();

      await rerender(
        <DevFlowThemeProvider forcedScheme="light">
          <View>
            {tones.map((tone) => (
              <Badge
                key={tone}
                label={`Nhãn ${tone}`}
                tone={tone}
                size="md"
                icon="CheckCircle"
                testID={`badge-${tone}`}
              />
            ))}
          </View>
        </DevFlowThemeProvider>,
      );

      expect(StyleSheet.flatten(screen.getByTestId('badge-brand').props.style)).toMatchObject({
        backgroundColor: LIGHT_COLORS.brandPrimarySubtle,
        minHeight: 26,
      });
      expect(StyleSheet.flatten(screen.getByTestId('badge-success').props.style)).toMatchObject({
        backgroundColor: LIGHT_COLORS.successBg,
      });
    });

    it('renders dot and icon together when both props are passed', async () => {
      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <Badge
            label="Lần chạy #48"
            tone="danger"
            dot
            icon="AlertTriangle"
            testID="badge-ci-both"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByTestId('badge-ci-both-dot')).toBeOnTheScreen();
      expect(screen.getByTestId('icon-AlertTriangle')).toBeOnTheScreen();
      expect(screen.getByText('Lần chạy #48')).toBeOnTheScreen();
    });

    it('preserves backwards-compatible StatusBadge API wrapping Badge', async () => {
      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <StatusBadge label="Đã đăng nhập" tone="success" testID="status-ok" />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Đã đăng nhập')).toBeOnTheScreen();
      expect(screen.getByTestId('status-ok-dot')).toBeOnTheScreen();
    });
  });

  describe('Button', () => {
    it('renders all 4 variants and 3 sizes and handles press + haptics', async () => {
      const onPress = jest.fn();
      const variants: ButtonVariant[] = ['primary', 'secondary', 'ghost', 'danger'];
      const sizes: ButtonSize[] = ['sm', 'md', 'lg'];

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            {variants.map((variant) => (
              <Button
                key={variant}
                variant={variant}
                label={`Btn ${variant}`}
                onPress={onPress}
                testID={`btn-${variant}`}
              />
            ))}
            {sizes.map((size) => (
              <Button
                key={size}
                size={size}
                label={`Size ${size}`}
                leftIcon="Plus"
                rightIcon="ArrowRight"
                testID={`btn-size-${size}`}
              />
            ))}
          </View>
        </DevFlowThemeProvider>,
      );

      const primaryBtn = screen.getByTestId('btn-primary');
      expect(primaryBtn.props.accessibilityRole).toBe('button');

      await fireEvent.press(primaryBtn);
      expect(onPress).toHaveBeenCalledTimes(1);
      expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);

      expect(
        StyleSheet.flatten(screen.getByTestId('btn-size-sm').props.style),
      ).toMatchObject({ minHeight: 34, borderRadius: 12 });
      expect(
        StyleSheet.flatten(screen.getByTestId('btn-size-md').props.style),
      ).toMatchObject({ minHeight: 42, borderRadius: 16 });
      expect(
        StyleSheet.flatten(screen.getByTestId('btn-size-lg').props.style),
      ).toMatchObject({ minHeight: 48, borderRadius: 16 });
    });

    it('blocks press when disabled or loading and reports accessibilityState', async () => {
      const onDisabledPress = jest.fn();
      const onLoadingPress = jest.fn();

      await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <View>
            <Button
              label="Không khả dụng"
              disabled
              onPress={onDisabledPress}
              testID="btn-disabled"
            />
            <Button
              label="Đang lưu"
              loading
              onPress={onLoadingPress}
              testID="btn-loading"
            />
          </View>
        </DevFlowThemeProvider>,
      );

      const disabledBtn = screen.getByTestId('btn-disabled');
      const loadingBtn = screen.getByTestId('btn-loading');

      expect(disabledBtn.props.accessibilityState).toEqual({
        disabled: true,
        busy: false,
      });
      expect(loadingBtn.props.accessibilityState).toEqual({
        disabled: true,
        busy: true,
      });
      expect(screen.getByTestId('btn-loading-spinner')).toBeOnTheScreen();

      await fireEvent.press(disabledBtn);
      await fireEvent.press(loadingBtn);

      expect(onDisabledPress).not.toHaveBeenCalled();
      expect(onLoadingPress).not.toHaveBeenCalled();
    });
  });

  describe('InputField', () => {
    it('supports focus styling, error state override, and password visibility toggle', async () => {
      const onFocus = jest.fn();
      const onBlur = jest.fn();

      const { rerender } = await render(
        <DevFlowThemeProvider forcedScheme="dark">
          <InputField
            label="Mật khẩu"
            helperText="Tối thiểu 8 ký tự"
            placeholder="Nhập mật khẩu"
            leftIcon="Lock"
            secureTextEntry
            onFocus={onFocus}
            onBlur={onBlur}
            testID="password-input"
          />
        </DevFlowThemeProvider>,
      );

      const input = screen.getByTestId('password-input');
      const box = screen.getByTestId('password-input-box');
      const toggle = screen.getByTestId('password-input-password-toggle');

      expect(screen.getByText('Mật khẩu')).toBeOnTheScreen();
      expect(screen.getByText('Tối thiểu 8 ký tự')).toBeOnTheScreen();
      expect(input.props.secureTextEntry).toBe(true);
      expect(StyleSheet.flatten(box.props.style)).toMatchObject({
        minHeight: 46,
        borderRadius: 12,
        borderColor: DARK_COLORS.borderStrong,
      });

      await fireEvent(input, 'focus');
      expect(onFocus).toHaveBeenCalledTimes(1);
      expect(
        StyleSheet.flatten(screen.getByTestId('password-input-box').props.style),
      ).toMatchObject({
        borderColor: DARK_COLORS.brandPrimary,
        borderWidth: 1.5,
      });

      await fireEvent.press(toggle);
      expect(screen.getByTestId('password-input').props.secureTextEntry).toBe(false);
      expect(
        screen.getByTestId('password-input-password-toggle').props.accessibilityLabel,
      ).toBe('Ẩn mật khẩu');

      await fireEvent.press(screen.getByTestId('password-input-password-toggle'));
      expect(screen.getByTestId('password-input').props.secureTextEntry).toBe(true);
      expect(
        screen.getByTestId('password-input-password-toggle').props.accessibilityLabel,
      ).toBe('Hiện mật khẩu');

      await fireEvent(input, 'blur');
      expect(onBlur).toHaveBeenCalledTimes(1);

      await rerender(
        <DevFlowThemeProvider forcedScheme="dark">
          <InputField
            label="Mật khẩu"
            helperText="Tối thiểu 8 ký tự"
            errorText="Mật khẩu không đúng"
            secureTextEntry
            testID="password-input"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByText('Mật khẩu không đúng')).toBeOnTheScreen();
      expect(screen.queryByText('Tối thiểu 8 ký tự')).toBeNull();
      expect(
        StyleSheet.flatten(screen.getByTestId('password-input-box').props.style),
      ).toMatchObject({
        borderColor: DARK_COLORS.dangerFg,
        borderWidth: 1.5,
      });
    });

    it('renders disabled state with editable=false', async () => {
      await render(
        <DevFlowThemeProvider forcedScheme="light">
          <InputField
            label="Email"
            value="dev@devflow.io"
            disabled
            testID="email-disabled"
          />
        </DevFlowThemeProvider>,
      );

      expect(screen.getByTestId('email-disabled').props.editable).toBe(false);
      expect(
        StyleSheet.flatten(screen.getByTestId('email-disabled-container').props.style),
      ).toMatchObject({ opacity: 0.6 });
    });
  });

  describe('ToggleSwitch', () => {
    it('toggles off -> on with switch accessibility role, state, web ARIA props, and exact track dimensions', async () => {
      const onValueChange = jest.fn();
      const pressableSpy = jest.spyOn(
        Pressable as unknown as { type: (props: Record<string, unknown>) => unknown },
        'type',
      );

      try {
        const { rerender } = await render(
          <DevFlowThemeProvider forcedScheme="dark">
            <ToggleSwitch
              value={false}
              onValueChange={onValueChange}
              accessibilityLabel="Bật thông báo"
              testID="notify-switch"
            />
          </DevFlowThemeProvider>,
        );

        const switchControl = screen.getByTestId('notify-switch');
        expect(switchControl.props.accessibilityRole).toBe('switch');
        expect(switchControl.props.accessibilityState).toEqual({
          checked: false,
          disabled: false,
        });
        expect(switchControl).not.toBeChecked();
        expect(pressableSpy.mock.lastCall?.[0]).toMatchObject({
          accessibilityRole: 'switch',
          'aria-checked': false,
          'aria-disabled': false,
        });
        expect(StyleSheet.flatten(switchControl.props.style)).toMatchObject({
          width: 46,
          height: 26,
          backgroundColor: DARK_COLORS.bgSurfaceInteractive,
        });

        await fireEvent.press(switchControl);
        expect(onValueChange).toHaveBeenCalledWith(true);

        await rerender(
          <DevFlowThemeProvider forcedScheme="dark">
            <ToggleSwitch
              value={true}
              onValueChange={onValueChange}
              accessibilityLabel="Bật thông báo"
              testID="notify-switch"
            />
          </DevFlowThemeProvider>,
        );

        const onSwitch = screen.getByTestId('notify-switch');
        expect(onSwitch.props.accessibilityState).toEqual({
          checked: true,
          disabled: false,
        });
        expect(onSwitch).toBeChecked();
        expect(pressableSpy.mock.lastCall?.[0]).toMatchObject({
          accessibilityRole: 'switch',
          'aria-checked': true,
          'aria-disabled': false,
        });
        expect(StyleSheet.flatten(onSwitch.props.style)).toMatchObject({
          backgroundColor: DARK_COLORS.brandPrimary,
        });

        await fireEvent.press(onSwitch);
        expect(onValueChange).toHaveBeenCalledWith(false);
      } finally {
        pressableSpy.mockRestore();
      }
    });

    it('does not invoke onValueChange when disabled', async () => {
      const onValueChange = jest.fn();
      const pressableSpy = jest.spyOn(
        Pressable as unknown as { type: (props: Record<string, unknown>) => unknown },
        'type',
      );

      try {
        await render(
          <DevFlowThemeProvider forcedScheme="light">
            <ToggleSwitch
              value={false}
              disabled
              onValueChange={onValueChange}
              accessibilityLabel="Chế độ ngoại tuyến"
              testID="disabled-switch"
            />
          </DevFlowThemeProvider>,
        );

        const control = screen.getByTestId('disabled-switch');
        expect(control.props.accessibilityState).toEqual({
          checked: false,
          disabled: true,
        });
        expect(control).not.toBeChecked();
        expect(control).toBeDisabled();
        expect(pressableSpy.mock.lastCall?.[0]).toMatchObject({
          accessibilityRole: 'switch',
          'aria-checked': false,
          'aria-disabled': true,
        });

        await fireEvent.press(control);
        expect(onValueChange).not.toHaveBeenCalled();
      } finally {
        pressableSpy.mockRestore();
      }
    });
  });
});
