import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { accountApi, accountQueryKeys } from '@/lib/account-api';
import { getErrorMessage } from '@/lib/error-messages';
import { validatePassword } from '@/lib/password-validation';
import { ApiError } from '@/lib/problem-detail';
import { useAuthStore } from '@/stores/auth-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { UpdateProfileRequest } from '@/types/account';
import type { UserSummary } from '@/types/auth';

const MAX_DISPLAY_NAME_LENGTH = 255;
const MAX_AVATAR_URL_LENGTH = 512;
// Same shape the backend accepts: https, a host, no user info, no fragment, no whitespace.
const AVATAR_URL_REGEX = /^https:\/\/[^\s/?#@]+([/?][^\s#]*)?$/i;

export type EditProfileModalTab = 'profile' | 'password';

export interface EditProfileModalProps {
  visible: boolean;
  initialTab?: EditProfileModalTab;
  user: UserSummary | null;
  /** `false` for GitHub-only accounts, which must create a password by email first. */
  hasPassword?: boolean;
  onClose: () => void;
  onUpdated?: (kind: EditProfileModalTab) => void;
}

export function EditProfileModal(props: EditProfileModalProps) {
  if (!props.visible) {
    return null;
  }
  const key = `${props.initialTab ?? 'profile'}:${props.user?.id ?? 'anon'}`;
  return <EditProfileModalContent key={key} {...props} />;
}

function EditProfileModalContent({
  visible,
  initialTab = 'profile',
  user,
  hasPassword = true,
  onClose,
  onUpdated,
}: EditProfileModalProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors } = useDevFlowTheme();
  const copy = useWorkspaceAccountCopy();

  const [tab, setTab] = useState<EditProfileModalTab>(initialTab);
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    avatarUrl?: string;
    currentPassword?: string;
  }>({});
  const [passwordMissing, setPasswordMissing] = useState(!hasPassword);

  const pwdCheck = validatePassword(newPassword);
  const trimmedName = fullName.trim();
  const trimmedAvatarUrl = avatarUrl.trim();
  const profileChanges: UpdateProfileRequest = {
    ...(trimmedName !== (user?.fullName ?? '') ? { fullName: trimmedName } : {}),
    ...(trimmedAvatarUrl !== (user?.avatarUrl ?? '') ? { avatarUrl: trimmedAvatarUrl } : {}),
  };

  const clearErrors = () => {
    setErrorText(null);
    setFieldErrors({});
  };

  const handleSaveProfile = async () => {
    clearErrors();
    const nameInvalid =
      trimmedName.length === 0 || trimmedName.length > MAX_DISPLAY_NAME_LENGTH;
    const avatarInvalid =
      profileChanges.avatarUrl !== undefined &&
      profileChanges.avatarUrl.length > 0 &&
      (profileChanges.avatarUrl.length > MAX_AVATAR_URL_LENGTH ||
        !AVATAR_URL_REGEX.test(profileChanges.avatarUrl));
    if (nameInvalid || avatarInvalid) {
      setFieldErrors({
        fullName: nameInvalid ? copy.profile.displayNameInvalid : undefined,
        avatarUrl: avatarInvalid ? copy.profile.avatarUrlInvalid : undefined,
      });
      return;
    }

    setSubmitting(true);
    try {
      const updated = await accountApi.patchProfile(profileChanges);
      queryClient.setQueryData(accountQueryKeys.me, updated);
      await useAuthStore.getState().updateUser(updated);
      onUpdated?.('profile');
      onClose();
    } catch (error) {
      const errors = error instanceof ApiError ? error.problem?.errors : undefined;
      if (errors?.fullName || errors?.avatarUrl) {
        setFieldErrors({
          fullName: errors.fullName ? copy.profile.displayNameInvalid : undefined,
          avatarUrl: errors.avatarUrl ? copy.profile.avatarUrlInvalid : undefined,
        });
      } else {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async () => {
    clearErrors();
    setSubmitting(true);
    try {
      const session = await accountApi.changePassword({ currentPassword, newPassword });
      await useAuthStore.getState().updateUser(session.user);
      setCurrentPassword('');
      setNewPassword('');
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.sessions });
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.tokens });
      onUpdated?.('password');
      onClose();
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === 'PASSWORD_NOT_SET') {
        setPasswordMissing(true);
      } else if (code === 'INVALID_CURRENT_PASSWORD') {
        setFieldErrors({ currentPassword: getErrorMessage(error) ?? undefined });
      } else {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isDisabled =
    tab === 'profile'
      ? trimmedName.length === 0 || Object.keys(profileChanges).length === 0
      : passwordMissing || currentPassword.length === 0 || !pwdCheck.isValid;

  return (
    <BottomSheetShell
      visible={visible}
      onClose={onClose}
      title={copy.profile.editModalTitle}
      closeAccessibilityLabel={copy.common.close}
      testID="mod-42-edit-profile-modal"
      footer={
        <Button
          label={copy.profile.saveChangesCta}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          disabled={isDisabled}
          onPress={() => {
            if (tab === 'profile') {
              void handleSaveProfile();
            } else {
              void handleChangePassword();
            }
          }}
          testID="mod-42-save-button"
        />
      }>
      <View
        style={[
          styles.tabsRow,
          { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
        ]}>
        {(['profile', 'password'] as const).map((item) => {
          const selected = tab === item;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                setTab(item);
                clearErrors();
              }}
              testID={`mod-42-tab-${item}`}
              style={[
                styles.tabItem,
                selected ? { backgroundColor: colors.bgSurfaceInteractive } : null,
              ]}>
              <AppText variant="labelSmall" tone={selected ? 'brand' : 'secondary'}>
                {item === 'profile' ? copy.profile.tabProfile : copy.profile.tabPassword}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      {tab === 'profile' ? (
        <View style={styles.section}>
          <InputField
            label={copy.profile.displayNameLabel}
            value={fullName}
            onChangeText={setFullName}
            errorText={fieldErrors.fullName}
            testID="mod-42-fullname-input"
          />
          <InputField
            label={copy.profile.avatarUrlLabel}
            placeholder={copy.profile.avatarUrlPlaceholder}
            value={avatarUrl}
            onChangeText={setAvatarUrl}
            errorText={fieldErrors.avatarUrl}
            autoCapitalize="none"
            autoCorrect={false}
            testID="mod-42-avatar-input"
          />
        </View>
      ) : passwordMissing ? (
        <View style={styles.section} testID="mod-42-password-not-set">
          <View
            style={[
              styles.noticeBox,
              { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
            ]}>
            <Icon name="Lock" size={16} color={colors.infoFg} />
            <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
              {copy.profile.passwordNotSetNotice}
            </AppText>
          </View>
          <Button
            label={copy.profile.openForgotPasswordCta}
            variant="secondary"
            size="md"
            fullWidth
            onPress={() => {
              onClose();
              router.push('/(auth)/forgot-password');
            }}
            testID="mod-42-open-forgot-password"
          />
        </View>
      ) : (
        <View style={styles.section}>
          <View
            testID="mod-42-password-warning"
            style={[
              styles.noticeBox,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
            <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
              {copy.profile.changePasswordWarning}
            </AppText>
          </View>

          <InputField
            label={copy.profile.currentPasswordLabel}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            errorText={fieldErrors.currentPassword}
            secureTextEntry
            testID="mod-42-current-password"
          />
          <InputField
            label={copy.profile.newPasswordLabel}
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            testID="mod-42-new-password"
          />

          <View style={styles.chipsRow} testID="mod-42-strength-chips">
            <Badge
              label={copy.profile.pwdRuleLength}
              tone={pwdCheck.minAndByteLengthOk ? 'success' : 'neutral'}
              icon={pwdCheck.minAndByteLengthOk ? 'Check' : undefined}
              size="sm"
              testID="mod-42-chip-length"
            />
            <Badge
              label={copy.profile.pwdRuleCase}
              tone={pwdCheck.hasUpperAndLower ? 'success' : 'neutral'}
              icon={pwdCheck.hasUpperAndLower ? 'Check' : undefined}
              size="sm"
              testID="mod-42-chip-case"
            />
            <Badge
              label={copy.profile.pwdRuleDigit}
              tone={pwdCheck.hasDigit ? 'success' : 'neutral'}
              icon={pwdCheck.hasDigit ? 'Check' : undefined}
              size="sm"
              testID="mod-42-chip-digit"
            />
          </View>
        </View>
      )}

      {errorText ? (
        <AppText selectable variant="bodySmall" tone="danger">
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
  tabsRow: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tabItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    gap: SPACING.md,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
});
