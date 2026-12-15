import { Text, View } from 'react-native';

import { cn } from '@/lib/cn';

type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

const toneStyles: Record<BadgeTone, { container: string; dot: string; text: string }> = {
  success: {
    container: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/60 dark:border-emerald-800',
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  warning: {
    container: 'bg-amber-50 border-amber-200 dark:bg-amber-950/60 dark:border-amber-800',
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-300',
  },
  danger: {
    container: 'bg-rose-50 border-rose-200 dark:bg-rose-950/60 dark:border-rose-800',
    dot: 'bg-rose-500',
    text: 'text-rose-700 dark:text-rose-300',
  },
  neutral: {
    container: 'bg-slate-100 border-slate-200 dark:bg-slate-800 dark:border-slate-700',
    dot: 'bg-slate-400',
    text: 'text-slate-700 dark:text-slate-200',
  },
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const styles = toneStyles[tone];

  return (
    <View
      className={cn(
        'flex-row items-center gap-1.5 self-start rounded-full border px-2.5 py-1',
        styles.container,
      )}>
      <View className={cn('h-2 w-2 rounded-full', styles.dot)} />
      <Text className={cn('text-xs font-semibold', styles.text)}>{label}</Text>
    </View>
  );
}
