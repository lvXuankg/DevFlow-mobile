import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { DawnFirstBoard, DawnOffline } from '@/components/illustrations';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { getIntlLocale, type AppLocale } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

export type BoardEmptyStateVariant = 'no-boards' | 'no-columns' | 'archived' | 'offline';

export interface BoardEmptyStatesProps {
  variant: BoardEmptyStateVariant;
  boardName?: string;
  lastSyncedAt?: string | null;
  canRestore?: boolean;
  canCreateColumns?: boolean;
  seeding?: boolean;
  restoring?: boolean;
  reconnecting?: boolean;
  onCreateBoard?: () => void;
  onSeedDefaultColumns?: () => void;
  onAddFirstColumn?: () => void;
  onRestoreBoard?: () => void;
  onRetry?: () => void;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

export function formatBoardTimestamp(
  isoTimestamp: string | null | undefined,
  locale: AppLocale,
): string | null {
  if (!isoTimestamp) {
    return null;
  }
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  try {
    return new Intl.DateTimeFormat(getIntlLocale(locale), {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(parsed);
  } catch {
    const hours = String(parsed.getHours()).padStart(2, '0');
    const minutes = String(parsed.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  }
}

export function BoardEmptyStates({
  variant,
  boardName,
  lastSyncedAt,
  canRestore = false,
  canCreateColumns = true,
  seeding = false,
  restoring = false,
  reconnecting = false,
  onCreateBoard,
  onSeedDefaultColumns,
  onAddFirstColumn,
  onRestoreBoard,
  onRetry,
  testID,
  style,
}: BoardEmptyStatesProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);

  if (variant === 'archived') {
    return (
      <View
        accessibilityRole="alert"
        testID={testID ?? 'board-state-archived'}
        style={[
          styles.archivedBanner,
          {
            backgroundColor: colors.warningBg,
            borderColor: colors.borderStrong,
          },
          style,
        ]}>
        <View style={styles.archivedCopyRow}>
          <View
            style={[
              styles.archivedIconBox,
              { backgroundColor: colors.bgSurface },
            ]}>
            <Icon name="Archive" size={18} color={colors.warningFg} />
          </View>
          <View style={styles.archivedText}>
            <View style={styles.archivedTitleRow}>
              <Badge label={t('board.states.archivedBadge')} tone="warning" size="sm" dot />
              {boardName ? (
                <AppText
                  variant="labelSmall"
                  tone="primary"
                  numberOfLines={1}
                  style={styles.flexShrink}>
                  {boardName}
                </AppText>
              ) : null}
            </View>
            <AppText variant="bodySmall" tone="secondary">
              {t('board.states.archivedSubtitle')}
            </AppText>
          </View>
        </View>

        {canRestore && onRestoreBoard ? (
          <Button
            label={t('board.states.archivedRestoreCta')}
            variant="secondary"
            size="sm"
            leftIcon="RotateCcw"
            loading={restoring}
            onPress={onRestoreBoard}
            testID={testID ? `${testID}-restore` : 'board-state-archived-restore'}
          />
        ) : null}
      </View>
    );
  }

  if (variant === 'no-boards') {
    return (
      <View
        testID={testID ?? 'board-state-no-boards'}
        style={[
          styles.card,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
          style,
        ]}>
        <DawnFirstBoard
          height={164}
          borderRadius={18}
          testID="board-state-no-boards-artwork"
        />
        <View style={styles.copyCenter}>
          <Badge label={t('board.states.noBoardsBadge')} tone="brand" size="sm" dot />
          <AppText variant="displayMedium" tone="primary" align="center">
            {t('board.states.noBoardsTitle')}
          </AppText>
          <AppText variant="bodySmall" tone="muted" align="center">
            {t('board.states.noBoardsSubtitle')}
          </AppText>
        </View>
        {onCreateBoard ? (
          <Button
            label={t('board.states.noBoardsCta')}
            variant="primary"
            size="lg"
            leftIcon="Plus"
            fullWidth
            onPress={onCreateBoard}
            testID={testID ? `${testID}-cta` : 'board-state-no-boards-cta'}
          />
        ) : null}
      </View>
    );
  }

  if (variant === 'no-columns') {
    return (
      <View
        testID={testID ?? 'board-state-no-columns'}
        style={[
          styles.card,
          shadows.card,
          {
            backgroundColor: colors.bgSurface,
            borderColor: colors.borderSubtle,
          },
          style,
        ]}>
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: colors.brandPrimarySubtle },
          ]}>
          <Icon name="Kanban" size={30} color={colors.brandPrimary} />
        </View>
        <View style={styles.copyCenter}>
          <Badge label={t('board.states.noColumnsBadge')} tone="info" size="sm" dot />
          {boardName ? (
            <AppText variant="headingSmall" tone="primary" align="center">
              {boardName}
            </AppText>
          ) : null}
          <AppText variant="bodySmall" tone="muted" align="center">
            {t('board.states.noColumnsSubtitle')}
          </AppText>
        </View>
        {canCreateColumns ? (
          <View style={styles.actionsColumn}>
            {onSeedDefaultColumns ? (
              <Button
                label={t('board.states.noColumnsSeedCta')}
                variant="primary"
                size="lg"
                leftIcon="LayoutGrid"
                fullWidth
                loading={seeding}
                disabled={seeding}
                onPress={onSeedDefaultColumns}
                testID={testID ? `${testID}-seed` : 'board-state-no-columns-seed'}
              />
            ) : null}
            {onAddFirstColumn ? (
              <Button
                label={t('board.states.noColumnsFirstCta')}
                variant="secondary"
                size="md"
                leftIcon="Plus"
                fullWidth
                disabled={seeding}
                onPress={onAddFirstColumn}
                testID={testID ? `${testID}-add` : 'board-state-no-columns-add'}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }

  const formattedTime = formatBoardTimestamp(lastSyncedAt, locale);
  const offlineMessage = formattedTime
    ? t('board.states.offlineSubtitle', { time: formattedTime })
    : t('board.states.offlineSubtitleNoTime');

  return (
    <View
      accessibilityRole="alert"
      testID={testID ?? 'board-state-offline'}
      style={[
        styles.card,
        shadows.card,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
        style,
      ]}>
      <DawnOffline
        height={144}
        borderRadius={18}
        testID="board-state-offline-artwork"
      />
      <View
        style={[
          styles.offlineIconTile,
          { backgroundColor: colors.dangerBg },
        ]}>
        <Icon name="WifiOff" size={32} color={colors.dangerFg} />
      </View>
      <View style={styles.copyCenter}>
        <Badge label={t('board.states.offlineBadge')} tone="danger" size="sm" icon="WifiOff" />
        <AppText selectable variant="bodySmall" tone="muted" align="center">
          {offlineMessage}
        </AppText>
      </View>
      {onRetry ? (
        <Button
          label={t('board.states.offlineRetryCta')}
          variant="primary"
          size="lg"
          leftIcon="Refresh"
          fullWidth
          loading={reconnecting}
          onPress={onRetry}
          testID={testID ? `${testID}-retry` : 'board-state-offline-retry'}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.xl,
    gap: SPACING.lg,
    alignItems: 'center',
    borderCurve: 'continuous',
  },
  copyCenter: {
    alignItems: 'center',
    gap: SPACING.sm,
    width: '100%',
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  offlineIconTile: {
    width: 72,
    height: 72,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  actionsColumn: {
    width: '100%',
    gap: SPACING.sm,
  },
  archivedBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    borderCurve: 'continuous',
  },
  archivedCopyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  archivedIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderCurve: 'continuous',
  },
  archivedText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  archivedTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexShrink: {
    flexShrink: 1,
  },
});
