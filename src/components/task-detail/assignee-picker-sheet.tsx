import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Avatar, Badge, Button, Icon, InputField } from '@/components/ui';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useLocaleStore } from '@/stores/locale-store';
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

function getAvatarTone(index: number): 'indigo' | 'sky' | 'violet' | 'emerald' {
  const tones = ['indigo', 'sky', 'violet', 'emerald'] as const;
  return tones[index % tones.length];
}

export interface AssigneePickerSheetProps {
  visible: boolean;
  onClose: () => void;
  workspaceId: string;
  selectedAssigneeId: string | null;
  currentUserId: string | null;
  currentUserName?: string | null;
  currentUserAvatarUrl?: string | null;
  readOnly?: boolean;
  onSelect: (assignee: WorkspaceMemberSummary | null) => void;
  testID?: string;
}

/**
 * `MOD-21` Workspace assignee picker sheet with debounced member search,
 * quick `Giao cho tôi` / `Bỏ giao` actions, and role badges.
 */
export function AssigneePickerSheet({
  visible,
  onClose,
  workspaceId,
  selectedAssigneeId,
  currentUserId,
  currentUserName,
  currentUserAvatarUrl = null,
  readOnly = false,
  onSelect,
  testID = 'assignee-picker-sheet',
}: AssigneePickerSheetProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);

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

  const members = membersQuery.data?.items ?? [];

  const handleAssignToMe = () => {
    if (!currentUserId || readOnly) {
      return;
    }
    const matched = members.find((member) => member.userId === currentUserId);
    onSelect(
      matched ?? {
        userId: currentUserId,
        fullName: currentUserName?.trim() || (locale === 'en' ? 'Me' : 'Tôi'),
        avatarUrl: currentUserAvatarUrl,
        role: 'MEMBER',
      },
    );
    handleClose();
  };

  const handleUnassign = () => {
    if (readOnly) {
      return;
    }
    onSelect(null);
    handleClose();
  };

  const handleSelectMember = (member: WorkspaceMemberSummary) => {
    if (readOnly) {
      return;
    }
    onSelect(member);
    handleClose();
  };

  const emptyMessage =
    locale === 'en' ? 'No matching members found.' : 'Không tìm thấy thành viên phù hợp.';
  const errorMessage =
    locale === 'en' ? 'Unable to load workspace members.' : 'Không tải được danh sách thành viên.';

  return (
    <BottomSheetShell
      visible={visible}
      onClose={handleClose}
      title={t('taskDetail.assigneePicker.title')}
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
          disabled={!currentUserId || readOnly}
          onPress={handleAssignToMe}
          style={styles.quickActionButton}
          testID={`${testID}-assign-me`}
        />
        <Button
          variant="ghost"
          size="md"
          label={t('taskDetail.assigneePicker.unassign')}
          disabled={selectedAssigneeId === null || readOnly}
          onPress={handleUnassign}
          style={styles.quickActionButton}
          testID={`${testID}-unassign`}
        />
      </View>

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
            {membersQuery.error instanceof Error && membersQuery.error.message
              ? membersQuery.error.message
              : errorMessage}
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
            {emptyMessage}
          </AppText>
        </View>
      ) : (
        <View style={styles.list}>
          {members.map((member, index) => {
            const isSelected = member.userId === selectedAssigneeId;
            return (
              <Pressable
                key={member.userId}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected, disabled: readOnly }}
                disabled={readOnly}
                onPress={() => handleSelectMember(member)}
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
                  },
                ]}>
                <Avatar
                  name={member.fullName}
                  uri={member.avatarUrl}
                  size="md"
                  tone={getAvatarTone(index)}
                  style={styles.avatar}
                />

                <View style={styles.memberMeta}>
                  <View style={styles.nameLine}>
                    <AppText variant="cardTitle" tone="primary" numberOfLines={1}>
                      {member.fullName}
                    </AppText>
                    {member.userId === currentUserId ? (
                      <AppText variant="microCaption" tone="brand">
                        {locale === 'en' ? '(You)' : '(Tôi)'}
                      </AppText>
                    ) : null}
                  </View>
                  <AppText variant="microCaption" tone="muted" numberOfLines={1}>
                    {formatMemberHandle(member.fullName, member.userId)}
                  </AppText>
                </View>

                <Badge
                  label={member.role}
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
