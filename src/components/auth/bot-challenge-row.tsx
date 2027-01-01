import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS } from '@/theme/tokens';

export interface BotChallengeRowProps {
  verified: boolean;
  onPress: () => void;
  testID?: string;
}

/** Form row that opens the Turnstile modal and shows whether a fresh token is ready. */
export function BotChallengeRow({ verified, onPress, testID }: BotChallengeRowProps) {
  const { t } = useTranslation();
  const { colors } = useDevFlowTheme();
  const label = verified ? t('auth.register.securityChecked') : t('auth.botChallenge.verifyRowAction');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={[
        styles.row,
        {
          backgroundColor: verified ? colors.successBg : colors.bgSurface,
          borderColor: verified ? colors.successFg : colors.borderStrong,
        },
      ]}>
      <Icon name="ShieldCheck" size={18} color={verified ? colors.successFg : colors.brandPrimary} />
      <AppText
        variant="labelSmall"
        color={verified ? colors.successFg : colors.textPrimary}
        style={styles.label}>
        {label}
      </AppText>
      <Icon name="ChevronRight" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  label: {
    flex: 1,
  },
});
