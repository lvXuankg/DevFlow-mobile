import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';

import { useSecondsUntil } from '@/components/error/problem-detail-card';
import { BottomSheetShell, ModalDialogShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, type BadgeTone } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useOfflineCopy, type OfflineCopy } from '@/i18n/offline-copy';
import {
  clearOutboxQueue,
  discardOutboxItem,
  resolveConflictAcceptServer,
  resolveConflictKeepLocal,
  retryAllOutboxItems,
  verifyUncertainItem,
} from '@/lib/offline-sync-engine';
import { useLocaleStore } from '@/stores/locale-store';
import {
  useOfflineOutboxStore,
  type OutboxItem,
  type OutboxStatus,
} from '@/stores/offline-outbox-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';

import { formatClockTime } from './format-time';
import { useOfflineUiStore } from './offline-ui-store';

export const OUTBOX_STATUS_TONE: Record<OutboxStatus, BadgeTone> = {
  PENDING: 'warning',
  SYNCING: 'info',
  CONFLICT_412: 'danger',
  UNCERTAIN: 'warning',
  FAILED: 'danger',
};

/** Human-readable label for an outbox entry (kind + target key). */
export function describeOutboxItem(item: OutboxItem, copy: OfflineCopy): string {
  return copy.kinds[item.kind](item.entityLabel);
}

/** Best-effort text of the local change (used for compare + "Copy draft"). */
export function describeLocalChange(item: OutboxItem): string | null {
  if (item.preview) {
    return item.preview;
  }
  if (item.body && typeof item.body === 'object' && !Array.isArray(item.body)) {
    const body = item.body as Record<string, unknown>;
    for (const key of ['content', 'title', 'description']) {
      const value = body[key];
      if (typeof value === 'string' && value.trim().length > 0) {
        return value;
      }
    }
  }
  return null;
}

function ConflictCard({ item }: { item: OutboxItem }) {
  const { colors } = useDevFlowTheme();
  const copy = useOfflineCopy();
  const locale = useLocaleStore((state) => state.locale);
  const [busy, setBusy] = useState<'keep' | 'accept' | null>(null);
  const [copied, setCopied] = useState(false);
  const localText = describeLocalChange(item);
  const serverText = item.serverSnapshot?.content ?? item.serverSnapshot?.title ?? null;
  const serverTime = formatClockTime(item.serverSnapshot?.updatedAt ?? null, locale) ?? null;

  return (
    <View
      testID={`outbox-conflict-${item.id}`}
      style={[
        styles.conflictCard,
        { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
      ]}>
      <View style={styles.rowBetween}>
        <Badge label={copy.sheet.conflictBadge} tone="danger" icon="AlertTriangle" />
        {item.entityLabel ? (
          <AppText variant="monoKey" tone="secondary">
            {item.entityLabel}
          </AppText>
        ) : null}
      </View>

      {item.baseEtag && item.serverEtag ? (
        <AppText variant="monoCode" tone="muted" numberOfLines={1}>
          {copy.sheet.etagPair(item.baseEtag, item.serverEtag)}
        </AppText>
      ) : null}

      <View style={[styles.compareBlock, { backgroundColor: colors.bgSurface }]}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.sheet.conflictLocal}
        </AppText>
        <AppText variant="bodySmall" tone="primary" numberOfLines={4}>
          {localText ?? describeOutboxItem(item, copy)}
        </AppText>
      </View>
      <View style={[styles.compareBlock, { backgroundColor: colors.bgSurface }]}>
        <AppText variant="labelSmall" tone="secondary">
          {copy.sheet.conflictServer(serverTime)}
        </AppText>
        {serverText ? (
          <AppText variant="bodySmall" tone="primary" numberOfLines={4}>
            {serverText}
          </AppText>
        ) : null}
      </View>

      {localText ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void Clipboard.setStringAsync(localText)
              .then(() => setCopied(true))
              .catch(() => setCopied(false));
          }}
          testID={`outbox-conflict-copy-${item.id}`}
          style={styles.copyRow}>
          <Icon name="Copy" size={14} color={colors.textSecondary} />
          <AppText variant="labelSmall" tone="secondary">
            {copied ? copy.sheet.copied : copy.sheet.copyDraft}
          </AppText>
        </Pressable>
      ) : null}

      <View style={styles.actionRow}>
        <Button
          label={copy.sheet.acceptServer}
          variant="secondary"
          size="sm"
          style={styles.flex}
          loading={busy === 'accept'}
          disabled={busy !== null}
          onPress={() => {
            setBusy('accept');
            resolveConflictAcceptServer(item.id);
          }}
          testID={`outbox-accept-server-${item.id}`}
        />
        <Button
          label={copy.sheet.keepLocal}
          variant="primary"
          size="sm"
          style={styles.flex}
          loading={busy === 'keep'}
          disabled={busy !== null}
          onPress={() => {
            setBusy('keep');
            void resolveConflictKeepLocal(item.id).finally(() => setBusy(null));
          }}
          testID={`outbox-keep-local-${item.id}`}
        />
      </View>
    </View>
  );
}

function QueueRow({ item, onVerified }: { item: OutboxItem; onVerified: (message: string) => void }) {
  const { colors } = useDevFlowTheme();
  const copy = useOfflineCopy();
  const [verifying, setVerifying] = useState(false);
  const preview = item.preview;

  return (
    <View
      testID={`outbox-row-${item.id}`}
      style={[styles.queueRow, { borderColor: colors.borderSubtle, backgroundColor: colors.bgSurface }]}>
      <View style={styles.queueText}>
        <AppText variant="bodyMedium" tone="primary" numberOfLines={1}>
          {describeOutboxItem(item, copy)}
        </AppText>
        {preview ? (
          <AppText variant="bodySmall" tone="muted" numberOfLines={1}>
            {preview}
          </AppText>
        ) : null}
        {item.status === 'UNCERTAIN' ? (
          <AppText variant="microCaption" tone="warning">
            {copy.sheet.uncertainHint}
          </AppText>
        ) : null}
        {item.status === 'FAILED' && item.errorCode ? (
          <AppText variant="monoCode" tone="danger" numberOfLines={1}>
            {item.errorCode}
          </AppText>
        ) : null}
        <View style={styles.badgeRow}>
          <Badge
            label={copy.status[item.status]}
            tone={OUTBOX_STATUS_TONE[item.status]}
            size="sm"
            testID={`outbox-row-status-${item.id}`}
          />
          {item.status === 'UNCERTAIN' ? (
            <Button
              label={copy.sheet.verify}
              variant="ghost"
              size="sm"
              loading={verifying}
              onPress={() => {
                setVerifying(true);
                void verifyUncertainItem(item.id)
                  .then((result) => {
                    onVerified(
                      result === 'applied'
                        ? copy.sheet.verifyApplied
                        : result === 'not_applied'
                          ? copy.sheet.verifyNotApplied
                          : copy.sheet.verifyUnknown,
                    );
                  })
                  .finally(() => setVerifying(false));
              }}
              testID={`outbox-verify-${item.id}`}
            />
          ) : null}
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.sheet.remove}
        hitSlop={10}
        disabled={item.status === 'SYNCING'}
        onPress={() => discardOutboxItem(item.id)}
        testID={`outbox-remove-${item.id}`}
        style={({ pressed }) => [styles.trash, { opacity: pressed || item.status === 'SYNCING' ? 0.5 : 1 }]}>
        <Icon name="Trash" size={18} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

export interface OutboxQueueSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** `MOD-44` — Offline queue & HTTP 412 ETag conflict resolution. */
export function OutboxQueueSheet({ visible, onClose }: OutboxQueueSheetProps) {
  const { colors } = useDevFlowTheme();
  const copy = useOfflineCopy();
  const items = useOfflineOutboxStore(useShallow((state) => state.items));
  const pausedUntil = useOfflineOutboxStore((state) => state.pausedUntil);
  const pauseReason = useOfflineOutboxStore((state) => state.pauseReason);
  const [confirmClear, setConfirmClear] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const conflicts = items.filter((item) => item.status === 'CONFLICT_412');
  const others = items.filter((item) => item.status !== 'CONFLICT_412');
  const pausedSeconds = useSecondsUntil(pauseReason === 'RATE_LIMITED' ? pausedUntil : null);

  return (
    <>
      <BottomSheetShell
        visible={visible}
        onClose={onClose}
        title={copy.sheet.title}
        testID="outbox-queue-sheet"
        footer={
          items.length > 0 ? (
            <View style={styles.actionRow}>
              <Button
                label={copy.sheet.clearQueue}
                variant="danger"
                style={styles.flex}
                onPress={() => setConfirmClear(true)}
                testID="outbox-clear-queue"
              />
              <Button
                label={copy.sheet.retryAll}
                variant="primary"
                leftIcon="Refresh"
                style={styles.flex}
                loading={retrying}
                onPress={() => {
                  setRetrying(true);
                  void retryAllOutboxItems().finally(() => setRetrying(false));
                }}
                testID="outbox-retry-all"
              />
            </View>
          ) : undefined
        }>
        <View style={styles.body}>
          {pauseReason === 'AUTH_REQUIRED' ? (
            <AppText variant="bodySmall" tone="warning">
              {copy.sheet.pausedAuth}
            </AppText>
          ) : null}
          {pausedSeconds > 0 ? (
            <AppText variant="bodySmall" tone="warning" testID="outbox-paused-rate-limit">
              {copy.sheet.pausedRateLimit(pausedSeconds)}
            </AppText>
          ) : null}
          {notice ? (
            <AppText variant="bodySmall" tone="info" testID="outbox-notice">
              {notice}
            </AppText>
          ) : null}

          {items.length === 0 ? (
            <View style={[styles.empty, { backgroundColor: colors.bgSurface }]}>
              <Icon name="CheckCircle" size={20} color={colors.successFg} />
              <AppText variant="bodySmall" tone="secondary" align="center">
                {copy.sheet.empty}
              </AppText>
            </View>
          ) : null}

          {conflicts.map((item) => (
            <ConflictCard key={item.id} item={item} />
          ))}
          {others.map((item) => (
            <QueueRow key={item.id} item={item} onVerified={setNotice} />
          ))}
        </View>
      </BottomSheetShell>

      <ModalDialogShell
        visible={confirmClear}
        title={copy.sheet.clearQueueConfirmTitle}
        body={copy.sheet.clearQueueConfirmBody}
        cancelLabel={copy.sheet.cancel}
        confirmLabel={copy.sheet.clearQueueConfirm}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          clearOutboxQueue();
          setConfirmClear(false);
        }}
        testID="outbox-clear-confirm"
      />
    </>
  );
}

/** Root host so `SyncBanner` (error state) and SCR-34 can open `MOD-44` from anywhere. */
export function GlobalOutboxSheetHost() {
  const isOpen = useOfflineUiStore((state) => state.isOutboxSheetOpen);
  const close = useOfflineUiStore((state) => state.closeOutboxSheet);
  return <OutboxQueueSheet visible={isOpen} onClose={close} />;
}

const styles = StyleSheet.create({
  body: {
    gap: SPACING.md,
    paddingBottom: SPACING.md,
  },
  flex: {
    flex: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  conflictCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  compareBlock: {
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: 2,
  },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingVertical: 4,
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  queueText: {
    flex: 1,
    gap: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  trash: {
    padding: 4,
  },
  empty: {
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: SPACING.sm,
  },
});
