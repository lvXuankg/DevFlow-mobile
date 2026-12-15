import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import '@/i18n';
import { TopAppBar } from '@/components/molecules';
import { AppText, Avatar, Badge, Icon } from '@/components/ui';
import { isValidDeepLinkResourceId } from '@/lib/deep-links';
import { useLocaleStore } from '@/stores/locale-store';
import {
  COMPONENT_RADIUS,
  FONT_FAMILIES,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';

export type TaskDetailTabKey = 'overview' | 'comments' | 'attachments' | 'devops';

const TASK_DETAIL_TABS: readonly {
  readonly key: TaskDetailTabKey;
  readonly labelKey:
    | 'taskDetail.tabs.overview'
    | 'taskDetail.tabs.comments'
    | 'taskDetail.tabs.attachments'
    | 'taskDetail.tabs.devops';
}[] = [
  { key: 'overview', labelKey: 'taskDetail.tabs.overview' },
  { key: 'comments', labelKey: 'taskDetail.tabs.comments' },
  { key: 'attachments', labelKey: 'taskDetail.tabs.attachments' },
  { key: 'devops', labelKey: 'taskDetail.tabs.devops' },
];

export interface TaskDetailShellScreenProps {
  taskId?: string;
  onClose?: () => void;
}

export function TaskDetailShellScreen({
  taskId,
  onClose,
}: TaskDetailShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<TaskDetailTabKey>('overview');

  const normalizedId = typeof taskId === 'string' ? taskId.trim() : '';
  const isValidId = normalizedId.length > 0 && isValidDeepLinkResourceId(normalizedId);

  const handleSelectTab = (nextTab: TaskDetailTabKey) => {
    if (nextTab !== activeTab && process.env.EXPO_OS !== 'web') {
      void Haptics.selectionAsync().catch(() => {});
    }
    setActiveTab(nextTab);
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={isValidId ? normalizedId : t('taskDetail.title')}
        onBack={onClose}
        backAccessibilityLabel={t('common.back')}
        rightActions={[
          {
            key: 'close',
            icon: 'X',
            tone: 'secondary',
            accessibilityLabel: t('common.close'),
            onPress: onClose,
            testID: 'task-detail-close-button',
          },
        ]}
        testID="task-detail-top-bar"
      />

      {!isValidId ? (
        <View style={styles.invalidContainer}>
          <View
            style={[
              styles.card,
              shadows.card,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <Icon name="AlertCircle" size={24} color={colors.dangerFg} />
            <AppText variant="headingSmall" tone="primary">
              {t('taskDetail.invalidTaskId')}
            </AppText>
          </View>
        </View>
      ) : (
        <ScrollView
          style={styles.flexOne}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.lg },
          ]}>
          <View
            accessibilityRole="tablist"
            testID="task-detail-tabs"
            style={[
              styles.tabBar,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            {TASK_DETAIL_TABS.map((tab) => {
              const isSelected = activeTab === tab.key;
              const label = t(tab.labelKey);

              return (
                <Pressable
                  key={tab.key}
                  accessibilityRole="tab"
                  accessibilityLabel={label}
                  accessibilityState={{ selected: isSelected }}
                  hitSlop={{ top: 4, bottom: 4, left: 0, right: 0 }}
                  onPress={() => handleSelectTab(tab.key)}
                  testID={`task-detail-tab-${tab.key}`}
                  style={({ pressed }) => [
                    styles.tabItem,
                    {
                      backgroundColor: isSelected
                        ? colors.bgSurfaceInteractive
                        : pressed
                          ? colors.bgSurfaceElevated
                          : 'transparent',
                    },
                  ]}>
                  <AppText
                    variant="microCaption"
                    color={isSelected ? colors.brandPrimary : colors.textSecondary}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                    style={styles.tabLabel}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {activeTab === 'overview' ? (
            <View
              testID="task-detail-panel-overview"
              style={[
                styles.card,
                shadows.card,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <View style={styles.metaRow}>
                <View
                  style={[
                    styles.keyPill,
                    { backgroundColor: colors.bgSurfaceInteractive },
                  ]}>
                  <AppText selectable variant="monoKey" tone="brand">
                    {normalizedId}
                  </AppText>
                </View>
                <Badge label={t('board.columns.inProgress')} tone="info" size="sm" dot />
                <Badge label={t('taskDetail.priority.high')} tone="warning" size="sm" />
                <Badge
                  label={t('taskDetail.storyPoints', { count: 5 })}
                  tone="violet"
                  size="sm"
                />
              </View>

              <AppText variant="displayMedium" tone="primary">
                {locale === 'en'
                  ? `Task ${normalizedId} workspace specification`
                  : `Chi tiết công việc ${normalizedId}`}
              </AppText>

              <AppText variant="bodyMedium" tone="secondary">
                {locale === 'en'
                  ? 'Full ETag optimistic locking, inline editing, and checklist sync will connect in Phase 3.'
                  : 'Chỉnh sửa trực tiếp, khóa lạc quan ETag và danh sách kiểm tra sẽ được kết nối tại Giai đoạn 3.'}
              </AppText>

              <View
                style={[
                  styles.metaGrid,
                  {
                    backgroundColor: colors.bgSurfaceElevated,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <View style={styles.metaLine}>
                  <Avatar name="Minh Anh" size="sm" tone="indigo" />
                  <AppText variant="bodySmall" tone="primary">
                    Minh Anh
                  </AppText>
                </View>
                <View style={styles.metaLine}>
                  <Icon name="Calendar" size={16} color={colors.textMuted} />
                  <AppText variant="bodySmall" tone="muted">
                    {t('taskDetail.dueDate', { date: '18/12' })}
                  </AppText>
                </View>
              </View>
            </View>
          ) : null}

          {activeTab === 'comments' ? (
            <View
              testID="task-detail-panel-comments"
              style={[
                styles.card,
                shadows.card,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <View style={styles.rowBetween}>
                <View style={styles.metaLine}>
                  <Icon name="MessageSquare" size={18} color={colors.brandPrimary} />
                  <AppText variant="headingSmall" tone="primary">
                    {t('taskDetail.tabs.comments')}
                  </AppText>
                </View>
                <Badge label={t('common.comingSoon')} tone="brand" size="sm" />
              </View>
              <AppText variant="bodySmall" tone="muted">
                {locale === 'en'
                  ? 'Threaded comments with @mentions and comment ETag concurrency control.'
                  : 'Thảo luận theo luồng với @mention và kiểm soát phiên bản ETag bình luận.'}
              </AppText>
            </View>
          ) : null}

          {activeTab === 'attachments' ? (
            <View
              testID="task-detail-panel-attachments"
              style={[
                styles.card,
                shadows.card,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <View style={styles.rowBetween}>
                <View style={styles.metaLine}>
                  <Icon name="Paperclip" size={18} color={colors.brandCyan} />
                  <AppText variant="headingSmall" tone="primary">
                    {t('taskDetail.tabs.attachments')}
                  </AppText>
                </View>
                <Badge label="10 MB max" tone="info" size="sm" />
              </View>
              <AppText variant="bodySmall" tone="muted">
                {locale === 'en'
                  ? '3-step presigned S3 upload pipeline with progress tracking and cancellation is ready in M-002.'
                  : 'Hạ tầng tải tệp S3 3 bước (presign, PUT trực tiếp, xác nhận) đã sẵn sàng từ M-002.'}
              </AppText>
            </View>
          ) : null}

          {activeTab === 'devops' ? (
            <View
              testID="task-detail-panel-devops"
              style={[
                styles.card,
                shadows.card,
                {
                  backgroundColor: colors.bgSurface,
                  borderColor: colors.borderSubtle,
                },
              ]}>
              <View style={styles.rowBetween}>
                <View style={styles.metaLine}>
                  <Icon name="GitPullRequest" size={18} color={colors.brandViolet} />
                  <AppText variant="headingSmall" tone="primary">
                    {t('taskDetail.tabs.devops')}
                  </AppText>
                </View>
                <Badge label="PR #48" tone="violet" size="sm" icon="GitMerge" />
              </View>
              <View style={styles.metaRow}>
                <Badge
                  label={locale === 'en' ? 'CI Passed' : 'CI đạt'}
                  tone="success"
                  size="md"
                  icon="CheckCircle"
                />
                <Badge
                  label={`feature/${normalizedId.toLowerCase()}`}
                  tone="neutral"
                  size="md"
                  icon="GitBranch"
                />
              </View>
            </View>
          ) : null}
        </ScrollView>
      )}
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
  invalidContainer: {
    padding: SPACING.lg,
  },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  tabBar: {
    width: '100%',
    height: 44,
    borderRadius: COMPONENT_RADIUS.switcher,
    padding: SPACING.xs,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xxs,
  },
  tabItem: {
    flex: 1,
    minWidth: 0,
    height: 36,
    borderRadius: COMPONENT_RADIUS.pill,
    paddingHorizontal: SPACING.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    textAlign: 'center',
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  keyPill: {
    borderRadius: RADIUS.micro,
    paddingVertical: 3,
    paddingHorizontal: SPACING.sm,
  },
  metaGrid: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
});
