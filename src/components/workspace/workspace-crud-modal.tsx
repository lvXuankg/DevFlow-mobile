import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BottomSheetShell } from '@/components/molecules';
import { AppText, Badge, Button, Icon, InputField } from '@/components/ui';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import {
  WORKSPACE_SETTINGS_T064_ENABLED,
  isUnsupportedEndpointError,
  workspaceOpsApi,
} from '@/lib/workspace-ops-api';
import { RADIUS, SPACING, useDevFlowTheme } from '@/theme';
import type { WorkspaceSummary } from '@/types/auth';
import { MAX_OWNED_WORKSPACES, isWorkspaceOwner } from '@/types/workspace-ops';

export type WorkspaceCrudMode = 'create' | 'edit';

export interface WorkspaceCrudModalProps {
  visible: boolean;
  mode: WorkspaceCrudMode;
  workspace: WorkspaceSummary | null;
  ownedWorkspaceCount: number;
  onClose: () => void;
  onCreated?: (workspace: WorkspaceSummary) => void;
  onUpdated?: (workspaceId: string, newName: string) => void;
  onDeleted?: (workspaceId: string) => void;
}

export function WorkspaceCrudModal(props: WorkspaceCrudModalProps) {
  if (!props.visible) {
    return null;
  }
  const key = `${props.mode}:${props.workspace?.id ?? 'new'}:${props.workspace?.name ?? ''}`;
  return <WorkspaceCrudModalContent key={key} {...props} />;
}

function WorkspaceCrudModalContent({
  mode,
  workspace,
  ownedWorkspaceCount,
  onClose,
  onCreated,
  onUpdated,
  onDeleted,
}: WorkspaceCrudModalProps) {
  const { colors } = useDevFlowTheme();
  const copy = useWorkspaceAccountCopy();

  const [name, setName] = useState(mode === 'edit' ? (workspace?.name ?? '') : '');
  const [confirmName, setConfirmName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [t064Unavailable, setT064Unavailable] = useState(!WORKSPACE_SETTINGS_T064_ENABLED);

  const isOwner = mode === 'edit' ? isWorkspaceOwner(workspace?.role) : true;
  const atCreateLimit = mode === 'create' && ownedWorkspaceCount >= MAX_OWNED_WORKSPACES;
  const exactDeleteMatch =
    mode === 'edit' &&
    Boolean(workspace?.name) &&
    confirmName.normalize('NFC') === (workspace?.name ?? '').normalize('NFC');

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 100) {
      setErrorText(copy.workspaceCrud.nameRequired);
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      const created = await workspaceOpsApi.createWorkspace({ name: trimmed });
      setStatusMessage(copy.workspaceCrud.createSuccess);
      onCreated?.(created);
      onClose();
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.status === 409 || error.status === 422 || error.code === 'WORKSPACE_LIMIT_REACHED')
      ) {
        setErrorText(
          error.code === 'WORKSPACE_LIMIT_REACHED'
            ? copy.workspaceCrud.limitReachedError
            : getErrorMessage(error),
        );
      } else {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRename = async () => {
    if (!workspace || !isOwner || t064Unavailable) {
      return;
    }
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 100) {
      setErrorText(copy.workspaceCrud.nameRequired);
      return;
    }
    setSubmitting(true);
    setErrorText(null);
    try {
      const updated = await workspaceOpsApi.patchWorkspaceSettings(workspace.id, {
        name: trimmed,
      });
      setStatusMessage(copy.workspaceCrud.renameSuccess);
      onUpdated?.(workspace.id, updated.name);
      onClose();
    } catch (error) {
      if (isUnsupportedEndpointError(error)) {
        setT064Unavailable(true);
        setErrorText(copy.workspaceCrud.t064GapNote);
      } else {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!workspace || !isOwner || t064Unavailable) {
      return;
    }
    if (!exactDeleteMatch) {
      setErrorText(copy.workspaceCrud.deleteMismatchError);
      return;
    }
    setDeleting(true);
    setErrorText(null);
    try {
      await workspaceOpsApi.deleteWorkspace(workspace.id, {
        confirmationName: confirmName,
      });
      setStatusMessage(copy.workspaceCrud.deleteSuccess);
      onDeleted?.(workspace.id);
      onClose();
    } catch (error) {
      if (isUnsupportedEndpointError(error)) {
        setT064Unavailable(true);
        setErrorText(copy.workspaceCrud.t064GapNote);
      } else if (error instanceof ApiError && error.code === 'WORKSPACE_NAME_MISMATCH') {
        setErrorText(copy.workspaceCrud.deleteMismatchError);
      } else {
        setErrorText(getErrorMessage(error));
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <BottomSheetShell
      visible
      onClose={onClose}
      title={mode === 'create' ? copy.workspaceCrud.createTitle : copy.workspaceCrud.editTitle}
      subtitle={
        mode === 'create' ? copy.workspaceCrud.createSubtitle : copy.workspaceCrud.editSubtitle
      }
      closeAccessibilityLabel={copy.common.close}
      testID="workspace-crud-modal"
      footer={
        mode === 'create' ? (
          <Button
            label={copy.workspaceCrud.createCta}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={atCreateLimit}
            onPress={() => {
              void handleCreate();
            }}
            testID="workspace-crud-create-submit"
          />
        ) : (
          <Button
            label={copy.workspaceCrud.saveNameCta}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            disabled={!isOwner || t064Unavailable || deleting}
            onPress={() => {
              void handleRename();
            }}
            testID="workspace-crud-rename-submit"
          />
        )
      }>
      {mode === 'create' ? (
        <View
          style={[
            styles.infoBox,
            {
              backgroundColor: atCreateLimit ? colors.warningBg : colors.bgSurface,
              borderColor: atCreateLimit ? colors.warningFg : colors.borderSubtle,
            },
          ]}>
          <Icon
            name={atCreateLimit ? 'AlertTriangle' : 'LayoutGrid'}
            size={16}
            color={atCreateLimit ? colors.warningFg : colors.brandPrimary}
          />
          <AppText
            variant="bodySmall"
            color={atCreateLimit ? colors.warningFg : colors.textSecondary}
            style={styles.flexOne}>
            {copy.workspaceCrud.limitLabel(ownedWorkspaceCount, MAX_OWNED_WORKSPACES)}
          </AppText>
          <Badge
            label={`${ownedWorkspaceCount}/${MAX_OWNED_WORKSPACES}`}
            tone={atCreateLimit ? 'warning' : 'brand'}
            size="sm"
          />
        </View>
      ) : null}

      {mode === 'edit' && !isOwner ? (
        <View
          style={[
            styles.infoBox,
            { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
          ]}>
          <Icon name="Lock" size={16} color={colors.infoFg} />
          <AppText variant="bodySmall" color={colors.infoFg} style={styles.flexOne}>
            {copy.workspaceCrud.ownerOnlyNote}
          </AppText>
        </View>
      ) : null}

      {mode === 'edit' && t064Unavailable ? (
        <View
          testID="workspace-crud-t064-banner"
          style={[
            styles.infoBox,
            { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
          ]}>
          <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
          <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
            {copy.workspaceCrud.t064GapNote}
          </AppText>
        </View>
      ) : null}

      <InputField
        label={copy.workspaceCrud.nameLabel}
        placeholder={copy.workspaceCrud.namePlaceholder}
        value={name}
        onChangeText={setName}
        maxLength={100}
        disabled={mode === 'edit' && (!isOwner || t064Unavailable)}
        testID="workspace-crud-name-input"
      />

      {errorText ? (
        <AppText selectable variant="bodySmall" tone="danger" testID="workspace-crud-error">
          {errorText}
        </AppText>
      ) : null}

      {statusMessage ? (
        <AppText variant="bodySmall" tone="success" testID="workspace-crud-status">
          {statusMessage}
        </AppText>
      ) : null}

      {mode === 'edit' && workspace ? (
        <View
          testID="workspace-crud-danger-zone"
          style={[
            styles.dangerBox,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <AppText variant="eyebrow" color={colors.dangerFg}>
            {copy.workspaceCrud.dangerZoneTitle}
          </AppText>
          <AppText variant="bodySmall" tone="secondary">
            {copy.workspaceCrud.dangerZoneDesc}
          </AppText>
          <InputField
            label={copy.workspaceCrud.deleteConfirmLabel(workspace.name)}
            placeholder={copy.workspaceCrud.deleteConfirmPlaceholder}
            value={confirmName}
            onChangeText={setConfirmName}
            disabled={!isOwner || t064Unavailable}
            autoCapitalize="none"
            autoCorrect={false}
            surfaceVariant="surface"
            testID="workspace-crud-delete-confirm-input"
          />
          <Button
            label={copy.workspaceCrud.deleteCta}
            variant="danger"
            size="md"
            fullWidth
            loading={deleting}
            disabled={!isOwner || t064Unavailable || !exactDeleteMatch || submitting}
            onPress={() => {
              void handleDelete();
            }}
            testID="workspace-crud-delete-submit"
          />
        </View>
      ) : null}
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  dangerBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
});
