import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopAppBar } from '@/components/molecules';
import { AppText, Avatar, Badge, Button, Icon, InputField } from '@/components/ui';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryClient } from '@/lib/query-client';
import { workspaceOpsApi, workspaceOpsKeys } from '@/lib/workspace-ops-api';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import {
  isWorkspaceManager,
  normalizeWorkspaceRole,
  type WorkspaceInvitationSummary,
  type WorkspaceMemberSummary,
} from '@/types/workspace-ops';

import { MemberActionsModal, type MemberModalState } from './member-actions-modal';

function formatExpiryCountdown(
  expiresAtIso: string,
  copy: ReturnType<typeof useWorkspaceAccountCopy>,
): string {
  const targetMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(targetMs)) {
    return '';
  }
  const diffMs = targetMs - Date.now();
  if (diffMs <= 0) {
    return copy.members.expired;
  }
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours >= 24) {
    return copy.members.expiresInDays(Math.ceil(hours / 24));
  }
  if (hours >= 1) {
    return copy.members.expiresInHours(hours);
  }
  return copy.members.expiresSoon;
}

export function MembersScreen() {
  const { colors, shadows } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const copy = useWorkspaceAccountCopy();

  const currentUser = useAuthStore((state) => state.user);
  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [modalState, setModalState] = useState<MemberModalState>(null);

  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedQ(searchInput.trim());
    }, 250);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const workspacesQuery = useQuery({
    queryKey: workspaceOpsKeys.workspaces,
    queryFn: ({ signal }) => workspaceOpsApi.listWorkspaces(signal),
    retry: false,
  });

  const activeWorkspace =
    workspacesQuery.data?.find((ws) => ws.id === activeWorkspaceId) ??
    workspacesQuery.data?.[0] ??
    null;
  const resolvedWorkspaceId = activeWorkspace?.id ?? '';
  const actorRole = normalizeWorkspaceRole(activeWorkspace?.role);
  const canManageInvites = isWorkspaceManager(actorRole);

  const membersQuery = useQuery({
    queryKey: workspaceOpsKeys.members(resolvedWorkspaceId, debouncedQ, 0, 20),
    queryFn: ({ signal }) =>
      workspaceOpsApi.listWorkspaceMembers(
        resolvedWorkspaceId,
        { q: debouncedQ, page: 0, size: 20 },
        signal,
      ),
    enabled: Boolean(resolvedWorkspaceId),
    retry: false,
  });

  const invitationsQuery = useQuery({
    queryKey: workspaceOpsKeys.invitations(resolvedWorkspaceId),
    queryFn: ({ signal }) =>
      workspaceOpsApi.listWorkspaceInvitations(resolvedWorkspaceId, signal),
    enabled: Boolean(resolvedWorkspaceId) && canManageInvites,
    retry: false,
  });

  const members = membersQuery.data?.items ?? [];
  const totalMembers = membersQuery.data?.totalElements ?? members.length;
  const invitations = invitationsQuery.data ?? [];

  const handleRefresh = () => {
    void membersQuery.refetch();
    if (canManageInvites) {
      void invitationsQuery.refetch();
    }
  };

  const handleMutationSuccess = () => {
    if (!resolvedWorkspaceId) {
      return;
    }
    void queryClient.invalidateQueries({
      queryKey: workspaceOpsKeys.membersRoot(resolvedWorkspaceId),
    });
    void queryClient.invalidateQueries({
      queryKey: workspaceOpsKeys.invitations(resolvedWorkspaceId),
    });
    void queryClient.invalidateQueries({
      queryKey: workspaceOpsKeys.workspaces,
    });
  };

  const renderRoleBadge = (rawRole: string) => {
    const role = normalizeWorkspaceRole(rawRole);
    return (
      <Badge
        label={
          role === 'OWNER'
            ? copy.common.owner
            : role === 'ADMIN'
              ? copy.common.admin
              : copy.common.member
        }
        tone={role === 'OWNER' ? 'brand' : role === 'ADMIN' ? 'info' : 'neutral'}
        size="sm"
      />
    );
  };

  const renderMemberRow = (member: WorkspaceMemberSummary, index: number) => {
    const isSelf = currentUser?.id === member.userId;
    return (
      <View
        key={member.userId}
        testID={`member-row-${member.userId}`}
        style={[
          styles.row,
          index < members.length - 1
            ? { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }
            : null,
        ]}>
        <Avatar
          name={member.fullName}
          uri={member.avatarUrl}
          size="md"
          tone="indigo"
        />
        <View style={styles.flexOne}>
          <View style={styles.nameLine}>
            <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
              {member.fullName}
            </AppText>
            {isSelf ? (
              <Badge label={copy.members.youBadge} tone="neutral" size="sm" />
            ) : null}
          </View>
          {member.githubLogin ? (
            <AppText variant="microCaption" tone="secondary" numberOfLines={1}>
              @{member.githubLogin}
            </AppText>
          ) : null}
          {member.email ? (
            <AppText variant="microCaption" tone="muted" numberOfLines={1}>
              {member.email}
            </AppText>
          ) : null}
        </View>
        <View style={styles.rowRight}>
          {renderRoleBadge(member.role)}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.members.manageMemberTitle}
            testID={`member-more-${member.userId}`}
            onPress={() => setModalState({ kind: 'member', member })}
            style={({ pressed }) => [
              styles.moreButton,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <Icon name="MoreHorizontal" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>
    );
  };

  const renderInvitationRow = (inv: WorkspaceInvitationSummary, index: number) => (
    <View
      key={inv.id}
      testID={`invitation-row-${inv.id}`}
      style={[
        styles.row,
        index < invitations.length - 1
          ? { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }
          : null,
      ]}>
      <View
        style={[
          styles.inviteIcon,
          { backgroundColor: colors.bgSurfaceElevated },
        ]}>
        <Icon name="Mail" size={18} color={colors.brandPrimary} />
      </View>
      <View style={styles.flexOne}>
        <AppText variant="bodyMedium" tone="primary" numberOfLines={1}>
          {inv.email}
        </AppText>
        <View style={styles.inviteMetaRow}>
          {renderRoleBadge(inv.role)}
          <AppText variant="microCaption" tone="muted">
            {formatExpiryCountdown(inv.expiresAt, copy)}
          </AppText>
        </View>
      </View>
      <Button
        label={copy.common.revoke}
        variant="ghost"
        size="sm"
        onPress={() => setModalState({ kind: 'revoke-invitation', invitation: inv })}
        testID={`invitation-revoke-${inv.id}`}
      />
    </View>
  );

  const invitationsForbidden =
    invitationsQuery.error instanceof ApiError && invitationsQuery.error.status === 403;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.members.title}
        onBack={() => router.back()}
        rightActions={
          canManageInvites
            ? [
                {
                  key: 'invite',
                  icon: 'Plus',
                  tone: 'primary',
                  accessibilityLabel: copy.members.inviteCta,
                  onPress: () => setModalState({ kind: 'invite' }),
                  testID: 'members-invite-action',
                },
              ]
            : undefined
        }
        testID="members-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        refreshControl={
          <RefreshControl
            refreshing={membersQuery.isRefetching || invitationsQuery.isRefetching}
            onRefresh={handleRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        <InputField
          placeholder={copy.members.searchPlaceholder}
          value={searchInput}
          onChangeText={setSearchInput}
          leftIcon="Search"
          autoCapitalize="none"
          autoCorrect={false}
          testID="members-search-input"
        />

        {canManageInvites ? (
          <Button
            label={`+ ${copy.members.inviteCta}`}
            variant="primary"
            size="md"
            fullWidth
            onPress={() => setModalState({ kind: 'invite' })}
            testID="members-invite-button"
          />
        ) : (
          <View
            style={[
              styles.noticeBox,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <Icon name="Lock" size={16} color={colors.textMuted} />
            <AppText variant="bodySmall" tone="muted" style={styles.flexOne}>
              {copy.members.readOnlyHint}
            </AppText>
          </View>
        )}

        <View style={styles.section}>
          <AppText variant="eyebrow" tone="muted">
            {copy.members.membersHeader(totalMembers)}
          </AppText>
          <View
            style={[
              styles.card,
              shadows.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            {membersQuery.isPending ? (
              <View style={styles.centerPad}>
                <ActivityIndicator color={colors.brandPrimary} />
              </View>
            ) : membersQuery.isError ? (
              <View style={styles.centerPad}>
                <AppText selectable variant="bodySmall" tone="danger">
                  {getErrorMessage(membersQuery.error)}
                </AppText>
              </View>
            ) : members.length === 0 ? (
              <View style={styles.centerPad}>
                <AppText variant="bodySmall" tone="muted">
                  {copy.members.emptyMembers}
                </AppText>
              </View>
            ) : (
              members.map(renderMemberRow)
            )}
          </View>
        </View>

        {canManageInvites ? (
          <View style={styles.section}>
            <AppText variant="eyebrow" tone="muted">
              {copy.members.invitationsHeader(invitations.length)}
            </AppText>
            <View
              style={[
                styles.card,
                shadows.card,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}>
              {invitationsQuery.isPending ? (
                <View style={styles.centerPad}>
                  <ActivityIndicator color={colors.brandPrimary} />
                </View>
              ) : invitationsForbidden ? (
                <View style={styles.centerPad}>
                  <AppText variant="bodySmall" tone="muted">
                    {copy.members.forbiddenHint}
                  </AppText>
                </View>
              ) : invitationsQuery.isError ? (
                <View style={styles.centerPad}>
                  <AppText selectable variant="bodySmall" tone="danger">
                    {getErrorMessage(invitationsQuery.error)}
                  </AppText>
                </View>
              ) : invitations.length === 0 ? (
                <View style={styles.centerPad}>
                  <AppText variant="bodySmall" tone="muted">
                    {copy.members.emptyInvitations}
                  </AppText>
                </View>
              ) : (
                invitations.map(renderInvitationRow)
              )}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {resolvedWorkspaceId ? (
        <MemberActionsModal
          visible={modalState !== null}
          workspaceId={resolvedWorkspaceId}
          currentUserId={currentUser?.id ?? null}
          currentUserRole={actorRole}
          state={modalState}
          onClose={() => setModalState(null)}
          onSuccess={handleMutationSuccess}
        />
      ) : null}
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
  section: {
    gap: SPACING.xs,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  moreButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 2,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  centerPad: {
    padding: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
