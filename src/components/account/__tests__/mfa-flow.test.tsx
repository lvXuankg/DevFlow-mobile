import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import type { ReactNode } from 'react';

import { MfaCard } from '@/components/account/mfa-card';
import { MfaFlowHost } from '@/components/shell/mfa-flow-host';
import { accountApi } from '@/lib/account-api';
import { ApiError } from '@/lib/problem-detail';
import { useAuthStore } from '@/stores/auth-store';
import { useLocaleStore } from '@/stores/locale-store';
import { useMfaFlowStore } from '@/stores/mfa-flow-store';
import { useThemeStore } from '@/stores/theme-store';
import { DevFlowThemeProvider } from '@/theme';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

jest.mock('@/lib/stomp-client', () => ({
  stompClient: {
    disconnectAndClear: jest.fn(async () => undefined),
    subscribeStatus: jest.fn(() => jest.fn()),
    getStatus: jest.fn(() => 'idle'),
  },
}));

jest.mock('@/lib/account-api', () => ({
  ...jest.requireActual('@/lib/account-api'),
  accountApi: {
    getMfaStatus: jest.fn(),
    getSignInMethods: jest.fn(),
    startMfaEnrollment: jest.fn(),
    confirmMfaEnrollment: jest.fn(),
    replaceMfaRecoveryCodes: jest.fn(),
  },
}));

const api = accountApi as jest.Mocked<typeof accountApi>;
const realSignOut = useAuthStore.getState().signOut;
const signOut = jest.fn(async () => undefined);
const CODES = ['aaaa-1111', 'bbbb-2222'];
const ENROLLMENT = {
  enrollmentId: 'enroll-1',
  expiresAt: '2099-01-01T00:00:00Z',
  manualKey: 'JBSWY3DPEHPK3PXP',
  provisioningUri: 'otpauth://totp/DevFlow:a@b.c?secret=JBSWY3DPEHPK3PXP',
};

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return (
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider>{children}</DevFlowThemeProvider>
    </QueryClientProvider>
  );
}

function renderFlow() {
  return render(
    <>
      <MfaCard />
      <MfaFlowHost />
    </>,
    { wrapper: Wrapper },
  );
}

describe('Two-factor authentication', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
    useThemeStore.setState({ preference: 'dark', isHydrated: true });
    useAuthStore.setState({ isAuthenticated: true, isLocked: false, signOut });
    useMfaFlowStore.getState().reset();
    api.getMfaStatus.mockResolvedValue({ enabled: false, unusedRecoveryCodes: 0 });
    api.getSignInMethods.mockResolvedValue({ hasPassword: true, github: null });
  });

  afterEach(async () => {
    await cleanup();
    useMfaFlowStore.getState().reset();
    useAuthStore.setState({ signOut: realSignOut });
  });

  it('turns MFA on and keeps the recovery codes on screen after the session is revoked', async () => {
    api.startMfaEnrollment
      .mockRejectedValueOnce(new ApiError('no', 401, { status: 401, code: 'INVALID_CREDENTIALS' }))
      .mockResolvedValueOnce(ENROLLMENT);
    api.confirmMfaEnrollment.mockResolvedValue({ recoveryCodes: CODES });

    const view = await renderFlow();
    await waitFor(() => expect(view.getByTestId('security-mfa-enable')).toBeTruthy());
    await fireEvent.press(view.getByTestId('security-mfa-enable'));

    await fireEvent.changeText(view.getByTestId('mfa-password-input'), 'secret-pass');
    await fireEvent.press(view.getByTestId('mfa-password-submit'));
    await waitFor(() => expect(view.getByText('Mật khẩu không đúng.')).toBeTruthy());
    await fireEvent.press(view.getByTestId('mfa-password-submit'));

    await waitFor(() => expect(view.getByTestId('mfa-manual-key')).toBeTruthy());
    await fireEvent.changeText(view.getByTestId('mfa-confirm-code'), '12 3');
    await fireEvent.press(view.getByTestId('mfa-confirm-submit'));
    expect(api.confirmMfaEnrollment).not.toHaveBeenCalled();

    await fireEvent.changeText(view.getByTestId('mfa-confirm-code'), '123 456');
    await fireEvent.press(view.getByTestId('mfa-confirm-submit'));
    await waitFor(() => expect(view.getByTestId('mfa-codes-list')).toBeTruthy());
    expect(api.confirmMfaEnrollment).toHaveBeenCalledWith('enroll-1', '123456');

    await act(async () => {
      useAuthStore.setState({ isAuthenticated: false });
    });
    expect(view.getByTestId('mfa-codes-list')).toHaveTextContent(/aaaa-1111\s*bbbb-2222/);

    await act(async () => {
      useAuthStore.setState({ isAuthenticated: true });
    });
    await fireEvent.press(view.getByTestId('mfa-codes-copy'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith('aaaa-1111\nbbbb-2222');

    await fireEvent.press(view.getByTestId('mfa-codes-done'));
    expect(signOut).not.toHaveBeenCalled();
    await fireEvent.press(view.getByTestId('mfa-codes-saved'));
    await fireEvent.press(view.getByTestId('mfa-codes-done'));
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callBackendLogout: false }));
    expect(useMfaFlowStore.getState().recoveryCodes).toBeNull();
  });

  it('hides the secrets while the app is locked and drops an unfinished setup on sign-out', async () => {
    const view = await renderFlow();
    await act(async () => {
      useMfaFlowStore.getState().start('enroll');
      useMfaFlowStore.getState().setEnrollment(ENROLLMENT);
    });
    expect(view.getByTestId('mfa-manual-key')).toBeTruthy();

    await act(async () => {
      useAuthStore.setState({ isAuthenticated: false, isLocked: true });
    });
    expect(view.queryByTestId('mfa-manual-key')).toBeNull();
    expect(useMfaFlowStore.getState().enrollment).toEqual(ENROLLMENT);

    await act(async () => {
      useAuthStore.setState({ isAuthenticated: false, isLocked: false });
    });
    expect(useMfaFlowStore.getState().enrollment).toBeNull();
  });

  it('starts over when the setup has expired', async () => {
    api.confirmMfaEnrollment.mockRejectedValue(
      new ApiError('gone', 400, { status: 400, code: 'MFA_ENROLLMENT_INVALID' }),
    );
    const view = await renderFlow();
    await act(async () => {
      useMfaFlowStore.getState().start('enroll');
      useMfaFlowStore.getState().setEnrollment(ENROLLMENT);
    });
    await fireEvent.changeText(view.getByTestId('mfa-confirm-code'), '123456');
    await fireEvent.press(view.getByTestId('mfa-confirm-submit'));
    await waitFor(() => expect(view.getByTestId('mfa-confirm-restart')).toBeTruthy());
    await fireEvent.press(view.getByTestId('mfa-confirm-restart'));
    expect(view.getByTestId('mfa-password-input')).toBeTruthy();
  });

  it('replaces recovery codes without signing out', async () => {
    api.getMfaStatus.mockResolvedValue({ enabled: true, unusedRecoveryCodes: 1 });
    api.replaceMfaRecoveryCodes.mockResolvedValue({ recoveryCodes: CODES });
    const view = await renderFlow();
    await waitFor(() => expect(view.getByTestId('security-mfa-low-codes')).toBeTruthy());
    await fireEvent.press(view.getByTestId('security-mfa-replace'));
    await fireEvent.changeText(view.getByTestId('mfa-replace-code'), '654321');
    await fireEvent.press(view.getByTestId('mfa-replace-submit'));
    await waitFor(() => expect(view.getByTestId('mfa-codes-list')).toBeTruthy());
    await fireEvent.press(view.getByTestId('mfa-codes-saved'));
    await fireEvent.press(view.getByTestId('mfa-codes-done'));
    expect(view.queryByTestId('mfa-codes-list')).toBeNull();
    expect(signOut).not.toHaveBeenCalled();
  });

  it('sends GitHub-only accounts to the web', async () => {
    api.getSignInMethods.mockResolvedValue({
      hasPassword: false,
      github: { login: 'octo', linkedAt: '2026-01-01T00:00:00Z' },
    });
    const view = await renderFlow();
    await waitFor(() => expect(view.getByTestId('security-mfa-github-only')).toBeTruthy());
    expect(view.queryByTestId('security-mfa-enable')).toBeNull();
  });
});
