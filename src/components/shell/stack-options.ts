import type { ComponentProps } from 'react';
import type { Stack } from 'expo-router';

type StackScreenOptions = Exclude<
  ComponentProps<typeof Stack>['screenOptions'],
  ((...args: never[]) => unknown) | undefined
>;

/**
 * Shared options for stacks that push detail screens. Android slides pushed screens in from the
 * right so the motion matches the swipe that closes them; iOS already does. Covered screens are
 * frozen, so cache updates do not re-render what the user cannot see.
 */
export const PUSHED_STACK_OPTIONS: StackScreenOptions = {
  headerShown: false,
  animation: process.env.EXPO_OS === 'android' ? 'slide_from_right' : 'default',
  freezeOnBlur: true,
};

/** Sibling sections reached through a tab strip cross-fade instead of sliding like a detail. */
export const SECTION_STACK_OPTIONS: StackScreenOptions = {
  headerShown: false,
  animation: 'fade',
  animationDuration: 180,
  freezeOnBlur: true,
};
