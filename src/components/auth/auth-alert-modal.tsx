import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ModalDialogShell } from '@/components/molecules/modal-dialog-shell';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { AppText } from '@/components/ui/text';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';

export interface AuthAlertModalProps {
  visible: boolean;
  mode: 'rate_limit' | 'github_link_required';
  retryAfterSeconds?: number;
  onRetry?: () => void;
  onPrimaryAction?: () => void;
  onClose: () => void;
}

const DEFAULT_RETRY_SECONDS = 30;

function normalizeRetrySeconds(value: number | undefined): number {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.ceil(value);
  }
  return DEFAULT_RETRY_SECONDS;
}

function RateLimitModalBody({
  retryAfterSeconds,
  onRetry,
  onClose,
}: {
  retryAfterSeconds?: number;
  onRetry?: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useDevFlowTheme();
  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    normalizeRetrySeconds(retryAfterSeconds),
  );

  useEffect(() => {
    const intervalId = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(intervalId);
          return 0;
        }
        return prev - 1;
      });
    }, 1_000);

    return () => {
      clearInterval(intervalId);
    };
  }, []);

  const retryLabel =
    remainingSeconds > 0
      ? t('auth.rateLimitModal.retryCountdown', { seconds: remainingSeconds })
      : t('auth.rateLimitModal.retryNow');

  return (
    <View style={styles.content}>
      <View
        style={[
          styles.iconBox,
          { backgroundColor: colors.brandPrimarySubtle },
        ]}>
        <Icon name="Clock" size={26} color={colors.brandPrimary} />
      </View>

      <View style={styles.textBlock}>
        <AppText
          variant="displayMedium"
          tone="primary"
          align="center"
          style={styles.title}>
          {t('auth.rateLimitModal.title')}
        </AppText>
        <AppText
          variant="bodyMedium"
          tone="secondary"
          align="center"
          style={styles.body}>
          {t('auth.rateLimitModal.body')}
        </AppText>
      </View>

      <View style={styles.actionsRow}>
        <Button
          variant="secondary"
          size="lg"
          label={t('auth.rateLimitModal.close')}
          onPress={onClose}
          testID="auth-alert-modal-close"
          style={styles.actionButton}
        />
        <Button
          variant="primary"
          size="lg"
          label={retryLabel}
          disabled={remainingSeconds > 0}
          onPress={() => {
            if (remainingSeconds <= 0) {
              onRetry?.();
            }
          }}
          testID="auth-alert-modal-retry"
          style={styles.actionButton}
        />
      </View>
    </View>
  );
}

export function AuthAlertModal({
  visible,
  mode,
  retryAfterSeconds,
  onRetry,
  onPrimaryAction,
  onClose,
}: AuthAlertModalProps) {
  const { t } = useTranslation();
  const { colors } = useDevFlowTheme();

  const isRateLimit = mode === 'rate_limit';

  return (
    <ModalDialogShell
      visible={visible}
      onCancel={onClose}
      title=""
      icon={null}
      hideCancel
      testID={isRateLimit ? 'auth-alert-modal-rate-limit' : 'auth-alert-modal-github-link'}
      style={[
        styles.card,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
      ]}>
      {isRateLimit ? (
        visible ? (
          <RateLimitModalBody
            key={`rate-limit-${retryAfterSeconds ?? 'default'}`}
            retryAfterSeconds={retryAfterSeconds}
            onRetry={onRetry}
            onClose={onClose}
          />
        ) : null
      ) : (
        <View style={styles.content}>
          <View style={[styles.iconBox, { backgroundColor: colors.warningBg }]}>
            <Icon name="GitHub" size={26} color={colors.warningFg} />
          </View>

          <View style={styles.textBlock}>
            <AppText
              variant="displayMedium"
              tone="primary"
              align="center"
              style={styles.title}>
              {t('auth.rateLimitModal.linkRequiredTitle')}
            </AppText>
            <AppText
              variant="bodyMedium"
              tone="secondary"
              align="center"
              style={styles.body}>
              {t('auth.rateLimitModal.linkRequiredBody')}
            </AppText>
          </View>

          <View style={styles.actionsRow}>
            <Button
              variant="secondary"
              size="lg"
              label={t('auth.rateLimitModal.close')}
              onPress={onClose}
              testID="auth-alert-modal-close"
              style={styles.actionButton}
            />
            <Button
              variant="primary"
              size="lg"
              label={t('auth.rateLimitModal.linkRequiredAction')}
              onPress={onPrimaryAction}
              testID="auth-alert-modal-primary"
              style={styles.actionButton}
            />
          </View>
        </View>
      )}
    </ModalDialogShell>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.xl,
    paddingHorizontal: 22,
    paddingVertical: SPACING['2xl'],
    gap: 0,
  },
  content: {
    alignItems: 'center',
    gap: SPACING.lg,
    marginTop: -SPACING.sm,
  },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textBlock: {
    width: '100%',
    gap: SPACING.sm,
  },
  title: {
    fontSize: 21,
    lineHeight: 29,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
  },
  actionsRow: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  // Sized by its label, so the countdown is never cut; long labels drop to their own row.
  actionButton: {
    flexGrow: 1,
    flexBasis: 'auto',
    minHeight: 48,
    borderRadius: RADIUS.lg,
  },
});
