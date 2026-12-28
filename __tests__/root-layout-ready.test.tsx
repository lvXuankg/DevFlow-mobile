import { act, render } from '@testing-library/react-native';
import { useFonts } from 'expo-font';
import type { ReactNode } from 'react';

import RootLayout from '@/app/_layout';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useThemeStore } from '@/stores/theme-store';

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: jest.fn(),
}));

jest.mock('expo-router', () => {
  const { View } = jest.requireActual('react-native');
  function Stack() {
    return <View testID="root-stack" />;
  }
  Stack.Screen = function Screen() {
    return null;
  };
  return {
    DarkTheme: { colors: {} },
    DefaultTheme: { colors: {} },
    ThemeProvider: ({ children }: { children: ReactNode }) => children,
    Stack,
    useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
    useSegments: () => [],
    useRootNavigationState: () => undefined,
  };
});

jest.mock('@/components/account', () => ({ BiometricAppLockObserver: () => null }));
jest.mock('@/components/offline', () => ({ GlobalOutboxSheetHost: () => null }));
jest.mock('@/components/shell', () => ({
  GlobalSyncBannerHost: () => null,
  GlobalUndoToastHost: () => null,
  MfaFlowHost: () => null,
  resolveAuthGuardRedirect: () => null,
}));
jest.mock('@/components/error/route-error-boundary', () => ({ RootErrorBoundary: () => null }));
jest.mock('@/lib/offline-sync-engine', () => ({ startOfflineSyncEngine: () => () => {} }));
jest.mock('@/lib/stomp-client', () => ({
  stompClient: {
    startLifecycleListeners: () => () => {},
    connect: jest.fn(),
    disconnectAndClear: jest.fn(),
  },
}));

const mockedUseFonts = jest.mocked(useFonts);

describe('Root layout readiness', () => {
  beforeEach(() => {
    const hydrate = async () => {};
    useThemeStore.setState({ isHydrated: true, hydrate });
    useLocaleStore.setState({ isHydrated: true, hydrate });
    useAuthStore.setState({ isHydrated: true, hydrate });
  });

  it('lays out no screen until the fonts have loaded', async () => {
    mockedUseFonts.mockReturnValue([false, null]);
    const view = await render(<RootLayout />);
    expect(view.queryByTestId('root-stack')).toBeNull();

    mockedUseFonts.mockReturnValue([true, null]);
    await view.rerender(<RootLayout />);
    expect(view.getByTestId('root-stack')).toBeTruthy();
  });

  it('still opens the app when a font fails to load', async () => {
    mockedUseFonts.mockReturnValue([false, new Error('font')]);
    const view = await render(<RootLayout />);
    expect(view.getByTestId('root-stack')).toBeTruthy();
  });

  it('waits for the saved session, so a signed-in user never sees the login screen', async () => {
    useAuthStore.setState({ isHydrated: false });
    mockedUseFonts.mockReturnValue([true, null]);
    const view = await render(<RootLayout />);
    expect(view.queryByTestId('root-stack')).toBeNull();

    await act(async () => useAuthStore.setState({ isHydrated: true }));
    expect(view.getByTestId('root-stack')).toBeTruthy();
  });
});
