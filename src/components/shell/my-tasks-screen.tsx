import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import '@/i18n';
import { TaskListRow, TopAppBar } from '@/components/molecules';
import { Badge, type BadgeTone } from '@/components/ui';
import { useLocaleStore } from '@/stores/locale-store';
import { SPACING, useDevFlowTheme } from '@/theme';

type MyTasksScope = 'assigned' | 'dueSoon' | 'overdue';

interface SampleMyTask {
  readonly taskKey: string;
  readonly titleVi: string;
  readonly titleEn: string;
  readonly statusKey: 'board.columns.todo' | 'board.columns.inProgress' | 'board.columns.inReview';
  readonly statusTone: BadgeTone;
  readonly priorityKey:
    | 'taskDetail.priority.medium'
    | 'taskDetail.priority.high'
    | 'taskDetail.priority.urgent';
  readonly priorityTone: BadgeTone;
  readonly dueDate: string;
  readonly isOverdue: boolean;
  readonly assigneeName: string;
  readonly assigneeTone: 'indigo' | 'sky' | 'emerald';
}

const SAMPLE_MY_TASKS: readonly SampleMyTask[] = [
  {
    taskKey: 'DEV-101',
    titleVi: 'Hoàn thiện khung 4 tab và deep link devflow://',
    titleEn: 'Wire 4-tab navigation shell and devflow:// deep links',
    statusKey: 'board.columns.inProgress',
    statusTone: 'info',
    priorityKey: 'taskDetail.priority.high',
    priorityTone: 'warning',
    dueDate: '18/12',
    isOverdue: false,
    assigneeName: 'Minh Anh',
    assigneeTone: 'indigo',
  },
  {
    taskKey: 'DEV-104',
    titleVi: 'Xử lý xung đột ETag HTTP 412 khi lưu thẻ việc',
    titleEn: 'Handle HTTP 412 ETag conflict banner on task save',
    statusKey: 'board.columns.inReview',
    statusTone: 'violet',
    priorityKey: 'taskDetail.priority.urgent',
    priorityTone: 'danger',
    dueDate: '15/12',
    isOverdue: true,
    assigneeName: 'Xuân Lê',
    assigneeTone: 'emerald',
  },
  {
    taskKey: 'DEV-108',
    titleVi: 'Kiểm thử STOMP reconnect khi quay lại ứng dụng',
    titleEn: 'Verify STOMP reconnect on app foreground resume',
    statusKey: 'board.columns.todo',
    statusTone: 'neutral',
    priorityKey: 'taskDetail.priority.medium',
    priorityTone: 'info',
    dueDate: '20/12',
    isOverdue: false,
    assigneeName: 'Hoàng Nam',
    assigneeTone: 'sky',
  },
];

export interface MyTasksShellScreenProps {
  onOpenTask?: (taskId: string) => void;
  onOpenNotifications?: () => void;
}

export function MyTasksShellScreen({
  onOpenTask,
  onOpenNotifications,
}: MyTasksShellScreenProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const [scope, setScope] = useState<MyTasksScope>('assigned');

  const scopeLabels: Record<MyTasksScope, string> = {
    assigned: t('myTasks.assignedToMe'),
    dueSoon: t('myTasks.dueSoon'),
    overdue: t('myTasks.overdue'),
  };

  const cycleScope = () => {
    setScope((current) =>
      current === 'assigned'
        ? 'dueSoon'
        : current === 'dueSoon'
          ? 'overdue'
          : 'assigned',
    );
  };

  const visibleTasks =
    scope === 'overdue'
      ? SAMPLE_MY_TASKS.filter((item) => item.isOverdue)
      : SAMPLE_MY_TASKS;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="triage"
        title={t('myTasks.title')}
        filterLabel={`${scopeLabels[scope]} ▾`}
        onPressFilter={cycleScope}
        unreadCount={2}
        onPressNotifications={onOpenNotifications}
        testID="my-tasks-top-bar"
      />

      <ScrollView
        style={styles.flexOne}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.summaryRow}>
          <Badge
            label={`${t('myTasks.assignedToMe')} (${SAMPLE_MY_TASKS.length})`}
            tone={scope === 'assigned' ? 'brand' : 'neutral'}
            size="md"
          />
          <Badge
            label={`${t('myTasks.overdue')} (1)`}
            tone={scope === 'overdue' ? 'danger' : 'warning'}
            size="md"
            dot
          />
        </View>

        <View style={styles.listStack}>
          {visibleTasks.map((task) => {
            const baseDue = t('taskDetail.dueDate', { date: task.dueDate });
            const subtitle = task.isOverdue
              ? `${baseDue} · ${t('taskDetail.overdueTag')}`
              : baseDue;

            return (
              <TaskListRow
                key={task.taskKey}
                taskKey={task.taskKey}
                title={locale === 'en' ? task.titleEn : task.titleVi}
                statusLabel={t(task.statusKey)}
                statusTone={task.statusTone}
                priorityLabel={t(task.priorityKey)}
                priorityTone={task.priorityTone}
                subtitle={subtitle}
                isOverdue={task.isOverdue}
                assignee={{
                  name: task.assigneeName,
                  tone: task.assigneeTone,
                }}
                onPress={() => onOpenTask?.(task.taskKey)}
                testID={`my-tasks-row-${task.taskKey}`}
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
  summaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  listStack: {
    gap: SPACING.sm,
  },
});
