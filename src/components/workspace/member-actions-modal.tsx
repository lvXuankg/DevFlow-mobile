import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { normalizeEmail } from '@/lib/password-validation';
import { workspaceOpsApi } from '@/lib/workspace-ops-api';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  isWorkspaceManager,
  isWorkspaceOwner,
  normalizeWorkspaceRole,
  type WorkspaceInvitationSummary,
  type WorkspaceMemberSummary,
} from '@/types/workspace-ops';

export type MemberModalState =
  | { kind: 'invite' }
  | { kind: 'member'; member: WorkspaceMemberSummary }
  | { kind: 'revoke-invitation'; invitation: WorkspaceInvitationSummary }
  | null;

type MemberActionSubView = 'menu' | 'change-role' | 'transfer' | 'remove';

export interface MemberActionsModalProps {
  visible: boolean;
  workspaceId: string;
  currentUserId: string | null;
  currentUserRole: string | null | undefined;
  state: MemberModalState;
  onClose: () => void;
  onSuccess: () => void;
}

export function MemberActionsModal(props: MemberActionsModalProps) {
  if (!props.visible || !props.state) {
    return null;
  }
  const key =
    props.state.kind === 'invite'
      ? `invite:${props.workspaceId}`
      : props.state.kind === 'member'
        ? `member:${props.state.member.userId}:${props.state.member.role}`
        : `revoke:${props.state.invitation.id}`;
  return <MemberActionsModalContent key={key} {...props} state={props.state} />;
}

function MemberActionsModalContent({
  workspaceId,
  currentUserId,
  currentUserRole,
  state,
  onClose,
  onSuccess,
}: Omit<MemberActionsModalProps, 'state'> & {
  state: NonNullable<MemberModalState>;
}) {
  const { colors } = useDevFlowTheme();
  const copy = useWorkspaceAccountCopy();

  const initialMemberRole =
    state.kind === 'member' && normalizeWorkspaceRole(state.member.role) === 'ADMIN'
      ? 'ADMIN'
      : 'MEMBER';

  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'MEMBER' | 'ADMIN'>('MEMBER');
  const [nextRole, setNextRole] = useState<'MEMBER' | 'ADMIN'>(initialMemberRole);
  const [subView, setSubView] = useState<MemberActionSubView>('menu');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const actorIsOwner = isWorkspaceOwner(currentUserRole);
  const actorIsManager = isWorkspaceManager(currentUserRole);

  const handleInvite = async () => {
    const normalized = normalizeEmail(email);
    if (!normalized.includes('@') || normalized.length > 254) {
      setErrorText(copy.members.inviteEmailPlaceholder);
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      await workspaceOpsApi.createWorkspaceInvitation(workspaceId, {
        email: normalized,
        role: actorIsOwner ? inviteRole : 'MEMBER',
      });
      onSuccess();
      onClose();
    } catch (error) {
      setErrorText(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateRole = async (member: WorkspaceMemberSummary) => {
    setSubmitting(true);
    setErrorText(null);
    try {
      await workspaceOpsApi.updateMemberRole(workspaceId, member.userId, {
        role: nextRole,
      });
      onSuccess();
      onClose();
    } catch (error) {
      setErrorText(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransferOwnership = async (member: WorkspaceMemberSummary) => {
    setSubmitting(true);
    setErrorText(null);
    try {
      await workspaceOpsApi.transferWorkspaceOwnership(workspaceId, {
        newOwnerId: member.userId,
      });
      onSuccess();
      onClose();
    } catch (error) {
      setErrorText(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveMember = async (member: WorkspaceMemberSummary) => {
    setSubmitting(true);
    setErrorText(null);
    try {
      await workspaceOpsApi.removeWorkspaceMember(workspaceId, member.userId);
      onSuccess();
      onClose();
    } catch (error) {
      setErrorText(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRevokeInvitation = async (invitation: WorkspaceInvitationSummary) => {
    setSubmitting(true);
    setErrorText(null);
    try {
      await workspaceOpsApi.revokeWorkspaceInvitation(workspaceId, invitation.id);
      onSuccess();
      onClose();
    } catch (error) {
      setErrorText(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  if (state.kind === 'invite') {
    return (
      <BottomSheetShell
        visible
        onClose={onClose}
        title={copy.members.inviteTitle}
        subtitle={copy.members.inviteSubtitle}
        closeAccessibilityLabel={copy.common.close}
        testID="mod-39-invite-sheet"
        footer={
          <Button
            label={copy.members.inviteSendCta}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={!actorIsManager}
            onPress={() => {
              void handleInvite();
            }}
            testID="mod-39-invite-submit"
          />
        }>
        <InputField
          label={copy.members.inviteEmailLabel}
          placeholder={copy.members.inviteEmailPlaceholder}
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          testID="mod-39-invite-email"
        />

        <View style={styles.section}>
          <AppText variant="labelSmall" tone="secondary">
            {copy.members.inviteRoleLabel}
          </AppText>
          <View style={styles.chipRow}>
            {(['MEMBER', 'ADMIN'] as const).map((roleOption) => {
              const disabled = roleOption === 'ADMIN' && !actorIsOwner;
              const selected = inviteRole === roleOption;
              return (
                <Pressable
                  key={roleOption}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  onPress={() => setInviteRole(roleOption)}
                  testID={`mod-39-invite-role-${roleOption.toLowerCase()}`}
                  style={[
                    styles.roleChip,
                    {
                      backgroundColor: selected
                        ? colors.brandPrimarySubtle
                        : colors.bgSurface,
                      borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                      opacity: disabled ? 0.45 : 1,
                    },
                  ]}>
                  <AppText
                    variant="labelSmall"
                    color={selected ? colors.brandPrimary : colors.textPrimary}>
                    {roleOption === 'ADMIN' ? copy.common.admin : copy.common.member}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {!actorIsOwner ? (
            <AppText variant="microCaption" tone="muted">
              {copy.members.inviteAdminOwnerOnly}
            </AppText>
          ) : null}
        </View>

        {errorText ? (
          <AppText selectable variant="bodySmall" tone="danger">
            {errorText}
          </AppText>
        ) : null}
      </BottomSheetShell>
    );
  }

  if (state.kind === 'revoke-invitation') {
    const { invitation } = state;
    return (
      <BottomSheetShell
        visible
        onClose={onClose}
        title={copy.members.revokeInviteTitle}
        closeAccessibilityLabel={copy.common.close}
        testID="mod-39-revoke-invite-sheet"
        footer={
          <View style={styles.footerRow}>
            <Button
              label={copy.common.cancel}
              variant="secondary"
              size="md"
              onPress={onClose}
              style={styles.flexOne}
            />
            <Button
              label={copy.common.revoke}
              variant="danger"
              size="md"
              loading={submitting}
              onPress={() => {
                void handleRevokeInvitation(invitation);
              }}
              testID="mod-39-revoke-invite-confirm"
              style={styles.flexOne}
            />
          </View>
        }>
        <AppText variant="bodyMedium" tone="secondary">
          {copy.members.revokeInviteWarning(invitation.email)}
        </AppText>
        {errorText ? (
          <AppText selectable variant="bodySmall" tone="danger">
            {errorText}
          </AppText>
        ) : null}
      </BottomSheetShell>
    );
  }

  const { member } = state;
  const targetRole = normalizeWorkspaceRole(member.role);
  const isSelf = currentUserId !== null && member.userId === currentUserId;
  const targetIsOwner = targetRole === 'OWNER';
  const canChangeRole = actorIsOwner && !isSelf && !targetIsOwner;
  const canTransfer = actorIsOwner && !isSelf && !targetIsOwner;
  const canRemove = actorIsOwner && !isSelf && !targetIsOwner;

  return (
    <BottomSheetShell
      visible
      onClose={onClose}
      title={
        subView === 'change-role'
          ? copy.members.changeRoleTitle
          : subView === 'transfer'
            ? copy.members.transferTitle
            : subView === 'remove'
              ? copy.members.removeTitle
              : copy.members.manageMemberTitle
      }
      subtitle={member.fullName}
      closeAccessibilityLabel={copy.common.close}
      testID="mod-39-member-sheet">
      {subView === 'menu' ? (
        <View style={styles.section}>
          <View style={styles.targetRow}>
            <AppText variant="cardTitle" tone="primary" style={styles.flexOne}>
              {member.fullName}
            </AppText>
            <Badge
              label={
                targetRole === 'OWNER'
                  ? copy.common.owner
                  : targetRole === 'ADMIN'
                    ? copy.common.admin
                    : copy.common.member
              }
              tone={
                targetRole === 'OWNER'
                  ? 'brand'
                  : targetRole === 'ADMIN'
                    ? 'info'
                    : 'neutral'
              }
            />
          </View>

          {targetIsOwner ? (
            <View
              testID="mod-39-owner-immutable-note"
              style={[
                styles.noticeBox,
                { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
              ]}>
              <Icon name="ShieldCheck" size={16} color={colors.infoFg} />
              <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
                {copy.members.ownerRoleImmutable}
              </AppText>
            </View>
          ) : null}

          {isSelf ? (
            <View
              testID="mod-39-self-guard-note"
              style={[
                styles.noticeBox,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}>
              <Icon name="Lock" size={16} color={colors.textMuted} />
              <AppText variant="bodySmall" tone="muted" style={styles.flexOne}>
                {copy.members.cannotRemoveSelf}
              </AppText>
            </View>
          ) : null}

          {!actorIsOwner ? (
            <View
              testID="mod-39-non-owner-note"
              style={[
                styles.noticeBox,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}>
              <Icon name="Lock" size={16} color={colors.textMuted} />
              <AppText variant="bodySmall" tone="muted" style={styles.flexOne}>
                {copy.members.readOnlyHint}
              </AppText>
            </View>
          ) : null}

          {canChangeRole ? (
            <Button
              label={copy.members.changeRoleTitle}
              variant="secondary"
              size="md"
              fullWidth
              leftIcon="Users"
              onPress={() => setSubView('change-role')}
              testID="mod-39-action-change-role"
            />
          ) : null}

          {canTransfer ? (
            <Button
              label={copy.members.transferTitle}
              variant="secondary"
              size="md"
              fullWidth
              leftIcon="ShieldCheck"
              onPress={() => setSubView('transfer')}
              testID="mod-39-action-transfer"
            />
          ) : null}

          {canRemove ? (
            <Button
              label={copy.members.removeTitle}
              variant="danger"
              size="md"
              fullWidth
              leftIcon="Trash"
              onPress={() => setSubView('remove')}
              testID="mod-39-action-remove"
            />
          ) : null}
        </View>
      ) : null}

      {subView === 'change-role' ? (
        <View style={styles.section}>
          <AppText variant="bodySmall" tone="secondary">
            {copy.members.changeRoleDesc(member.fullName)}
          </AppText>
          <View style={styles.chipRow}>
            {(['MEMBER', 'ADMIN'] as const).map((option) => {
              const selected = nextRole === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setNextRole(option)}
                  testID={`mod-39-next-role-${option.toLowerCase()}`}
                  style={[
                    styles.roleChip,
                    {
                      backgroundColor: selected
                        ? colors.brandPrimarySubtle
                        : colors.bgSurface,
                      borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                    },
                  ]}>
                  <AppText
                    variant="labelSmall"
                    color={selected ? colors.brandPrimary : colors.textPrimary}>
                    {option === 'ADMIN' ? copy.common.admin : copy.common.member}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          {errorText ? (
            <AppText selectable variant="bodySmall" tone="danger">
              {errorText}
            </AppText>
          ) : null}
          <View style={styles.footerRow}>
            <Button
              label={copy.common.back}
              variant="secondary"
              size="md"
              onPress={() => setSubView('menu')}
              style={styles.flexOne}
            />
            <Button
              label={copy.members.changeRoleCta}
              variant="primary"
              size="md"
              loading={submitting}
              onPress={() => {
                void handleUpdateRole(member);
              }}
              testID="mod-39-confirm-role"
              style={styles.flexOne}
            />
          </View>
        </View>
      ) : null}

      {subView === 'transfer' ? (
        <View style={styles.section}>
          <View
            style={[
              styles.noticeBox,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="AlertTriangle" size={18} color={colors.warningFg} />
            <AppText
              variant="bodySmall"
              color={colors.warningFg}
              style={styles.flexOne}
              testID="mod-39-transfer-warning">
              {copy.members.transferWarning(member.fullName)}
            </AppText>
          </View>
          {errorText ? (
            <AppText selectable variant="bodySmall" tone="danger">
              {errorText}
            </AppText>
          ) : null}
          <View style={styles.footerRow}>
            <Button
              label={copy.common.back}
              variant="secondary"
              size="md"
              onPress={() => setSubView('menu')}
              style={styles.flexOne}
            />
            <Button
              label={copy.members.transferCta}
              variant="danger"
              size="md"
              loading={submitting}
              onPress={() => {
                void handleTransferOwnership(member);
              }}
              testID="mod-39-confirm-transfer"
              style={styles.flexOne}
            />
          </View>
        </View>
      ) : null}

      {subView === 'remove' ? (
        <View style={styles.section}>
          <AppText variant="bodyMedium" tone="secondary">
            {copy.members.removeWarning(member.fullName)}
          </AppText>
          {errorText ? (
            <AppText selectable variant="bodySmall" tone="danger">
              {errorText}
            </AppText>
          ) : null}
          <View style={styles.footerRow}>
            <Button
              label={copy.common.back}
              variant="secondary"
              size="md"
              onPress={() => setSubView('menu')}
              style={styles.flexOne}
            />
            <Button
              label={copy.members.removeCta}
              variant="danger"
              size="md"
              loading={submitting}
              onPress={() => {
                void handleRemoveMember(member);
              }}
              testID="mod-39-confirm-remove"
              style={styles.flexOne}
            />
          </View>
        </View>
      ) : null}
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
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  roleChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
