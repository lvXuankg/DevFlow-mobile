import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ModalDialogShell } from '@/components/molecules';
import { AppText, Avatar, Badge, Button, Icon } from '@/components/ui';
import { useLocaleStore } from '@/stores/locale-store';
import {
  COMPONENT_RADIUS,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';
import type {
  EtagConflictDialogProps,
  MentionAutocompletePopupProps,
} from '@/types/phase3-contracts';
import type { WorkspaceMemberSummary } from '@/types/task';

export interface ActiveMentionToken {
  start: number;
  end: number;
  query: string;
}

const MAX_VISIBLE_SUGGESTIONS = 6;
const MENTION_BOUNDARY_RE = /[\s([{"'.,;:!?]/;

function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function readOptionalStringProp(source: object, key: string): string | null {
  if (!(key in source)) {
    return null;
  }
  const value = (source as Record<string, unknown>)[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Derives a clean lowercase `@handle` token for a workspace member.
 * Uses explicit `handle` when present, else diacritic-stripped full name, else email local part.
 */
export function deriveMemberHandle(member: WorkspaceMemberSummary): string {
  const explicitHandle = readOptionalStringProp(member, 'handle');
  if (explicitHandle) {
    return explicitHandle.replace(/^@+/, '').toLowerCase();
  }

  const normalizedName = normalizeSearchText(member.fullName).replace(
    /[^a-z0-9._-]+/g,
    '',
  );
  if (normalizedName.length > 0) {
    return normalizedName;
  }

  const email = readOptionalStringProp(member, 'email');
  if (email) {
    const localPart = email.split('@')[0] ?? '';
    const cleaned = normalizeSearchText(localPart).replace(/[^a-z0-9._-]+/g, '');
    if (cleaned.length > 0) {
      return cleaned;
    }
  }

  return member.userId.slice(0, 8).toLowerCase();
}

/**
 * Filters workspace members by name, optional email, or derived handle (diacritic-insensitive).
 */
export function filterMentionMembers(
  members: readonly WorkspaceMemberSummary[],
  query: string,
): WorkspaceMemberSummary[] {
  const cleanQuery = normalizeSearchText(query.replace(/^@+/, ''));
  if (cleanQuery.length === 0) {
    return members.slice(0, MAX_VISIBLE_SUGGESTIONS);
  }

  return members
    .filter((member) => {
      const normalizedName = normalizeSearchText(member.fullName);
      const handle = deriveMemberHandle(member);
      const email = readOptionalStringProp(member, 'email');
      const normalizedEmail = email ? normalizeSearchText(email) : '';
      return (
        normalizedName.includes(cleanQuery) ||
        handle.includes(cleanQuery) ||
        (normalizedEmail.length > 0 && normalizedEmail.includes(cleanQuery))
      );
    })
    .slice(0, MAX_VISIBLE_SUGGESTIONS);
}

/**
 * Finds the active `@query` mention token ending at `cursorIndex`.
 * Returns `null` when the caret is not inside a mention token.
 */
export function findActiveMentionToken(
  text: string,
  cursorIndex: number,
): ActiveMentionToken | null {
  const clampedCursor = Math.max(0, Math.min(text.length, cursorIndex));
  let index = clampedCursor - 1;

  while (index >= 0) {
    const char = text[index];
    if (char === '@') {
      const prevChar = index > 0 ? text[index - 1] : '';
      if (index === 0 || MENTION_BOUNDARY_RE.test(prevChar)) {
        const query = text.slice(index + 1, clampedCursor);
        if (!/\s/.test(query)) {
          return { start: index, end: clampedCursor, query };
        }
      }
      return null;
    }
    if (/\s/.test(char)) {
      return null;
    }
    index -= 1;
  }

  return null;
}

/**
 * Inserts `@handle ` cleanly in place of `token`, returning updated text and cursor offset.
 */
export function insertMentionToken(
  text: string,
  token: ActiveMentionToken,
  handle: string,
): { nextText: string; nextCursor: number; mentionText: string } {
  const mentionText = `@${handle.replace(/^@+/, '')}`;
  const replacement = `${mentionText} `;
  const before = text.slice(0, token.start);
  const after = text.slice(token.end);
  const nextText = `${before}${replacement}${after}`;
  return {
    nextText,
    nextCursor: before.length + replacement.length,
    mentionText,
  };
}

function getRoleBadgeLabel(role: string, locale: 'vi' | 'en'): string | null {
  const upper = role.toUpperCase();
  if (upper === 'OWNER') {
    return locale === 'en' ? 'Owner' : 'Chủ sở hữu';
  }
  if (upper === 'ADMIN') {
    return locale === 'en' ? 'Admin' : 'Quản trị';
  }
  return null;
}

/**
 * `MOD-25` @Mention autocomplete popup reused by `SCR-17` description & `SCR-19` comments.
 */
export function MentionAutocompletePopup({
  visible,
  query,
  members,
  onSelectMember,
  onClose,
  testID = 'mention-autocomplete-popup',
}: MentionAutocompletePopupProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);

  const filteredMembers = useMemo(
    () => filterMentionMembers(members, query),
    [members, query],
  );

  if (!visible) {
    return null;
  }

  return (
    <View
      accessibilityViewIsModal={false}
      testID={testID}
      style={[
        styles.popupCard,
        shadows.floating,
        {
          backgroundColor: colors.bgSurfaceElevated,
          borderColor: colors.borderStrong,
        },
      ]}>
      <View style={[styles.popupHeader, { borderBottomColor: colors.borderSubtle }]}>
        <View style={styles.popupHeaderTitleRow}>
          <View
            style={[
              styles.atChip,
              { backgroundColor: colors.brandPrimarySubtle },
            ]}>
            <AppText variant="labelSmall" tone="brand">
              @
            </AppText>
          </View>
          <AppText variant="labelSmall" tone="secondary">
            {t('taskDetail.comments.mentionHeading')}
          </AppText>
          {query.trim().length > 0 ? (
            <AppText variant="microCaption" tone="muted" numberOfLines={1}>
              {`“${query.trim()}”`}
            </AppText>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          onPress={onClose}
          testID={`${testID}-close`}
          style={styles.popupCloseButton}>
          <Icon name="X" size={16} color={colors.textMuted} />
        </Pressable>
      </View>

      {filteredMembers.length === 0 ? (
        <View testID={`${testID}-empty`} style={styles.emptyState}>
          <AppText variant="bodySmall" tone="muted">
            {locale === 'en'
              ? 'No matching workspace member.'
              : 'Không tìm thấy thành viên phù hợp.'}
          </AppText>
        </View>
      ) : (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
          style={styles.listScroll}
          contentContainerStyle={styles.listContent}>
          {filteredMembers.map((member) => {
            const handle = deriveMemberHandle(member);
            const roleLabel = getRoleBadgeLabel(member.role, locale);
            return (
              <Pressable
                key={member.userId}
                accessibilityRole="button"
                accessibilityLabel={`${member.fullName} @${handle}`}
                onPress={() => onSelectMember(member)}
                testID={`${testID}-row-${member.userId}`}
                style={({ pressed }) => [
                  styles.memberRow,
                  {
                    backgroundColor: pressed
                      ? colors.bgSurfaceInteractive
                      : 'transparent',
                  },
                ]}>
                <Avatar
                  name={member.fullName}
                  uri={member.avatarUrl}
                  size="sm"
                  tone="sky"
                />
                <View style={styles.memberMeta}>
                  <AppText variant="bodySmall" tone="primary" numberOfLines={1}>
                    {member.fullName}
                  </AppText>
                  <AppText variant="microCaption" tone="brand" numberOfLines={1}>
                    {`@${handle}`}
                  </AppText>
                </View>
                {roleLabel ? (
                  <Badge label={roleLabel} tone="neutral" size="sm" />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

/**
 * `MOD-25` HTTP `412` ETag conflict dialog reusable for both `'task'` and `'comment'`.
 * Preserves the user's draft so it can be copied to the clipboard before reloading.
 */
export function EtagConflictDialog({
  visible,
  resourceKind,
  draftText,
  onCopyDraft,
  onReloadLatest,
  onClose,
  testID = 'etag-conflict-dialog',
}: EtagConflictDialogProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const dialogKey = `${visible ? '1' : '0'}:${resourceKind}:${draftText ?? ''}`;
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copied = visible && copiedKey === dialogKey;

  const trimmedDraft = draftText?.trim() ?? '';
  const hasDraft = trimmedDraft.length > 0;
  const bodyText =
    resourceKind === 'comment'
      ? t('taskDetail.conflict.commentBody')
      : t('taskDetail.conflict.taskBody');

  const handleCopy = async () => {
    await onCopyDraft();
    setCopiedKey(dialogKey);
  };

  return (
    <ModalDialogShell
      visible={visible}
      onCancel={onClose}
      hideCancel
      icon="AlertCircle"
      tone="warning"
      title={t('taskDetail.conflict.title')}
      body={bodyText}
      testID={testID}>
      {hasDraft ? (
        <View
          testID={`${testID}-draft-preview`}
          style={[
            styles.draftBox,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <AppText variant="microCaption" tone="muted">
            {locale === 'en' ? 'Your draft' : 'Bản nháp của bạn'}
          </AppText>
          <AppText variant="bodySmall" tone="secondary" numberOfLines={3} selectable>
            {draftText}
          </AppText>
        </View>
      ) : null}

      {copied ? (
        <View
          testID={`${testID}-copied-badge`}
          style={[styles.copiedNotice, { backgroundColor: colors.successBg }]}>
          <Icon name="Check" size={14} color={colors.successFg} />
          <AppText variant="microCaption" tone="success">
            {locale === 'en'
              ? 'Draft copied to clipboard.'
              : 'Đã sao chép bản nháp.'}
          </AppText>
        </View>
      ) : null}

      <View style={styles.conflictActions}>
        <Button
          variant="secondary"
          size="md"
          leftIcon="Copy"
          label={t('taskDetail.conflict.copyDraft')}
          disabled={!hasDraft}
          onPress={() => {
            void handleCopy();
          }}
          style={styles.actionFlex}
          testID={`${testID}-copy`}
        />
        <Button
          variant="primary"
          size="md"
          leftIcon="Refresh"
          label={t('taskDetail.conflict.reloadLatest')}
          onPress={onReloadLatest}
          style={styles.actionFlex}
          testID={`${testID}-reload`}
        />
      </View>
    </ModalDialogShell>
  );
}

const styles = StyleSheet.create({
  popupCard: {
    borderRadius: RADIUS.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
    maxHeight: 228,
  },
  popupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    gap: SPACING.sm,
  },
  popupHeaderTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  atChip: {
    width: 22,
    height: 22,
    borderRadius: COMPONENT_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  popupCloseButton: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listScroll: {
    maxHeight: 180,
  },
  listContent: {
    padding: SPACING.xs,
    gap: 2,
  },
  memberRow: {
    minHeight: 48,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  memberMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  emptyState: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  draftBox: {
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: SPACING.md,
    gap: 4,
  },
  copiedNotice: {
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  conflictActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  actionFlex: {
    flex: 1,
  },
});
