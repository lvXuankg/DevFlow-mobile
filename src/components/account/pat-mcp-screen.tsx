import { useQuery } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalDialogShell, TopAppBar } from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { formatShortDate } from '@/i18n/formatters';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import {
  accountApi,
  accountQueryKeys,
  buildMcpJsonConfig,
  getMcpSseUrl,
} from '@/lib/account-api';
import { getErrorMessage } from '@/lib/error-messages';
import { queryClient } from '@/lib/query-client';
import { useLocaleStore } from '@/stores/locale-store';
import { RADIUS, SPACING, TYPOGRAPHY, useDevFlowTheme } from '@/theme';
import type { PersonalAccessTokenSummary } from '@/types/account';

import { PatRevealModal } from './pat-reveal-modal';

export function PatMcpScreen() {
  const { colors, shadows } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const copy = useWorkspaceAccountCopy();
  const locale = useLocaleStore((state) => state.locale);

  const [createVisible, setCreateVisible] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<PersonalAccessTokenSummary | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [copiedMcp, setCopiedMcp] = useState<'sse' | 'json' | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const tokensQuery = useQuery({
    queryKey: accountQueryKeys.tokens,
    queryFn: ({ signal }) => accountApi.listPersonalAccessTokens(signal),
    retry: false,
  });

  const tokens = tokensQuery.data ?? [];
  const sseEndpoint = getMcpSseUrl();
  const sampleMcpJson = buildMcpJsonConfig('dfp_YOUR_TOKEN_HERE');

  const handleCopy = async (kind: 'sse' | 'json', value: string) => {
    await Clipboard.setStringAsync(value);
    setCopiedMcp(kind);
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) {
      return;
    }
    setRevoking(true);
    setFeedback(null);
    try {
      await accountApi.revokePersonalAccessToken(revokeTarget.id);
      setRevokeTarget(null);
      setFeedback({ tone: 'success', text: copy.pat.revokedToast });
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.tokens });
    } catch (error) {
      setRevokeTarget(null);
      setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? copy.common.retry });
    } finally {
      setRevoking(false);
    }
  };

  const pullRefresh = usePullRefresh(tokensQuery.isRefetching, () => {
    void tokensQuery.refetch();
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.pat.title}
        onBack={() => router.back()}
        testID="pat-mcp-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        <Button
          label={`+ ${copy.pat.createCta}`}
          variant="primary"
          size="md"
          fullWidth
          leftIcon="Key"
          onPress={() => setCreateVisible(true)}
          testID="pat-create-button"
        />

        <View
          style={[
            styles.callout,
            { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
          ]}>
          <Icon name="AlertTriangle" size={18} color={colors.warningFg} />
          <View style={styles.flexOne}>
            <AppText variant="labelSmall" color={colors.warningFg}>
              {copy.pat.oneTimeCalloutTitle}
            </AppText>
            <AppText variant="bodySmall" color={colors.warningFg}>
              {copy.pat.oneTimeCalloutBody}
            </AppText>
          </View>
        </View>

        {feedback ? (
          <View
            style={[
              styles.callout,
              {
                backgroundColor:
                  feedback.tone === 'success' ? colors.successBg : colors.dangerBg,
                borderColor:
                  feedback.tone === 'success' ? colors.successFg : colors.dangerFg,
              },
            ]}>
            <AppText
              variant="bodySmall"
              color={feedback.tone === 'success' ? colors.successFg : colors.dangerFg}>
              {feedback.text}
            </AppText>
          </View>
        ) : null}

        <View
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          {tokensQuery.isPending ? (
            <View style={styles.centerPad}>
              <ActivityIndicator color={colors.brandPrimary} />
            </View>
          ) : tokensQuery.isError ? (
            <AppText selectable variant="bodySmall" tone="danger">
              {getErrorMessage(tokensQuery.error)}
            </AppText>
          ) : tokens.length === 0 ? (
            <View style={styles.emptyBlock}>
              <Icon name="Key" size={26} color={colors.textMuted} />
              <AppText variant="cardTitle" tone="primary">
                {copy.pat.emptyTitle}
              </AppText>
              <AppText variant="bodySmall" tone="muted" style={styles.centerText}>
                {copy.pat.emptyBody}
              </AppText>
            </View>
          ) : (
            tokens.map((token, index) => (
              <View
                key={token.id}
                testID={`pat-row-${token.id}`}
                style={[
                  styles.tokenRow,
                  index < tokens.length - 1
                    ? { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }
                    : null,
                ]}>
                <View style={styles.flexOne}>
                  <View style={styles.rowInline}>
                    <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                      {token.name}
                    </AppText>
                    {token.expired ? (
                      <Badge label={copy.pat.expiredBadge} tone="danger" size="sm" />
                    ) : null}
                  </View>
                  <Text style={[TYPOGRAPHY.monoCode, { color: colors.brandPrimary }]}>
                    {token.tokenPrefix}••••
                  </Text>
                  <AppText variant="microCaption" tone="muted">
                    {token.lastUsedAt
                      ? copy.pat.lastUsed(formatShortDate(token.lastUsedAt, locale, { includeYear: true }))
                      : copy.pat.neverUsed}{' '}
                    ·{' '}
                    {token.expiresAt
                      ? copy.pat.expiresAt(formatShortDate(token.expiresAt, locale, { includeYear: true }))
                      : copy.pat.neverExpires}
                  </AppText>
                </View>
                <Button
                  label={copy.common.revoke}
                  variant="danger"
                  size="sm"
                  onPress={() => setRevokeTarget(token)}
                  testID={`pat-revoke-${token.id}`}
                />
              </View>
            ))
          )}
        </View>

        <View
          testID="pat-mcp-integration-card"
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <View style={styles.rowInline}>
            <Icon name="Sparkles" size={18} color={colors.brandPrimary} />
            <AppText variant="headingSmall" tone="primary">
              {copy.pat.mcpTitle}
            </AppText>
          </View>
          <AppText variant="bodySmall" tone="secondary">
            {copy.pat.mcpSubtitle}
          </AppText>

          <View
            style={[
              styles.codeBox,
              {
                backgroundColor: colors.bgSurfaceElevated,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={styles.rowBetween}>
              <AppText variant="eyebrow" tone="muted">
                {copy.pat.sseEndpointLabel}
              </AppText>
              <Button
                label={copiedMcp === 'sse' ? copy.common.copied : copy.common.copy}
                variant="ghost"
                size="sm"
                leftIcon={copiedMcp === 'sse' ? 'Check' : 'Copy'}
                onPress={() => {
                  void handleCopy('sse', sseEndpoint);
                }}
                testID="pat-copy-sse"
              />
            </View>
            <Text selectable style={[TYPOGRAPHY.monoCode, { color: colors.textPrimary }]}>
              {sseEndpoint}
            </Text>
          </View>

          <Button
            label={copiedMcp === 'json' ? copy.common.copied : copy.pat.copyMcpJsonCta}
            variant="secondary"
            size="md"
            fullWidth
            leftIcon={copiedMcp === 'json' ? 'Check' : 'Copy'}
            onPress={() => {
              void handleCopy('json', sampleMcpJson);
            }}
            testID="pat-copy-mcp-json"
          />
        </View>
      </ScrollView>

      <PatRevealModal
        visible={createVisible}
        onClose={() => setCreateVisible(false)}
        onCreated={() => {
          void queryClient.invalidateQueries({ queryKey: accountQueryKeys.tokens });
        }}
      />

      <ModalDialogShell
        visible={revokeTarget !== null}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => {
          void handleConfirmRevoke();
        }}
        title={copy.pat.revokeTitle}
        body={revokeTarget ? copy.pat.revokeBody(revokeTarget.name) : ''}
        tone="danger"
        cancelLabel={copy.common.cancel}
        confirmLabel={copy.common.revoke}
        confirmLoading={revoking}
        testID="pat-revoke-confirm-dialog"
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
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  callout: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  emptyBlock: {
    alignItems: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.md,
  },
  centerText: {
    textAlign: 'center',
  },
  centerPad: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  tokenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingBottom: SPACING.md,
  },
  rowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  codeBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 4,
  },
});
