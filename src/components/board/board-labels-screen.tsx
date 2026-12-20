import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheetShell } from '@/components/molecules/bottom-sheet-shell';
import { ModalDialogShell } from '@/components/molecules/modal-dialog-shell';
import { TopAppBar } from '@/components/molecules/top-app-bar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { InputField } from '@/components/ui/input-field';
import { AppText } from '@/components/ui/text';
import { boardApi } from '@/lib/board-api';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import { resolveErrorDescriptor } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { taskApi } from '@/lib/task-api';
import { useAuthStore } from '@/stores/auth-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import {
  DARK_COLORS,
  LABEL_PALETTE_SAMPLES,
  LABEL_PICKER_SWATCH_KEYS,
  RADIUS,
  SPACING,
} from '@/theme/tokens';
import { BOARD_LIMITS, type BoardLabelResponse } from '@/types/board';

export interface BoardLabelsScreenProps {
  boardId: string;
  userRole?: string | null;
  onBack?: () => void;
  testID?: string;
}

const HEX_COLOR_RE = /^#[0-9A-F]{6}$/;

function isRestrictedRole(role: string | null | undefined): boolean {
  if (!role) {
    return false;
  }
  const normalized = role.trim().toUpperCase();
  return normalized === 'MEMBER' || normalized === 'VIEWER';
}

function normalizeHex(raw: string): string {
  return raw.trim().toUpperCase();
}

function getSwatchCheckColor(hex: string): string {
  const normalized = normalizeHex(hex);
  if (!HEX_COLOR_RE.test(normalized)) {
    return DARK_COLORS.textPrimary;
  }
  const r = Number.parseInt(normalized.slice(1, 3), 16);
  const g = Number.parseInt(normalized.slice(3, 5), 16);
  const b = Number.parseInt(normalized.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? DARK_COLORS.bgCanvas : DARK_COLORS.textPrimary;
}

function formatLabelMutationError(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.code === 'LABEL_NAME_TAKEN') {
      return 'Tên nhãn này đã tồn tại trên bảng.';
    }
    if (error.code === 'LABEL_LIMIT_REACHED') {
      return 'Đã đạt giới hạn 50 nhãn trên mỗi bảng.';
    }
    if (error.status === 403) {
      return 'Bạn không có quyền quản lý nhãn trên bảng này.';
    }
  }
  return resolveErrorDescriptor(error)?.message ?? fallback;
}

export function BoardLabelsScreen({
  boardId,
  userRole,
  onBack,
  testID = 'board-labels-screen',
}: BoardLabelsScreenProps) {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((state) => state.user?.id ?? null);

  const swatchHexOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const sample of LABEL_PALETTE_SAMPLES) {
      const hex = normalizeHex(sample.hex);
      if (HEX_COLOR_RE.test(hex) && !seen.has(hex)) {
        seen.add(hex);
        list.push(hex);
      }
    }
    for (const key of LABEL_PICKER_SWATCH_KEYS) {
      const hex = normalizeHex(colors[key]);
      if (HEX_COLOR_RE.test(hex) && !seen.has(hex)) {
        seen.add(hex);
        list.push(hex);
      }
    }
    return list;
  }, [colors]);

  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(LABEL_PALETTE_SAMPLES[0].hex);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [editingLabel, setEditingLabel] = useState<BoardLabelResponse | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<string>(LABEL_PALETTE_SAMPLES[0].hex);
  const [editError, setEditError] = useState<string | null>(null);
  const [deletingLabel, setDeletingLabel] = useState<BoardLabelResponse | null>(null);

  useEffect(() => {
    if (!boardId) {
      return;
    }
    return subscribeToBoardRealtime(queryClient, boardId, {
      onBoardDeleted: () => {
        onBack?.();
      },
    });
  }, [boardId, onBack, queryClient]);

  const labelsQuery = useQuery({
    queryKey: queryKeys.boards.labels(boardId),
    queryFn: ({ signal }) => boardApi.listBoardLabels(boardId, signal),
    enabled: Boolean(boardId),
  });

  const boardQuery = useQuery({
    queryKey: queryKeys.boards.detail(boardId),
    queryFn: ({ signal }) => boardApi.getBoard(boardId, signal),
    enabled: Boolean(boardId),
    retry: false,
  });

  const membersQuery = useQuery({
    queryKey: queryKeys.workspaces.membersSearch(
      boardQuery.data?.workspaceId ?? '',
      '',
      0,
      100,
    ),
    queryFn: ({ signal }) =>
      taskApi.searchWorkspaceMembers(
        boardQuery.data!.workspaceId,
        { page: 0, size: 100 },
        signal,
      ),
    enabled:
      userRole === undefined &&
      Boolean(boardQuery.data?.workspaceId) &&
      Boolean(currentUserId),
    staleTime: 60_000,
    retry: false,
  });

  // Best-effort task usage counts per label across columns (backend Label DTO has no count field).
  const usageCountsQuery = useQuery({
    queryKey: [...queryKeys.boards.labels(boardId), 'usage-counts'] as const,
    queryFn: async ({ signal }) => {
      const counts: Record<string, number> = {};
      const columns = await boardApi.listColumns(boardId, signal);
      if (!Array.isArray(columns) || columns.length === 0) {
        return counts;
      }
      const pages = await Promise.all(
        columns.map((col) =>
          boardApi
            .listColumnTasks(col.id, { page: 0, size: 100 }, signal)
            .catch(() => null),
        ),
      );
      for (const page of pages) {
        if (!page) {
          continue;
        }
        for (const task of page.items) {
          for (const lbl of task.labels) {
            counts[lbl.id] = (counts[lbl.id] ?? 0) + 1;
          }
        }
      }
      return counts;
    },
    enabled: Boolean(boardId) && Boolean(labelsQuery.data && labelsQuery.data.length > 0),
    staleTime: 30_000,
    retry: false,
  });

  const resolvedRole = (() => {
    if (userRole !== undefined) {
      return userRole;
    }
    if (!currentUserId || !membersQuery.data?.items) {
      return null;
    }
    return membersQuery.data.items.find((m) => m.userId === currentUserId)?.role ?? null;
  })();

  const isReadOnly = isRestrictedRole(resolvedRole);
  const labels = labelsQuery.data ?? [];
  const usageCounts = usageCountsQuery.data ?? {};
  const isAtLimit = labels.length >= BOARD_LIMITS.MAX_LABELS_PER_BOARD;

  const createMutation = useMutation({
    mutationFn: (payload: { name: string; color: string }) =>
      boardApi.createBoardLabel(boardId, {
        name: payload.name,
        color: normalizeHex(payload.color),
      }),
    onSuccess: () => {
      setNewName('');
      setFeedbackError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.labels(boardId) });
    },
    onError: (error) => {
      setFeedbackError(formatLabelMutationError(error, 'Không thể tạo nhãn mới.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { labelId: string; name: string; color: string }) =>
      boardApi.updateBoardLabel(boardId, payload.labelId, {
        name: payload.name,
        color: normalizeHex(payload.color),
      }),
    onSuccess: () => {
      setEditingLabel(null);
      setEditError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.labels(boardId) });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.boards.columnTasksRoot(boardId),
      });
    },
    onError: (error) => {
      setEditError(formatLabelMutationError(error, 'Không thể cập nhật nhãn.'));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (labelId: string) => boardApi.deleteBoardLabel(boardId, labelId),
    onSuccess: () => {
      setDeletingLabel(null);
      setFeedbackError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.boards.labels(boardId) });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.boards.columnTasksRoot(boardId),
      });
    },
    onError: (error) => {
      setDeletingLabel(null);
      setFeedbackError(formatLabelMutationError(error, 'Không thể xóa nhãn.'));
    },
  });

  const handleQuickCreate = () => {
    if (isAtLimit || isReadOnly || createMutation.isPending) {
      return;
    }
    const trimmed = newName.trim();
    if (trimmed.length === 0) {
      setFeedbackError('Vui lòng nhập tên nhãn.');
      return;
    }
    if (trimmed.length > BOARD_LIMITS.MAX_LABEL_NAME_LENGTH) {
      setFeedbackError(`Tên nhãn tối đa ${BOARD_LIMITS.MAX_LABEL_NAME_LENGTH} ký tự.`);
      return;
    }
    const normalizedColor = normalizeHex(newColor);
    if (!HEX_COLOR_RE.test(normalizedColor)) {
      setFeedbackError('Mã màu nhãn phải theo định dạng #RRGGBB.');
      return;
    }
    setFeedbackError(null);
    createMutation.mutate({ name: trimmed, color: normalizedColor });
  };

  const openEditSheet = (label: BoardLabelResponse) => {
    setEditingLabel(label);
    setEditName(label.name);
    setEditColor(normalizeHex(label.color));
    setEditError(null);
  };

  const handleSaveEdit = () => {
    if (!editingLabel || isReadOnly || updateMutation.isPending) {
      return;
    }
    const trimmed = editName.trim();
    if (trimmed.length === 0) {
      setEditError('Vui lòng nhập tên nhãn.');
      return;
    }
    if (trimmed.length > BOARD_LIMITS.MAX_LABEL_NAME_LENGTH) {
      setEditError(`Tên nhãn tối đa ${BOARD_LIMITS.MAX_LABEL_NAME_LENGTH} ký tự.`);
      return;
    }
    const normalizedColor = normalizeHex(editColor);
    if (!HEX_COLOR_RE.test(normalizedColor)) {
      setEditError('Mã màu nhãn phải theo định dạng #RRGGBB.');
      return;
    }
    setEditError(null);
    updateMutation.mutate({
      labelId: editingLabel.id,
      name: trimmed,
      color: normalizedColor,
    });
  };

  const screenTitle = `Nhãn (${labels.length}/${BOARD_LIMITS.MAX_LABELS_PER_BOARD})`;
  const loadError = labelsQuery.error ? resolveErrorDescriptor(labelsQuery.error) : null;

  if (!boardId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
        <TopAppBar variant="subpage" title="Nhãn (0/50)" onBack={onBack} />
        <View style={styles.centeredState}>
          <AppText variant="bodyMedium" tone="muted">
            Không tìm thấy mã bảng hợp lệ.
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
      <TopAppBar variant="subpage" title={screenTitle} onBack={onBack} />

      <KeyboardAvoidingView
        behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'}
        style={styles.flexOne}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={labelsQuery.isRefetching}
              onRefresh={() => {
                void labelsQuery.refetch();
                void usageCountsQuery.refetch();
              }}
              tintColor={colors.brandPrimary}
            />
          }
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, SPACING['2xl']) },
          ]}>
          {isReadOnly ? (
            <View
              testID={`${testID}-readonly-banner`}
              style={[
                styles.banner,
                { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
              ]}>
              <Icon name="Lock" size={16} color={colors.warningFg} />
              <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
                Bạn chỉ có quyền xem danh sách nhãn.
              </AppText>
            </View>
          ) : null}

          {isAtLimit ? (
            <View
              testID={`${testID}-limit-banner`}
              style={[
                styles.banner,
                { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
              ]}>
              <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
              <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
                Đã đạt giới hạn 50 nhãn trên mỗi bảng.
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

          {/* Quick Create Form */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
            ]}>
            <View style={styles.inlineRow}>
              <View style={styles.flexOne}>
                <InputField
                  placeholder="Tên nhãn mới…"
                  value={newName}
                  onChangeText={setNewName}
                  maxLength={BOARD_LIMITS.MAX_LABEL_NAME_LENGTH}
                  disabled={isAtLimit || isReadOnly || createMutation.isPending}
                  accessibilityLabel="Tên nhãn mới"
                  returnKeyType="done"
                  onSubmitEditing={handleQuickCreate}
                  testID={`${testID}-new-name-input`}
                />
              </View>
              <Button
                variant="primary"
                size="md"
                label="Thêm"
                loading={createMutation.isPending}
                disabled={isAtLimit || isReadOnly || newName.trim().length === 0}
                onPress={handleQuickCreate}
                testID={`${testID}-create-button`}
                style={styles.createButton}
              />
            </View>

            <View style={styles.swatchSection}>
              <AppText variant="microCaption" tone="muted">
                Màu nhãn ({normalizeHex(newColor)})
              </AppText>
              <View style={styles.swatchRow}>
                {swatchHexOptions.map((hex) => {
                  const selected = normalizeHex(newColor) === hex;
                  return (
                    <Pressable
                      key={hex}
                      accessibilityRole="button"
                      accessibilityLabel={`Chọn màu ${hex}`}
                      accessibilityState={{ selected, disabled: isAtLimit || isReadOnly }}
                      disabled={isAtLimit || isReadOnly}
                      onPress={() => setNewColor(hex)}
                      testID={`${testID}-swatch-${hex.slice(1)}`}
                      style={[
                        styles.swatchCircle,
                        {
                          backgroundColor: hex,
                          borderColor: selected ? colors.textPrimary : 'transparent',
                          borderWidth: selected ? 2.5 : 0,
                        },
                      ]}>
                      {selected ? (
                        <Icon name="Check" size={14} color={getSwatchCheckColor(hex)} strokeWidth={2.5} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Labels List */}
          {labelsQuery.isLoading ? (
            <View style={styles.centeredState}>
              <ActivityIndicator color={colors.brandPrimary} />
              <AppText variant="bodySmall" tone="muted">
                Đang tải danh sách nhãn…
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
                onPress={() => void labelsQuery.refetch()}
              />
            </View>
          ) : labels.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}>
              <Icon name="Tag" size={28} color={colors.textMuted} />
              <AppText variant="bodyMedium" tone="muted">
                Chưa có nhãn nào trên bảng này.
              </AppText>
            </View>
          ) : (
            <View
              testID={`${testID}-list`}
              style={[
                styles.listCard,
                { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
              ]}>
              {labels.map((label, index) => {
                const hex = normalizeHex(label.color);
                const count = usageCounts[label.id] ?? 0;
                const isLast = index === labels.length - 1;
                return (
                  <View
                    key={label.id}
                    testID={`${testID}-item-${label.id}`}
                    style={[
                      styles.labelRow,
                      !isLast
                        ? {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: colors.borderSubtle,
                          }
                        : null,
                    ]}>
                    <View
                      style={[
                        styles.labelPill,
                        {
                          backgroundColor: `${hex}22`,
                          borderColor: hex,
                        },
                      ]}>
                      <View style={[styles.labelDot, { backgroundColor: hex }]} />
                      <AppText
                        variant="labelSmall"
                        color={colors.textPrimary}
                        numberOfLines={1}>
                        {label.name}
                      </AppText>
                    </View>

                    <View style={styles.labelMetaRight}>
                      <AppText
                        variant="microCaption"
                        tone="muted"
                        style={styles.tabular}>
                        {count} thẻ
                      </AppText>
                      <Badge label={hex} tone="neutral" size="sm" />
                      {!isReadOnly ? (
                        <View style={styles.rowActions}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Sửa nhãn ${label.name}`}
                            onPress={() => openEditSheet(label)}
                            testID={`${testID}-edit-${label.id}`}
                            style={({ pressed }) => [
                              styles.iconActionBtn,
                              pressed
                                ? { backgroundColor: colors.bgSurfaceInteractive }
                                : null,
                            ]}>
                            <Icon name="Settings" size={16} color={colors.textSecondary} />
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Xóa nhãn ${label.name}`}
                            onPress={() => setDeletingLabel(label)}
                            testID={`${testID}-delete-${label.id}`}
                            style={({ pressed }) => [
                              styles.iconActionBtn,
                              pressed ? { backgroundColor: colors.dangerBg } : null,
                            ]}>
                            <Icon name="Trash" size={16} color={colors.dangerFg} />
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Edit Label Sheet */}
      <BottomSheetShell
        visible={editingLabel !== null}
        onClose={() => setEditingLabel(null)}
        title="Sửa nhãn"
        testID={`${testID}-edit-sheet`}
        footer={
          <Button
            variant="primary"
            size="lg"
            fullWidth
            label="Lưu"
            loading={updateMutation.isPending}
            disabled={editName.trim().length === 0 || updateMutation.isPending}
            onPress={handleSaveEdit}
            testID={`${testID}-edit-save`}
          />
        }>
        {editError ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.banner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
            <AppText variant="bodySmall" color={colors.dangerFg} style={styles.flexOne}>
              {editError}
            </AppText>
          </View>
        ) : null}

        <InputField
          label="Tên nhãn *"
          value={editName}
          onChangeText={setEditName}
          maxLength={BOARD_LIMITS.MAX_LABEL_NAME_LENGTH}
          surfaceVariant="surface"
          testID={`${testID}-edit-name-input`}
        />

        <View style={styles.swatchSection}>
          <AppText variant="microCaption" tone="muted">
            Màu nhãn ({normalizeHex(editColor)})
          </AppText>
          <View style={styles.swatchRow}>
            {swatchHexOptions.map((hex) => {
              const selected = normalizeHex(editColor) === hex;
              return (
                <Pressable
                  key={hex}
                  accessibilityRole="button"
                  accessibilityLabel={`Chọn màu sửa ${hex}`}
                  accessibilityState={{ selected }}
                  onPress={() => setEditColor(hex)}
                  style={[
                    styles.swatchCircle,
                    {
                      backgroundColor: hex,
                      borderColor: selected ? colors.textPrimary : 'transparent',
                      borderWidth: selected ? 2.5 : 0,
                    },
                  ]}>
                  {selected ? (
                    <Icon name="Check" size={14} color={getSwatchCheckColor(hex)} strokeWidth={2.5} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </BottomSheetShell>

      {/* Delete Label Confirmation */}
      <ModalDialogShell
        visible={deletingLabel !== null}
        title="Xóa nhãn này khỏi bảng?"
        body={
          deletingLabel
            ? `Nhãn "${deletingLabel.name}" sẽ bị gỡ khỏi toàn bộ thẻ trên bảng.`
            : undefined
        }
        tone="danger"
        cancelLabel="Hủy"
        confirmLabel="Xóa nhãn"
        confirmLoading={deleteMutation.isPending}
        onCancel={() => setDeletingLabel(null)}
        onConfirm={() => {
          if (deletingLabel) {
            deleteMutation.mutate(deletingLabel.id);
          }
        }}
        testID={`${testID}-delete-dialog`}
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
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  createButton: {
    minHeight: 46,
    paddingHorizontal: SPACING.lg,
  },
  swatchSection: {
    gap: SPACING.xs,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  swatchCircle: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  labelRow: {
    minHeight: 56,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    gap: SPACING.sm,
  },
  labelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.micro,
    borderWidth: 1,
    gap: 6,
    maxWidth: '55%',
  },
  labelDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.full,
  },
  labelMetaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconActionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  emptyCard: {
    padding: SPACING['2xl'],
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  centeredState: {
    paddingVertical: SPACING['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
});
