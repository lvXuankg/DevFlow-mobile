import { StyleSheet, View } from 'react-native';

import { AppText, Button, Icon, type IconName } from '@/components/ui';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

interface StateCardProps {
  icon?: IconName;
  title?: string;
  body: string;
  tone?: 'neutral' | 'danger';
  actionLabel?: string;
  onAction?: () => void;
  testID: string;
}

/** Empty, forbidden and error state shared by the workspace admin screens. */
export function StateCard({
  icon,
  title,
  body,
  tone = 'neutral',
  actionLabel,
  onAction,
  testID,
}: StateCardProps) {
  const { colors } = useDevFlowTheme();
  const isDanger = tone === 'danger';
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: colors.bgSurface,
          borderColor: isDanger ? colors.dangerFg : colors.borderSubtle,
        },
      ]}>
      {icon ? <Icon name={icon} size={22} color={colors.textMuted} /> : null}
      {title ? (
        <AppText variant="cardTitle" tone="primary">
          {title}
        </AppText>
      ) : null}
      <AppText selectable variant="bodySmall" tone={isDanger ? 'danger' : 'muted'}>
        {body}
      </AppText>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          variant="secondary"
          size="sm"
          onPress={onAction}
          testID={`${testID}-action`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'flex-start',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
});
