import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Avatar, Badge, Button, Icon, InputField } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useEnumLabels } from '@/i18n/enum-labels';
import { getAvatarToneForId } from '@/lib/assignee-avatars';
import { addAssigneeId, MAX_TASK_ASSIGNEES } from '@/lib/assignees';
import { getErrorMessage } from '@/lib/error-messages';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { WorkspaceMemberSummary } from '@/types/task';

const SEARCH_DEBOUNCE_MS = 250;

function formatMemberHandle(fullName: string, userId: string): string {
  const normalized = fullName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
  if (normalized.length > 0) {
    return `@${normalized.slice(0, 18)}`;
  }
  return `@${userId.slice(0, 8)}`;
}

export interface AssigneePickerSheetProps {
  visible: boolean;
  onClose: () => void;
  workspaceId: string;
  /** Current assignees in order; the first one is the primary assignee. */
  selectedMembers: readonly WorkspaceMemberSummary[];
  currentUserId: string | null;
  currentUserName?: string | null;
  currentUserAvatarUrl?: string | null;
  readOnly?: boolean;
  onChange: (assignees: WorkspaceMemberSummary[]) => void;
  testID?: string;
}

/**
 * `MOD-21` Workspace multi-assignee picker sheet with debounced member search,
 * quick `Giao cho tôi` / `Bỏ giao` actions, and role badges.
 */
export function AssigneePickerSheet({
  visible,
  onClose,
  workspaceId,
  selectedMembers,
  currentUserId,
  currentUserName,
  currentUserAvatarUrl = null,
  readOnly = false,
  onChange,
  testID = 'assignee-picker-sheet',
}: AssigneePickerSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const enumLabels = useEnumLabels();

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    if (!visible) {
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput, visible]);

  const handleClose = () => {
    setSearchInput('');
    setDebouncedQuery('');
    onClose();
  };

  const membersQuery = useQuery({
    queryKey: queryKeys.workspaces.membersSearch(workspaceId, debouncedQuery, 0, 20),
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(
        workspaceId,
        { q: debouncedQuery, page: 0, size: 20 },
        signal,
      ),
    enabled: visible && workspaceId.trim().length > 0,
    staleTime: 30_000,
  });

  const selectedIds = selectedMembers.map((member) => member.userId);
  const limitReached = selectedIds.length >= MAX_TASK_ASSIGNEES;
  const loadedMembers = membersQuery.data?.items ?? [];
  // Only the first page is loaded, so keep selected people visible even when they are not on it.
  const members =
    debouncedQuery.length === 0
      ? [
          ...selectedMembers.filter(
            (selected) => !loadedMembers.some((member) => member.userId === selected.userId),
          ),
          ...loadedMembers,
        ]
      : loadedMembers;

  const handleToggleMember = (member: WorkspaceMemberSummary) => {
    if (readOnly) {
      return;
    }
    if (selectedIds.includes(member.userId)) {
      onChange(selectedMembers.filter((selected) => selected.userId !== member.userId));
      return;
    }
    if (addAssigneeId(selectedIds, member.userId)) {
      onChange([...selectedMembers, member]);
    }
  };

  const handleAssignToMe = () => {
    if (!currentUserId || readOnly || selectedIds.includes(currentUserId)) {
      return;
    }
    const matched = members.find((member) => member.userId === currentUserId);
    handleToggleMember(
      matched ?? {
        userId: currentUserId,
        fullName: currentUserName?.trim() || t('taskDetail.assigneePicker.meFallback'),
        avatarUrl: currentUserAvatarUrl,
        role: 'MEMBER',
      },
    );
  };

  const handleUnassign = () => {
    if (readOnly) {
      return;
    }
    onChange([]);
  };

  return (
    <BottomSheetShell
      visible={visible}
      onClose={handleClose}
      title={t('taskDetail.assigneePicker.title')}
      subtitle={t('taskDetail.assigneePicker.selectedCount', {
        count: selectedIds.length,
        max: MAX_TASK_ASSIGNEES,
      })}
      footer={
        <Button
          variant="primary"
          size="lg"
          fullWidth
          label={t('common.done')}
          onPress={handleClose}
          testID={`${testID}-done`}
        />
      }
      surfaceVariant="surface"
      closeAccessibilityLabel={t('common.close')}
      testID={testID}>
      <InputField
        value={searchInput}
        onChangeText={setSearchInput}
        placeholder={t('taskDetail.assigneePicker.searchPlaceholder')}
        leftIcon="Search"
        surfaceVariant="elevated"
        autoCapitalize="none"
        autoCorrect={false}
        testID={`${testID}-search`}
      />

      <View style={styles.quickActionsRow}>
        <Button
          variant="secondary"
          size="md"
          label={t('taskDetail.assigneePicker.assignToMe')}
          disabled={
            !currentUserId || readOnly || limitReached || selectedIds.includes(currentUserId)
          }
          onPress={handleAssignToMe}
          style={styles.quickActionButton}
          testID={`${testID}-assign-me`}
        />
        <Button
          variant="ghost"
          size="md"
          label={t('taskDetail.assigneePicker.unassign')}
          disabled={selectedIds.length === 0 || readOnly}
          onPress={handleUnassign}
          style={styles.quickActionButton}
          testID={`${testID}-unassign`}
        />
      </View>

      {limitReached ? (
        <AppText variant="bodySmall" tone="muted" testID={`${testID}-limit`}>
          {t('taskDetail.assigneePicker.limitReached', { max: MAX_TASK_ASSIGNEES })}
        </AppText>
      ) : null}

      {membersQuery.isLoading ? (
        <View style={styles.stateBox} testID={`${testID}-loading`}>
          <ActivityIndicator size="small" color={colors.brandPrimary} />
        </View>
      ) : membersQuery.isError ? (
        <View
          style={[styles.errorBox, { backgroundColor: colors.dangerBg }]}
          testID={`${testID}-error`}>
          <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne}>
            {getErrorMessage(membersQuery.error) ?? t('taskDetail.assigneePicker.loadFailed')}
          </AppText>
          <Button
            variant="ghost"
            size="sm"
            label={t('common.retry')}
            onPress={() => void membersQuery.refetch()}
            testID={`${testID}-retry`}
          />
        </View>
      ) : members.length === 0 ? (
        <View style={styles.stateBox} testID={`${testID}-empty`}>
          <AppText variant="bodySmall" tone="muted">
            {t('taskDetail.assigneePicker.empty')}
          </AppText>
        </View>
      ) : (
        <View style={styles.list}>
          {members.map((member) => {
            const isSelected = selectedIds.includes(member.userId);
            const isDisabled = readOnly || (limitReached && !isSelected);
            return (
              <Pressable
                key={member.userId}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected, disabled: isDisabled }}
                disabled={isDisabled}
                onPress={() => handleToggleMember(member)}
                testID={`${testID}-member-${member.userId}`}
                style={({ pressed }) => [
                  styles.memberRow,
                  {
                    backgroundColor: isSelected
                      ? colors.brandPrimarySubtle
                      : pressed
                        ? colors.bgSurfaceInteractive
                        : colors.bgSurfaceElevated,
                    borderColor: isSelected ? colors.brandPrimary : colors.borderSubtle,
                    opacity: isDisabled && !readOnly ? 0.5 : 1,
                  },
                ]}>
                <Avatar
                  name={member.fullName}
                  uri={member.avatarUrl}
                  size="md"
                  tone={getAvatarToneForId(member.userId)}
                  style={styles.avatar}
                />

                <View style={styles.memberMeta}>
                  <View style={styles.nameLine}>
                    <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                      {member.fullName}
                    </AppText>
                    {member.userId === currentUserId ? (
                      <AppText variant="microCaption" tone="brand">
                        {t('taskDetail.assigneePicker.meSuffix')}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                    {formatMemberHandle(member.fullName, member.userId)}
                  </AppText>
                </View>

                <Badge
                  label={enumLabels.role(member.role)}
                  tone={member.role === 'OWNER' || member.role === 'ADMIN' ? 'violet' : 'neutral'}
                  size="sm"
                />

                {isSelected ? (
                  <Icon
                    name="Check"
                    size={18}
                    color={colors.brandPrimary}
                    testID={`${testID}-member-${member.userId}-check`}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      )}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  quickActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  quickActionButton: {
    flex: 1,
  },
  list: {
    gap: SPACING.sm,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  avatar: {
    width: 36,
    height: 36,
  },
  memberMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  stateBox: {
    paddingVertical: SPACING.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
  },
  flexOne: {
    flex: 1,
  },
});
