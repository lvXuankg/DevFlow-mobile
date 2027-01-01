import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { isValidCommentReactionEmoji } from '@/lib/task-api';
import { useLocaleStore } from '@/stores/locale-store';
import {
  COMPONENT_RADIUS,
  FONT_FAMILIES,
  RADIUS,
  SPACING,
  useDevFlowTheme,
} from '@/theme';
import {
  COMMENT_REACTION_EMOJIS,
  COMMENT_REACTION_GLYPHS,
  type CommentReactionEmoji,
  type CommentReactionSummary,
} from '@/types/task';

export interface CommentReactionBarProps {
  reactions: readonly CommentReactionSummary[];
  onToggleReaction: (emoji: CommentReactionEmoji, nextActive: boolean) => void;
  disabled?: boolean;
  onInvalidEmoji?: (emoji: string) => void;
  testID?: string;
}

const EMOJI_ACCESSIBILITY_LABELS: Record<
  CommentReactionEmoji,
  { vi: string; en: string }
> = {
  THUMBS_UP: { vi: 'Thích', en: 'Thumbs up' },
  HEART: { vi: 'Tim', en: 'Heart' },
  LAUGH: { vi: 'Cười', en: 'Laugh' },
  HOORAY: { vi: 'Chúc mừng', en: 'Hooray' },
  ROCKET: { vi: 'Tên lửa', en: 'Rocket' },
  EYES: { vi: 'Đang xem', en: 'Eyes' },
};

const REACTION_PILL_HIT_SLOP = { top: 8, bottom: 8, left: 4, right: 4 } as const;

/**
 * Pure helper computing the optimistic reaction array for PR #91 6-emoji toggles.
 * Rejects any emoji outside the strict allowlist without mutating the source list.
 */
export function applyOptimisticReactionToggle(
  reactions: readonly CommentReactionSummary[],
  emoji: string,
  nextActive: boolean,
): CommentReactionSummary[] {
  if (!isValidCommentReactionEmoji(emoji)) {
    return [...reactions];
  }

  const next: CommentReactionSummary[] = [];
  let found = false;

  for (const item of reactions) {
    if (item.emoji !== emoji) {
      next.push(item);
      continue;
    }

    found = true;
    if (nextActive) {
      const updatedCount = item.reactedByMe ? item.count : item.count + 1;
      next.push({
        emoji: item.emoji,
        count: Math.max(1, updatedCount),
        reactedByMe: true,
      });
    } else {
      const updatedCount = item.reactedByMe ? item.count - 1 : item.count;
      if (updatedCount > 0) {
        next.push({
          emoji: item.emoji,
          count: updatedCount,
          reactedByMe: false,
        });
      }
    }
  }

  if (!found && nextActive) {
    next.push({
      emoji,
      count: 1,
      reactedByMe: true,
    });
  }

  return next;
}

export function CommentReactionBar({
  reactions,
  onToggleReaction,
  disabled = false,
  onInvalidEmoji,
  testID = 'comment-reaction-bar',
}: CommentReactionBarProps) {
  const { colors, shadows } = useDevFlowTheme();
  const { t } = useTranslation();
  const locale = useLocaleStore((state) => state.locale);
  const [pickerOpen, setPickerOpen] = useState(false);

  const visibleReactions = useMemo(() => {
    const orderMap = new Map<CommentReactionEmoji, number>();
    COMMENT_REACTION_EMOJIS.forEach((emoji, index) => orderMap.set(emoji, index));
    return reactions
      .filter((item) => isValidCommentReactionEmoji(item.emoji) && item.count > 0)
      .sort((a, b) => (orderMap.get(a.emoji) ?? 99) - (orderMap.get(b.emoji) ?? 99));
  }, [reactions]);

  const reactionByEmoji = useMemo(() => {
    const map = new Map<CommentReactionEmoji, CommentReactionSummary>();
    for (const item of reactions) {
      if (isValidCommentReactionEmoji(item.emoji)) {
        map.set(item.emoji, item);
      }
    }
    return map;
  }, [reactions]);

  const handleSelectEmoji = (rawEmoji: string) => {
    if (disabled) {
      return;
    }
    if (!isValidCommentReactionEmoji(rawEmoji)) {
      onInvalidEmoji?.(rawEmoji);
      return;
    }
    const existing = reactionByEmoji.get(rawEmoji);
    const nextActive = !(existing?.reactedByMe ?? false);
    setPickerOpen(false);
    onToggleReaction(rawEmoji, nextActive);
  };

  return (
    <View testID={testID} style={styles.container}>
      <View style={styles.pillsRow}>
        {visibleReactions.map((item) => {
          const isActive = item.reactedByMe;
          const emojiName = EMOJI_ACCESSIBILITY_LABELS[item.emoji][locale];
          return (
            <Pressable
              key={item.emoji}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive, disabled }}
              accessibilityLabel={`${emojiName} ${item.count}`}
              disabled={disabled}
              hitSlop={REACTION_PILL_HIT_SLOP}
              onPress={() => handleSelectEmoji(item.emoji)}
              testID={`${testID}-pill-${item.emoji}`}
              style={({ pressed }) => [
                styles.pill,
                {
                  backgroundColor: isActive
                    ? colors.brandPrimarySubtle
                    : colors.bgSurfaceElevated,
                  borderColor: isActive ? colors.brandPrimary : colors.borderSubtle,
                  opacity: disabled ? 0.55 : pressed ? 0.78 : 1,
                },
              ]}>
              <AppText variant="labelSmall" style={styles.glyph}>
                {COMMENT_REACTION_GLYPHS[item.emoji]}
              </AppText>
              <AppText
                variant="microCaption"
                color={isActive ? colors.brandPrimary : colors.textSecondary}
                style={styles.countText}>
                {item.count}
              </AppText>
            </Pressable>
          );
        })}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('taskDetail.comments.addReaction')}
          accessibilityState={{ expanded: pickerOpen, disabled }}
          disabled={disabled}
          hitSlop={REACTION_PILL_HIT_SLOP}
          onPress={() => setPickerOpen((prev) => !prev)}
          testID={`${testID}-add`}
          style={({ pressed }) => [
            styles.addButton,
            {
              backgroundColor: pickerOpen
                ? colors.brandPrimarySubtle
                : colors.bgSurfaceElevated,
              borderColor: pickerOpen ? colors.brandPrimary : colors.borderSubtle,
              opacity: disabled ? 0.55 : pressed ? 0.78 : 1,
            },
          ]}>
          <Icon
            name={pickerOpen ? 'X' : 'Plus'}
            size={14}
            color={pickerOpen ? colors.brandPrimary : colors.textMuted}
          />
        </Pressable>
      </View>

      {pickerOpen && !disabled ? (
        <View
          accessibilityRole="menu"
          testID={`${testID}-picker`}
          style={[
            styles.pickerPopover,
            shadows.floating,
            {
              backgroundColor: colors.bgSurfaceElevated,
              borderColor: colors.borderStrong,
            },
          ]}>
          {COMMENT_REACTION_EMOJIS.map((emoji) => {
            const existing = reactionByEmoji.get(emoji);
            const selected = existing?.reactedByMe ?? false;
            const emojiName = EMOJI_ACCESSIBILITY_LABELS[emoji][locale];
            return (
              <Pressable
                key={emoji}
                accessibilityRole="menuitem"
                accessibilityLabel={emojiName}
                accessibilityState={{ selected }}
                onPress={() => handleSelectEmoji(emoji)}
                testID={`${testID}-option-${emoji}`}
                style={({ pressed }) => [
                  styles.pickerOption,
                  {
                    backgroundColor: selected
                      ? colors.brandPrimarySubtle
                      : pressed
                        ? colors.bgSurfaceInteractive
                        : 'transparent',
                    borderColor: selected ? colors.brandPrimary : 'transparent',
                  },
                ]}>
                <AppText variant="bodyMedium" style={styles.pickerGlyph}>
                  {COMMENT_REACTION_GLYPHS[emoji]}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: SPACING.xs,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  pill: {
    minHeight: 28,
    paddingHorizontal: 8,
    borderRadius: COMPONENT_RADIUS.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  glyph: {
    fontSize: 13,
    lineHeight: 16,
  },
  countText: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontVariant: ['tabular-nums'],
  },
  addButton: {
    width: 28,
    height: 28,
    borderRadius: COMPONENT_RADIUS.pill,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerPopover: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: RADIUS.md,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  pickerOption: {
    width: 38,
    height: 36,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickerGlyph: {
    fontSize: 18,
    lineHeight: 22,
  },
});
