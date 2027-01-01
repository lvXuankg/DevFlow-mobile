import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { accountApi } from '@/lib/account-api';
import { getErrorMessage } from '@/lib/error-messages';
import { runGitHubAccountFlow } from '@/lib/github-account-flow';
import { ApiError } from '@/lib/problem-detail';
import { wipeAllLocalAccountData } from '@/stores/security-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { BlockingWorkspace } from '@/types/account';

export interface DeleteAccountModalProps {
  visible: boolean;
  hasPassword: boolean;
  blockingWorkspaces: readonly BlockingWorkspace[];
  onClose: () => void;
  onRefreshBlockers?: () => void;
}

export function DeleteAccountModal(props: DeleteAccountModalProps) {
  if (!props.visible) {
    return null;
  }
  return <DeleteAccountModalContent {...props} />;
}

function DeleteAccountModalContent({
  visible,
  hasPassword,
  blockingWorkspaces,
  onClose,
  onRefreshBlockers,
}: DeleteAccountModalProps) {
  const { colors } = useDevFlowTheme();
  const router = useRouter();
  const copy = useWorkspaceAccountCopy();
  const setActiveWorkspace = useWorkspaceStore((state) => state.setActiveWorkspace);

  const [password, setPassword] = useState('');
  const [reauthToken, setReauthToken] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [reauthStarting, setReauthStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [conflictBlocked, setConflictBlocked] = useState(false);
  const [infoText, setInfoText] = useState<string | null>(null);

  const hasBlockers = blockingWorkspaces.length > 0 || conflictBlocked;
  const hasCredential = hasPassword
    ? password.trim().length > 0
    : reauthToken !== null;
  const canDelete = visible && !hasBlockers && confirmed && hasCredential && !submitting;

  const handleTransferLink = (workspaceId: string) => {
    setActiveWorkspace(workspaceId);
    onClose();
    router.push('/(tabs)/workspace/members' as Href);
  };

  const handleGitHubReauth = async () => {
    setReauthStarting(true);
    setErrorText(null);
    setInfoText(null);
    try {
      const result = await runGitHubAccountFlow('REAUTH');
      if (result.status === 'cancelled') {
        setInfoText(copy.profile.githubFlowCancelled);
        return;
      }
      setReauthToken(result.completion.reauthToken);
    } catch (error) {
      setErrorText(getErrorMessage(error));
    } finally {
      setReauthStarting(false);
    }
  };

  const handleDeleteForever = async () => {
    if (!canDelete) {
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      await accountApi.deleteAccount(
        hasPassword ? { password } : { reauthToken: reauthToken ?? undefined },
      );
      setPassword('');
      setReauthToken(null);
      await wipeAllLocalAccountData();
      onClose();
      router.replace('/login');
    } catch (error) {
      // The grant is single use: whatever the outcome, the next attempt needs a new one.
      setReauthToken(null);
      if (error instanceof ApiError) {
        if (
          error.status === 409 ||
          error.code === 'WORKSPACE_OWNERSHIP_TRANSFER_REQUIRED'
        ) {
          setConflictBlocked(true);
          setErrorText(copy.gdpr.ownershipConflictError);
          onRefreshBlockers?.();
          return;
        }
        if (error.status === 403 || error.code === 'REAUTHENTICATION_FAILED') {
          setErrorText(copy.gdpr.reauthFailedError);
          return;
        }
      }
      setErrorText(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.gdpr.title}
      closeAccessibilityLabel={copy.common.close}
      testID="mod-43-delete-account-modal"
      footer={
        <Button
          label={copy.gdpr.deleteForeverCta}
          variant="danger"
          size="lg"
          fullWidth
          loading={submitting}
          disabled={!canDelete}
          onPress={() => {
            void handleDeleteForever();
          }}
          testID="mod-43-delete-submit"
        />
      }>
      <View
        style={[
          styles.alertBox,
          { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
        ]}>
        <Icon name="AlertTriangle" size={18} color={colors.dangerFg} />
        <View style={styles.flexOne}>
          <AppText variant="labelSmall" color={colors.dangerFg}>
            {copy.gdpr.warningTitle}
          </AppText>
          <AppText variant="bodySmall" tone="secondary">
            {copy.gdpr.warningBody}
          </AppText>
        </View>
      </View>

      {hasBlockers ? (
        <View
          testID="mod-43-owner-blocker-box"
          style={[
            styles.blockerBox,
            { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
          ]}>
          <AppText variant="labelSmall" color={colors.warningFg}>
            {copy.gdpr.blockerTitle}
          </AppText>
          {blockingWorkspaces.map((ws) => (
            <View
              key={ws.id}
              testID={`mod-43-blocker-${ws.id}`}
              style={[
                styles.blockerRow,
                { borderTopColor: colors.borderSubtle },
              ]}>
              <AppText variant="bodySmall" tone="primary" style={styles.flexOne}>
                {copy.gdpr.blockerBody(ws.name, ws.otherMembers)}
              </AppText>
              <Button
                label={copy.gdpr.transferNowCta}
                variant="secondary"
                size="sm"
                onPress={() => handleTransferLink(ws.id)}
                testID={`mod-43-transfer-link-${ws.id}`}
              />
            </View>
          ))}
          {blockingWorkspaces.length === 0 && conflictBlocked ? (
            <AppText variant="bodySmall" color={colors.warningFg}>
              {copy.gdpr.ownershipConflictError}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {hasPassword ? (
        <InputField
          label={copy.gdpr.passwordReauthLabel}
          placeholder={copy.gdpr.passwordReauthPlaceholder}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          disabled={hasBlockers}
          testID="mod-43-password-input"
        />
      ) : (
        <View style={styles.section}>
          <AppText variant="bodySmall" tone="secondary">
            {copy.gdpr.githubReauthNote}
          </AppText>
          <Button
            label={copy.gdpr.githubReauthCta}
            variant="secondary"
            size="md"
            leftIcon="GitHub"
            fullWidth
            loading={reauthStarting}
            disabled={hasBlockers || reauthToken !== null}
            onPress={() => {
              void handleGitHubReauth();
            }}
            testID="mod-43-github-reauth-button"
          />
          {reauthToken ? (
            <View style={styles.reauthDone} testID="mod-43-reauth-done">
              <Icon name="CheckCircle" size={16} color={colors.successFg} />
              <AppText variant="bodySmall" color={colors.successFg} style={styles.flexOne}>
                {copy.gdpr.githubReauthDone}
              </AppText>
            </View>
          ) : null}
        </View>
      )}

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: confirmed, disabled: hasBlockers }}
        disabled={hasBlockers}
        onPress={() => setConfirmed((prev) => !prev)}
        testID="mod-43-confirm-checkbox"
        style={styles.checkboxRow}>
        <View
          style={[
            styles.checkbox,
            {
              backgroundColor: confirmed ? colors.dangerFg : 'transparent',
              borderColor: confirmed ? colors.dangerFg : colors.borderStrong,
            },
          ]}>
          {confirmed ? <Icon name="Check" size={14} color="#FFFFFF" /> : null}
        </View>
        <AppText variant="bodySmall" tone="secondary" style={styles.flexOne}>
          {copy.gdpr.confirmCheckbox}
        </AppText>
      </Pressable>

      {infoText ? (
        <AppText variant="bodySmall" tone="info">
          {infoText}
        </AppText>
      ) : null}

      {errorText ? (
        <AppText
          selectable
          variant="bodySmall"
          tone="danger"
          testID="mod-43-error">
          {errorText}
        </AppText>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  section: {
    gap: SPACING.sm,
  },
  reauthDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  blockerBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  blockerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: SPACING.xs,
    borderTopWidth: 1,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
});
