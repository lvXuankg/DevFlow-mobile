import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { accountApi, buildMcpJsonConfig } from '@/lib/account-api';
import { promptBiometricVerification } from '@/lib/biometric-lock';
import { getErrorMessage } from '@/lib/error-messages';
import { useSecurityStore } from '@/stores/security-store';
import { RADIUS, SPACING, TYPOGRAPHY, useDevFlowTheme } from '@/theme';
import { PAT_EXPIRY_DAYS, type PatExpiryOption } from '@/types/account';

export interface PatRevealModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const EXPIRY_OPTIONS: readonly PatExpiryOption[] = ['30d', '90d', '1y', 'never'] as const;

export function PatRevealModal({ visible, onClose, onCreated }: PatRevealModalProps) {
  if (!visible) {
    return null;
  }
  return <PatRevealModalContent onClose={onClose} onCreated={onCreated} />;
}

function PatRevealModalContent({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const { colors } = useDevFlowTheme();
  const copy = useWorkspaceAccountCopy();
  const requireBiometricForSecrets = useSecurityStore(
    (state) => state.requireBiometricForSecrets,
  );

  const [name, setName] = useState('');
  const [expiry, setExpiry] = useState<PatExpiryOption>('90d');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'token' | 'mcp' | null>(null);
  /** Held ONLY in ephemeral component React state; unmounted & wiped immediately on close. */
  const [plainToken, setPlainToken] = useState<string | null>(null);
  /** Guards against writing an in-flight plaintext `dfp_` token after close/unmount. */
  const activeRef = useRef(true);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const wipeSecretState = useCallback(() => {
    activeRef.current = false;
    setPlainToken(null);
    setCopiedField(null);
    setErrorText(null);
    setName('');
    setExpiry('90d');
  }, []);

  const handleClose = () => {
    wipeSecretState();
    onClose();
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 100) {
      setErrorText(copy.pat.tokenNameRequired);
      return;
    }

    if (requireBiometricForSecrets) {
      const auth = await promptBiometricVerification(
        copy.common.biometricPromptSecret,
        copy.common.cancel,
      );
      if (!activeRef.current) {
        return;
      }
      if (!auth.ok) {
        setErrorText(
          auth.reason === 'unavailable' || auth.reason === 'not_enrolled'
            ? copy.common.biometricUnavailable
            : copy.common.biometricFailed,
        );
        return;
      }
    }

    setSubmitting(true);
    setErrorText(null);
    try {
      const created = await accountApi.createPersonalAccessToken({
        name: trimmed,
        expiresInDays: PAT_EXPIRY_DAYS[expiry],
      });
      // Drop plaintext `dfp_` token immediately if modal closed/unmounted while in flight.
      if (!activeRef.current) {
        return;
      }
      setPlainToken(created.token);
      onCreated();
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

  const mcpSnippet = plainToken ? buildMcpJsonConfig(plainToken) : '';

  const handleCopy = async (field: 'token' | 'mcp', value: string) => {
    if (!value) {
      return;
    }
    await Clipboard.setStringAsync(value);
    if (activeRef.current) {
      setCopiedField(field);
    }
  };

  const expiryLabel = (option: PatExpiryOption) => {
    switch (option) {
      case '30d':
        return copy.pat.expiry30d;
      case '90d':
        return copy.pat.expiry90d;
      case '1y':
        return copy.pat.expiry1y;
      case 'never':
        return copy.pat.expiryNever;
    }
  };

  const isRevealStep = plainToken !== null;

  return (
    <BottomSheetShell
      visible
      onClose={handleClose}
      dismissOnBackdropPress={!isRevealStep}
      title={isRevealStep ? copy.pat.revealTitle : copy.pat.modalTitle}
      closeAccessibilityLabel={copy.common.close}
      testID="mod-41-pat-modal"
      footer={
        isRevealStep ? (
          <Button
            label={copy.pat.savedCta}
            variant="primary"
            size="lg"
            fullWidth
            onPress={handleClose}
            testID="mod-41-saved-close"
          />
        ) : (
          <Button
            label={copy.pat.createSubmitCta}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            onPress={() => {
              void handleCreate();
            }}
            testID="mod-41-create-submit"
          />
        )
      }>
      {isRevealStep && plainToken ? (
        <View style={styles.section} testID="mod-41-reveal-step">
          <View
            style={[
              styles.warningBox,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="AlertTriangle" size={18} color={colors.warningFg} />
            <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
              {copy.pat.revealWarning}
            </AppText>
          </View>

          <View
            style={[
              styles.codeCard,
              { backgroundColor: colors.bgSurface, borderColor: colors.brandPrimary },
            ]}>
            <View style={styles.rowBetween}>
              <AppText variant="labelSmall" tone="brand">
                {copy.pat.plainTokenLabel}
              </AppText>
              <Button
                label={copiedField === 'token' ? copy.common.copied : copy.common.copy}
                variant="ghost"
                size="sm"
                leftIcon={copiedField === 'token' ? 'Check' : 'Copy'}
                onPress={() => {
                  void handleCopy('token', plainToken);
                }}
                testID="mod-41-copy-token"
              />
            </View>
            <Text
              selectable
              testID="mod-41-plain-token"
              style={[TYPOGRAPHY.monoCode, { color: colors.textPrimary }]}>
              {plainToken}
            </Text>
          </View>

          <View
            style={[
              styles.codeCard,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <View style={styles.rowBetween}>
              <AppText variant="labelSmall" tone="secondary">
                {copy.pat.mcpSnippetLabel}
              </AppText>
              <Button
                label={copiedField === 'mcp' ? copy.common.copied : copy.common.copy}
                variant="ghost"
                size="sm"
                leftIcon={copiedField === 'mcp' ? 'Check' : 'Copy'}
                onPress={() => {
                  void handleCopy('mcp', mcpSnippet);
                }}
                testID="mod-41-copy-mcp"
              />
            </View>
            <Text
              selectable
              testID="mod-41-mcp-snippet"
              style={[TYPOGRAPHY.monoCode, { color: colors.textPrimary }]}>
              {mcpSnippet}
            </Text>
          </View>

          <AppText variant="microCaption" tone="muted">
            {copy.pat.selectableFallbackHint}
          </AppText>
        </View>
      ) : (
        <View style={styles.section}>
          <InputField
            label={copy.pat.tokenNameLabel}
            placeholder={copy.pat.tokenNamePlaceholder}
            value={name}
            onChangeText={setName}
            maxLength={100}
            leftIcon="Key"
            testID="mod-41-name-input"
          />

          <View style={styles.sectionSm}>
            <AppText variant="labelSmall" tone="secondary">
              {copy.pat.expiryLabel}
            </AppText>
            <View style={styles.chipWrap}>
              {EXPIRY_OPTIONS.map((option) => {
                const selected = expiry === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => setExpiry(option)}
                    testID={`mod-41-expiry-${option}`}
                    style={[
                      styles.chip,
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
                      color={selected ? colors.brandPrimary : colors.textSecondary}>
                      {expiryLabel(option)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {errorText ? (
            <AppText selectable variant="bodySmall" tone="danger" testID="mod-41-error">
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
  codeCard: {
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
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
});
