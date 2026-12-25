import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ChoiceChips } from './choice-chips';
import { BottomSheetShell } from '@/components/molecules';
import { AppText, Button, InputField, ToggleSwitch } from '@/components/ui';
import { useWorkspaceAccountCopy } from '@/i18n/workspace-account-copy';
import { useWorkspaceAdminCopy } from '@/i18n/workspace-admin-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { workspaceAdminApi } from '@/lib/workspace-admin-api';
import { SPACING } from '@/theme';
import {
  CHAT_WEBHOOK_EVENTS,
  CHAT_WEBHOOK_LIMITS,
  CHAT_WEBHOOK_PLATFORMS,
  type ChatWebhookDestination,
  type ChatWebhookEvent,
  type ChatWebhookPlatform,
} from '@/types/workspace-admin';

interface ChatWebhookFormSheetProps {
  workspaceId: string;
  /** `null` creates a new destination. */
  destination: ChatWebhookDestination | null;
  onSaved: () => void;
  onClose: () => void;
}

interface FormErrors {
  label?: string;
  url?: string;
  events?: string;
  form?: string;
}

/**
 * Mounted only while open. The webhook URL is a credential, so it lives in this
 * component's state alone and disappears when the sheet closes.
 */
export function ChatWebhookFormSheet({
  workspaceId,
  destination,
  onSaved,
  onClose,
}: ChatWebhookFormSheetProps) {
  const { webhooks: copy } = useWorkspaceAdminCopy();
  const { common } = useWorkspaceAccountCopy();

  const [label, setLabel] = useState(destination?.label ?? '');
  const [platform, setPlatform] = useState<ChatWebhookPlatform>(destination?.platform ?? 'SLACK');
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<ChatWebhookEvent[]>(
    destination?.events ?? [...CHAT_WEBHOOK_EVENTS],
  );
  const [enabled, setEnabled] = useState(destination?.enabled ?? true);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    const trimmedUrl = url.trim();
    if (!label.trim()) {
      next.label = copy.nameRequired;
    }
    if (trimmedUrl) {
      if (!/^https:\/\/\S+$/i.test(trimmedUrl)) {
        next.url = copy.urlInvalid;
      }
    } else if (!destination) {
      next.url = copy.urlRequired;
    } else if (destination.platform !== platform) {
      next.url = copy.urlPlatformChanged;
    }
    if (events.length === 0) {
      next.events = copy.eventsRequired;
    }
    return next;
  };

  const handleSave = async () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setSaving(true);
    try {
      const request = { label, platform, url, events, enabled };
      if (destination) {
        await workspaceAdminApi.updateChatWebhook(workspaceId, destination.id, request);
      } else {
        await workspaceAdminApi.createChatWebhook(workspaceId, request);
      }
      onSaved();
    } catch (error) {
      const fields = error instanceof ApiError ? error.problem?.errors : undefined;
      const message = getErrorMessage(error) ?? common.retry;
      if (fields?.label) {
        setErrors({ label: copy.nameTaken });
      } else if (error instanceof ApiError && error.code === 'WEBHOOK_TARGET_BLOCKED') {
        setErrors({ url: message });
      } else {
        setErrors({ form: message });
      }
      setSaving(false);
    }
  };

  const toggleEvent = (event: ChatWebhookEvent) =>
    setEvents((prev) =>
      prev.includes(event) ? prev.filter((item) => item !== event) : [...prev, event],
    );

  return (
    <BottomSheetShell
      visible
      onClose={saving ? () => {} : onClose}
      dismissOnBackdropPress={false}
      title={destination ? copy.editTitle : copy.createTitle}
      testID="webhook-form-sheet"
      footer={
        <Button
          label={common.save}
          variant="primary"
          size="lg"
          fullWidth
          loading={saving}
          onPress={() => {
            void handleSave();
          }}
          testID="webhook-form-save"
        />
      }>
      <View style={styles.body}>
        <InputField
          label={copy.nameLabel}
          placeholder={copy.namePlaceholder}
          value={label}
          onChangeText={setLabel}
          maxLength={CHAT_WEBHOOK_LIMITS.MAX_LABEL_LENGTH}
          errorText={errors.label}
          disabled={saving}
          testID="webhook-form-label"
        />
        <ChoiceChips<ChatWebhookPlatform>
          label={copy.platformLabel}
          options={CHAT_WEBHOOK_PLATFORMS.map((value) => ({
            value,
            label: copy.platforms[value],
          }))}
          selected={[platform]}
          onPress={setPlatform}
          disabled={saving}
          testID="webhook-form-platform"
        />
        <InputField
          label={copy.urlLabel}
          placeholder={copy.urlPlaceholder}
          value={url}
          onChangeText={setUrl}
          helperText={destination ? copy.urlEditHint(destination.maskedUrl) : copy.urlCreateHint}
          errorText={errors.url}
          disabled={saving}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          keyboardType="url"
          testID="webhook-form-url"
        />
        <ChoiceChips<ChatWebhookEvent>
          label={copy.eventsLabel}
          multiple
          options={CHAT_WEBHOOK_EVENTS.map((value) => ({ value, label: copy.events[value] }))}
          selected={events}
          onPress={toggleEvent}
          errorText={errors.events}
          disabled={saving}
          testID="webhook-form-events"
        />
        <View style={styles.row}>
          <AppText variant="bodyMedium" tone="primary" style={styles.flexOne}>
            {copy.enabledToggle}
          </AppText>
          <ToggleSwitch
            value={enabled}
            onValueChange={setEnabled}
            disabled={saving}
            accessibilityLabel={copy.enabledToggle}
            testID="webhook-form-enabled"
          />
        </View>
        {errors.form ? (
          <AppText selectable variant="bodySmall" tone="danger" testID="webhook-form-error">
            {errors.form}
          </AppText>
        ) : null}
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
});
