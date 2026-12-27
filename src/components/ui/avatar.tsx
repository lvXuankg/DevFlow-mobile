import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/text';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, type DevFlowColors, type TypographyVariant } from '@/theme/tokens';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg';
export type AvatarTone = 'indigo' | 'sky' | 'violet' | 'emerald';

export interface AvatarProps {
  name: string;
  uri?: string | null;
  size?: AvatarSize;
  tone?: AvatarTone;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const AVATAR_DIMENSIONS: Record<
  AvatarSize,
  { size: number; textVariant: TypographyVariant }
> = {
  xs: { size: 20, textVariant: 'eyebrow' },
  sm: { size: 24, textVariant: 'microCaption' },
  md: { size: 32, textVariant: 'labelSmall' },
  lg: { size: 44, textVariant: 'cardTitle' },
};

const AVATAR_TONE_KEYS: Record<
  AvatarTone,
  { bg: keyof DevFlowColors; fg: keyof DevFlowColors }
> = {
  indigo: { bg: 'brandPrimarySubtle', fg: 'brandPrimary' },
  sky: { bg: 'infoBg', fg: 'infoFg' },
  violet: { bg: 'brandVioletSubtle', fg: 'brandViolet' },
  emerald: { bg: 'successBg', fg: 'successFg' },
};

export function getInitials(name: string): string {
  const cleaned = name
    .replace(/\([^)]*\)/g, ' ')
    .trim();
  const parts = (cleaned.length > 0 ? cleaned : name.trim())
    .split(/\s+/)
    .map((part) => part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return '?';
  }

  if (parts.length === 1) {
    return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  }

  const firstChar = Array.from(parts[0])[0] ?? '';
  const lastChar = Array.from(parts[parts.length - 1])[0] ?? '';
  return `${firstChar}${lastChar}`.toUpperCase();
}

export function Avatar({
  name,
  uri,
  size = 'md',
  tone = 'indigo',
  accessibilityLabel,
  testID,
  style,
}: AvatarProps) {
  const { colors } = useDevFlowTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);

  const normalizedUri = uri?.trim() ? uri.trim() : null;
  const imageFailed = normalizedUri !== null && failedUri === normalizedUri;

  const { size: dimension, textVariant } = AVATAR_DIMENSIONS[size];
  const toneKeys = AVATAR_TONE_KEYS[tone];
  const backgroundColor = colors[toneKeys.bg];
  const foregroundColor = colors[toneKeys.fg];
  const initials = getInitials(name);
  const showImage = Boolean(normalizedUri && !imageFailed);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? name}
      testID={testID}
      style={[
        styles.base,
        {
          width: dimension,
          height: dimension,
          borderRadius: RADIUS.full,
          backgroundColor,
          borderColor: foregroundColor,
        },
        style,
      ]}>
      {showImage && normalizedUri ? (
        <Image
          source={{ uri: normalizedUri }}
          contentFit="cover"
          onError={() => setFailedUri(normalizedUri)}
          style={{ width: dimension, height: dimension }}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <AppText
          variant={textVariant}
          color={foregroundColor}
          numberOfLines={1}
          maxFontSizeMultiplier={1.15}>
          {initials}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
