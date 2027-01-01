import * as Haptics from 'expo-haptics';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText, Icon, type IconName } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useShellCopy, type ShellCopy } from '@/i18n/shell-copy';
import { SPACING, useDevFlowTheme, type DevFlowColors } from '@/theme';

export type SyncBannerState = 'online' | 'offline' | 'error';

export interface SyncBannerProps {
  state: SyncBannerState;
  /** Hide banner automatically when `state === 'online'`. Defaults to `false` so design previews/tests can render online explicitly. */
  hideWhenOnline?: boolean;
  /** Override default localized status text. */
  message?: string;
  /** Pending offline mutation count shown in the default offline message. */
  pendingCount?: number;
  /** Formatted timestamp (e.g. `"21:40"`) shown in the default offline message. */
  lastSyncedAt?: string;
  retryLabel?: string;
  onRetry?: () => void;
  /** Tapping the banner body (e.g. offline → `SCR-34`, error → `MOD-44`). */
  onPress?: () => void;
  /** Screen-reader hint for `onPress`. */
  pressHint?: string;
  testID?: string;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

const SYNC_BANNER_META: Record<
  SyncBannerState,
  {
    bgKey: keyof DevFlowColors;
    fgKey: keyof DevFlowColors;
    icon: IconName;
  }
> = {
  online: {
    bgKey: 'successBg',
    fgKey: 'successFg',
    icon: 'CheckCircle',
  },
  offline: {
    bgKey: 'warningBg',
    fgKey: 'warningFg',
    icon: 'WifiOff',
  },
  error: {
    bgKey: 'dangerBg',
    fgKey: 'dangerFg',
    icon: 'AlertCircle',
  },
};

function resolveBannerMessage(
  state: SyncBannerState,
  message: string | undefined,
  pendingCount: number | undefined,
  lastSyncedAt: string | undefined,
  copy: ShellCopy,
): string {
  if (message) {
    return message;
  }

  switch (state) {
    case 'online':
      return copy.sync.synced;
    case 'offline': {
      const hasPending = typeof pendingCount === 'number' && pendingCount > 0;
      if (hasPending && lastSyncedAt) {
        return copy.sync.offlinePendingAt(pendingCount, lastSyncedAt);
      }
      if (hasPending) {
        return copy.sync.offlinePending(pendingCount);
      }
      if (lastSyncedAt) {
        return copy.sync.offlineDataAt(lastSyncedAt);
      }
      return copy.sync.offlineCached;
    }
    case 'error':
      return copy.sync.reconnecting;
  }
}

export function SyncBanner({
  state,
  hideWhenOnline = false,
  message,
  pendingCount,
  lastSyncedAt,
  retryLabel: retryLabelProp,
  onRetry,
  onPress,
  pressHint,
  testID,
  className,
  style,
}: SyncBannerProps) {
  const { colors } = useDevFlowTheme();
  const copy = useShellCopy();
  const retryLabel = retryLabelProp ?? copy.common.retry;

  if (state === 'online' && hideWhenOnline) {
    return null;
  }

  const meta = SYNC_BANNER_META[state];
  const backgroundColor = colors[meta.bgKey];
  const foregroundColor = colors[meta.fgKey];
  const resolvedMessage = resolveBannerMessage(
    state,
    message,
    pendingCount,
    lastSyncedAt,
    copy,
  );
  const showRetryAction = state !== 'online' && Boolean(onRetry);

  const handleRetry = () => {
    if (!onRetry) {
      return;
    }
    if (process.env.EXPO_OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    onRetry();
  };

  return (
    <View
      accessibilityRole={state === 'online' ? 'text' : 'alert'}
      accessibilityLiveRegion={state === 'online' ? 'none' : 'polite'}
      testID={testID}
      className={className}
      style={[
        styles.container,
        { backgroundColor },
        style,
      ]}>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityHint={onPress ? pressHint : undefined}
        disabled={!onPress}
        onPress={onPress}
        testID={testID ? `${testID}-body` : undefined}
        style={styles.leftRow}>
        <Icon
          name={meta.icon}
          size={14}
          color={foregroundColor}
          testID={testID ? `${testID}-icon` : undefined}
        />
        <AppText
          variant="microCaption"
          color={foregroundColor}
          numberOfLines={1}
          ellipsizeMode="tail"
          style={styles.message}>
          {resolvedMessage}
        </AppText>
        {onPress ? <Icon name="ChevronRight" size={14} color={foregroundColor} /> : null}
      </Pressable>

      {showRetryAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={retryLabel}
          hitSlop={{ top: 10, bottom: 10, left: 12, right: 12 }}
          onPress={handleRetry}
          testID={testID ? `${testID}-retry` : undefined}
          style={({ pressed }) => [
            styles.retryButton,
            { opacity: pressed ? 0.72 : 1 },
          ]}>
          <AppText
            variant="labelSmall"
            color={foregroundColor}
            numberOfLines={1}>
            {retryLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    minHeight: 34,
    paddingHorizontal: SPACING.lg,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  message: {
    flex: 1,
  },
  retryButton: {
    flexShrink: 0,
    justifyContent: 'center',
  },
});
