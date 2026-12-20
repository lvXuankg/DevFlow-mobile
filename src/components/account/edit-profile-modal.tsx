import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, InputField } from '@/components/ui';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import {
  CHANGE_PASSWORD_API_ENABLED,
  PROFILE_EDIT_API_ENABLED,
  accountApi,
  isAccountEndpointUnavailableError,
} from '@/lib/account-api';
import { getErrorMessage } from '@/lib/error-messages';
import { validatePassword } from '@/lib/password-validation';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { UserSummary } from '@/types/auth';

export type EditProfileModalTab = 'profile' | 'password';

export interface EditProfileModalProps {
  visible: boolean;
  initialTab?: EditProfileModalTab;
  user: UserSummary | null;
  onClose: () => void;
  onUpdated?: () => void;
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
  onClose,
  onUpdated,
}: EditProfileModalProps) {
  const { colors } = useDevFlowTheme();
  const copy = useWorkspaceAccountCopy();

  const [tab, setTab] = useState<EditProfileModalTab>(initialTab);
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string | null>(null);
  const [profileGap, setProfileGap] = useState(!PROFILE_EDIT_API_ENABLED);
  const [passwordGap, setPasswordGap] = useState(!CHANGE_PASSWORD_API_ENABLED);

  const pwdCheck = validatePassword(newPassword);

  const handleSaveProfile = async () => {
    if (profileGap) {
      setErrorText(copy.profile.backendGapProfile);
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      await accountApi.patchProfile({
        fullName: fullName.trim(),
        avatarUrl: avatarUrl.trim() || null,
      });
      setStatusText(copy.profile.profileUpdated);
      onUpdated?.();
      onClose();
    } catch (error) {
      if (isAccountEndpointUnavailableError(error)) {
        setProfileGap(true);
        setErrorText(copy.profile.backendGapProfile);
      } else {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleChangePassword = async () => {
    if (passwordGap) {
      setErrorText(copy.profile.backendGapPassword);
      return;
    }
    if (!pwdCheck.isValid) {
      setErrorText(copy.profile.pwdRuleLength);
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      await accountApi.changePassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatusText(copy.profile.passwordUpdated);
      onClose();
    } catch (error) {
      if (isAccountEndpointUnavailableError(error)) {
        setPasswordGap(true);
        setErrorText(copy.profile.backendGapPassword);
      } else {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isDisabled =
    tab === 'profile'
      ? profileGap || fullName.trim().length === 0
      : passwordGap || currentPassword.length === 0 || !pwdCheck.isValid;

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
                setErrorText(null);
                setStatusText(null);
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
          {profileGap ? (
            <View
              testID="mod-42-profile-gap-banner"
              style={[
                styles.noticeBox,
                { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
              ]}>
              <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
              <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
                {copy.profile.backendGapProfile}
              </AppText>
            </View>
          ) : null}

          <InputField
            label={copy.profile.displayNameLabel}
            value={fullName}
            onChangeText={setFullName}
            testID="mod-42-fullname-input"
          />
          <InputField
            label={copy.profile.avatarUrlLabel}
            placeholder={copy.profile.avatarUrlPlaceholder}
            value={avatarUrl}
            onChangeText={setAvatarUrl}
            autoCapitalize="none"
            autoCorrect={false}
            testID="mod-42-avatar-input"
          />
        </View>
      ) : (
        <View style={styles.section}>
          {passwordGap ? (
            <View
              testID="mod-42-password-gap-banner"
              style={[
                styles.noticeBox,
                { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
              ]}>
              <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
              <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
                {copy.profile.backendGapPassword}
              </AppText>
            </View>
          ) : null}

          <InputField
            label={copy.profile.currentPasswordLabel}
            value={currentPassword}
            onChangeText={setCurrentPassword}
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
      {statusText ? (
        <AppText variant="bodySmall" tone="success">
          {statusText}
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
