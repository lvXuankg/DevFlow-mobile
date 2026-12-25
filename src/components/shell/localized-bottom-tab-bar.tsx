import { useMemo, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import type { StyleProp, ViewStyle } from 'react-native';
import type { Tabs } from 'expo-router';

import '@/i18n';
import {
  BottomTabBar,
  type BottomTabBarItem,
  type BottomTabKey,
} from '@/components/molecules';

export type ExpoTabsTabBarProps = Parameters<
  NonNullable<ComponentProps<typeof Tabs>['tabBar']>
>[0];

export interface LocalizedBottomTabBarProps {
  activeTab: BottomTabKey;
  onSelectTab: (key: BottomTabKey) => void;
  unreadCount?: number;
  includeBottomInset?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const TAB_KEYS: readonly BottomTabKey[] = [
  'inbox',
  'board',
  'my-tasks',
  'workspace',
] as const;

function isBottomTabKey(value: string): value is BottomTabKey {
  return (TAB_KEYS as readonly string[]).includes(value);
}

/**
 * Localized wrapper around the DevFlow Dawn `BottomTabBar` molecule.
 * Reads all 4 tab labels dynamically from `react-i18next` (`vi` / `en`).
 */
export function LocalizedBottomTabBar({
  activeTab,
  onSelectTab,
  unreadCount = 0,
  includeBottomInset = true,
  testID,
  style,
}: LocalizedBottomTabBarProps) {
  const { t } = useTranslation();

  const items: readonly BottomTabBarItem[] = useMemo(
    () => [
      {
        key: 'inbox',
        label: t('nav.tabs.inbox'),
        icon: 'Inbox',
        unreadCount,
        accessibilityLabel: t('nav.tabs.inbox'),
        unreadAccessibilityLabel: t('inbox.triage.unreadA11y', { count: unreadCount }),
      },
      {
        key: 'board',
        label: t('nav.tabs.board'),
        icon: 'Kanban',
        accessibilityLabel: t('nav.tabs.board'),
      },
      {
        key: 'my-tasks',
        label: t('nav.tabs.myTasks'),
        icon: 'CheckSquare',
        accessibilityLabel: t('nav.tabs.myTasks'),
      },
      {
        key: 'workspace',
        label: t('nav.tabs.workspace'),
        icon: 'LayoutGrid',
        accessibilityLabel: t('nav.tabs.workspace'),
      },
    ],
    [t, unreadCount],
  );

  return (
    <BottomTabBar
      items={items}
      activeTab={activeTab}
      onSelectTab={onSelectTab}
      unreadCount={unreadCount}
      includeBottomInset={includeBottomInset}
      testID={testID}
      style={style}
    />
  );
}

export interface ExpoRouterBottomTabBarProps extends ExpoTabsTabBarProps {
  unreadCount?: number;
}

/**
 * Adapter connecting Expo Router's `<Tabs tabBar={...} />` prop to `LocalizedBottomTabBar`.
 */
export function ExpoRouterBottomTabBar({
  state,
  emitter,
  navigateToTab,
  unreadCount = 0,
}: ExpoRouterBottomTabBarProps) {
  const currentRoute = state.routes[state.index];
  const activeTab: BottomTabKey =
    currentRoute && isBottomTabKey(currentRoute.name) ? currentRoute.name : 'inbox';

  const handleSelectTab = (key: BottomTabKey) => {
    const targetRoute = state.routes.find((route) => route.name === key);
    if (!targetRoute) {
      return;
    }

    const event = emitter.emit({
      type: 'tabPress',
      target: targetRoute.key,
      canPreventDefault: true,
    });

    if (!event.defaultPrevented) {
      navigateToTab(targetRoute.key);
    }
  };

  return (
    <LocalizedBottomTabBar
      activeTab={activeTab}
      onSelectTab={handleSelectTab}
      unreadCount={unreadCount}
      testID="app-bottom-tab-bar"
    />
  );
}
