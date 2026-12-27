import {
  Text as RNText,
  type StyleProp,
  type TextProps as RNTextProps,
  type TextStyle,
} from 'react-native';

import { useDevFlowTheme } from '@/theme/theme-provider';
import { TYPOGRAPHY, type DevFlowColors, type TypographyVariant } from '@/theme/tokens';

export type TextTone =
  | 'primary'
  | 'secondary'
  | 'muted'
  | 'disabled'
  | 'onBrand'
  | 'brand'
  | 'violet'
  | 'cyan'
  | 'info'
  | 'success'
  | 'warning'
  | 'danger'
  | 'teal';

export interface AppTextProps extends Omit<RNTextProps, 'style'> {
  variant?: TypographyVariant;
  tone?: TextTone;
  color?: string;
  align?: TextStyle['textAlign'];
  className?: string;
  style?: StyleProp<TextStyle>;
}

export type TextProps = AppTextProps;

const TONE_COLOR_KEYS: Record<TextTone, keyof DevFlowColors> = {
  primary: 'textPrimary',
  secondary: 'textSecondary',
  muted: 'textMuted',
  disabled: 'textDisabled',
  onBrand: 'textOnBrand',
  brand: 'brandPrimary',
  violet: 'brandViolet',
  cyan: 'brandCyan',
  info: 'infoFg',
  success: 'successFg',
  warning: 'warningFg',
  danger: 'dangerFg',
  teal: 'tealFg',
};

export function AppText({
  variant = 'bodyMedium',
  tone = 'primary',
  color,
  align,
  maxFontSizeMultiplier = 1.35,
  style,
  ...rest
}: AppTextProps) {
  const { colors } = useDevFlowTheme();
  const resolvedColor = color ?? colors[TONE_COLOR_KEYS[tone]];
  const typographyStyle = TYPOGRAPHY[variant];

  return (
    <RNText
      maxFontSizeMultiplier={maxFontSizeMultiplier}
      textBreakStrategy="simple"
      android_hyphenationFrequency="none"
      style={[
        typographyStyle,
        { color: resolvedColor },
        align ? { textAlign: align } : undefined,
        style,
      ]}
      {...rest}
    />
  );
}

export { AppText as Text };
