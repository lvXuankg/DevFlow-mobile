import { fireEvent, render } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { ApiErrorCard, hasMutationProblemCard } from '@/components/error/api-error-card';
import { NotFoundScreen } from '@/components/error/not-found-screen';
import { RootErrorBoundary, RouteErrorBoundary } from '@/components/error/route-error-boundary';
import { getOfflineCopy } from '@/i18n/offline-copy';
import { ApiError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';
import { DevFlowThemeProvider } from '@/theme/theme-provider';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  ...jest.requireActual<typeof import('expo-router')>('expo-router'),
  useRouter: () => ({ push: jest.fn(), replace: mockReplace, back: jest.fn() }),
}));
jest.mock('expo-splash-screen', () => ({ hideAsync: jest.fn(async () => undefined) }));

const { problems } = getOfflineCopy('vi');

function apiError(status: number): ApiError {
  return new ApiError('raw backend text', status);
}

async function renderCard(element: ReactElement) {
  return render(<DevFlowThemeProvider>{element}</DevFlowThemeProvider>);
}

describe('SCR-35 states wired to ApiError', () => {
  beforeEach(() => {
    mockReplace.mockClear();
    useLocaleStore.setState({ locale: 'vi' });
  });

  it.each([
    [0, problems.loadOffline.title],
    [404, problems.loadNotFound.title],
    [403, problems.loadNotFound.title],
    [429, problems.rateLimited.title],
    [401, problems.unauthorized.title],
    [413, problems.payloadTooLarge.title],
    [503, problems.serviceUnavailable.title],
    [400, problems.loadUnknown.title],
  ])('shows the matching card when a load fails with %s', async (status, title) => {
    const onRetry = jest.fn();
    const view = await renderCard(
      <ApiErrorCard error={apiError(status)} onRetry={onRetry} retryTestID="retry" />,
    );
    expect(view.getByText(title)).toBeTruthy();
    expect(view.queryByText('raw backend text')).toBeNull();
    await fireEvent.press(view.getByTestId('retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('warns about a duplicate only when a change may have been sent', async () => {
    const view = await renderCard(<ApiErrorCard error={apiError(0)} context="mutation" />);
    expect(view.getByText(problems.uncertainMutation.title)).toBeTruthy();
  });

  it('keeps validation and conflict errors out of the mutation card', () => {
    expect([0, 429, 503].map((s) => hasMutationProblemCard(apiError(s)))).toEqual([true, true, true]);
    expect([400, 409, 412].map((s) => hasMutationProblemCard(apiError(s)))).toEqual([
      false,
      false,
      false,
    ]);
  });
});

describe('route error boundaries', () => {
  it('hides the thrown message and offers retry and home', async () => {
    const retry = jest.fn(async () => undefined);
    const view = await renderCard(
      <RouteErrorBoundary error={new Error('secret internals')} retry={retry} />,
    );
    expect(view.getByText(problems.crash.title)).toBeTruthy();
    expect(view.queryByText(/secret internals/)).toBeNull();

    await fireEvent.press(view.getByTestId('route-error-retry'));
    expect(retry).toHaveBeenCalledTimes(1);

    await fireEvent.press(view.getByTestId('route-error-home'));
    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/inbox');
  });

  it('renders the root variant without providers and without navigation', async () => {
    const view = await render(
      <RootErrorBoundary error={new Error('boom')} retry={jest.fn(async () => undefined)} />,
    );
    expect(view.getByTestId('route-error-retry')).toBeTruthy();
    expect(view.queryByTestId('route-error-home')).toBeNull();
  });
});

describe('unknown links', () => {
  it('shows a localized screen that leads back into the app', async () => {
    mockReplace.mockClear();
    const view = await renderCard(<NotFoundScreen />);
    expect(view.getByText(problems.loadNotFound.title)).toBeTruthy();
    await fireEvent.press(view.getByTestId('not-found-home'));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });
});
