import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAgileBoardContext } from '@/components/agile/use-agile-board-context';
import {
  formatShortTimestamp,
  inferCadencePreset,
} from '@/components/automation/automation-helpers';
import { ExecutionLogSheet } from '@/components/automation/execution-log-sheet';
import {
  RecurringScheduleEditorSheet,
  type RecurringSubmitPayload,
} from '@/components/automation/recurring-schedule-editor-sheet';
import {
  RuleBuilderSheet,
  type RuleBuilderSubmitPayload,
} from '@/components/automation/rule-builder-sheet';
import {
  TaskTemplateEditorSheet,
  type TaskTemplateSubmitPayload,
} from '@/components/automation/task-template-editor-sheet';
import {
  BoardSubNav,
  BottomSheetShell,
  ModalDialogShell,
  SwipeNavigator,
  TopAppBar,
} from '@/components/molecules';
import {
  AppText,
  Badge,
  Button,
  Icon,
  ToggleSwitch,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { resolveAgileErrorMessage, useAgileCopy } from '@/i18n/agile-copy';
import { useEnumLabels } from '@/i18n/enum-labels';
import { agileQueryKeys } from '@/lib/agile-query-keys';
import { automationApi } from '@/lib/automation-api';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme';
import { RADIUS, SPACING } from '@/theme/tokens';
import {
  AUTOMATION_LIMITS,
  type AutomationSubTab,
  type BoardAutomationRuleResponse,
  type RecurringTaskResponse,
  type TaskTemplateResponse,
} from '@/types/automation';

export interface AutomationScreenProps {
  boardId?: string;
}

const SUB_TABS: readonly AutomationSubTab[] = ['rules', 'templates', 'recurring'];

/** `SCR-23` Board Automation Rules, Task Templates & Recurring Tasks screen. */
export function AutomationScreen({ boardId }: AutomationScreenProps) {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const locale = useLocaleStore((s) => s.locale);
  const copy = useAgileCopy();
  const enumLabels = useEnumLabels();

  const ctx = useAgileBoardContext(boardId);
  const effectiveBoardId = ctx.effectiveBoardId;
  const canEdit = ctx.canManageAutomation;

  const [subTab, setSubTab] = useState<AutomationSubTab>('rules');
  const [banner, setBanner] = useState<{
    tone: 'success' | 'warning' | 'danger' | 'info';
    message: string;
  } | null>(null);

  const [ruleBuilderOpen, setRuleBuilderOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<BoardAutomationRuleResponse | null>(null);
  const [ruleFormError, setRuleFormError] = useState<string | null>(null);
  const [executionLogOpen, setExecutionLogOpen] = useState(false);

  const [templateEditorOpen, setTemplateEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<TaskTemplateResponse | null>(null);
  const [templateFormError, setTemplateFormError] = useState<string | null>(null);
  const [instantiateTemplate, setInstantiateTemplate] =
    useState<TaskTemplateResponse | null>(null);

  const [recurringEditorOpen, setRecurringEditorOpen] = useState(false);
  const [editingRecurring, setEditingRecurring] = useState<RecurringTaskResponse | null>(null);
  const [recurringFormError, setRecurringFormError] = useState<string | null>(null);

  const [deleteConfirm, setDeleteConfirm] = useState<
    | { kind: 'rule'; id: string; label: string }
    | { kind: 'template'; id: string; label: string }
    | { kind: 'recurring'; id: string; label: string }
    | null
  >(null);

  const rulesQuery = useQuery<BoardAutomationRuleResponse[]>({
    queryKey: effectiveBoardId
      ? agileQueryKeys.automation.rules(effectiveBoardId)
      : ['boards', '__none__', 'automation-rules'],
    queryFn: ({ signal }) => automationApi.listAutomationRules(effectiveBoardId!, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const templatesQuery = useQuery<TaskTemplateResponse[]>({
    queryKey: effectiveBoardId
      ? agileQueryKeys.automation.templates(effectiveBoardId)
      : ['boards', '__none__', 'task-templates'],
    queryFn: ({ signal }) => automationApi.listTaskTemplates(effectiveBoardId!, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const recurringQuery = useQuery<RecurringTaskResponse[]>({
    queryKey: effectiveBoardId
      ? agileQueryKeys.automation.recurring(effectiveBoardId)
      : ['boards', '__none__', 'recurring-tasks'],
    queryFn: ({ signal }) => automationApi.listRecurringTasks(effectiveBoardId!, signal),
    enabled: Boolean(effectiveBoardId),
  });

  const rules = rulesQuery.data ?? [];
  const templates = templatesQuery.data ?? [];
  const recurring = recurringQuery.data ?? [];

  const handleMutationError = (error: unknown, setFormError?: (msg: string) => void) => {
    const msg =
      error instanceof ApiError && error.status === 403
        ? copy.automation.forbiddenToast
        : resolveAgileErrorMessage(error, locale);
    if (!msg) return;
    if (setFormError) {
      setFormError(msg);
    } else {
      setBanner({ tone: 'danger', message: msg });
    }
  };

  // Rule mutations
  const toggleRuleMutation = useMutation({
    mutationFn: (vars: { ruleId: string; enabled: boolean }) =>
      automationApi.updateAutomationRule(effectiveBoardId!, vars.ruleId, {
        enabled: vars.enabled,
      }),
    onMutate: async (vars) => {
      const key = agileQueryKeys.automation.rules(effectiveBoardId!);
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<BoardAutomationRuleResponse[]>(key);
      if (prev) {
        queryClient.setQueryData<BoardAutomationRuleResponse[]>(
          key,
          prev.map((r) => (r.id === vars.ruleId ? { ...r, enabled: vars.enabled } : r)),
        );
      }
      return { prev };
    },
    onError: (err, _vars, context) => {
      if (effectiveBoardId && context?.prev) {
        queryClient.setQueryData(
          agileQueryKeys.automation.rules(effectiveBoardId),
          context.prev,
        );
      }
      handleMutationError(err);
    },
  });

  const saveRuleMutation = useMutation({
    mutationFn: (payload: RuleBuilderSubmitPayload) => {
      if (payload.ruleId) {
        return automationApi.updateAutomationRule(effectiveBoardId!, payload.ruleId, {
          name: payload.name,
          enabled: payload.enabled,
          triggerType: payload.triggerType,
          triggerConfig: payload.triggerConfig,
          actionType: payload.actionType,
          actionConfig: payload.actionConfig,
        });
      }
      return automationApi.createAutomationRule(effectiveBoardId!, {
        name: payload.name,
        enabled: payload.enabled,
        triggerType: payload.triggerType,
        triggerConfig: payload.triggerConfig,
        actionType: payload.actionType,
        actionConfig: payload.actionConfig,
      });
    },
    onSuccess: () => {
      setRuleBuilderOpen(false);
      setEditingRule(null);
      setRuleFormError(null);
      setBanner({ tone: 'success', message: copy.automation.savedToast });
      void queryClient.invalidateQueries({
        queryKey: agileQueryKeys.automation.rules(effectiveBoardId!),
      });
    },
    onError: (err) => handleMutationError(err, setRuleFormError),
  });

  // Template mutations
  const saveTemplateMutation = useMutation({
    mutationFn: (payload: TaskTemplateSubmitPayload) => {
      if (payload.templateId) {
        return automationApi.updateTaskTemplate(effectiveBoardId!, payload.templateId, {
          name: payload.name,
          descriptionTemplate: payload.descriptionTemplate,
          defaultIssueType: payload.defaultIssueType,
          defaultPriority: payload.defaultPriority,
          defaultStoryPoints: payload.defaultStoryPoints,
          checklistItems: payload.checklistItems,
        });
      }
      return automationApi.createTaskTemplate(effectiveBoardId!, {
        name: payload.name,
        descriptionTemplate: payload.descriptionTemplate,
        defaultIssueType: payload.defaultIssueType,
        defaultPriority: payload.defaultPriority,
        defaultStoryPoints: payload.defaultStoryPoints,
        checklistItems: payload.checklistItems,
      });
    },
    onSuccess: () => {
      setTemplateEditorOpen(false);
      setEditingTemplate(null);
      setTemplateFormError(null);
      setBanner({ tone: 'success', message: copy.automation.savedToast });
      void queryClient.invalidateQueries({
        queryKey: agileQueryKeys.automation.templates(effectiveBoardId!),
      });
    },
    onError: (err) => handleMutationError(err, setTemplateFormError),
  });

  const createFromTemplateMutation = useMutation({
    mutationFn: (vars: { columnId: string; templateId: string }) =>
      automationApi.createTaskFromTemplate(vars.columnId, {
        templateId: vars.templateId,
      }),
    onSuccess: (task) => {
      setInstantiateTemplate(null);
      setBanner({
        tone: 'success',
        message: copy.automation.createdFromTemplate(task.taskKey),
      });
      if (effectiveBoardId) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.boards.columnTasksRoot(effectiveBoardId),
        });
        void queryClient.invalidateQueries({
          queryKey: agileQueryKeys.backlog(effectiveBoardId),
        });
      }
    },
    onError: (err) => handleMutationError(err),
  });

  // Recurring mutations
  const toggleRecurringMutation = useMutation({
    mutationFn: (vars: { recurringTaskId: string; enabled: boolean }) =>
      automationApi.updateRecurringTask(effectiveBoardId!, vars.recurringTaskId, {
        enabled: vars.enabled,
      }),
    onMutate: async (vars) => {
      const key = agileQueryKeys.automation.recurring(effectiveBoardId!);
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<RecurringTaskResponse[]>(key);
      if (prev) {
        queryClient.setQueryData<RecurringTaskResponse[]>(
          key,
          prev.map((s) =>
            s.id === vars.recurringTaskId ? { ...s, enabled: vars.enabled } : s,
          ),
        );
      }
      return { prev };
    },
    onError: (err, _vars, context) => {
      if (effectiveBoardId && context?.prev) {
        queryClient.setQueryData(
          agileQueryKeys.automation.recurring(effectiveBoardId),
          context.prev,
        );
      }
      handleMutationError(err);
    },
  });

  const saveRecurringMutation = useMutation({
    mutationFn: (payload: RecurringSubmitPayload) => {
      if (payload.recurringTaskId) {
        return automationApi.updateRecurringTask(
          effectiveBoardId!,
          payload.recurringTaskId,
          {
            columnId: payload.columnId,
            templateId: payload.templateId,
            title: payload.title,
            description: payload.description,
            priority: payload.priority,
            issueType: payload.issueType,
            storyPoints: payload.storyPoints,
            assigneeId: payload.assigneeId,
            cadence: payload.cadence,
            intervalValue: payload.intervalValue,
            dayOfWeek: payload.dayOfWeek,
            dayOfMonth: payload.dayOfMonth,
            nextRunAt: payload.nextRunAt,
            enabled: payload.enabled,
          },
        );
      }
      return automationApi.createRecurringTask(effectiveBoardId!, {
        columnId: payload.columnId,
        templateId: payload.templateId,
        title: payload.title,
        description: payload.description,
        priority: payload.priority,
        issueType: payload.issueType,
        storyPoints: payload.storyPoints,
        assigneeId: payload.assigneeId,
        cadence: payload.cadence,
        intervalValue: payload.intervalValue,
        dayOfWeek: payload.dayOfWeek,
        dayOfMonth: payload.dayOfMonth,
        nextRunAt: payload.nextRunAt,
        enabled: payload.enabled,
      });
    },
    onSuccess: () => {
      setRecurringEditorOpen(false);
      setEditingRecurring(null);
      setRecurringFormError(null);
      setBanner({ tone: 'success', message: copy.automation.savedToast });
      void queryClient.invalidateQueries({
        queryKey: agileQueryKeys.automation.recurring(effectiveBoardId!),
      });
    },
    onError: (err) => handleMutationError(err, setRecurringFormError),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (target: NonNullable<typeof deleteConfirm>) => {
      if (target.kind === 'rule') {
        await automationApi.deleteAutomationRule(effectiveBoardId!, target.id);
      } else if (target.kind === 'template') {
        await automationApi.deleteTaskTemplate(effectiveBoardId!, target.id);
      } else {
        await automationApi.deleteRecurringTask(effectiveBoardId!, target.id);
      }
      return target;
    },
    onSuccess: (target) => {
      setDeleteConfirm(null);
      setBanner({ tone: 'info', message: copy.automation.deletedToast });
      if (!effectiveBoardId) return;
      if (target.kind === 'rule') {
        void queryClient.invalidateQueries({
          queryKey: agileQueryKeys.automation.rules(effectiveBoardId),
        });
      } else if (target.kind === 'template') {
        void queryClient.invalidateQueries({
          queryKey: agileQueryKeys.automation.templates(effectiveBoardId),
        });
      } else {
        void queryClient.invalidateQueries({
          queryKey: agileQueryKeys.automation.recurring(effectiveBoardId),
        });
      }
    },
    onError: (err) => {
      setDeleteConfirm(null);
      handleMutationError(err);
    },
  });

  const isLoading =
    ctx.isLoadingBoard ||
    rulesQuery.isLoading ||
    templatesQuery.isLoading ||
    recurringQuery.isLoading;
  const isRefreshing =
    rulesQuery.isRefetching || templatesQuery.isRefetching || recurringQuery.isRefetching;
  const loadError = rulesQuery.error ?? templatesQuery.error ?? recurringQuery.error;

  const formatCadence = (item: RecurringTaskResponse): string => {
    const preset = inferCadencePreset(item.cadence, item.intervalValue);
    switch (preset) {
      case 'DAILY':
        return item.intervalValue > 1
          ? `${copy.automation.cadenceDaily} (×${item.intervalValue})`
          : copy.automation.cadenceDaily;
      case 'WEEKLY':
        return copy.automation.cadenceWeekly;
      case 'BIWEEKLY':
        return copy.automation.cadenceBiweekly;
      case 'MONTHLY':
        return copy.automation.cadenceMonthly;
    }
  };

  const pullRefresh = usePullRefresh(isRefreshing, () => {
    void rulesQuery.refetch();
    void templatesQuery.refetch();
    void recurringQuery.refetch();
  });

  if (!effectiveBoardId) {
    return (
      <View style={[styles.root, { backgroundColor: colors.bgCanvas }]}>
        <TopAppBar
          variant="subpage"
          title={copy.automation.title}
          onBack={ctx.onBackToBoard}
        />
        <View style={styles.centerState}>
          <Icon name="Zap" size={32} color={colors.textMuted} />
          <AppText variant="headingSmall" tone="primary">
            {copy.common.noBoardTitle}
          </AppText>
          <AppText variant="bodySmall" tone="muted" style={styles.centerText}>
            {copy.common.noBoardBody}
          </AppText>
          <Button
            variant="primary"
            label={copy.common.goToBoard}
            onPress={ctx.onBackToBoard}
          />
        </View>
      </View>
    );
  }

  return (
    <View
      style={[styles.root, { backgroundColor: colors.bgCanvas }]}
      testID="automation-screen">
      <TopAppBar
        variant="subpage"
        title={
          ctx.board?.name
            ? `${ctx.board.name} · ${copy.automation.title}`
            : copy.automation.title
        }
        onBack={ctx.onBackToBoard}
        rightActions={[
          {
            key: 'logs',
            icon: 'Clock',
            tone: 'secondary',
            accessibilityLabel: copy.automation.executionLog,
            onPress: () => setExecutionLogOpen(true),
            testID: 'automation-header-logs',
          },
        ]}
      />

      <View style={styles.subNavWrap}>
        <BoardSubNav
          activeSection="automation"
          onSelect={ctx.onSelectSubNav}
          testID="automation-sub-nav"
        />
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 88, 108) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={pullRefresh.refreshing}
            onRefresh={pullRefresh.onRefresh}
            tintColor={colors.brandPrimary}
          />
        }>
        {/* RBAC Read-Only Banner for MEMBER role */}
        {!canEdit ? (
          <View
            accessibilityRole="alert"
            testID="automation-rbac-readonly-banner"
            style={[
              styles.infoBanner,
              {
                backgroundColor: colors.warningBg,
                borderColor: colors.warningFg,
              },
            ]}>
            <Icon name="Lock" size={16} color={colors.warningFg} />
            <AppText variant="labelSmall" color={colors.warningFg} style={styles.flexOne}>
              {ctx.isBoardArchived
                ? copy.common.readOnlyArchived
                : copy.automation.readOnlyBanner}
            </AppText>
          </View>
        ) : null}

        {banner ? (
          <Pressable
            onPress={() => setBanner(null)}
            testID="automation-banner"
            style={[
              styles.infoBanner,
              {
                backgroundColor:
                  banner.tone === 'success'
                    ? colors.successBg
                    : banner.tone === 'danger'
                      ? colors.dangerBg
                      : colors.infoBg,
                borderColor:
                  banner.tone === 'success'
                    ? colors.successFg
                    : banner.tone === 'danger'
                      ? colors.dangerFg
                      : colors.infoFg,
              },
            ]}>
            <AppText
              variant="labelSmall"
              color={
                banner.tone === 'success'
                  ? colors.successFg
                  : banner.tone === 'danger'
                    ? colors.dangerFg
                    : colors.infoFg
              }
              style={styles.flexOne}>
              {banner.message}
            </AppText>
            <Icon name="X" size={14} color={colors.textMuted} />
          </Pressable>
        ) : null}

        {/* Quick Actions Bar */}
        <View style={styles.quickActionsRow}>
          <Button
            variant="secondary"
            size="sm"
            leftIcon="Clock"
            label={copy.automation.executionLog}
            onPress={() => setExecutionLogOpen(true)}
            testID="automation-open-logs-btn"
          />
          {canEdit && subTab === 'rules' ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon="Plus"
              label={copy.automation.newRule}
              disabled={rules.length >= AUTOMATION_LIMITS.MAX_RULES_PER_BOARD}
              onPress={() => {
                setEditingRule(null);
                setRuleFormError(null);
                setRuleBuilderOpen(true);
              }}
              testID="automation-new-rule-btn"
            />
          ) : null}
          {canEdit && subTab === 'templates' ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon="Plus"
              label={copy.automation.newTemplate}
              disabled={
                templates.filter((t) => !t.builtIn).length >=
                AUTOMATION_LIMITS.MAX_CUSTOM_TEMPLATES_PER_BOARD
              }
              onPress={() => {
                setEditingTemplate(null);
                setTemplateFormError(null);
                setTemplateEditorOpen(true);
              }}
              testID="automation-new-template-btn"
            />
          ) : null}
          {canEdit && subTab === 'recurring' ? (
            <Button
              variant="primary"
              size="sm"
              leftIcon="Plus"
              label={copy.automation.newRecurring}
              disabled={recurring.length >= AUTOMATION_LIMITS.MAX_RECURRING_TASKS_PER_BOARD}
              onPress={() => {
                setEditingRecurring(null);
                setRecurringFormError(null);
                setRecurringEditorOpen(true);
              }}
              testID="automation-new-recurring-btn"
            />
          ) : null}
        </View>

        {/* 3 Sub-Tabs: Rules / Templates / Recurring */}
        <View
          accessibilityRole="tablist"
          style={[
            styles.subTabTrack,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          {(
            [
              { key: 'rules', label: `${copy.automation.tabRules} (${rules.length})` },
              {
                key: 'templates',
                label: `${copy.automation.tabTemplates} (${templates.length})`,
              },
              {
                key: 'recurring',
                label: `${copy.automation.tabRecurring} (${recurring.length})`,
              },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setSubTab(tab.key)}
                testID={`automation-tab-${tab.key}`}
                hitSlop={{ top: 6, bottom: 6 }}
                style={({ pressed }) => [
                  styles.subTabPill,
                  active || pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}
                  numberOfLines={1}>
                  {tab.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <SwipeNavigator
          index={SUB_TABS.indexOf(subTab)}
          count={SUB_TABS.length}
          onIndexChange={(nextIndex) => setSubTab(SUB_TABS[nextIndex])}
          style={styles.swipeArea}
          testID="automation-swipe-area">
          {isLoading ? (
            <View style={styles.centerState}>
              <ActivityIndicator color={colors.brandPrimary} />
            </View>
          ) : loadError ? (
            <View style={styles.centerState}>
              <Icon name="AlertTriangle" size={28} color={colors.dangerFg} />
              <AppText variant="bodySmall" tone="danger">
                {resolveAgileErrorMessage(loadError, locale)}
              </AppText>
              <Button
                variant="secondary"
                label={copy.common.retry}
                onPress={() => {
                  void rulesQuery.refetch();
                  void templatesQuery.refetch();
                  void recurringQuery.refetch();
                }}
              />
            </View>
          ) : subTab === 'rules' ? (
            rules.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                ]}
                testID="automation-rules-empty">
                <AppText variant="bodySmall" tone="muted">
                  {copy.automation.emptyRules}
                </AppText>
              </View>
            ) : (
              <View style={styles.list}>
                {rules.map((rule) => (
                  <View
                    key={rule.id}
                    testID={`automation-rule-card-${rule.id}`}
                    style={[
                      styles.card,
                      { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                    ]}>
                    <View style={styles.cardTopRow}>
                      <Pressable
                        disabled={!canEdit}
                        onPress={() => {
                          setEditingRule(rule);
                          setRuleFormError(null);
                          setRuleBuilderOpen(true);
                        }}
                        style={styles.flexOne}>
                        <AppText variant="cardTitle" tone="primary" numberOfLines={2}>
                          {rule.name}
                        </AppText>
                      </Pressable>
                      <ToggleSwitch
                        value={rule.enabled}
                        disabled={!canEdit}
                        onValueChange={(next) =>
                          toggleRuleMutation.mutate({ ruleId: rule.id, enabled: next })
                        }
                        accessibilityLabel={`${rule.name} ${
                          rule.enabled ? copy.automation.enabledLabel : copy.automation.disabledLabel
                        }`}
                        testID={`automation-rule-toggle-${rule.id}`}
                      />
                    </View>

                    <View style={styles.badgeFlowRow}>
                      <Badge
                        label={copy.automation.triggers[rule.triggerType] ?? rule.triggerType}
                        tone="info"
                        size="sm"
                      />
                      <Icon name="ArrowRight" size={14} color={colors.textMuted} />
                      <Badge
                        label={copy.automation.actions[rule.actionType] ?? rule.actionType}
                        tone="brand"
                        size="sm"
                      />
                    </View>

                    {canEdit ? (
                      <View style={styles.cardActionsRow}>
                        <Button
                          variant="ghost"
                          size="sm"
                          label={copy.common.edit}
                          onPress={() => {
                            setEditingRule(rule);
                            setRuleFormError(null);
                            setRuleBuilderOpen(true);
                          }}
                          testID={`automation-rule-edit-${rule.id}`}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon="Trash"
                          label={copy.common.delete}
                          onPress={() =>
                            setDeleteConfirm({
                              kind: 'rule',
                              id: rule.id,
                              label: rule.name,
                            })
                          }
                          testID={`automation-rule-delete-${rule.id}`}
                        />
                      </View>
                    ) : null}
                  </View>
                ))}
              </View>
            )
          ) : subTab === 'templates' ? (
            templates.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                ]}>
                <AppText variant="bodySmall" tone="muted">
                  {copy.automation.emptyTemplates}
                </AppText>
              </View>
            ) : (
              <View style={styles.list}>
                {templates.map((tpl) => (
                  <View
                    key={tpl.id}
                    testID={`automation-template-card-${tpl.id}`}
                    style={[
                      styles.card,
                      { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                    ]}>
                    <Pressable
                      onPress={() => {
                        setEditingTemplate(tpl);
                        setTemplateFormError(null);
                        setTemplateEditorOpen(true);
                      }}
                      style={styles.cardHeaderTap}>
                      <View style={styles.cardTopRow}>
                        <AppText variant="cardTitle" tone="primary" style={styles.flexOne}>
                          {tpl.name}
                        </AppText>
                        {tpl.builtIn ? (
                          <Badge
                            label={copy.automation.builtInBadge}
                            tone="info"
                            size="sm"
                          />
                        ) : null}
                      </View>
                      <View style={styles.badgeFlowRow}>
                        <Badge label={enumLabels.issueType(tpl.defaultIssueType)} tone="neutral" size="sm" />
                        <Badge label={enumLabels.priority(tpl.defaultPriority)} tone="warning" size="sm" />
                        {tpl.defaultStoryPoints !== null ? (
                          <Badge
                            label={`${tpl.defaultStoryPoints} ${copy.common.pointsShort}`}
                            tone="info"
                            size="sm"
                          />
                        ) : null}
                        <Badge
                          label={copy.automation.checklistCount(tpl.checklistItems.length)}
                          tone="success"
                          size="sm"
                        />
                      </View>
                    </Pressable>

                    <View style={styles.cardActionsRow}>
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon="Plus"
                        label={copy.automation.useTemplate}
                        disabled={ctx.isBoardArchived || ctx.columns.length === 0}
                        onPress={() => setInstantiateTemplate(tpl)}
                        testID={`automation-template-use-${tpl.id}`}
                      />
                      {canEdit && !tpl.builtIn ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon="Trash"
                          label={copy.common.delete}
                          onPress={() =>
                            setDeleteConfirm({
                              kind: 'template',
                              id: tpl.id,
                              label: tpl.name,
                            })
                          }
                          testID={`automation-template-delete-${tpl.id}`}
                        />
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            )
          ) : recurring.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}>
              <AppText variant="bodySmall" tone="muted">
                {copy.automation.emptyRecurring}
              </AppText>
            </View>
          ) : (
            <View style={styles.list}>
              {recurring.map((sched) => (
                <View
                  key={sched.id}
                  testID={`automation-recurring-card-${sched.id}`}
                  style={[
                    styles.card,
                    { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                  ]}>
                  <View style={styles.cardTopRow}>
                    <Pressable
                      disabled={!canEdit}
                      onPress={() => {
                        setEditingRecurring(sched);
                        setRecurringFormError(null);
                        setRecurringEditorOpen(true);
                      }}
                      style={styles.flexOne}>
                      <AppText variant="cardTitle" tone="primary" numberOfLines={2}>
                        {sched.title}
                      </AppText>
                    </Pressable>
                    <ToggleSwitch
                      value={sched.enabled}
                      disabled={!canEdit}
                      onValueChange={(next) =>
                        toggleRecurringMutation.mutate({
                          recurringTaskId: sched.id,
                          enabled: next,
                        })
                      }
                      accessibilityLabel={sched.title}
                      testID={`automation-recurring-toggle-${sched.id}`}
                    />
                  </View>

                  <View style={styles.badgeFlowRow}>
                    <Badge label={formatCadence(sched)} tone="brand" size="sm" />
                    <Badge label={enumLabels.priority(sched.priority)} tone="neutral" size="sm" />
                  </View>

                  <AppText variant="microCaption" tone="muted">
                    {copy.automation.nextRunPrefix}: {formatShortTimestamp(sched.nextRunAt)}
                  </AppText>

                  {canEdit ? (
                    <View style={styles.cardActionsRow}>
                      <Button
                        variant="ghost"
                        size="sm"
                        label={copy.common.edit}
                        onPress={() => {
                          setEditingRecurring(sched);
                          setRecurringFormError(null);
                          setRecurringEditorOpen(true);
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon="Trash"
                        label={copy.common.delete}
                        onPress={() =>
                          setDeleteConfirm({
                            kind: 'recurring',
                            id: sched.id,
                            label: sched.title,
                          })
                        }
                      />
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </SwipeNavigator>
      </ScrollView>

      {/* MOD-32 Rule Builder */}
      <RuleBuilderSheet
        visible={ruleBuilderOpen}
        rule={editingRule}
        existingRuleCount={rules.length}
        columns={ctx.columns}
        labels={ctx.labels}
        members={ctx.members}
        submitting={saveRuleMutation.isPending}
        serverError={ruleFormError}
        onClose={() => {
          setRuleBuilderOpen(false);
          setEditingRule(null);
          setRuleFormError(null);
        }}
        onSubmit={(payload) => saveRuleMutation.mutate(payload)}
      />

      {/* MOD-33 Execution Log */}
      <ExecutionLogSheet
        visible={executionLogOpen}
        boardId={effectiveBoardId}
        onClose={() => setExecutionLogOpen(false)}
        onOpenTask={ctx.onOpenTask}
      />

      {/* MOD-34 Task Template Editor */}
      <TaskTemplateEditorSheet
        visible={templateEditorOpen}
        template={editingTemplate}
        readOnly={!canEdit}
        submitting={saveTemplateMutation.isPending}
        serverError={templateFormError}
        onClose={() => {
          setTemplateEditorOpen(false);
          setEditingTemplate(null);
          setTemplateFormError(null);
        }}
        onSubmit={(payload) => saveTemplateMutation.mutate(payload)}
      />

      {/* MOD-35 Recurring Schedule Editor */}
      <RecurringScheduleEditorSheet
        visible={recurringEditorOpen}
        schedule={editingRecurring}
        columns={ctx.columns}
        templates={templates}
        members={ctx.members}
        submitting={saveRecurringMutation.isPending}
        serverError={recurringFormError}
        onClose={() => {
          setRecurringEditorOpen(false);
          setEditingRecurring(null);
          setRecurringFormError(null);
        }}
        onSubmit={(payload) => saveRecurringMutation.mutate(payload)}
      />

      {/* Pick column to instantiate template */}
      <BottomSheetShell
        visible={instantiateTemplate !== null}
        onClose={() => setInstantiateTemplate(null)}
        title={copy.automation.pickColumnTitle}
        subtitle={instantiateTemplate?.name}
        testID="template-column-picker-sheet">
        {ctx.columns.map((col) => (
          <Pressable
            key={col.id}
            accessibilityRole="button"
            onPress={() => {
              if (instantiateTemplate) {
                createFromTemplateMutation.mutate({
                  columnId: col.id,
                  templateId: instantiateTemplate.id,
                });
              }
            }}
            testID={`template-column-option-${col.id}`}
            style={[
              styles.columnOption,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <AppText variant="cardTitle" tone="primary" style={styles.flexOne}>
              {col.name}
            </AppText>
            <Icon name="ArrowRight" size={16} color={colors.textMuted} />
          </Pressable>
        ))}
      </BottomSheetShell>

      {/* Delete confirmation */}
      <ModalDialogShell
        visible={deleteConfirm !== null}
        tone="danger"
        title={
          deleteConfirm?.kind === 'rule'
            ? copy.automation.deleteRuleTitle
            : deleteConfirm?.kind === 'template'
              ? copy.automation.deleteTemplateTitle
              : copy.automation.deleteRecurringTitle
        }
        body={
          deleteConfirm?.kind === 'rule'
            ? copy.automation.deleteRuleBody(deleteConfirm.label)
            : deleteConfirm?.kind === 'template'
              ? copy.automation.deleteTemplateBody(deleteConfirm.label)
              : deleteConfirm
                ? copy.automation.deleteRecurringBody(deleteConfirm.label)
                : undefined
        }
        cancelLabel={copy.common.cancel}
        confirmLabel={copy.common.delete}
        confirmLoading={deleteMutation.isPending}
        onCancel={() => setDeleteConfirm(null)}
        onConfirm={() => {
          if (deleteConfirm) {
            deleteMutation.mutate(deleteConfirm);
          }
        }}
        testID="automation-delete-confirm"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  subNavWrap: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  swipeArea: {
    flexBasis: 'auto',
    flexShrink: 0,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  centerState: {
    flex: 1,
    minHeight: 220,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  centerText: {
    textAlign: 'center',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  quickActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  subTabTrack: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  subTabPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xs,
  },
  list: {
    gap: SPACING.sm,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  cardHeaderTap: {
    gap: SPACING.sm,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  badgeFlowRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  cardActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: SPACING.xs,
  },
  emptyCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  columnOption: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
});
