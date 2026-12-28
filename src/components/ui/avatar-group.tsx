import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Avatar, type AvatarSize, type AvatarTone } from '@/components/ui/avatar';
import { AppText } from '@/components/ui/text';
import { useDevFlowTheme } from '@/theme/theme-provider';

export interface AvatarGroupPerson {
  /** Empty when the member profile is not loaded yet; renders a `?` avatar. */
  name: string;
  uri?: string | null;
  tone?: AvatarTone;
}

export interface AvatarGroupProps {
  people: readonly AvatarGroupPerson[];
  size?: AvatarSize;
  /** Avatars shown before collapsing the rest into "+n". */
  max?: number;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const OVERLAP = 6;
/** `xs` avatars are too small to lose 6px: the next one would cover the second initial. */
const OVERLAP_XS = 3;

/** Overlapping avatars with a "+n" counter for tasks with several assignees. */
export function AvatarGroup({ people, size = 'sm', max = 3, testID, style }: AvatarGroupProps) {
  const { colors } = useDevFlowTheme();
  if (people.length === 0) {
    return null;
  }
  const visible = people.slice(0, max);
  const hidden = people.length - visible.length;
  const label = people
    .map((person) => person.name)
    .filter((name) => name.length > 0)
    .join(', ');

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label || String(people.length)}
      testID={testID}
      style={[styles.row, style]}>
      {visible.map((person, index) => (
        <Avatar
          key={`${person.name}-${index}`}
          name={person.name}
          uri={person.uri}
          size={size}
          tone={person.tone ?? 'indigo'}
          style={index > 0 ? (size === 'xs' ? styles.overlapXs : styles.overlap) : undefined}
        />
      ))}
      {hidden > 0 ? (
        <AppText
          variant="microCaption"
          color={colors.textSecondary}
          numberOfLines={1}
          style={styles.more}>
          {`+${hidden}`}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
  },
  overlap: {
    marginLeft: -OVERLAP,
  },
  overlapXs: {
    marginLeft: -OVERLAP_XS,
  },
  more: {
    marginLeft: 4,
    fontVariant: ['tabular-nums'],
  },
});
