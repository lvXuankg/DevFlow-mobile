import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChoiceChips } from './choice-chips';
import { BottomSheetShell } from '@/components/molecules';
import { Button } from '@/components/ui';
import { useWorkspaceAdminCopy } from '@/i18n/workspace-admin-copy';
import { SPACING } from '@/theme';
import {
  auditActionsForSource,
  type AuditAction,
  type AuditEventSource,
} from '@/types/workspace-admin';
import type { WorkspaceMemberSummary } from '@/types/workspace-ops';

export type AuditTimeRange = '' | 'day' | 'week' | 'month';

export interface AuditFilterDraft {
  range: AuditTimeRange;
  source: AuditEventSource | '';
  actor: string;
  action: AuditAction | '';
}

export const EMPTY_AUDIT_FILTER: AuditFilterDraft = {
  range: '',
  source: '',
  actor: '',
  action: '',
};

interface AuditFilterSheetProps {
  value: AuditFilterDraft;
  members: readonly WorkspaceMemberSummary[];
  onApply: (next: AuditFilterDraft) => void;
  onClose: () => void;
}

/** Mounted only while open, so the draft always starts from the applied filter. */
export function AuditFilterSheet({ value, members, onApply, onClose }: AuditFilterSheetProps) {
  const { audit: copy } = useWorkspaceAdminCopy();
  const [draft, setDraft] = useState(value);

  const patch = (next: Partial<AuditFilterDraft>) => setDraft((prev) => ({ ...prev, ...next }));

  const selectSource = (source: AuditEventSource | '') => {
    const allowed = auditActionsForSource(source || undefined);
    patch({
      source,
      // An action from another area would always return an empty list.
      action: draft.action && !allowed.includes(draft.action) ? '' : draft.action,
    });
  };

  return (
    <BottomSheetShell
      visible
      onClose={onClose}
      title={copy.filterTitle}
      testID="audit-filter-sheet"
      footer={
        <View style={styles.footer}>
          <Button
            label={copy.filterReset}
            variant="secondary"
            size="md"
            onPress={() => onApply(EMPTY_AUDIT_FILTER)}
            testID="audit-filter-reset"
          />
          <Button
            label={copy.filterApply}
            variant="primary"
            size="md"
            style={styles.flexOne}
            onPress={() => onApply(draft)}
            testID="audit-filter-apply"
          />
        </View>
      }>
      <View style={styles.body}>
        <ChoiceChips<AuditTimeRange>
          label={copy.timeLabel}
          testID="audit-filter-range"
          selected={[draft.range]}
          onPress={(range) => patch({ range })}
          options={[
            { value: '', label: copy.timeAll },
            { value: 'day', label: copy.timeDay },
            { value: 'week', label: copy.timeWeek },
            { value: 'month', label: copy.timeMonth },
          ]}
        />
        <ChoiceChips<AuditEventSource | ''>
          label={copy.sourceLabel}
          testID="audit-filter-source"
          selected={[draft.source]}
          onPress={selectSource}
          options={[
            { value: '', label: copy.sourceAll },
            { value: 'AUTH', label: copy.sourceAuth },
            { value: 'BOARD', label: copy.sourceBoard },
          ]}
        />
        {members.length > 0 ? (
          <ChoiceChips<string>
            label={copy.actorLabel}
            testID="audit-filter-actor"
            selected={[draft.actor]}
            onPress={(actor) => patch({ actor })}
            options={[
              { value: '', label: copy.actorAll },
              ...members.map((member) => ({ value: member.userId, label: member.fullName })),
            ]}
          />
        ) : null}
        <ChoiceChips<AuditAction | ''>
          label={copy.actionLabel}
          testID="audit-filter-action"
          selected={[draft.action]}
          onPress={(action) => patch({ action })}
          options={[
            { value: '', label: copy.actionAll },
            ...auditActionsForSource(draft.source || undefined).map((action) => ({
              value: action,
              label: copy.actions[action],
            })),
          ]}
        />
      </View>
    </BottomSheetShell>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  body: {
    gap: SPACING.lg,
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
