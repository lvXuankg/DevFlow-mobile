import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatWebhookFormSheet } from './chat-webhook-form-sheet';
import { StateCard } from './state-card';
import { useActiveWorkspace } from './use-active-workspace';
import { ModalDialogShell, TopAppBar } from '@/components/molecules';
import { AppText, Badge, Button, ToggleSwitch } from '@/components/ui';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { useWorkspaceAdminCopy } from '@/i18n/workspace-admin-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { workspaceAdminApi, workspaceAdminKeys } from '@/lib/workspace-admin-api';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import { CHAT_WEBHOOK_LIMITS, type ChatWebhookDestination } from '@/types/workspace-admin';

type FormState = { destination: ChatWebhookDestination | null } | null;

export function ChatWebhooksScreen() {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const adminCopy = useWorkspaceAdminCopy();
  const copy = adminCopy.webhooks;
  const { common } = useWorkspaceAccountCopy();
  const { workspacesQuery, workspaceId, isManager } = useActiveWorkspace();

  const [form, setForm] = useState<FormState>(null);
  const [toDelete, setToDelete] = useState<ChatWebhookDestination | null>(null);
  const [busy, setBusy] = useState<{ id: string; action: 'toggle' | 'test' | 'delete' } | null>(
    null,
  );
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const queryKey = workspaceAdminKeys.chatWebhooks(workspaceId);
  const webhooksQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => workspaceAdminApi.listChatWebhooks(workspaceId, signal),
    enabled: Boolean(workspaceId) && isManager,
    retry: false,
  });
  const destinations = webhooksQuery.data ?? [];
  const isForbidden =
    (workspacesQuery.isSuccess && !isManager) ||
    (webhooksQuery.error instanceof ApiError && webhooksQuery.error.status === 403);
  const isFull = destinations.length >= CHAT_WEBHOOK_LIMITS.MAX_DESTINATIONS;

  const refresh = () => queryClient.invalidateQueries({ queryKey });

  const run = async (
    destination: ChatWebhookDestination,
    action: 'toggle' | 'test' | 'delete',
    task: () => Promise<{ tone: 'success' | 'danger'; text: string } | null>,
  ) => {
    setBusy({ id: destination.id, action });
    setFeedback(null);
    try {
      setFeedback(await task());
    } catch (error) {
      setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? common.retry });
    } finally {
      // Refresh on failure too: the row may be gone or its breaker may have changed.
      await refresh();
      setBusy(null);
    }
  };

  const toggle = (destination: ChatWebhookDestination, enabled: boolean) =>
    run(destination, 'toggle', async () => {
      await workspaceAdminApi.updateChatWebhook(workspaceId, destination.id, {
        label: destination.label,
        platform: destination.platform,
        events: destination.events,
        enabled,
      });
      return null;
    });

  const sendTest = (destination: ChatWebhookDestination) =>
    run(destination, 'test', async () => {
      const result = await workspaceAdminApi.testChatWebhook(workspaceId, destination.id);
      if (result.success) {
        return { tone: 'success', text: copy.testSent(destination.label) };
      }
      if (result.outcome === 'breaker_open') {
        return { tone: 'danger', text: copy.testPaused(destination.label) };
      }
      return {
        tone: 'danger',
        text:
          result.httpStatus > 0
            ? copy.testRejected(destination.label, result.httpStatus)
            : copy.testFailed(destination.label),
      };
    });

  const confirmDelete = async () => {
    if (!toDelete) {
      return;
    }
    await run(toDelete, 'delete', async () => {
      await workspaceAdminApi.deleteChatWebhook(workspaceId, toDelete.id);
      return { tone: 'success', text: copy.deleted };
    });
    setToDelete(null);
  };

  const renderContent = () => {
    if (isForbidden) {
      return (
        <StateCard
          icon="Lock"
          title={adminCopy.forbiddenTitle}
          body={adminCopy.forbiddenBody}
          testID="webhooks-forbidden"
        />
      );
    }
    if (workspacesQuery.isError || webhooksQuery.isError) {
      return (
        <StateCard
          tone="danger"
          body={getErrorMessage(workspacesQuery.error ?? webhooksQuery.error) ?? common.retry}
          actionLabel={common.retry}
          onAction={() => {
            void (workspacesQuery.isError ? workspacesQuery.refetch() : webhooksQuery.refetch());
          }}
          testID="webhooks-error"
        />
      );
    }
    if (webhooksQuery.isPending) {
      return <ActivityIndicator color={colors.brandPrimary} style={styles.loading} />;
    }
    return (
      <>
        <AppText variant="bodySmall" tone="secondary">
          {copy.intro}
        </AppText>
        <Button
          label={copy.addCta}
          variant="primary"
          size="md"
          leftIcon="Plus"
          fullWidth
          disabled={isFull}
          onPress={() => {
            setFeedback(null);
            setForm({ destination: null });
          }}
          testID="webhooks-add"
        />
        {isFull ? (
          <AppText variant="bodySmall" tone="muted" testID="webhooks-full">
            {copy.limitReached(CHAT_WEBHOOK_LIMITS.MAX_DESTINATIONS)}
          </AppText>
        ) : null}
        {destinations.length === 0 ? (
          <StateCard
            icon="MessageSquare"
            title={copy.emptyTitle}
            body={copy.emptyBody}
            testID="webhooks-empty"
          />
        ) : null}
        {destinations.map((destination) => {
          const id = destination.id;
          const breakerOpen = destination.enabled && destination.circuitBreakerState === 'OPEN';
          return (
            <View
              key={id}
              testID={`webhook-${id}`}
              style={[
                styles.card,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}>
              <View style={styles.row}>
                <View style={styles.flexOne}>
                  <AppText variant="cardTitle" tone="primary">
                    {destination.label}
                  </AppText>
                  <AppText variant="bodySmall" tone="muted" numberOfLines={1} ellipsizeMode="middle">
                    {`${copy.platforms[destination.platform] ?? destination.platform} · ${destination.maskedUrl}`}
                  </AppText>
                </View>
                <ToggleSwitch
                  value={destination.enabled}
                  onValueChange={(next) => {
                    void toggle(destination, next);
                  }}
                  disabled={busy !== null}
                  accessibilityLabel={copy.enabledLabel(destination.label)}
                  testID={`webhook-toggle-${id}`}
                />
              </View>
              {breakerOpen ? (
                <Badge label={copy.breakerOpen} tone="warning" size="sm" />
              ) : !destination.enabled ? (
                <Badge label={copy.paused} tone="neutral" size="sm" />
              ) : null}
              <AppText variant="bodySmall" tone="secondary">
                {destination.events.map((event) => copy.events[event] ?? event).join(' · ')}
              </AppText>
              <View style={styles.row}>
                <Button
                  label={copy.testCta}
                  variant="secondary"
                  size="sm"
                  leftIcon="Send"
                  loading={busy?.id === id && busy.action === 'test'}
                  disabled={busy !== null}
                  onPress={() => {
                    void sendTest(destination);
                  }}
                  testID={`webhook-test-${id}`}
                />
                <Button
                  label={copy.editCta}
                  variant="ghost"
                  size="sm"
                  disabled={busy !== null}
                  onPress={() => {
                    setFeedback(null);
                    setForm({ destination });
                  }}
                  testID={`webhook-edit-${id}`}
                />
                <Button
                  label={common.delete}
                  variant="ghost"
                  size="sm"
                  disabled={busy !== null}
                  onPress={() => setToDelete(destination)}
                  testID={`webhook-delete-${id}`}
                />
              </View>
            </View>
          );
        })}
      </>
    );
  };

  const pullRefresh = usePullRefresh(webhooksQuery.isRefetching && busy === null, () => {
    void webhooksQuery.refetch();
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.title}
        onBack={() => router.back()}
        testID="chat-webhooks-top-bar"
      />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        {feedback ? (
          <AppText
            accessibilityLiveRegion="polite"
            variant="bodySmall"
            color={feedback.tone === 'success' ? colors.successFg : colors.dangerFg}
            testID="webhooks-feedback">
            {feedback.text}
          </AppText>
        ) : null}
        {renderContent()}
      </ScrollView>
      {form ? (
        <ChatWebhookFormSheet
          workspaceId={workspaceId}
          destination={form.destination}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            setFeedback({ tone: 'success', text: copy.saved });
            void refresh();
          }}
        />
      ) : null}
      <ModalDialogShell
        visible={toDelete !== null}
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          void confirmDelete();
        }}
        title={copy.deleteTitle}
        body={toDelete ? copy.deleteBody(toDelete.label) : undefined}
        cancelLabel={common.cancel}
        confirmLabel={common.delete}
        confirmLoading={busy?.action === 'delete'}
        testID="webhook-delete-dialog"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    alignItems: 'stretch',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  loading: {
    padding: SPACING.xl,
  },
});
