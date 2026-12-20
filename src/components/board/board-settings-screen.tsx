import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopAppBar } from '@/components/molecules/top-app-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { InputField } from '@/components/ui/input-field';
import { AppText } from '@/components/ui/text';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { boardApi } from '@/lib/board-api';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import { resolveErrorDescriptor } from '@/lib/error-messages';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useBoardStore } from '@/stores/board-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';
import { BOARD_LIMITS } from '@/types/board';

export interface BoardSettingsScreenProps {
  boardId: string;
  /** Optional pre-resolved workspace role (`OWNER`, `ADMIN`, `MEMBER`, `VIEWER`). */
  userRole?: string | null;
  onBack?: () => void;
  onDeleted?: (boardId: string) => void;
  testID?: string;
}

function isRestrictedRole(role: string | null | undefined): boolean {
  if (!role) {
    return false;
  }
  const normalized = role.trim().toUpperCase();
  return normalized === 'MEMBER' || normalized === 'VIEWER';
}

export function BoardSettingsScreen({
  boardId,
  userRole,
  onBack,
  onDeleted,
  testID = 'board-settings-screen',
}: BoardSettingsScreenProps) {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((state) => state.user?.id ?? null);

  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftDescription, setDraftDescription] = useState<string | null>(null);
  const [dirtyBoardId, setDirtyBoardId] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  const clearDeletedBoardState = useCallback(() => {
    if (useBoardStore.getState().activeBoardId === boardId) {
      useBoardStore.getState().setActiveBoard(null);
    }
    if (useWorkspaceStore.getState().activeBoardId === boardId) {
      useWorkspaceStore.getState().setActiveBoard(null);
    }
  }, [boardId]);

  useEffect(() => {
    if (!boardId) {
      return;
    }
    return subscribeToBoardRealtime(queryClient, boardId, {
      onBoardDeleted: () => {
        clearDeletedBoardState();
        if (onDeleted) {
          onDeleted(boardId);
        } else {
          onBack?.();
        }
      },
    });
  }, [boardId, clearDeletedBoardState, onBack, onDeleted, queryClient]);

  const boardQuery = useQuery({
    queryKey: queryKeys.boards.detail(boardId),
    queryFn: ({ signal }) => boardApi.getBoard(boardId, signal),
    enabled: Boolean(boardId),
  });

  const board = boardQuery.data;

  const membersQuery = useQuery({
    queryKey: queryKeys.workspaces.membersSearch(board?.workspaceId ?? '', '', 0, 100),
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(board!.workspaceId, { page: 0, size: 100 }, signal),
    enabled: userRole === undefined && Boolean(board?.workspaceId) && Boolean(currentUserId),
    staleTime: 60_000,
    retry: false,
  });

  const resolvedRole = (() => {
    if (userRole !== undefined) {
      return userRole;
    }
    if (!currentUserId || !membersQuery.data?.items) {
      return null;
    }
    const me = membersQuery.data.items.find((member) => member.userId === currentUserId);
    return me?.role ?? null;
  })();

  const isReadOnly = isRestrictedRole(resolvedRole);

  const isDirtyForCurrentBoard = Boolean(board && dirtyBoardId === board.id);
  const name = isDirtyForCurrentBoard && draftName !== null ? draftName : (board?.name ?? '');
  const description =
    isDirtyForCurrentBoard && draftDescription !== null
      ? draftDescription
      : (board?.description ?? '');

  const updateMutation = useMutation({
    mutationFn: (payload: { name?: string; description?: string | null; archived?: boolean }) =>
      boardApi.updateBoard(boardId, payload),
    onSuccess: (updated, variables) => {
      queryClient.setQueryData(queryKeys.boards.detail(boardId), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      setDirtyBoardId(null);
      setDraftName(null);
      setDraftDescription(null);
      setFeedbackError(null);
      if (variables.archived === true) {
        setFeedbackSuccess('Đã lưu trữ bảng.');
      } else if (variables.archived === false) {
        setFeedbackSuccess('Đã khôi phục bảng.');
      } else {
        setFeedbackSuccess('Đã lưu thay đổi.');
      }
    },
    onError: (error) => {
      setFeedbackSuccess(null);
      const descriptor = resolveErrorDescriptor(error);
      setFeedbackError(descriptor?.message ?? 'Không thể cập nhật cài đặt bảng.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => boardApi.deleteBoard(boardId),
    onSuccess: () => {
      clearDeletedBoardState();
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.all });
      if (onDeleted) {
        onDeleted(boardId);
      } else {
        onBack?.();
      }
    },
    onError: (error) => {
      setFeedbackSuccess(null);
      const descriptor = resolveErrorDescriptor(error);
      setFeedbackError(descriptor?.message ?? 'Không thể xóa vĩnh viễn bảng.');
    },
  });

  const trimmedName = name.trim();
  const isArchived = Boolean(board?.archived);
  const isConfirmMatched = Boolean(board && confirmName === board.name);
  const isBusy = updateMutation.isPending || deleteMutation.isPending;

  const handleSaveDetails = () => {
    if (!board || isArchived || isReadOnly) {
      return;
    }
    if (trimmedName.length === 0) {
      setNameError('Vui lòng nhập tên bảng.');
      return;
    }
    if (trimmedName.length > BOARD_LIMITS.MAX_BOARD_NAME_LENGTH) {
      setNameError(`Tên bảng tối đa ${BOARD_LIMITS.MAX_BOARD_NAME_LENGTH} ký tự.`);
      return;
    }
    const trimmedDescription = description.trim();
    if (trimmedDescription.length > BOARD_LIMITS.MAX_BOARD_DESCRIPTION_LENGTH) {
      setFeedbackError(
        `Mô tả tối đa ${BOARD_LIMITS.MAX_BOARD_DESCRIPTION_LENGTH} ký tự.`,
      );
      return;
    }
    setNameError(null);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    updateMutation.mutate({
      name: trimmedName,
      description: trimmedDescription.length > 0 ? trimmedDescription : null,
    });
  };

  const handleToggleArchive = (nextArchived: boolean) => {
    if (!board || isReadOnly || isBusy) {
      return;
    }
    setFeedbackError(null);
    setFeedbackSuccess(null);
    // Backend rule: an archived board ONLY accepts `{ archived: false }` to restore.
    updateMutation.mutate({ archived: nextArchived });
  };

  const handleDeleteBoard = () => {
    if (!board || !isConfirmMatched || isReadOnly || isBusy) {
      return;
    }
    setFeedbackError(null);
    setFeedbackSuccess(null);
    deleteMutation.mutate();
  };

  if (!boardId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
        <TopAppBar variant="subpage" title="Cài đặt bảng" onBack={onBack} />
        <View style={styles.centeredState}>
          <AppText variant="bodyMedium" tone="muted">
            Không tìm thấy mã bảng hợp lệ.
          </AppText>
        </View>
      </View>
    );
  }

  const loadError = boardQuery.error ? resolveErrorDescriptor(boardQuery.error) : null;

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
      <TopAppBar variant="subpage" title="Cài đặt bảng" onBack={onBack} />

      <KeyboardAvoidingView
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'}
        style={styles.flexOne}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={boardQuery.isRefetching}
              onRefresh={() => void boardQuery.refetch()}
              tintColor={colors.brandPrimary}
            />
          }
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, SPACING['2xl']) },
          ]}>
          {boardQuery.isLoading ? (
            <View style={styles.centeredState}>
              <ActivityIndicator color={colors.brandPrimary} />
              <AppText variant="bodySmall" tone="muted">
                Đang tải cài đặt bảng…
              </AppText>
            </View>
          ) : loadError ? (
            <View
              accessibilityRole="alert"
              style={[
                styles.banner,
                { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
              ]}>
              <Icon name="AlertCircle" size={18} color={colors.dangerFg} />
              <View style={styles.flexOne}>
                <AppText variant="cardTitle" color={colors.dangerFg}>
                  {loadError.title}
                </AppText>
                <AppText variant="bodySmall" color={colors.dangerFg} selectable>
                  {loadError.message}
                </AppText>
              </View>
              <Button
                variant="secondary"
                size="sm"
                label="Thử lại"
                onPress={() => void boardQuery.refetch()}
              />
            </View>
          ) : board ? (
            <>
              {isReadOnly ? (
                <View
                  testID={`${testID}-readonly-banner`}
                  style={[
                    styles.banner,
                    { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
                  ]}>
                  <Icon name="Lock" size={16} color={colors.warningFg} />
                  <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
                    Bạn chỉ có quyền xem cài đặt bảng. Liên hệ quản trị viên để chỉnh sửa hoặc xóa.
                  </AppText>
                </View>
              ) : null}

              {isArchived ? (
                <View
                  testID={`${testID}-archived-banner`}
                  style={[
                    styles.banner,
                    { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
                  ]}>
                  <Icon name="Archive" size={16} color={colors.infoFg} />
                  <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
                    Bảng đang lưu trữ. Hãy khôi phục bảng trước khi chỉnh sửa tên hoặc mô tả.
                  </AppText>
                </View>
              ) : null}

              {feedbackError ? (
                <View
                  accessibilityRole="alert"
                  testID={`${testID}-error-banner`}
                  style={[
                    styles.banner,
                    { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
                  ]}>
                  <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
                  <AppText
                    variant="bodySmall"
                    color={colors.dangerFg}
                    selectable
                    style={styles.flexOne}>
                    {feedbackError}
                  </AppText>
                </View>
              ) : null}

              {feedbackSuccess ? (
                <View
                  testID={`${testID}-success-banner`}
                  style={[
                    styles.banner,
                    { backgroundColor: colors.successBg, borderColor: colors.successFg },
                  ]}>
                  <Icon name="CheckCircle" size={16} color={colors.successFg} />
                  <AppText variant="bodySmall" color={colors.successFg} style={styles.flexOne}>
                    {feedbackSuccess}
                  </AppText>
                </View>
              ) : null}

              {/* General Info */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                ]}>
                <View style={styles.cardHeaderRow}>
                  <AppText variant="headingSmall" tone="primary">
                    Thông tin bảng
                  </AppText>
                  {isArchived ? <Badge label="Đã lưu trữ" tone="warning" size="sm" /> : null}
                </View>

                <InputField
                  label="Tên bảng *"
                  value={name}
                  onChangeText={(value) => {
                    setDirtyBoardId(board.id);
                    setDraftName(value);
                    if (nameError) {
                      setNameError(null);
                    }
                  }}
                  maxLength={BOARD_LIMITS.MAX_BOARD_NAME_LENGTH}
                  errorText={nameError ?? undefined}
                  disabled={isReadOnly || isArchived || isBusy}
                  testID={`${testID}-name-input`}
                />

                <InputField
                  label="Mô tả"
                  placeholder="Thêm mô tả cho bảng…"
                  value={description}
                  onChangeText={(value) => {
                    setDirtyBoardId(board.id);
                    setDraftDescription(value);
                  }}
                  maxLength={BOARD_LIMITS.MAX_BOARD_DESCRIPTION_LENGTH}
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                  disabled={isReadOnly || isArchived || isBusy}
                  inputStyle={styles.multilineInput}
                  testID={`${testID}-description-input`}
                />

                <Button
                  variant="primary"
                  size="md"
                  fullWidth
                  label="Lưu thay đổi"
                  loading={updateMutation.isPending && !isArchived}
                  disabled={isReadOnly || isArchived || isBusy || trimmedName.length === 0}
                  onPress={handleSaveDetails}
                  testID={`${testID}-save-button`}
                />
              </View>

              {/* Archive Card */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
                ]}>
                <View style={styles.toggleRow}>
                  <View style={styles.flexOne}>
                    <AppText variant="headingSmall" tone="primary">
                      Lưu trữ bảng
                    </AppText>
                    <AppText variant="bodySmall" tone="muted">
                      Bạn có thể khôi phục bảng sau.
                    </AppText>
                  </View>
                  <ToggleSwitch
                    value={isArchived}
                    onValueChange={handleToggleArchive}
                    disabled={isReadOnly || isBusy}
                    accessibilityLabel="Lưu trữ bảng"
                    testID={`${testID}-archive-toggle`}
                  />
                </View>
              </View>

              {/* Danger Zone */}
              {!isReadOnly ? (
                <View
                  testID={`${testID}-danger-zone`}
                  style={[
                    styles.card,
                    {
                      backgroundColor: colors.dangerBg,
                      borderColor: colors.dangerFg,
                    },
                  ]}>
                  <View style={styles.dangerHeader}>
                    <Icon name="AlertTriangle" size={18} color={colors.dangerFg} />
                    <AppText variant="headingSmall" color={colors.dangerFg}>
                      Xóa vĩnh viễn
                    </AppText>
                  </View>

                  <AppText variant="bodySmall" color={colors.textPrimary}>
                    Nhập chính xác tên bảng để xác nhận xóa.
                  </AppText>

                  <View
                    style={[
                      styles.expectedNameChip,
                      {
                        backgroundColor: colors.bgSurface,
                        borderColor: colors.borderStrong,
                      },
                    ]}>
                    <AppText
                      variant="monoCode"
                      color={colors.textPrimary}
                      selectable
                      testID={`${testID}-expected-board-name`}>
                      {board.name}
                    </AppText>
                  </View>

                  <InputField
                    placeholder="Nhập tên bảng…"
                    value={confirmName}
                    onChangeText={setConfirmName}
                    autoCapitalize="none"
                    autoCorrect={false}
                    surfaceVariant="surface"
                    disabled={isBusy}
                    accessibilityLabel="Xác nhận tên bảng để xóa"
                    testID={`${testID}-delete-confirm-input`}
                  />

                  <Button
                    variant="danger"
                    size="lg"
                    fullWidth
                    label="Xóa vĩnh viễn bảng"
                    loading={deleteMutation.isPending}
                    disabled={!isConfirmMatched || isBusy}
                    onPress={handleDeleteBoard}
                    testID={`${testID}-delete-button`}
                  />
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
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
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  card: {
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  multilineInput: {
    minHeight: 72,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  dangerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  expectedNameChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  centeredState: {
    paddingVertical: SPACING['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
});
