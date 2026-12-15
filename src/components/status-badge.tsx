import {
  Badge,
  type BadgeProps,
  type BadgeSize,
  type BadgeTone,
} from '@/components/ui/badge';

export type StatusBadgeTone = BadgeTone;

export interface StatusBadgeProps
  extends Omit<BadgeProps, 'tone' | 'size' | 'dot'> {
  label: string;
  tone?: StatusBadgeTone;
  size?: BadgeSize;
  dot?: boolean;
}

export function StatusBadge({
  label,
  tone = 'neutral',
  size = 'sm',
  dot = true,
  ...rest
}: StatusBadgeProps) {
  return <Badge label={label} tone={tone} size={size} dot={dot} {...rest} />;
}
