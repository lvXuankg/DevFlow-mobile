import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { AppText } from '@/components/ui/text';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, type DevFlowColors, type TypographyVariant } from '@/theme/tokens';

export type BadgeTone =
  | 'neutral'
  | 'brand'
  | 'violet'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  size?: BadgeSize;
  dot?: boolean;
  icon?: IconName;
  accessibilityLabel?: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const BADGE_TONE_KEYS: Record<
  BadgeTone,
  { bg: keyof DevFlowColors; fg: keyof DevFlowColors }
> = {
  neutral: { bg: 'bgSurfaceInteractive', fg: 'textSecondary' },
  brand: { bg: 'brandPrimarySubtle', fg: 'brandPrimary' },
  violet: { bg: 'brandVioletSubtle', fg: 'brandViolet' },
  info: { bg: 'infoBg', fg: 'infoFg' },
  success: { bg: 'successBg', fg: 'successFg' },
  warning: { bg: 'warningBg', fg: 'warningFg' },
  danger: { bg: 'dangerBg', fg: 'dangerFg' },
};

const BADGE_SIZE_SPECS: Record<
  BadgeSize,
  { minHeight: number; paddingHorizontal: number; textVariant: TypographyVariant }
> = {
  sm: {
    minHeight: 22,
    paddingHorizontal: 6,
    textVariant: 'microCaption',
  },
  md: {
    minHeight: 26,
    paddingHorizontal: 9,
    textVariant: 'labelSmall',
  },
};

export function Badge({
  label,
  tone = 'neutral',
  size = 'sm',
  dot = false,
  icon,
  accessibilityLabel,
  testID,
  className,
  style,
}: BadgeProps) {
  const { colors } = useDevFlowTheme();
  const toneKeys = BADGE_TONE_KEYS[tone];
  const sizeSpec = BADGE_SIZE_SPECS[size];
  const backgroundColor = colors[toneKeys.bg];
  const foregroundColor = colors[toneKeys.fg];

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      className={className}
      style={[
        styles.container,
        {
          minHeight: sizeSpec.minHeight,
          paddingHorizontal: sizeSpec.paddingHorizontal,
          backgroundColor,
        },
        style,
      ]}>
      {dot ? (
        <View
          testID={testID ? `${testID}-dot` : undefined}
          style={[styles.dot, { backgroundColor: foregroundColor }]}
        />
      ) : null}
      {icon ? (
        <Icon name={icon} size={12} color={foregroundColor} strokeWidth={1.85} />
      ) : null}
      <AppText
        variant={sizeSpec.textVariant}
        color={foregroundColor}
        numberOfLines={1}
        ellipsizeMode="tail"
        maxFontSizeMultiplier={1.3}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    borderRadius: RADIUS.micro,
    gap: 4,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: RADIUS.full,
  },
});
