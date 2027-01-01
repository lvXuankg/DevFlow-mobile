import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DawnHeroArtwork } from '@/components/illustrations';
import { TopAppBar } from '@/components/molecules';
import { AppText, Avatar, Badge, Button, Icon, type IconName } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { useWorkspaceAdminCopy } from '@/i18n/workspace-admin-copy';
import { boardApi } from '@/lib/board-api';
import { queryClient } from '@/lib/query-client';
import { stompClient } from '@/lib/stomp-client';
import { workspaceOpsApi, workspaceOpsKeys } from '@/lib/workspace-ops-api';
import { useAuthStore } from '@/stores/auth-store';
import { useSecurityStore } from '@/stores/security-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DAWN_ARTWORK_PALETTE, RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { WorkspaceSummary } from '@/types/auth';
import { isWorkspaceManager, normalizeWorkspaceRole } from '@/types/workspace-ops';

import { WorkspaceCrudModal, type WorkspaceCrudMode } from './workspace-crud-modal';
import { WorkspaceSwitcherSheet } from './workspace-switcher-sheet';

export interface WorkspaceHubScreenProps {
  onOpenDevKit?: () => void;
}

interface NavRowSpec {
  key: string;
  icon: IconName;
  label: string;
  subtitle: string;
  badgeCount?: number;
  onPress: () => void;
  testID: string;
}

export function WorkspaceHubScreen({ onOpenDevKit }: WorkspaceHubScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const copy = useWorkspaceAccountCopy();
  const adminCopy = useWorkspaceAdminCopy();

  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const signOut = useAuthStore((state) => state.signOut);

  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((state) => state.setActiveWorkspace);

  const [switcherVisible, setSwitcherVisible] = useState(false);
  const [crudState, setCrudState] = useState<{
    visible: boolean;
    mode: WorkspaceCrudMode;
  }>({ visible: false, mode: 'create' });

  const workspacesQuery = useQuery({
    queryKey: workspaceOpsKeys.workspaces,
    queryFn: ({ signal }) => workspaceOpsApi.listWorkspaces(signal),
    enabled: isAuthenticated,
    retry: false,
  });

  const workspaces = useMemo(
    () => workspacesQuery.data ?? [],
    [workspacesQuery.data],
  );
  const activeWorkspace: WorkspaceSummary | null =
    workspaces.find((ws) => ws.id === activeWorkspaceId) ?? workspaces[0] ?? null;

  useEffect(() => {
    if (!activeWorkspaceId && workspaces.length > 0) {
      setActiveWorkspace(workspaces[0].id);
    }
  }, [activeWorkspaceId, workspaces, setActiveWorkspace]);

  const ownedCount = workspaces.filter(
    (ws) => normalizeWorkspaceRole(ws.role) === 'OWNER',
  ).length;
  const isManager = isWorkspaceManager(activeWorkspace?.role);

  const membersCountQuery = useQuery({
    queryKey: activeWorkspace
      ? workspaceOpsKeys.members(activeWorkspace.id, '', 0, 1)
      : ['workspaces', 'none', 'members'],
    queryFn: ({ signal }) =>
      workspaceOpsApi.listWorkspaceMembers(activeWorkspace!.id, { page: 0, size: 1 }, signal),
    enabled: isAuthenticated && Boolean(activeWorkspace),
    retry: false,
  });

  const boardsCountQuery = useQuery({
    queryKey: activeWorkspace
      ? ['boards', 'workspace', activeWorkspace.id, 'count']
      : ['boards', 'workspace', 'none', 'count'],
    queryFn: ({ signal }) =>
      boardApi.listWorkspaceBoards(activeWorkspace!.id, { page: 0, size: 1 }, signal),
    enabled: isAuthenticated && Boolean(activeWorkspace),
    retry: false,
  });

  const outboxCountQuery = useQuery({
    queryKey: activeWorkspace
      ? workspaceOpsKeys.outboxFailed(activeWorkspace.id, { page: 0, size: 1 })
      : ['gitci', 'outbox-failed', 'none'],
    queryFn: ({ signal }) =>
      workspaceOpsApi.listFailedOutboxEvents(activeWorkspace!.id, { page: 0, size: 1 }, signal),
    enabled: isAuthenticated && Boolean(activeWorkspace) && isManager,
    retry: false,
  });

  const failedOutboxCount = outboxCountQuery.data?.totalElements ?? 0;
  const memberCount = membersCountQuery.data?.totalElements;
  const boardCount = boardsCountQuery.data?.totalElements;
  const activeRole = normalizeWorkspaceRole(activeWorkspace?.role);
  const displayName = user?.fullName || user?.email || 'DevFlow';

  const handleSignOut = async () => {
    useSecurityStore.getState().reset();
    await stompClient.disconnectAndClear().catch(() => {});
    queryClient.clear();
    await signOut();
  };

  const workspaceRows: NavRowSpec[] = [
    {
      key: 'members',
      icon: 'Users',
      label: copy.hub.navMembers,
      subtitle: copy.hub.navMembersSub,
      onPress: () => router.push('/(tabs)/workspace/members' as Href),
      testID: 'hub-nav-members',
    },
    {
      key: 'github',
      icon: 'GitHub',
      label: copy.hub.navGithub,
      subtitle: copy.hub.navGithubSub,
      onPress: () => router.push('/(tabs)/workspace/github-connections' as Href),
      testID: 'hub-nav-github',
    },
    {
      key: 'outbox',
      icon: 'Refresh',
      label: copy.hub.navOutbox,
      subtitle: copy.hub.navOutboxSub,
      badgeCount: failedOutboxCount > 0 ? failedOutboxCount : undefined,
      onPress: () => router.push('/(tabs)/workspace/git-outbox' as Href),
      testID: 'hub-nav-outbox',
    },
    ...(isManager
      ? ([
          {
            key: 'audit',
            icon: 'Clock',
            label: adminCopy.hub.navAudit,
            subtitle: adminCopy.hub.navAuditSub,
            onPress: () => router.push('/(tabs)/workspace/audit-log' as Href),
            testID: 'hub-nav-audit',
          },
          {
            key: 'webhooks',
            icon: 'MessageSquare',
            label: adminCopy.hub.navWebhooks,
            subtitle: adminCopy.hub.navWebhooksSub,
            onPress: () => router.push('/(tabs)/workspace/chat-webhooks' as Href),
            testID: 'hub-nav-webhooks',
          },
        ] satisfies NavRowSpec[])
      : []),
  ];

  const accountRows: NavRowSpec[] = [
    {
      key: 'profile',
      icon: 'Settings',
      label: copy.hub.navProfile,
      subtitle: copy.hub.navProfileSub,
      onPress: () => router.push('/(tabs)/workspace/profile' as Href),
      testID: 'hub-nav-profile',
    },
    {
      key: 'pat',
      icon: 'Key',
      label: copy.hub.navPat,
      subtitle: copy.hub.navPatSub,
      onPress: () => router.push('/(tabs)/workspace/pat-mcp' as Href),
      testID: 'hub-nav-pat',
    },
    {
      key: 'security',
      icon: 'ShieldCheck',
      label: copy.hub.navSecurity,
      subtitle: copy.hub.navSecuritySub,
      onPress: () => router.push('/(tabs)/workspace/security' as Href),
      testID: 'hub-nav-security',
    },
    {
      key: 'notifications',
      icon: 'Bell',
      label: copy.hub.navNotifications,
      subtitle: copy.hub.navNotificationsSub,
      onPress: () => router.push('/(tabs)/inbox/notifications'),
      testID: 'hub-nav-notifications',
    },
  ];

  const renderNavSection = (title: string, rows: readonly NavRowSpec[]) => (
    <View style={styles.sectionBlock}>
      <AppText variant="eyebrow" tone="muted" style={styles.sectionTitle}>
        {title}
      </AppText>
      <View
        style={[
          styles.card,
          shadows.card,
          { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
        ]}>
        {rows.map((row, index) => (
          <Pressable
            key={row.key}
            accessibilityRole="button"
            accessibilityLabel={row.label}
            testID={row.testID}
            onPress={row.onPress}
            style={({ pressed }) => [
              styles.navRow,
              index < rows.length - 1
                ? { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }
                : null,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <View
              style={[
                styles.navIconWrap,
                { backgroundColor: colors.bgSurfaceElevated },
              ]}>
              <Icon name={row.icon} size={18} color={colors.brandPrimary} />
            </View>
            <View style={styles.navMeta}>
              <AppText variant="bodyMedium" tone="primary" numberOfLines={1}>
                {row.label}
              </AppText>
              <AppText
                variant="microCaption"
                tone="muted"
                numberOfLines={1}
                style={styles.navSubtitle}>
                {row.subtitle}
              </AppText>
            </View>
            {row.badgeCount !== undefined ? (
              <Badge
                label={String(row.badgeCount)}
                tone="danger"
                size="sm"
                testID={`${row.testID}-badge`}
              />
            ) : null}
            <Icon name="ChevronRight" size={18} color={colors.textMuted} />
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="triage"
        title={copy.hub.title}
        rightActions={[
          {
            key: 'profile-avatar',
            icon: 'Settings',
            tone: 'secondary',
            accessibilityLabel: copy.hub.navProfile,
            onPress: () => router.push('/(tabs)/workspace/profile' as Href),
            testID: 'hub-avatar-action',
          },
        ]}
        testID="workspace-hub-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(tabs)/workspace/profile' as Href)}
          testID="hub-user-strip"
          style={[
            styles.userStrip,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <Avatar name={displayName} uri={user?.avatarUrl} size="md" tone="indigo" />
          <View style={styles.flexOne}>
            <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
              {displayName}
            </AppText>
            {user?.email ? (
              <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                {user.email}
              </AppText>
            ) : null}
          </View>
          <Icon name="ChevronRight" size={16} color={colors.textMuted} />
        </Pressable>

        <View style={styles.heroWrap} testID="workspace-hub-hero">
          <DawnHeroArtwork
            height={146}
            borderRadius={18}
            fade="left"
            testID="workspace-hub-dawn-banner"
          />
          <View style={styles.heroOverlay}>
            <View style={styles.heroTopRow}>
              <View style={styles.flexOne}>
                <AppText variant="displayMedium" color="#FFFFFF" numberOfLines={1}>
                  {activeWorkspace?.name ?? copy.hub.noWorkspace}
                </AppText>
                <AppText
                  variant="microCaption"
                  color={DAWN_ARTWORK_PALETTE.peakHighlightHero}
                  numberOfLines={1}>
                  {activeWorkspace ? activeWorkspace.slug : copy.hub.noWorkspaceHint}
                </AppText>
              </View>
              {activeWorkspace ? (
                // Role tints are translucent; without a solid backing the artwork shows through the label.
                <View style={[styles.heroRoleBacking, { backgroundColor: colors.bgSurface }]}>
                  <Badge
                    label={
                      activeRole === 'OWNER'
                        ? copy.common.owner
                        : activeRole === 'ADMIN'
                          ? copy.common.admin
                          : copy.common.member
                    }
                    tone={activeRole === 'OWNER' ? 'brand' : activeRole === 'ADMIN' ? 'info' : 'neutral'}
                    size="sm"
                    testID="hub-workspace-role-badge"
                  />
                </View>
              ) : null}
            </View>

            {activeWorkspace ? (
              <View style={styles.heroCountsRow}>
                {memberCount !== undefined ? (
                  <Badge
                    label={copy.hub.membersCount(memberCount)}
                    tone="neutral"
                    icon="Users"
                    size="sm"
                    testID="hub-member-count"
                  />
                ) : null}
                {boardCount !== undefined ? (
                  <Badge
                    label={copy.hub.boardsCount(boardCount)}
                    tone="neutral"
                    icon="Kanban"
                    size="sm"
                    testID="hub-board-count"
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.quickActionsRow}>
          <Pressable
            accessibilityRole="button"
            disabled={workspaces.length === 0}
            onPress={() => setSwitcherVisible(true)}
            testID="hub-action-switch"
            style={({ pressed }) => [
              styles.quickAction,
              {
                backgroundColor: pressed
                  ? colors.bgSurfaceInteractive
                  : colors.bgSurface,
                borderColor: colors.borderSubtle,
                opacity: workspaces.length === 0 ? 0.5 : 1,
              },
            ]}>
            <Icon name="Refresh" size={18} color={colors.brandPrimary} />
            <AppText
              variant="labelSmall"
              tone="primary"
              align="center"
              numberOfLines={1}
              style={styles.quickActionLabel}>
              {copy.hub.actionSwitch}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={!activeWorkspace}
            onPress={() => setCrudState({ visible: true, mode: 'edit' })}
            testID="hub-action-edit"
            style={({ pressed }) => [
              styles.quickAction,
              {
                backgroundColor: pressed
                  ? colors.bgSurfaceInteractive
                  : colors.bgSurface,
                borderColor: colors.borderSubtle,
                opacity: !activeWorkspace ? 0.5 : 1,
              },
            ]}>
            <Icon name="Settings" size={18} color={colors.brandPrimary} />
            <AppText
              variant="labelSmall"
              tone="primary"
              align="center"
              numberOfLines={1}
              style={styles.quickActionLabel}>
              {copy.hub.actionEdit}
            </AppText>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => setCrudState({ visible: true, mode: 'create' })}
            testID="hub-action-create"
            style={({ pressed }) => [
              styles.quickAction,
              {
                backgroundColor: pressed
                  ? colors.bgSurfaceInteractive
                  : colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="Plus" size={18} color={colors.brandPrimary} />
            <AppText
              variant="labelSmall"
              tone="primary"
              align="center"
              numberOfLines={1}
              style={styles.quickActionLabel}>
              {copy.hub.actionCreate}
            </AppText>
          </Pressable>
        </View>

        {renderNavSection(copy.hub.sectionWorkspace, workspaceRows)}
        {renderNavSection(copy.hub.sectionAccount, accountRows)}

        {__DEV__ && onOpenDevKit ? (
          <Button
            label="DevFlow Dawn Design Kit"
            variant="secondary"
            size="md"
            leftIcon="Sparkles"
            fullWidth
            onPress={onOpenDevKit}
            testID="workspace-dev-kit-button"
          />
        ) : null}

        <Button
          label={copy.hub.signOut}
          variant="danger"
          size="lg"
          fullWidth
          onPress={() => {
            void handleSignOut();
          }}
          testID="workspace-sign-out-button"
        />
      </ScrollView>

      <WorkspaceSwitcherSheet
        visible={switcherVisible}
        onClose={() => setSwitcherVisible(false)}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspace?.id ?? null}
        onSelect={(ws) => setActiveWorkspace(ws.id)}
      />

      <WorkspaceCrudModal
        visible={crudState.visible}
        mode={crudState.mode}
        workspace={activeWorkspace}
        ownedWorkspaceCount={ownedCount}
        onClose={() => setCrudState((prev) => ({ ...prev, visible: false }))}
        onCreated={(created) => {
          setActiveWorkspace(created.id);
          void queryClient.invalidateQueries({ queryKey: workspaceOpsKeys.workspaces });
        }}
        onUpdated={() => {
          void queryClient.invalidateQueries({ queryKey: workspaceOpsKeys.workspaces });
        }}
        onDeleted={(deletedId) => {
          const remaining = workspaces.filter((ws) => ws.id !== deletedId);
          setActiveWorkspace(remaining[0]?.id ?? null);
          void queryClient.invalidateQueries({ queryKey: workspaceOpsKeys.workspaces });
        }}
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
  userStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  heroWrap: {
    position: 'relative',
    width: '100%',
  },
  heroOverlay: {
    position: 'absolute',
    inset: 0,
    padding: SPACING.lg,
    justifyContent: 'space-between',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  heroRoleBacking: {
    borderRadius: RADIUS.micro,
  },
  heroCountsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
  quickActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  quickAction: {
    flex: 1,
    minHeight: 64,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.xs,
  },
  // Glyph overhang is not part of the measured width, so
  // these labels need spare width or the last glyph is cut off.
  quickActionLabel: {
    width: '100%',
  },
  navSubtitle: {
    paddingRight: 8,
  },
  sectionBlock: {
    gap: SPACING.xs,
  },
  sectionTitle: {
    paddingHorizontal: 4,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    minHeight: 62,
  },
  navIconWrap: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
