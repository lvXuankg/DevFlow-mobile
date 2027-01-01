import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { AppText, Button, Icon, type IconName } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useOfflineCopy, type ProblemCardKind } from '@/i18n/offline-copy';
import { ApiError } from '@/lib/problem-detail';
import { RADIUS, SPACING, useDevFlowTheme, type DevFlowColors } from '@/theme';

export type { ProblemCardKind } from '@/i18n/offline-copy';

const KIND_META: Record<
  ProblemCardKind,
  { icon: IconName; fg: keyof DevFlowColors; bg: keyof DevFlowColors; primaryCta: boolean }
> = {
  unauthorized: { icon: 'Lock', fg: 'warningFg', bg: 'warningBg', primaryCta: false },
  rateLimited: { icon: 'Clock', fg: 'warningFg', bg: 'warningBg', primaryCta: false },
  serviceUnavailable: { icon: 'Refresh', fg: 'infoFg', bg: 'infoBg', primaryCta: false },
  payloadTooLarge: { icon: 'Paperclip', fg: 'dangerFg', bg: 'dangerBg', primaryCta: false },
  uncertainMutation: { icon: 'WifiOff', fg: 'warningFg', bg: 'warningBg', primaryCta: false },
  notFoundSafe: { icon: 'Inbox', fg: 'textSecondary', bg: 'bgSurfaceInteractive', primaryCta: true },
};

/**
 * Maps an `ApiError` (RFC 7807) to one of the 6 standard SCR-35 states.
 * 403 and 404 intentionally collapse into the same IDOR-safe empty state.
 */
export function resolveProblemCardKind(error: unknown): ProblemCardKind | null {
  if (!(error instanceof ApiError)) {
    return null;
  }
  if (error.status === 401) return 'unauthorized';
  if (error.status === 429) return 'rateLimited';
  if (error.status === 413 || error.code === 'PAYLOAD_TOO_LARGE' || error.code === 'FILE_TOO_LARGE') {
    return 'payloadTooLarge';
  }
  if (error.status === 403 || error.status === 404) return 'notFoundSafe';
  if (error.status === 0 || error.status === 408 || error.code === 'NETWORK_ERROR') {
    return 'uncertainMutation';
  }
  if (error.status === 503 || error.status === 502 || error.status === 504 || error.status >= 500) {
    return 'serviceUnavailable';
  }
  return null;
}

/** Live 1s countdown used by the 429 card (`Retry-After`). */
export function useRetryCountdown(initialSeconds: number | undefined | null): number {
  const normalized = Math.max(0, Math.ceil(initialSeconds ?? 0));
  const [source, setSource] = useState(normalized);
  const [remaining, setRemaining] = useState(normalized);

  // Restart the countdown when a fresh `Retry-After` arrives (render-phase reset, no effect cascade).
  if (source !== normalized) {
    setSource(normalized);
    setRemaining(normalized);
  }

  useEffect(() => {
    if (remaining <= 0) {
      return;
    }
    const timer = setTimeout(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  return remaining;
}

/** Whole seconds left until `deadlineMs` (epoch ms), re-evaluated on a light interval. */
export function useSecondsUntil(deadlineMs: number | null): number {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (deadlineMs === null) {
        return () => {};
      }
      const timer = setInterval(() => {
        onChange();
        if (Date.now() >= deadlineMs) {
          clearInterval(timer);
        }
      }, 500);
      return () => clearInterval(timer);
    },
    [deadlineMs],
  );
  const getSnapshot = () =>
    deadlineMs === null ? 0 : Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export interface ProblemDetailCardProps {
  kind: ProblemCardKind;
  /** Overrides localized title/body (e.g. a mapped backend `detail`). */
  title?: string;
  body?: string;
  ctaLabel?: string;
  onPressCta?: () => void;
  ctaTestID?: string;
  /** Seconds from `ApiError.retryAfterSeconds`; drives the live 429 countdown. */
  retryAfterSeconds?: number | null;
  /** Shortened and copyable for support (503 / 412); never a stack trace. */
  correlationId?: string | null;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

function shortenCorrelationId(value: string): string {
  return value.length > 12 ? `${value.slice(0, 8)}…${value.slice(-4)}` : value;
}

export function ProblemDetailCard({
  kind,
  title,
  body,
  ctaLabel,
  onPressCta,
  ctaTestID,
  retryAfterSeconds,
  correlationId,
  testID,
  style,
}: ProblemDetailCardProps) {
  const { colors } = useDevFlowTheme();
  const copy = useOfflineCopy();
  const meta = KIND_META[kind];
  const content = copy.problems[kind];
  const remaining = useRetryCountdown(kind === 'rateLimited' ? (retryAfterSeconds ?? 0) : 0);
  const [copied, setCopied] = useState(false);

  const isCountingDown = kind === 'rateLimited' && remaining > 0;
  const resolvedCta = isCountingDown ? copy.problems.retryIn(remaining) : (ctaLabel ?? content.cta);
  // The "create" look only fits the default copy; an overridden CTA is a plain action such as retry.
  const isCreateCta = meta.primaryCta && ctaLabel === undefined;
  const baseId = testID ?? `problem-card-${kind}`;

  const handleCopy = async () => {
    if (!correlationId) {
      return;
    }
    try {
      await Clipboard.setStringAsync(correlationId);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <View
      accessibilityRole="alert"
      testID={baseId}
      style={[
        styles.card,
        { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
        style,
      ]}>
      <View style={styles.headerRow}>
        <View style={[styles.iconWrap, { backgroundColor: colors[meta.bg] }]}>
          <Icon name={meta.icon} size={18} color={colors[meta.fg]} />
        </View>
        <View style={styles.textCol}>
          <AppText variant="cardTitle" tone="primary">
            {title ?? content.title}
          </AppText>
          <AppText variant="bodySmall" tone="secondary">
            {body ?? content.body}
          </AppText>
        </View>
      </View>

      {correlationId ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.problems.copyCorrelation}
          onPress={() => {
            void handleCopy();
          }}
          testID={`${baseId}-correlation`}
          style={[styles.correlation, { backgroundColor: colors.bgSurfaceInteractive }]}>
          <Icon name="Copy" size={12} color={colors.textMuted} />
          <AppText variant="monoCode" tone="muted" numberOfLines={1}>
            {copied
              ? copy.problems.correlationCopied
              : `${copy.sheet.correlation}: ${shortenCorrelationId(correlationId)}`}
          </AppText>
        </Pressable>
      ) : null}

      {onPressCta || isCountingDown ? (
        <Button
          label={resolvedCta}
          variant={isCreateCta ? 'primary' : 'secondary'}
          size="sm"
          leftIcon={isCreateCta ? 'Plus' : undefined}
          disabled={isCountingDown}
          onPress={onPressCta}
          fullWidth
          testID={ctaTestID ?? `${baseId}-cta`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    gap: SPACING.md,
    alignItems: 'flex-start',
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  correlation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
  },
});
