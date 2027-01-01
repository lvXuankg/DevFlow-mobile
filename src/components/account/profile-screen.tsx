import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalDialogShell, TopAppBar } from '@/components/molecules';
import { LocaleSelector } from '@/components/shell/locale-selector';
import { AppText, Avatar, Badge, Button, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { accountApi, accountQueryKeys } from '@/lib/account-api';
import { getErrorMessage } from '@/lib/error-messages';
import { runGitHubAccountFlow } from '@/lib/github-account-flow';
import { ApiError } from '@/lib/problem-detail';
import { queryClient } from '@/lib/query-client';
import { workspaceOpsApi, workspaceOpsKeys } from '@/lib/workspace-ops-api';
import { useAuthStore } from '@/stores/auth-store';
import {
  RADIUS,
  SPACING,
  useDevFlowTheme,
  type ThemePreference,
} from '@/theme';

import { DeleteAccountModal } from './delete-account-modal';
import { EditProfileModal, type EditProfileModalTab } from './edit-profile-modal';

interface ThemeCardOption {
  value: ThemePreference;
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
}

const THEME_PREVIEW_OPTIONS: readonly ThemeCardOption[] = [
  {
    value: 'system',
    previewBg: '#161A20',
    previewSurface: '#F6F7F8',
    previewAccent: '#FFD369',
  },
  {
    value: 'light',
    previewBg: '#F6F7F8',
    previewSurface: '#FFFFFF',
    previewAccent: '#775200',
  },
  {
    value: 'dark',
    previewBg: '#161A20',
    previewSurface: '#222831',
    previewAccent: '#FFD369',
  },
];

export function ProfileScreen() {
  const { colors, shadows, preference, setPreference } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const copy = useWorkspaceAccountCopy();
  const { t } = useTranslation();

  const authUser = useAuthStore((state) => state.user);

  const [editModal, setEditModal] = useState<{
    visible: boolean;
    tab: EditProfileModalTab;
  }>({ visible: false, tab: 'profile' });
  const [unlinkConfirmVisible, setUnlinkConfirmVisible] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [linkingGithub, setLinkingGithub] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'info' | 'danger';
    text: string;
  } | null>(null);

  const meQuery = useQuery({
    queryKey: accountQueryKeys.me,
    queryFn: ({ signal }) => accountApi.getCurrentUser(signal),
    retry: false,
  });

  const signInMethodsQuery = useQuery({
    queryKey: accountQueryKeys.signInMethods,
    queryFn: ({ signal }) => accountApi.getSignInMethods(signal),
    retry: false,
  });

  const workspacesQuery = useQuery({
    queryKey: workspaceOpsKeys.workspaces,
    queryFn: ({ signal }) => workspaceOpsApi.listWorkspaces(signal),
    retry: false,
  });

  const blockingQuery = useQuery({
    queryKey: accountQueryKeys.blockingWorkspaces,
    queryFn: ({ signal }) =>
      accountApi.fetchOwnedBlockingWorkspaces(workspacesQuery.data ?? [], signal),
    enabled: Boolean(workspacesQuery.data),
    retry: false,
  });

  const user = meQuery.data ?? authUser;
  const methods = signInMethodsQuery.data;
  const hasPassword = methods?.hasPassword ?? true;
  const hasGithub = Boolean(methods?.github);
  const methodCount = (hasPassword ? 1 : 0) + (hasGithub ? 1 : 0);
  const isLastMethod = Boolean(methods) && methodCount <= 1;
  const cannotUnlinkGithub = !hasGithub || !hasPassword || isLastMethod;

  const handleLinkGithub = async () => {
    setLinkingGithub(true);
    setFeedback(null);
    try {
      const result = await runGitHubAccountFlow('LINK');
      if (result.status === 'cancelled') {
        setFeedback({ tone: 'info', text: copy.profile.githubFlowCancelled });
        return;
      }
      setFeedback({ tone: 'success', text: copy.profile.linkSuccess });
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.signInMethods });
    } catch (error) {
      setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? copy.common.retry });
    } finally {
      setLinkingGithub(false);
    }
  };

  const handleUnlinkGithub = async () => {
    setUnlinking(true);
    setFeedback(null);
    try {
      await accountApi.unlinkGitHubIdentity();
      setUnlinkConfirmVisible(false);
      setFeedback({ tone: 'success', text: copy.profile.unlinkSuccess });
      void queryClient.invalidateQueries({ queryKey: accountQueryKeys.signInMethods });
    } catch (error) {
      setUnlinkConfirmVisible(false);
      if (error instanceof ApiError && error.code === 'LAST_SIGN_IN_METHOD') {
        setFeedback({ tone: 'danger', text: copy.profile.lockoutGuardWarning });
      } else {
        setFeedback({ tone: 'danger', text: getErrorMessage(error) ?? copy.common.retry });
      }
    } finally {
      setUnlinking(false);
    }
  };

  const themeLabel = (value: ThemePreference) => {
    switch (value) {
      case 'system':
        return copy.profile.themeSystem;
      case 'light':
        return copy.profile.themeLight;
      case 'dark':
        return copy.profile.themeDark;
    }
  };

  const displayName = user?.fullName || user?.email || 'DevFlow';

  const pullRefresh = usePullRefresh(meQuery.isRefetching || signInMethodsQuery.isRefetching, () => {
    void meQuery.refetch();
    void signInMethodsQuery.refetch();
    void workspacesQuery.refetch();
  });

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.profile.title}
        onBack={() => router.back()}
        testID="profile-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        <View
          testID="profile-identity-card"
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <View style={styles.profileRow}>
            <Avatar name={displayName} uri={user?.avatarUrl} size="lg" tone="indigo" />
            <View style={styles.flexOne}>
              <AppText variant="headingSmall" tone="primary" numberOfLines={1}>
                {displayName}
              </AppText>
              {user?.email ? (
                <AppText selectable variant="bodySmall" tone="muted">
                  {user.email}
                </AppText>
              ) : null}
              <View style={styles.badgeLine}>
                <Badge
                  label={copy.profile.verifiedBadge}
                  tone="success"
                  icon="CheckCircle"
                  size="sm"
                  testID="profile-verified-badge"
                />
              </View>
            </View>
            <Button
              label={copy.profile.editProfileCta}
              variant="secondary"
              size="sm"
              onPress={() => setEditModal({ visible: true, tab: 'profile' })}
              testID="profile-edit-button"
            />
          </View>
        </View>

        {feedback ? (
          <View
            testID="profile-feedback-banner"
            style={[
              styles.noticeBox,
              {
                backgroundColor:
                  feedback.tone === 'success'
                    ? colors.successBg
                    : feedback.tone === 'info'
                      ? colors.infoBg
                      : colors.dangerBg,
                borderColor:
                  feedback.tone === 'success'
                    ? colors.successFg
                    : feedback.tone === 'info'
                      ? colors.infoFg
                      : colors.dangerFg,
              },
            ]}>
            <AppText
              variant="bodySmall"
              color={
                feedback.tone === 'success'
                  ? colors.successFg
                  : feedback.tone === 'info'
                    ? colors.infoFg
                    : colors.dangerFg
              }>
              {feedback.text}
            </AppText>
          </View>
        ) : null}

        <View
          testID="profile-signin-methods-card"
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <AppText variant="headingSmall" tone="primary">
            {copy.profile.signInMethodsTitle}
          </AppText>

          {signInMethodsQuery.isPending ? (
            <ActivityIndicator color={colors.brandPrimary} />
          ) : (
            <View style={styles.methodsList}>
              <View
                style={[
                  styles.methodRow,
                  { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
                ]}>
                <Icon name="Lock" size={18} color={colors.brandPrimary} />
                <View style={styles.flexOne}>
                  <AppText variant="cardTitle" tone="primary">
                    {copy.profile.passwordLabel}
                  </AppText>
                  <AppText variant="microCaption" tone="muted">
                    {hasPassword ? copy.profile.passwordSet : copy.profile.passwordUnset}
                  </AppText>
                </View>
                <Button
                  label={copy.profile.changePasswordCta}
                  variant="secondary"
                  size="sm"
                  onPress={() => setEditModal({ visible: true, tab: 'password' })}
                  testID="profile-change-password-button"
                />
              </View>

              <View style={styles.methodRow}>
                <Icon name="GitHub" size={18} color={colors.textPrimary} />
                <View style={styles.flexOne}>
                  <AppText variant="cardTitle" tone="primary">
                    {copy.profile.githubLabel}
                  </AppText>
                  <AppText variant="microCaption" tone="muted">
                    {methods?.github
                      ? `@${methods.github.login}`
                      : copy.profile.githubNotLinked}
                  </AppText>
                </View>
                {methods?.github ? (
                  <Button
                    label={copy.profile.unlinkGithubCta}
                    variant="danger"
                    size="sm"
                    disabled={cannotUnlinkGithub}
                    onPress={() => setUnlinkConfirmVisible(true)}
                    testID="profile-github-unlink-button"
                  />
                ) : (
                  <Button
                    label={copy.profile.linkGithubCta}
                    variant="secondary"
                    size="sm"
                    loading={linkingGithub}
                    onPress={() => {
                      void handleLinkGithub();
                    }}
                    testID="profile-github-link-button"
                  />
                )}
              </View>

              {isLastMethod ? (
                <View
                  testID="profile-lockout-guard-warning"
                  style={[
                    styles.noticeBox,
                    { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
                  ]}>
                  <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
                  <AppText
                    variant="bodySmall"
                    color={colors.warningFg}
                    style={styles.flexOne}>
                    {copy.profile.lockoutGuardWarning}
                  </AppText>
                </View>
              ) : null}
            </View>
          )}
        </View>

        <View
          testID="profile-theme-card"
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <AppText variant="headingSmall" tone="primary">
            {copy.profile.themeTitle}
          </AppText>
          <View accessibilityRole="radiogroup" style={styles.themeRow}>
            {THEME_PREVIEW_OPTIONS.map((option) => {
              const selected = preference === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    void setPreference(option.value);
                  }}
                  testID={`profile-theme-${option.value}`}
                  style={[
                    styles.themeCard,
                    {
                      backgroundColor: colors.bgSurfaceElevated,
                      borderColor: selected ? colors.brandPrimary : colors.borderSubtle,
                      borderWidth: selected ? 1.5 : 1,
                    },
                  ]}>
                  <View
                    style={[
                      styles.previewSwatch,
                      {
                        backgroundColor: option.previewBg,
                        borderColor: colors.borderSubtle,
                      },
                    ]}>
                    <View
                      style={[
                        styles.previewBar,
                        { backgroundColor: option.previewSurface },
                      ]}
                    />
                    <View
                      style={[
                        styles.previewAccent,
                        { backgroundColor: option.previewAccent },
                      ]}
                    />
                  </View>
                  <AppText
                    variant="microCaption"
                    tone={selected ? 'brand' : 'secondary'}
                    numberOfLines={2}
                    style={styles.themeLabel}>
                    {themeLabel(option.value)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View
          testID="profile-language-card"
          style={[
            styles.card,
            shadows.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <AppText variant="headingSmall" tone="primary">
            {t('common.language')}
          </AppText>
          <LocaleSelector testIDPrefix="profile-locale" />
        </View>

        <View
          testID="profile-gdpr-danger-zone"
          style={[
            styles.dangerCard,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <AppText variant="eyebrow" color={colors.dangerFg}>
            {copy.profile.dangerZoneEyebrow}
          </AppText>
          <AppText variant="bodySmall" tone="secondary">
            {copy.profile.dangerZoneDesc}
          </AppText>
          <Button
            label={copy.profile.deleteAccountCta}
            variant="danger"
            size="md"
            fullWidth
            leftIcon="Trash"
            onPress={() => setDeleteModalVisible(true)}
            testID="profile-delete-account-button"
          />
        </View>
      </ScrollView>

      <EditProfileModal
        visible={editModal.visible}
        initialTab={editModal.tab}
        user={user}
        hasPassword={hasPassword}
        onClose={() => setEditModal((prev) => ({ ...prev, visible: false }))}
        onUpdated={(kind) => {
          setFeedback({
            tone: 'success',
            text: kind === 'password' ? copy.profile.passwordUpdated : copy.profile.profileUpdated,
          });
        }}
      />

      <ModalDialogShell
        visible={unlinkConfirmVisible}
        onCancel={() => setUnlinkConfirmVisible(false)}
        onConfirm={() => {
          void handleUnlinkGithub();
        }}
        title={copy.profile.unlinkConfirmTitle}
        body={copy.profile.unlinkConfirmBody}
        tone="danger"
        cancelLabel={copy.common.cancel}
        confirmLabel={copy.profile.unlinkGithubCta}
        confirmLoading={unlinking}
        testID="profile-unlink-confirm-dialog"
      />

      <DeleteAccountModal
        visible={deleteModalVisible}
        hasPassword={hasPassword}
        blockingWorkspaces={blockingQuery.data ?? []}
        onClose={() => setDeleteModalVisible(false)}
        onRefreshBlockers={() => {
          void blockingQuery.refetch();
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
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  badgeLine: {
    marginTop: 4,
  },
  methodsList: {
    gap: SPACING.sm,
  },
  methodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  themeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  themeCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: SPACING.xs,
    alignItems: 'center',
  },
  previewSwatch: {
    width: '100%',
    height: 40,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    padding: 5,
    justifyContent: 'space-between',
  },
  previewBar: {
    width: '72%',
    height: 10,
    borderRadius: 4,
  },
  previewAccent: {
    width: '40%',
    height: 6,
    borderRadius: RADIUS.full,
  },
  themeLabel: {
    textAlign: 'center',
  },
  dangerCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
});
