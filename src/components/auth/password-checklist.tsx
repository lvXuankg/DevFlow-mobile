import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import '@/i18n';
import { AppText, Icon } from '@/components/ui';
import { MAX_PASSWORD_UTF8_BYTES, validatePassword } from '@/lib/password-validation';
import { useDevFlowTheme } from '@/theme';

export interface PasswordChecklistProps {
  password: string;
  testID?: string;
}

interface ChecklistRuleItem {
  key: 'length' | 'case' | 'digit';
  label: string;
  met: boolean;
}

/**
 * Live password validation checklist matching DevFlow backend rules
 * (`RegisterRequest`, `VerifyEmailRequest`, `ResetPasswordRequest`):
 * 8-72 chars & <= 72 UTF-8 bytes, ASCII upper+lower case, and at least one digit.
 */
export function PasswordChecklist({
  password,
  testID = 'password-checklist',
}: PasswordChecklistProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  const validation = validatePassword(password);
  const exceedsUtf8Bytes = validation.byteLength > MAX_PASSWORD_UTF8_BYTES;

  const rules: ChecklistRuleItem[] = [
    {
      key: 'length',
      label: t('auth.passwordChecklist.lengthRule'),
      met: validation.minAndByteLengthOk,
    },
    {
      key: 'case',
      label: t('auth.passwordChecklist.caseRule'),
      met: validation.hasUpperAndLower,
    },
    {
      key: 'digit',
      label: t('auth.passwordChecklist.digitRule'),
      met: validation.hasDigit,
    },
  ];

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
      ]}>
      <AppText variant="labelSmall" tone="secondary">
        {t('auth.passwordChecklist.title')}
      </AppText>

      <View style={styles.rulesList}>
        {rules.map((rule) => {
          const itemColor = rule.met ? colors.successFg : colors.textMuted;
          return (
            <View
              key={rule.key}
              accessible
              accessibilityRole="checkbox"
              accessibilityState={{ checked: rule.met }}
              accessibilityLabel={rule.label}
              testID={`${testID}-rule-${rule.key}`}
              style={styles.ruleRow}>
              <Icon name="CheckCircle" size={16} color={itemColor} />
              <AppText variant="labelSmall" color={itemColor} style={styles.ruleText}>
                {rule.label}
              </AppText>
            </View>
          );
        })}
      </View>

      {exceedsUtf8Bytes ? (
        <View
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          testID={`${testID}-byte-warning`}
          style={[
            styles.byteWarning,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertTriangle" size={14} color={colors.dangerFg} />
          <AppText variant="microCaption" color={colors.dangerFg} style={styles.ruleText}>
            {`${t('auth.login.passwordTooLongBytes')} (${validation.byteLength}/${MAX_PASSWORD_UTF8_BYTES} byte)`}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 7,
  },
  rulesList: {
    gap: 7,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ruleText: {
    flex: 1,
  },
  byteWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
