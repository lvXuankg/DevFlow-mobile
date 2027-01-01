import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import '@/i18n';
import { AppText } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import type { AppLocale } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';
import {
  COMPONENT_RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';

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
