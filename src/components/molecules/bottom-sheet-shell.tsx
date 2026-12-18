import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/icon';
import { AppText } from '@/components/ui/text';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';

export type BottomSheetSurfaceVariant = 'elevated' | 'surface';

export interface BottomSheetShellProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children?: ReactNode;
  /** Optional sticky footer anchored below the scroll area with safe-area bottom inset. */
  footer?: ReactNode;
  /** Sheet surface color token: `'elevated'` (`bgSurfaceElevated`) or `'surface'` (`bgSurface`). */
  surfaceVariant?: BottomSheetSurfaceVariant;
  /** Wrap body children inside the Figma `17:831` bordered surface card slot. Defaults to `false`. */
  framedContent?: boolean;
  /** Dismiss sheet when tapping the scrim backdrop. Defaults to `true`. */
  dismissOnBackdropPress?: boolean;
  /** Render children inside a vertical `ScrollView`. Defaults to `true`. */
  scrollable?: boolean;
  /** Show the 40x4 drag handle bar above the header. Defaults to `true`. */
  showDragHandle?: boolean;
  closeAccessibilityLabel?: string;
  testID?: string;
  contentContainerStyle?: StyleProp<ViewStyle>;
  sheetStyle?: StyleProp<ViewStyle>;
}

export function BottomSheetShell({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  surfaceVariant = 'elevated',
  framedContent = false,
  dismissOnBackdropPress = true,
  scrollable = true,
  showDragHandle = true,
  closeAccessibilityLabel = 'Đóng',
  testID,
  contentContainerStyle,
  sheetStyle,
}: BottomSheetShellProps) {
  const { colors, shadows } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

  const maxSheetHeight = Math.round(height * 0.88);
  const sheetBackground =
    surfaceVariant === 'surface' ? colors.bgSurface : colors.bgSurfaceElevated;
  const bottomInsetPadding = Math.max(insets.bottom, SPACING['2xl']);

  const bodyNode = framedContent ? (
    <View
      style={[
        styles.framedSlot,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
      ]}>
      {children}
    </View>
  ) : (
    children
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={closeAccessibilityLabel}
          disabled={!dismissOnBackdropPress}
          onPress={dismissOnBackdropPress ? onClose : undefined}
          testID={testID ? `${testID}-backdrop` : 'bottom-sheet-backdrop'}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgScrim }]}
        />

        <KeyboardAvoidingView
          behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'}
          pointerEvents="box-none"
          style={styles.keyboardContainer}>
          <View
            accessibilityViewIsModal
            testID={testID ?? 'bottom-sheet-shell'}
            style={[
              styles.sheet,
              shadows.sheet,
              {
                maxHeight: maxSheetHeight,
                backgroundColor: sheetBackground,
                borderColor: colors.borderSubtle,
                paddingBottom: footer ? 0 : bottomInsetPadding,
              },
              sheetStyle,
            ]}>
            {showDragHandle ? (
              <View
                testID={testID ? `${testID}-handle` : 'bottom-sheet-handle'}
                style={[styles.dragHandle, { backgroundColor: colors.borderStrong }]}
              />
            ) : null}

            <View style={styles.header}>
              <View style={styles.headerTitleGroup}>
                <AppText variant="displayMedium" tone="primary" numberOfLines={2}>
                  {title}
                </AppText>
                {subtitle ? (
                  <AppText variant="bodySmall" tone="muted" numberOfLines={2}>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={closeAccessibilityLabel}
                onPress={onClose}
                testID={testID ? `${testID}-close` : 'bottom-sheet-close'}
                style={({ pressed }) => [
                  styles.closeButton,
                  pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
                ]}>
                <Icon name="X" size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            {scrollable ? (
              <ScrollView
                bounces={false}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                style={styles.scrollView}
                contentContainerStyle={[styles.bodyContent, contentContainerStyle]}>
                {bodyNode}
              </ScrollView>
            ) : (
              <View style={[styles.bodyContent, contentContainerStyle]}>{bodyNode}</View>
            )}

            {footer ? (
              <View
                testID={testID ? `${testID}-footer` : 'bottom-sheet-footer'}
                style={[
                  styles.footer,
                  {
                    backgroundColor: sheetBackground,
                    borderTopColor: colors.borderSubtle,
                    paddingBottom: Math.max(insets.bottom, SPACING.lg),
                  },
                ]}>
                {footer}
              </View>
            ) : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  keyboardContainer: {
    width: '100%',
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    paddingTop: 10,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: RADIUS.full,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingBottom: 14,
    gap: SPACING.md,
  },
  headerTitleGroup: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flexShrink: 1,
  },
  bodyContent: {
    paddingHorizontal: SPACING.lg,
    gap: 14,
  },
  framedSlot: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.lg,
  },
  footer: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    marginTop: 14,
  },
});
