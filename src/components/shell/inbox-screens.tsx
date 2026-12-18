import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  NotificationCard,
  TopAppBar,
  type NotificationCardType,
} from '@/components/molecules';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { formatRelativeTime } from '@/i18n';
import { useLocaleStore } from '@/stores/locale-store';
import {
  DAWN_SPOTLIGHT_COLORS,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';

type InboxFilterKey = 'all' | 'unread' | 'mentions';

interface SampleInboxNotification {
  readonly id: string;
  readonly type: NotificationCardType;
  readonly taskId: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly bodyVi: string;
  readonly bodyEn: string;
  readonly minutesAgo: number;
  readonly unread: boolean;
}

const SAMPLE_NOTIFICATIONS: readonly SampleInboxNotification[] = [
  {
    id: 'notif-1',
    type: 'ci_fail',
    taskId: 'DEV-104',
    titleVi: 'CI thất bại trên nhánh fix/etag-sync',
    titleEn: 'CI failed on branch fix/etag-sync',
    bodyVi: '2 bài kiểm thử optimistic locking bị lỗi trong workflow Android CI.',
    bodyEn: '2 optimistic locking tests failed in Android CI workflow.',
    minutesAgo: 4,
    unread: true,
  },
  {
    id: 'notif-2',
    type: 'mention',
    taskId: 'DEV-101',
    titleVi: 'Minh Anh đã nhắc đến bạn',
    titleEn: 'Minh Anh mentioned you',
    bodyVi: '@ban kiểm tra giúp luồng chuyển tab và deep link devflow://boards nhé.',
    bodyEn: '@you please review the tab shell and devflow://boards deep link flow.',
    minutesAgo: 18,
    unread: true,
  },
  {
    id: 'notif-3',
    type: 'pr',
    taskId: 'DEV-108',
    titleVi: 'PR #48 đã sẵn sàng duyệt',
    titleEn: 'PR #48 is ready for review',
    bodyVi: 'Hoàn thiện STOMP reconnect và đồng bộ hàng đợi khi mở lại ứng dụng.',
    bodyEn: 'Completed STOMP reconnect and foreground resync queue.',
    minutesAgo: 65,
    unread: false,
  },
];

export interface InboxShellScreenProps {
  onOpenNotifications?: () => void;
  onOpenTask?: (taskId: string) => void;
}

export function InboxShellScreen({
  onOpenNotifications,
  onOpenTask,
}: InboxShellScreenProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const [filter, setFilter] = useState<InboxFilterKey>('all');
  const [referenceNowMs] = useState(() => Date.now());

  const unreadCount = useMemo(
    () => SAMPLE_NOTIFICATIONS.filter((item) => item.unread).length,
    [],
  );

  const filteredItems = useMemo(() => {
    if (filter === 'unread') {
      return SAMPLE_NOTIFICATIONS.filter((item) => item.unread);
    }
    if (filter === 'mentions') {
      return SAMPLE_NOTIFICATIONS.filter((item) => item.type === 'mention');
    }
    return SAMPLE_NOTIFICATIONS;
  }, [filter]);

  const filterLabels: Record<InboxFilterKey, string> = {
    all: t('inbox.filterAll'),
    unread: t('inbox.filterUnread'),
    mentions: t('inbox.filterMentions'),
  };

  const cycleFilter = () => {
    setFilter((current) =>
      current === 'all' ? 'unread' : current === 'unread' ? 'mentions' : 'all',
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="triage"
        title={t('inbox.title')}
        filterLabel={`${filterLabels[filter]} ▾`}
        onPressFilter={cycleFilter}
        unreadCount={unreadCount}
        onPressNotifications={onOpenNotifications}
        testID="inbox-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.filterRow}>
          {(['all', 'unread', 'mentions'] as const).map((key) => {
            const isSelected = filter === key;
            return (
              <Pressable
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isSelected }}
                onPress={() => setFilter(key)}
                testID={`inbox-filter-${key}`}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : colors.bgSurface,
                    borderColor: isSelected
                      ? colors.brandPrimary
                      : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="labelSmall"
                  tone={isSelected ? 'brand' : 'secondary'}>
                  {filterLabels[key]}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <View
          testID="inbox-risk-spotlight"
          style={[
            styles.spotlightCard,
            shadows.card,
            { backgroundColor: DAWN_SPOTLIGHT_COLORS.background },
          ]}>
          <View style={styles.spotlightHeader}>
            <View style={styles.spotlightTitleRow}>
              <Icon
                name="AlertTriangle"
                size={16}
                color={DAWN_SPOTLIGHT_COLORS.foreground}
              />
              <AppText variant="cardTitle" color={DAWN_SPOTLIGHT_COLORS.foreground}>
                {t('inbox.riskSpotlightTitle')}
              </AppText>
            </View>
            <AppText variant="monoKey" color={DAWN_SPOTLIGHT_COLORS.foreground}>
              DEV-104
            </AppText>
          </View>
          <AppText variant="bodySmall" color={DAWN_SPOTLIGHT_COLORS.foreground}>
            {locale === 'en'
              ? '1 high-priority task has failing CI checks ahead of sprint review.'
              : '1 công việc ưu tiên cao đang có lỗi CI trước buổi duyệt sprint.'}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('taskDetail.title')}
            onPress={() => onOpenTask?.('DEV-104')}
            testID="inbox-spotlight-cta"
            style={({ pressed }) => [
              styles.spotlightButton,
              {
                backgroundColor: DAWN_SPOTLIGHT_COLORS.ctaBackground,
                opacity: pressed ? 0.85 : 1,
              },
            ]}>
            <AppText
              variant="labelSmall"
              color={DAWN_SPOTLIGHT_COLORS.ctaForeground}>
              {t('taskDetail.title')}
            </AppText>
            <Icon
              name="ArrowRight"
              size={14}
              color={DAWN_SPOTLIGHT_COLORS.ctaForeground}
            />
          </Pressable>
        </View>

        <View style={styles.sectionHeader}>
          <AppText variant="headingSmall" tone="primary">
            {t('inbox.notificationsTitle')}
          </AppText>
          <Badge
            label={t('common.unreadCount', { count: unreadCount })}
            tone="brand"
            size="sm"
          />
        </View>

        <View style={styles.listStack}>
          {filteredItems.map((item) => {
            const relative = formatRelativeTime(
              new Date(referenceNowMs - item.minutesAgo * 60_000),
              locale,
              referenceNowMs,
            );
            return (
              <NotificationCard
                key={item.id}
                type={item.type}
                title={locale === 'en' ? item.titleEn : item.titleVi}
                body={locale === 'en' ? item.bodyEn : item.bodyVi}
                meta={`${item.taskId} · ${relative}`}
                unread={item.unread}
                onPress={() => onOpenTask?.(item.taskId)}
                testID={`inbox-notification-${item.id}`}
              />
            );
          })}
        </View>

        <Button
          label={t('inbox.notificationsTitle')}
          variant="secondary"
          size="md"
          leftIcon="Bell"
          rightIcon="ChevronRight"
          fullWidth
          onPress={onOpenNotifications}
          testID="inbox-open-notifications-button"
        />
      </ScrollView>
    </View>
  );
}

export interface NotificationsShellScreenProps {
  onBack?: () => void;
  onOpenTask?: (taskId: string) => void;
}

export function NotificationsShellScreen({
  onBack,
  onOpenTask,
}: NotificationsShellScreenProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const [readIds, setReadIds] = useState<ReadonlySet<string>>(new Set());
  const [referenceNowMs] = useState(() => Date.now());

  const unreadCount = SAMPLE_NOTIFICATIONS.filter(
    (item) => item.unread && !readIds.has(item.id),
  ).length;

  const markAllRead = () => {
    setReadIds(new Set(SAMPLE_NOTIFICATIONS.map((item) => item.id)));
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={t('inbox.notificationsTitle')}
        onBack={onBack}
        backAccessibilityLabel={t('common.back')}
        rightActions={[
          {
            key: 'mark-read',
            icon: 'Check',
            tone: 'brand',
            accessibilityLabel: t('inbox.markAllRead'),
            disabled: unreadCount === 0,
            onPress: markAllRead,
            testID: 'notifications-mark-all-read',
          },
        ]}
        testID="notifications-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.sectionHeader}>
          <Badge
            label={t('common.unreadCount', { count: unreadCount })}
            tone={unreadCount > 0 ? 'brand' : 'neutral'}
            size="md"
            dot={unreadCount > 0}
          />
          {unreadCount > 0 ? (
            <Button
              label={t('inbox.markAllRead')}
              variant="ghost"
              size="sm"
              onPress={markAllRead}
            />
          ) : null}
        </View>

        <View style={styles.listStack}>
          {SAMPLE_NOTIFICATIONS.map((item) => {
            const isUnread = item.unread && !readIds.has(item.id);
            const relative = formatRelativeTime(
              new Date(referenceNowMs - item.minutesAgo * 60_000),
              locale,
              referenceNowMs,
            );
            return (
              <NotificationCard
                key={item.id}
                type={item.type}
                title={locale === 'en' ? item.titleEn : item.titleVi}
                body={locale === 'en' ? item.bodyEn : item.bodyVi}
                meta={`${item.taskId} · ${relative}`}
                unread={isUnread}
                onPress={() => {
                  setReadIds((prev) => new Set([...prev, item.id]));
                  onOpenTask?.(item.taskId);
                }}
                testID={`notifications-item-${item.id}`}
              />
            );
          })}
        </View>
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
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  spotlightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  spotlightTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  spotlightButton: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginTop: SPACING.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  listStack: {
    gap: SPACING.sm,
  },
});
