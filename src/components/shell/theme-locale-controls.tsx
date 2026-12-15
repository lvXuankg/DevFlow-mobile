import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import '@/i18n';
import { AppText } from '@/components/ui';
import type { AppLocale } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';
import {
  COMPONENT_RADIUS,
  RADIUS,
  SPACING,
  useDevFlowTheme,
  type ThemePreference,
} from '@/theme';

interface ThemeOptionSpec {
  readonly value: ThemePreference;
  readonly labelKey: 'common.themeSystem' | 'common.themeDark' | 'common.themeLight';
  readonly previewBg: string;
  readonly previewSurface: string;
  readonly previewAccent: string;
}

const THEME_OPTIONS_CARDS: readonly ThemeOptionSpec[] = [
  {
    value: 'system',
    labelKey: 'common.themeSystem',
    previewBg: '#161A20',
    previewSurface: '#F6F7F8',
    previewAccent: '#FFD369',
  },
  {
    value: 'dark',
    labelKey: 'common.themeDark',
    previewBg: '#161A20',
    previewSurface: '#222831',
    previewAccent: '#FFD369',
  },
  {
    value: 'light',
    labelKey: 'common.themeLight',
    previewBg: '#F6F7F8',
    previewSurface: '#FFFFFF',
    previewAccent: '#775200',
  },
];

const THEME_OPTIONS_COMPACT: readonly {
  readonly value: ThemePreference;
  readonly labelKey: 'common.themeSystem' | 'common.themeLight' | 'common.themeDark';
}[] = [
  { value: 'system', labelKey: 'common.themeSystem' },
  { value: 'light', labelKey: 'common.themeLight' },
  { value: 'dark', labelKey: 'common.themeDark' },
];

const LOCALE_OPTIONS: readonly {
  readonly value: AppLocale;
  readonly shortLabel: string;
  readonly labelKey: 'common.languageVi' | 'common.languageEn';
}[] = [
  { value: 'vi', shortLabel: 'VI', labelKey: 'common.languageVi' },
  { value: 'en', shortLabel: 'EN', labelKey: 'common.languageEn' },
];

function triggerSelectionHaptic() {
  if (process.env.EXPO_OS !== 'web') {
    void Haptics.selectionAsync().catch(() => {});
  }
}

export interface ThemeSelectorProps {
  variant?: 'compact' | 'cards';
  testIDPrefix?: string;
}

export function ThemeSelector({
  variant = 'compact',
  testIDPrefix = 'theme-option',
}: ThemeSelectorProps) {
  const { colors, preference, setPreference } = useDevFlowTheme();
  const { t } = useTranslation();

  const handleSelect = (next: ThemePreference) => {
    if (next !== preference) {
      triggerSelectionHaptic();
      void setPreference(next);
    }
  };

  if (variant === 'cards') {
    return (
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('common.theme')}
        style={styles.cardsRow}>
        {THEME_OPTIONS_CARDS.map((option) => {
          const isSelected = preference === option.value;
          const label = t(option.labelKey);

          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ selected: isSelected }}
              onPress={() => handleSelect(option.value)}
              testID={`${testIDPrefix}-${option.value}`}
              style={({ pressed }) => [
                styles.themeCard,
                {
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                  borderWidth: isSelected ? 1.5 : 1,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}>
              <View
                style={[
                  styles.previewSwatch,
                  {
                    backgroundColor: option.previewBg,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <View
                  style={[
                    styles.previewBar,
                    { backgroundColor: option.previewSurface },
                  ]}
                />
                <View
                  style={[
                    styles.previewAccent,
                    { backgroundColor: option.previewAccent },
                  ]}
                />
              </View>
              <AppText
                variant="labelSmall"
                tone={isSelected ? 'brand' : 'secondary'}
                numberOfLines={1}
                maxFontSizeMultiplier={1.25}>
                {isSelected ? `• ${label}` : label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('common.theme')}
      style={[
        styles.segmentedContainer,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
      ]}>
      {THEME_OPTIONS_COMPACT.map((option) => {
        const isSelected = preference === option.value;
        const label = t(option.labelKey);

        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={label}
            accessibilityState={{ selected: isSelected }}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
            onPress={() => handleSelect(option.value)}
            testID={`${testIDPrefix}-${option.value}`}
            style={({ pressed }) => [
              styles.segmentItem,
              {
                backgroundColor: isSelected
                  ? colors.bgSurfaceInteractive
                  : pressed
                    ? colors.bgSurfaceElevated
                    : 'transparent',
              },
            ]}>
            <AppText
              variant="labelSmall"
              tone={isSelected ? 'brand' : 'secondary'}
              numberOfLines={1}
              maxFontSizeMultiplier={1.25}>
              {label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface LocaleSelectorProps {
  compact?: boolean;
  testIDPrefix?: string;
}

export function LocaleSelector({
  compact = false,
  testIDPrefix = 'locale-option',
}: LocaleSelectorProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const setLocale = useLocaleStore((state) => state.setLocale);

  const handleSelect = (next: AppLocale) => {
    if (next !== locale) {
      triggerSelectionHaptic();
      void setLocale(next);
    }
  };

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t('common.language')}
      style={[
        styles.segmentedContainer,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
      ]}>
      {LOCALE_OPTIONS.map((option) => {
        const isSelected = locale === option.value;
        const fullLabel = t(option.labelKey);
        const displayLabel = compact ? option.shortLabel : fullLabel;

        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={fullLabel}
            accessibilityState={{ selected: isSelected }}
            hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
            onPress={() => handleSelect(option.value)}
            testID={`${testIDPrefix}-${option.value}`}
            style={({ pressed }) => [
              styles.segmentItem,
              {
                backgroundColor: isSelected
                  ? colors.bgSurfaceInteractive
                  : pressed
                    ? colors.bgSurfaceElevated
                    : 'transparent',
              },
            ]}>
            <AppText
              variant="labelSmall"
              tone={isSelected ? 'brand' : 'secondary'}
              numberOfLines={1}
              maxFontSizeMultiplier={1.25}>
              {displayLabel}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  cardsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  themeCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 82,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewSwatch: {
    width: '100%',
    height: 36,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    padding: 5,
    justifyContent: 'space-between',
  },
  previewBar: {
    width: '72%',
    height: 10,
    borderRadius: 4,
  },
  previewAccent: {
    width: '40%',
    height: 6,
    borderRadius: RADIUS.full,
  },
  segmentedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: COMPONENT_RADIUS.switcher,
    borderWidth: 1,
    padding: SPACING.xs,
    gap: SPACING.xxs,
    minHeight: 44,
  },
  segmentItem: {
    flex: 1,
    minWidth: 0,
    minHeight: 36,
    borderRadius: COMPONENT_RADIUS.pill,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
