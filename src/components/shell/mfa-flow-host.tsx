import * as Clipboard from 'expo-clipboard';
import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useMfaCopy, type MfaCopy } from '@/i18n/mfa-copy';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { accountApi, accountQueryKeys } from '@/lib/account-api';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryClient } from '@/lib/query-client';
import { stompClient } from '@/lib/stomp-client';
import { useAuthStore } from '@/stores/auth-store';
import { useMfaFlowStore } from '@/stores/mfa-flow-store';
import { useSecurityStore } from '@/stores/security-store';
import { RADIUS, SPACING, TYPOGRAPHY, useDevFlowTheme } from '@/theme';
import type { MfaEnrollmentResponse } from '@/types/account';

const CODE_LENGTH = 6;

function toDigits(value: string): string {
  return value.replace(/\D/g, '').slice(0, CODE_LENGTH);
}

/**
 * Root-level two-factor setup. It sits above the navigator so the recovery codes stay on screen
 * after the server revokes this session, and stays hidden while the app is biometric-locked.
 */
export function MfaFlowHost() {
  const mode = useMfaFlowStore((state) => state.mode);
  const enrollment = useMfaFlowStore((state) => state.enrollment);
  const recoveryCodes = useMfaFlowStore((state) => state.recoveryCodes);
  const reset = useMfaFlowStore((state) => state.reset);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isLocked = useAuthStore((state) => state.isLocked);

  const abandoned = mode !== null && recoveryCodes === null && !isAuthenticated && !isLocked;
  useEffect(() => {
    if (abandoned) {
      reset();
    }
  }, [abandoned, reset]);

  if (isLocked) {
    return null;
  }
  // Checked before `mode`: the codes must appear even if this session was dropped meanwhile.
  if (recoveryCodes) {
    return <RecoveryCodesSheet codes={recoveryCodes} />;
  }
  if (mode === null || abandoned) {
    return null;
  }
  if (mode === 'replace') {
    return <ReplaceCodesSheet />;
  }
  return enrollment ? <ConfirmSheet enrollment={enrollment} /> : <PasswordSheet />;
}

/** Runs one request at a time and drops results that arrive after the sheet is gone. */
function useSubmit(describe: (error: unknown) => string | null) {
  const activeRef = useRef(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  useEffect(() => {
    activeRef.current = true;
    return () => {
      activeRef.current = false;
    };
  }, []);

  const submit = async <T,>(request: () => Promise<T>, onSuccess: (result: T) => void) => {
    setSubmitting(true);
    setErrorText(null);
    try {
      onSuccess(await request());
    } catch (error) {
      if (activeRef.current) {
        setErrorText(describe(error));
      }
    } finally {
      if (activeRef.current) {
        setSubmitting(false);
      }
    }
  };

  return { submitting, errorText, setErrorText, submit };
}

function describeWrongPassword(error: unknown, copy: MfaCopy): string | null {
  return error instanceof ApiError && error.code === 'INVALID_CREDENTIALS'
    ? copy.wrongPassword
    : getErrorMessage(error);
}

function PasswordSheet() {
  const { colors } = useDevFlowTheme();
  const copy = useMfaCopy();
  const { common } = useWorkspaceAccountCopy();
  const reset = useMfaFlowStore((state) => state.reset);
  const [password, setPassword] = useState('');
  const { submitting, errorText, submit } = useSubmit((error) =>
    describeWrongPassword(error, copy),
  );

  const handleContinue = () => {
    if (password.length === 0 || submitting) {
      return;
    }
    void submit(
      () => accountApi.startMfaEnrollment(password),
      (enrollment) => {
        // The user may have closed the sheet while the request ran.
        if (useMfaFlowStore.getState().mode === 'enroll') {
          useMfaFlowStore.getState().setEnrollment(enrollment);
        }
      },
    );
  };

  return (
    <BottomSheetShell
      visible
      onClose={reset}
      title={copy.enrollTitle}
      closeAccessibilityLabel={common.close}
      testID="mfa-password-sheet"
      footer={
        <Button
          label={copy.continueCta}
          variant="primary"
          size="lg"
          fullWidth
          disabled={password.length === 0}
          loading={submitting}
          onPress={handleContinue}
          testID="mfa-password-submit"
        />
      }>
      <View style={styles.section}>
        <Notice text={copy.signOutNotice} color={colors.warningFg} background={colors.warningBg} />
        <InputField
          label={copy.passwordLabel}
          placeholder={copy.passwordPlaceholder}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          errorText={errorText ?? undefined}
          onSubmitEditing={handleContinue}
          testID="mfa-password-input"
        />
      </View>
    </BottomSheetShell>
  );
}

function ConfirmSheet({ enrollment }: { enrollment: MfaEnrollmentResponse }) {
  const { colors } = useDevFlowTheme();
  const copy = useMfaCopy();
  const { common } = useWorkspaceAccountCopy();
  const reset = useMfaFlowStore((state) => state.reset);
  const [code, setCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const { submitting, errorText, setErrorText, submit } = useSubmit((error) =>
    error instanceof ApiError && error.code === 'MFA_ENROLLMENT_INVALID'
      ? copy.expired
      : getErrorMessage(error),
  );

  const handleConfirm = () => {
    if (submitting) {
      return;
    }
    if (code.length !== CODE_LENGTH) {
      setErrorText(copy.codeInvalid);
      return;
    }
    void submit(
      () => accountApi.confirmMfaEnrollment(enrollment.enrollmentId, code),
      // Always keep the codes: MFA is on now, even if the app was locked meanwhile.
      ({ recoveryCodes }) => useMfaFlowStore.getState().showRecoveryCodes(recoveryCodes, true),
    );
  };

  return (
    <BottomSheetShell
      visible
      // Closing now would drop the only copy of the recovery codes if the request succeeds.
      onClose={() => {
        if (!submitting) {
          reset();
        }
      }}
      dismissOnBackdropPress={false}
      title={copy.enrollTitle}
      closeAccessibilityLabel={common.close}
      testID="mfa-confirm-sheet"
      footer={
        <Button
          label={copy.confirmCta}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={handleConfirm}
          testID="mfa-confirm-submit"
        />
      }>
      <View style={styles.section}>
        <AppText variant="bodySmall" tone="secondary">
          {copy.setupBody}
        </AppText>
        <Button
          label={copy.openAppCta}
          variant="secondary"
          size="md"
          leftIcon="ExternalLink"
          fullWidth
          onPress={() => {
            setOpenFailed(false);
            Linking.openURL(enrollment.provisioningUri).catch(() => setOpenFailed(true));
          }}
          testID="mfa-open-authenticator"
        />
        {openFailed ? (
          <AppText variant="bodySmall" tone="danger" testID="mfa-open-failed">
            {copy.openAppFailed}
          </AppText>
        ) : null}

        <View
          style={[
            styles.secretCard,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <View style={styles.rowBetween}>
            <AppText variant="labelSmall" tone="secondary">
              {copy.manualKeyLabel}
            </AppText>
            <Button
              label={copied ? common.copied : common.copy}
              variant="ghost"
              size="sm"
              leftIcon={copied ? 'Check' : 'Copy'}
              onPress={() => {
                void Clipboard.setStringAsync(enrollment.manualKey).then(() => setCopied(true));
              }}
              testID="mfa-copy-key"
            />
          </View>
          <Text
            selectable
            testID="mfa-manual-key"
            style={[TYPOGRAPHY.monoCode, { color: colors.textPrimary }]}>
            {enrollment.manualKey}
          </Text>
        </View>

        <InputField
          label={copy.codeLabel}
          placeholder={copy.codePlaceholder}
          value={code}
          onChangeText={(value) => setCode(toDigits(value))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          errorText={errorText ?? undefined}
          testID="mfa-confirm-code"
        />
        {errorText === copy.expired ? (
          <Button
            label={common.retry}
            variant="secondary"
            size="sm"
            onPress={() => useMfaFlowStore.getState().setEnrollment(null)}
            testID="mfa-confirm-restart"
          />
        ) : null}
      </View>
    </BottomSheetShell>
  );
}

function ReplaceCodesSheet() {
  const copy = useMfaCopy();
  const { common } = useWorkspaceAccountCopy();
  const reset = useMfaFlowStore((state) => state.reset);
  const [code, setCode] = useState('');
  const { submitting, errorText, setErrorText, submit } = useSubmit(getErrorMessage);

  const handleReplace = () => {
    if (submitting) {
      return;
    }
    if (code.length !== CODE_LENGTH) {
      setErrorText(copy.codeInvalid);
      return;
    }
    void submit(
      () => accountApi.replaceMfaRecoveryCodes(code),
      ({ recoveryCodes }) => {
        useMfaFlowStore.getState().showRecoveryCodes(recoveryCodes, false);
        void queryClient.invalidateQueries({ queryKey: accountQueryKeys.mfa });
      },
    );
  };

  return (
    <BottomSheetShell
      visible
      onClose={() => {
        if (!submitting) {
          reset();
        }
      }}
      dismissOnBackdropPress={false}
      title={copy.replaceTitle}
      closeAccessibilityLabel={common.close}
      testID="mfa-replace-sheet"
      footer={
        <Button
          label={copy.replaceSubmitCta}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={handleReplace}
          testID="mfa-replace-submit"
        />
      }>
      <View style={styles.section}>
        <AppText variant="bodySmall" tone="secondary">
          {copy.replaceBody}
        </AppText>
        <InputField
          label={copy.codeLabel}
          placeholder={copy.codePlaceholder}
          value={code}
          onChangeText={(value) => setCode(toDigits(value))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          errorText={errorText ?? undefined}
          testID="mfa-replace-code"
        />
      </View>
    </BottomSheetShell>
  );
}

function RecoveryCodesSheet({ codes }: { codes: string[] }) {
  const { colors } = useDevFlowTheme();
  const copy = useMfaCopy();
  const { common } = useWorkspaceAccountCopy();
  const sessionRevoked = useMfaFlowStore((state) => state.sessionRevoked);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleDone = async () => {
    if (!saved) {
      return;
    }
    useMfaFlowStore.getState().reset();
    if (!sessionRevoked || !useAuthStore.getState().isAuthenticated) {
      return;
    }
    useSecurityStore.getState().reset();
    await stompClient.disconnectAndClear().catch(() => {});
    queryClient.clear();
    // The server already ended this session, so there is nothing left to log out there.
    await useAuthStore.getState().signOut({ callBackendLogout: false });
  };

  return (
    <BottomSheetShell
      visible
      onClose={() => {
        void handleDone();
      }}
      dismissOnBackdropPress={false}
      title={copy.codesTitle}
      closeAccessibilityLabel={common.close}
      testID="mfa-codes-sheet"
      footer={
        <Button
          label={sessionRevoked ? copy.doneSignInCta : copy.doneCta}
          variant="primary"
          size="lg"
          fullWidth
          disabled={!saved}
          onPress={() => {
            void handleDone();
          }}
          testID="mfa-codes-done"
        />
      }>
      <View style={styles.section}>
        <Notice text={copy.codesWarning} color={colors.warningFg} background={colors.warningBg} />
        {sessionRevoked ? (
          <AppText variant="bodySmall" tone="secondary">
            {copy.codesSignOutNotice}
          </AppText>
        ) : null}

        <View
          style={[
            styles.secretCard,
            { backgroundColor: colors.bgSurface, borderColor: colors.brandPrimary },
          ]}>
          <Text
            selectable
            testID="mfa-codes-list"
            style={[TYPOGRAPHY.monoCode, { color: colors.textPrimary }]}>
            {codes.join('\n')}
          </Text>
          <Button
            label={copied ? common.copied : copy.copyAllCta}
            variant="secondary"
            size="sm"
            leftIcon={copied ? 'Check' : 'Copy'}
            onPress={() => {
              void Clipboard.setStringAsync(codes.join('\n')).then(() => setCopied(true));
            }}
            testID="mfa-codes-copy"
          />
        </View>

        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: saved }}
          onPress={() => setSaved((current) => !current)}
          testID="mfa-codes-saved"
          style={styles.checkboxRow}>
          <View
            style={[
              styles.checkbox,
              {
                borderColor: saved ? colors.brandPrimary : colors.borderSubtle,
                backgroundColor: saved ? colors.brandPrimary : 'transparent',
              },
            ]}>
            {saved ? <Icon name="Check" size={14} color={colors.textOnBrand} /> : null}
          </View>
          <AppText variant="bodySmall" tone="primary" style={styles.flexOne}>
            {copy.savedCheckbox}
          </AppText>
        </Pressable>
      </View>
    </BottomSheetShell>
  );
}

function Notice({ text, color, background }: { text: string; color: string; background: string }) {
  return (
    <View style={[styles.notice, { backgroundColor: background, borderColor: color }]}>
      <Icon name="AlertTriangle" size={18} color={color} />
      <AppText variant="bodySmall" color={color} style={styles.flexOne}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
    minWidth: 0,
  },
  section: {
    gap: SPACING.md,
  },
  notice: {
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
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    minHeight: 44,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
