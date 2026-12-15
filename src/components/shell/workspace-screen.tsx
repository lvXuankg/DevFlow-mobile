import { useQuery } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import '@/i18n';
import { DawnHeroArtwork } from '@/components/illustrations';
import { TopAppBar } from '@/components/molecules';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Icon,
  type BadgeTone,
} from '@/components/ui';
import { authApi } from '@/lib/api-client';
import { API_BASE_URL } from '@/lib/env';
import { getErrorMessage } from '@/lib/error-messages';
import { queryKeys } from '@/lib/query-keys';
import { stompClient } from '@/lib/stomp-client';
import { useAuthStore } from '@/stores/auth-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DAWN_ARTWORK_PALETTE, RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { RealtimeConnectionStatus } from '@/types/realtime';

import { LocaleSelector, ThemeSelector } from './theme-locale-controls';

export interface WorkspaceShellScreenProps {
  onOpenDevKit?: () => void;
}

function getStompStatusTone(status: RealtimeConnectionStatus): BadgeTone {
  switch (status) {
    case 'connected':
      return 'success';
    case 'connecting':
    case 'reconnecting':
      return 'warning';
    case 'error':
      return 'danger';
    case 'idle':
      return 'neutral';
  }
}

function subscribeStompStatus(onStoreChange: () => void): () => void {
  return stompClient.subscribeStatus(() => {
    onStoreChange();
  });
}

function getStompStatusSnapshot(): RealtimeConnectionStatus {
  return stompClient.getStatus();
}

export function WorkspaceShellScreen({ onOpenDevKit }: WorkspaceShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();

  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const signOut = useAuthStore((state) => state.signOut);

  const activeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const setActiveWorkspace = useWorkspaceStore((state) => state.setActiveWorkspace);

  const stompStatus = useSyncExternalStore(
    subscribeStompStatus,
    getStompStatusSnapshot,
    getStompStatusSnapshot,
  );

  const healthQuery = useQuery({
    queryKey: queryKeys.auth.health(),
    queryFn: ({ signal }) => authApi.checkHealth(signal),
    retry: false,
  });

  const workspacesQuery = useQuery({
    queryKey: queryKeys.workspaces.list(),
    queryFn: ({ signal }) => authApi.getWorkspaces(signal),
    enabled: isAuthenticated,
    retry: false,
  });

  const isRefreshing = healthQuery.isFetching || workspacesQuery.isFetching;

  const handleRefresh = () => {
    void healthQuery.refetch();
    if (isAuthenticated) {
      void workspacesQuery.refetch();
    }
  };

  const stompBadgeLabel = (() => {
    switch (stompStatus) {
      case 'connected':
        return `STOMP · ${t('sync.online')}`;
      case 'connecting':
      case 'reconnecting':
        return `STOMP · ${t('sync.reconnecting')}`;
      case 'error':
        return `STOMP · ${t('sync.error')}`;
      case 'idle':
        return 'STOMP · idle';
    }
  })();

  const displayName = user?.fullName || user?.email || t('common.appName');
  const healthErrorText = healthQuery.isError
    ? getErrorMessage(healthQuery.error)
    : null;
  const workspacesErrorText = workspacesQuery.isError
    ? getErrorMessage(workspacesQuery.error)
    : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="triage"
        title={t('workspace.title')}
        rightActions={[
          {
            key: 'refresh',
            icon: 'Refresh',
            tone: 'secondary',
            accessibilityLabel: t('common.reload'),
            onPress: handleRefresh,
            testID: 'workspace-refresh-action',
          },
        ]}
        testID="workspace-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.heroCardWrapper}>
          <DawnHeroArtwork
            height={138}
            borderRadius={18}
            fade="left"
            testID="workspace-dawn-banner"
          />
          <View style={styles.heroBannerOverlay}>
            <View style={styles.heroUserRow}>
              <Avatar
                name={displayName}
                uri={user?.avatarUrl}
                size="lg"
                tone="indigo"
              />
              <View style={styles.heroUserMeta}>
                <AppText
                  variant="headingSmall"
                  color="#FFFFFF"
                  numberOfLines={1}>
                  {displayName}
                </AppText>
                {user?.email ? (
                  <AppText
                    selectable
                    variant="microCaption"
                    color={DAWN_ARTWORK_PALETTE.peakHighlightHero}
                    numberOfLines={1}>
                    {user.email}
                  </AppText>
                ) : null}
              </View>
            </View>

            <View style={styles.heroBadgesRow}>
              <Badge
                label={stompBadgeLabel}
                tone={getStompStatusTone(stompStatus)}
                size="sm"
                dot
                testID="workspace-stomp-badge"
              />
            </View>
          </View>
        </View>

        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <AppText variant="headingSmall" tone="primary">
            {t('workspace.profileAppearanceTitle')}
          </AppText>

          <View style={styles.controlBlock}>
            <AppText variant="labelSmall" tone="secondary">
              {t('common.theme')}
            </AppText>
            <ThemeSelector variant="cards" testIDPrefix="workspace-theme" />
          </View>

          <View style={styles.controlBlock}>
            <AppText variant="labelSmall" tone="secondary">
              {t('common.language')}
            </AppText>
            <LocaleSelector testIDPrefix="workspace-locale" />
          </View>
        </View>

        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <View style={styles.rowBetween}>
            <AppText variant="headingSmall" tone="primary">
              {t('workspace.backendHealthTitle')}
            </AppText>
            {healthQuery.isPending ? (
              <Badge label={t('common.loading')} tone="warning" size="sm" dot />
            ) : healthQuery.isSuccess ? (
              <Badge
                label={`${t('workspace.backendHealthy')} · ${healthQuery.data.status}`}
                tone="success"
                size="sm"
                dot
              />
            ) : (
              <Badge
                label={t('workspace.backendUnavailable')}
                tone="danger"
                size="sm"
                dot
              />
            )}
          </View>

          <View
            style={[
              styles.endpointBox,
              {
                backgroundColor: colors.bgSurfaceElevated,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <AppText variant="eyebrow" tone="muted">
              API ENDPOINT
            </AppText>
            <AppText selectable variant="monoCode" tone="primary">
              {API_BASE_URL}
            </AppText>
          </View>

          {healthErrorText ? (
            <AppText selectable variant="bodySmall" tone="danger">
              {healthErrorText}
            </AppText>
          ) : null}

          <View style={styles.rowBetween}>
            <AppText variant="cardTitle" tone="primary">
              {t('workspace.switchWorkspace')}
            </AppText>
            <Button
              label={t('common.reload')}
              variant="ghost"
              size="sm"
              leftIcon="Refresh"
              loading={isRefreshing}
              onPress={handleRefresh}
            />
          </View>

          {!isAuthenticated ? (
            <AppText variant="bodySmall" tone="muted">
              {t('errors.codes.AUTHENTICATION_REQUIRED')}
            </AppText>
          ) : workspacesQuery.isPending ? (
            <ActivityIndicator color={colors.brandPrimary} />
          ) : workspacesErrorText ? (
            <AppText selectable variant="bodySmall" tone="danger">
              {workspacesErrorText}
            </AppText>
          ) : (workspacesQuery.data?.length ?? 0) === 0 ? (
            <AppText variant="bodySmall" tone="muted">
              {t('common.empty')}
            </AppText>
          ) : (
            <View style={styles.workspaceList}>
              {workspacesQuery.data?.map((workspace) => {
                const isSelected = workspace.id === activeWorkspaceId;
                return (
                  <Pressable
                    key={workspace.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => setActiveWorkspace(workspace.id)}
                    style={[
                      styles.workspaceItem,
                      {
                        backgroundColor: colors.bgSurfaceElevated,
                        borderColor: isSelected
                          ? colors.brandPrimary
                          : colors.borderSubtle,
                      },
                    ]}>
                    <AppText variant="cardTitle" tone="primary" style={styles.flexOne}>
                      {workspace.name}
                    </AppText>
                    <Badge
                      label={workspace.role}
                      tone={isSelected ? 'brand' : 'neutral'}
                      size="sm"
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        <View
          style={[
            styles.card,
            shadows.card,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          {[
            { icon: 'Settings' as const, label: t('workspace.settingsTitle') },
            { icon: 'Users' as const, label: t('workspace.membersTitle') },
            { icon: 'GitHub' as const, label: t('workspace.githubConnectTitle') },
            { icon: 'ShieldCheck' as const, label: t('workspace.securityTitle') },
          ].map((entry) => (
            <View
              key={entry.label}
              style={[
                styles.menuRow,
                { borderBottomColor: colors.borderSubtle },
              ]}>
              <View style={styles.menuRowLeft}>
                <Icon name={entry.icon} size={18} color={colors.textSecondary} />
                <AppText variant="bodyMedium" tone="primary">
                  {entry.label}
                </AppText>
              </View>
              <Badge label={t('common.comingSoon')} tone="neutral" size="sm" />
            </View>
          ))}
        </View>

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
          label={t('auth.signOut')}
          variant="danger"
          size="lg"
          fullWidth
          onPress={() => {
            void signOut();
          }}
          testID="workspace-sign-out-button"
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING['2xl'],
    gap: SPACING.md,
  },
  heroCardWrapper: {
    position: 'relative',
    width: '100%',
  },
  heroBannerOverlay: {
    position: 'absolute',
    inset: 0,
    padding: SPACING.lg,
    justifyContent: 'space-between',
  },
  heroUserRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  heroUserMeta: {
    flex: 1,
    gap: 2,
  },
  heroBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  controlBlock: {
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  endpointBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  workspaceList: {
    gap: SPACING.sm,
  },
  workspaceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
    gap: SPACING.sm,
  },
  menuRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    flexShrink: 1,
  },
});
