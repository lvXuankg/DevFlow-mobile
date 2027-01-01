import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { formatDateTime } from '@/i18n/formatters';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { promptBiometricVerification } from '@/lib/biometric-lock';
import { getErrorMessage } from '@/lib/error-messages';
import { workspaceOpsApi } from '@/lib/workspace-ops-api';
import { useLocaleStore } from '@/stores/locale-store';
import { useSecurityStore } from '@/stores/security-store';
import { RADIUS, SPACING, TYPOGRAPHY, useDevFlowTheme } from '@/theme';
import type { BoardSummary } from '@/types/board';
import {
  GITHUB_REPO_NAME_REGEX,
  type GitHubRepositoryConnectionResponse,
} from '@/types/workspace-ops';

export type WebhookSecretModalMode =
  | { kind: 'connect' }
  | { kind: 'rotate'; repository: GitHubRepositoryConnectionResponse }
  | null;

interface OneTimeRevealState {
  webhookUrl: string;
  /** Held ONLY in ephemeral component React state; unmounted & wiped immediately on close. */
  webhookSecret: string;
  isRotation: boolean;
  previousSecretValidUntil: string | null;
}

export interface WebhookSecretModalProps {
  visible: boolean;
  workspaceId: string;
  mode: WebhookSecretModalMode;
  boards: readonly BoardSummary[];
  onClose: () => void;
  onSuccess: () => void;
}

export function WebhookSecretModal({
  visible,
  workspaceId,
  mode,
  boards,
  onClose,
  onSuccess,
}: WebhookSecretModalProps) {
  if (!visible || !mode) {
    return null;
  }
  const key =
    mode.kind === 'connect' ? `connect:${workspaceId}` : `rotate:${mode.repository.id}`;
  return (
    <WebhookSecretModalContent
      key={key}
      workspaceId={workspaceId}
      mode={mode}
      boards={boards}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

function WebhookSecretModalContent({
  workspaceId,
  mode,
  boards,
  onClose,
  onSuccess,
}: {
  workspaceId: string;
  mode: NonNullable<WebhookSecretModalMode>;
  boards: readonly BoardSummary[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { colors } = useDevFlowTheme();
  const copy = useWorkspaceAccountCopy();
  const locale = useLocaleStore((state) => state.locale);
  const requireBiometricForSecrets = useSecurityStore(
    (state) => state.requireBiometricForSecrets,
  );

  const [repoName, setRepoName] = useState('');
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(
    boards[0]?.id ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'url' | 'secret' | null>(null);
  const [reveal, setReveal] = useState<OneTimeRevealState | null>(null);
  /** Guards against writing an in-flight plaintext `whsec_` secret after close/unmount. */
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const wipeSecretState = useCallback(() => {
    activeRef.current = false;
    setReveal(null);
    setCopiedField(null);
    setErrorText(null);
    setRepoName('');
  }, []);

  const handleClose = () => {
    wipeSecretState();
    onClose();
  };

  const ensureBiometricGate = async (): Promise<boolean> => {
    if (!requireBiometricForSecrets) {
      return true;
    }
    const result = await promptBiometricVerification(
      copy.common.biometricPromptSecret,
      copy.common.cancel,
    );
    if (!activeRef.current) {
      return false;
    }
    if (!result.ok) {
      setErrorText(
        result.reason === 'unavailable' || result.reason === 'not_enrolled'
          ? copy.common.biometricUnavailable
          : copy.common.biometricFailed,
      );
      return false;
    }
    return true;
  };

  const handleConnect = async () => {
    const trimmed = repoName.trim();
    if (!GITHUB_REPO_NAME_REGEX.test(trimmed)) {
      setErrorText(copy.github.repoInvalid);
      return;
    }
    const boardId = selectedBoardId ?? boards[0]?.id;
    if (!boardId) {
      setErrorText(copy.github.noBoardsHint);
      return;
    }
    const passedGate = await ensureBiometricGate();
    if (!passedGate || !activeRef.current) {
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      const created = await workspaceOpsApi.registerGitHubRepository(workspaceId, {
        repository: trimmed,
        boardId,
      });
      // Drop plaintext `whsec_` secret immediately if modal closed/unmounted while in flight.
      if (!activeRef.current) {
        return;
      }
      setReveal({
        webhookUrl: created.repository.callbackUrl ?? '',
        webhookSecret: created.webhookSecret,
        isRotation: false,
        previousSecretValidUntil: null,
      });
      onSuccess();
    } catch (error) {
      if (activeRef.current) {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      if (activeRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleRotate = async (repository: GitHubRepositoryConnectionResponse) => {
    const passedGate = await ensureBiometricGate();
    if (!passedGate || !activeRef.current) {
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      const rotated = await workspaceOpsApi.rotateGitHubRepositorySecret(
        workspaceId,
        repository.id,
      );
      // Drop plaintext `whsec_` secret immediately if modal closed/unmounted while in flight.
      if (!activeRef.current) {
        return;
      }
      setReveal({
        webhookUrl: rotated.repository.callbackUrl ?? repository.callbackUrl ?? '',
        webhookSecret: rotated.webhookSecret,
        isRotation: true,
        previousSecretValidUntil: rotated.previousSecretValidUntil,
      });
      onSuccess();
    } catch (error) {
      if (activeRef.current) {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      if (activeRef.current) {
        setSubmitting(false);
      }
    }
  };

  const handleCopy = async (field: 'url' | 'secret', value: string) => {
    if (!value) {
      return;
    }
    await Clipboard.setStringAsync(value);
    if (activeRef.current) {
      setCopiedField(field);
    }
  };

  const isRevealing = reveal !== null;

  return (
    <BottomSheetShell
      visible
      onClose={handleClose}
      dismissOnBackdropPress={!isRevealing}
      title={
        isRevealing
          ? copy.github.secretRevealTitle
          : mode.kind === 'connect'
            ? copy.github.connectModalTitle
            : copy.github.rotateModalTitle
      }
      closeAccessibilityLabel={copy.common.close}
      testID="mod-40-webhook-modal"
      footer={
        isRevealing ? (
          <Button
            label={copy.github.savedSecretCta}
            variant="primary"
            size="lg"
            fullWidth
            onPress={handleClose}
            testID="mod-40-saved-close"
          />
        ) : mode.kind === 'connect' ? (
          <Button
            label={copy.github.generateCta}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={boards.length === 0}
            onPress={() => {
              void handleConnect();
            }}
            testID="mod-40-connect-submit"
          />
        ) : (
          <Button
            label={copy.github.rotateNowCta}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            onPress={() => {
              void handleRotate(mode.repository);
            }}
            testID="mod-40-rotate-submit"
          />
        )
      }>
      {isRevealing && reveal ? (
        <View style={styles.section} testID="mod-40-reveal-box">
          <View
            style={[
              styles.warningBox,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="AlertTriangle" size={18} color={colors.warningFg} />
            <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
              {copy.github.secretOnceWarning}
            </AppText>
          </View>

          {reveal.isRotation ? (
            <View
              testID="mod-40-grace-notice"
              style={[
                styles.infoBox,
                { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
              ]}>
              <Icon name="Clock" size={16} color={colors.infoFg} />
              <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
                {copy.github.gracePeriodNotice}
                {reveal.previousSecretValidUntil
                  ? ` (${formatDateTime(reveal.previousSecretValidUntil, locale)})`
                  : ''}
              </AppText>
            </View>
          ) : null}

          <View
            style={[
              styles.secretCard,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <View style={styles.rowBetween}>
              <AppText variant="labelSmall" tone="secondary">
                {copy.github.webhookUrlLabel}
              </AppText>
              <Button
                label={copiedField === 'url' ? copy.common.copied : copy.common.copy}
                variant="ghost"
                size="sm"
                leftIcon={copiedField === 'url' ? 'Check' : 'Copy'}
                onPress={() => {
                  void handleCopy('url', reveal.webhookUrl);
                }}
                testID="mod-40-copy-url"
              />
            </View>
            <Text
              selectable
              testID="mod-40-reveal-url"
              style={[TYPOGRAPHY.monoCode, { color: colors.textPrimary }]}>
              {reveal.webhookUrl}
            </Text>
          </View>

          <View
            style={[
              styles.secretCard,
              { backgroundColor: colors.bgSurface, borderColor: colors.brandPrimary },
            ]}>
            <View style={styles.rowBetween}>
              <AppText variant="labelSmall" tone="brand">
                {copy.github.secretLabel}
              </AppText>
              <Button
                label={copiedField === 'secret' ? copy.common.copied : copy.common.copy}
                variant="ghost"
                size="sm"
                leftIcon={copiedField === 'secret' ? 'Check' : 'Copy'}
                onPress={() => {
                  void handleCopy('secret', reveal.webhookSecret);
                }}
                testID="mod-40-copy-secret"
              />
            </View>
            <Text
              selectable
              testID="mod-40-reveal-secret"
              style={[TYPOGRAPHY.monoCode, { color: colors.textPrimary }]}>
              {reveal.webhookSecret}
            </Text>
          </View>

          <View
            style={[
              styles.guideCard,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <AppText variant="labelSmall" tone="primary">
              {copy.github.setupGuideTitle}
            </AppText>
            {copy.github.setupGuideSteps.map((step, index) => (
              <AppText key={step} variant="bodySmall" tone="secondary">
                {index + 1}. {step}
              </AppText>
            ))}
          </View>
        </View>
      ) : mode.kind === 'connect' ? (
        <View style={styles.section}>
          <InputField
            label={copy.github.repoLabel}
            placeholder={copy.github.repoPlaceholder}
            value={repoName}
            onChangeText={setRepoName}
            autoCapitalize="none"
            autoCorrect={false}
            leftIcon="GitHub"
            testID="mod-40-repo-input"
          />

          <View style={styles.sectionSm}>
            <AppText variant="labelSmall" tone="secondary">
              {copy.github.defaultBoardLabel}
            </AppText>
            {boards.length === 0 ? (
              <AppText variant="bodySmall" tone="muted">
                {copy.github.noBoardsHint}
              </AppText>
            ) : (
              <View style={styles.boardList}>
                {boards.map((board) => {
                  const selected = (selectedBoardId ?? boards[0]?.id) === board.id;
                  return (
                    <Pressable
                      key={board.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => setSelectedBoardId(board.id)}
                      testID={`mod-40-board-${board.id}`}
                      style={[
                        styles.boardChip,
                        {
                          backgroundColor: selected
                            ? colors.brandPrimarySubtle
                            : colors.bgSurface,
                          borderColor: selected
                            ? colors.brandPrimary
                            : colors.borderSubtle,
                        },
                      ]}>
                      <AppText
                        variant="labelSmall"
                        color={selected ? colors.brandPrimary : colors.textPrimary}>
                        {board.name}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          {errorText ? (
            <AppText selectable variant="bodySmall" tone="danger" testID="mod-40-error">
              {errorText}
            </AppText>
          ) : null}
        </View>
      ) : (
        <View style={styles.section}>
          <View
            style={[
              styles.infoBox,
              { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
            ]}>
            <Icon name="Clock" size={18} color={colors.infoFg} />
            <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
              {copy.github.rotateConfirmBody(mode.repository.repository)}
            </AppText>
          </View>
          {errorText ? (
            <AppText selectable variant="bodySmall" tone="danger" testID="mod-40-error">
              {errorText}
            </AppText>
          ) : null}
        </View>
      )}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  section: {
    gap: SPACING.md,
  },
  sectionSm: {
    gap: SPACING.xs,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  secretCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  guideCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  boardList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  boardChip: {
    minHeight: 36,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    justifyContent: 'center',
  },
});
