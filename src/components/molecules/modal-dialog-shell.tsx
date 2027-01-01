import type { ReactNode } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { useShellCopy } from '@/i18n/shell-copy';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING, type DevFlowColors } from '@/theme/tokens';

export type ModalDialogTone = 'danger' | 'warning' | 'brand' | 'info' | 'success';

export interface ModalDialogShellProps {
  visible: boolean;
  onCancel: () => void;
  onConfirm?: () => void;
  title: string;
  body?: string;
  children?: ReactNode;
  /** Header icon. Defaults to `'AlertTriangle'`; pass `null` to hide the icon. */
  icon?: IconName | null;
  /** Semantic tone for the header icon and default confirm CTA. Defaults to `'danger'`. */
  tone?: ModalDialogTone;
  cancelLabel?: string;
  confirmLabel?: string;
  /** Explicit confirm button style. Defaults to `'danger'` for `tone="danger"`, else `'primary'`. */
  confirmVariant?: 'danger' | 'primary';
  confirmLoading?: boolean;
  confirmDisabled?: boolean;
  hideCancel?: boolean;
  dismissOnBackdropPress?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const DIALOG_TONE_COLOR_KEY: Record<ModalDialogTone, keyof DevFlowColors> = {
  danger: 'dangerFg',
  warning: 'warningFg',
  brand: 'brandPrimary',
  info: 'infoFg',
  success: 'successFg',
};

export function ModalDialogShell({
  visible,
  onCancel,
  onConfirm,
  title,
  body,
  children,
  icon = 'AlertTriangle',
  tone = 'danger',
  cancelLabel: cancelLabelProp,
  confirmLabel: confirmLabelProp,
  confirmVariant,
  confirmLoading = false,
  confirmDisabled = false,
  hideCancel = false,
  dismissOnBackdropPress = true,
  testID,
  style,
}: ModalDialogShellProps) {
  const { colors, shadows } = useDevFlowTheme();
  const copy = useShellCopy();
  const insets = useSafeAreaInsets();
  const cancelLabel = cancelLabelProp ?? copy.common.cancel;
  const confirmLabel = confirmLabelProp ?? copy.common.confirm;

  const iconColor = colors[DIALOG_TONE_COLOR_KEY[tone]];
  const resolvedConfirmVariant =
    confirmVariant ?? (tone === 'danger' ? 'danger' : 'primary');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}>
      <View
        style={[
          styles.root,
          {
            paddingTop: insets.top + SPACING.lg,
            paddingBottom: insets.bottom + SPACING.lg,
          },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={cancelLabel}
          disabled={!dismissOnBackdropPress}
          onPress={dismissOnBackdropPress ? onCancel : undefined}
          testID={testID ? `${testID}-backdrop` : 'modal-dialog-backdrop'}
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.bgScrim }]}
        />

        <View
          accessibilityViewIsModal
          testID={testID ?? 'modal-dialog-shell'}
          style={[
            styles.card,
            shadows.floating,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor: colors.borderStrong,
            },
            style,
          ]}>
          <View style={styles.header}>
            {icon !== null ? (
              <Icon
                name={icon}
                size={22}
                color={iconColor}
                testID={testID ? `${testID}-icon` : 'modal-dialog-icon'}
              />
            ) : null}
            <AppText variant="headingSmall" tone="primary" style={styles.title}>
              {title}
            </AppText>
          </View>

          {/* Long content scrolls so the title and the buttons always stay on screen. */}
          {body || children ? (
            <ScrollView
              alwaysBounceVertical={false}
              keyboardShouldPersistTaps="handled"
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}>
              {body ? (
                <AppText variant="bodySmall" tone="secondary">
                  {body}
                </AppText>
              ) : null}
              {children}
            </ScrollView>
          ) : null}

          {!hideCancel || onConfirm ? (
            <View style={styles.actions}>
              {!hideCancel ? (
                <Button
                  variant="secondary"
                  size="md"
                  label={cancelLabel}
                  disabled={confirmLoading}
                  onPress={onCancel}
                  testID={testID ? `${testID}-cancel` : 'modal-dialog-cancel'}
                />
              ) : null}
              {onConfirm ? (
                <Button
                  variant={resolvedConfirmVariant}
                  size="md"
                  label={confirmLabel}
                  loading={confirmLoading}
                  disabled={confirmDisabled}
                  onPress={onConfirm}
                  testID={testID ? `${testID}-confirm` : 'modal-dialog-confirm'}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
  },
  card: {
    width: '100%',
    maxWidth: 342,
    maxHeight: '100%',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    flex: 1,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    gap: 14,
  },
  actions: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
  },
});
