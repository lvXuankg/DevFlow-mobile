import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  SuggestedFixSheet,
  type SuggestedFixTarget,
} from '@/components/task-detail/suggested-fix-sheet';
import { i18n } from '@/i18n';
import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';
import { DevFlowThemeProvider } from '@/theme';
import type { SuggestedFix } from '@/types/gitci';

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
}));

const TASK_ID = '11111111-1111-4111-8111-111111111111';

const FIX: SuggestedFix = {
  workspaceId: '22222222-2222-4222-8222-222222222222',
  taskId: TASK_ID,
  pipelineId: '33333333-3333-4333-8333-333333333333',
  providerRunId: '777',
  runAttempt: 1,
  summary: 'Thiếu redirect_uri trong cấu hình OAuth.',
  steps: ['Thêm biến GITHUB_REDIRECT_URI', 'Chạy lại workflow'],
  diff: '- redirect: null\n+ redirect: env.GITHUB_REDIRECT_URI',
  confidence: 'MEDIUM',
  caveats: ['Chưa thấy log đầy đủ'],
};

function wrap(client: QueryClient, ui: ReactElement) {
  return (
    <SafeAreaProvider
      initialMetrics={{
        frame: { x: 0, y: 0, width: 390, height: 844 },
        insets: { top: 44, left: 0, right: 0, bottom: 34 },
      }}>
      <QueryClientProvider client={client}>
        <DevFlowThemeProvider forcedScheme="dark">{ui}</DevFlowThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

async function renderSheet(target: SuggestedFixTarget, onClose = jest.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const sheet = (visible: boolean) =>
    wrap(client, <SuggestedFixSheet visible={visible} onClose={onClose} target={target} />);
  const view = await render(sheet(true));
  return { ...view, onClose, setVisible: (visible: boolean) => view.rerender(sheet(visible)) };
}

describe('SuggestedFixSheet', () => {
  let postSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    await i18n.changeLanguage('vi');
    useLocaleStore.setState({ locale: 'vi' });
    postSpy = jest.spyOn(apiClient, 'post');
  });

  afterEach(() => {
    postSpy.mockRestore();
    jest.useRealTimers();
  });

  it('requests the selected attempt and renders the structured result', async () => {
    postSpy.mockResolvedValue(FIX);
    const view = await renderSheet({ taskId: TASK_ID, pipelineId: '777' });

    await waitFor(() => {
      expect(view.getByTestId('suggested-fix-sheet-summary')).toHaveTextContent(FIX.summary);
    });
    expect(postSpy).toHaveBeenCalledWith(
      `/api/v1/ai/tasks/${TASK_ID}/suggested-fix`,
      { pipelineId: '777' },
      expect.objectContaining({ timeoutMs: 60_000 }),
    );
    expect(view.getByText('1. Thêm biến GITHUB_REDIRECT_URI')).toBeTruthy();
    expect(view.getByTestId('suggested-fix-sheet-caveats')).toBeTruthy();

    await fireEvent.press(view.getByTestId('suggested-fix-sheet-copy-diff'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(FIX.diff);

    // Reopening the same attempt reuses the result instead of spending another AI request.
    await view.setVisible(false);
    await view.setVisible(true);
    expect(view.getByTestId('suggested-fix-sheet-summary')).toBeTruthy();
    expect(postSpy).toHaveBeenCalledTimes(1);
  });

  it('omits pipelineId so the server picks the newest failure, and hides empty sections', async () => {
    postSpy.mockResolvedValue({ ...FIX, diff: null, caveats: [] });
    const view = await renderSheet({ taskId: TASK_ID });

    await waitFor(() => {
      expect(view.getByTestId('suggested-fix-sheet-summary')).toBeTruthy();
    });
    expect(postSpy.mock.calls[0]?.[1]).toEqual({});
    expect(view.queryByTestId('suggested-fix-sheet-diff')).toBeNull();
    expect(view.queryByTestId('suggested-fix-sheet-caveats')).toBeNull();
  });

  it('keeps retry disabled until the rate-limit window ends', async () => {
    jest.useFakeTimers();
    postSpy.mockRejectedValue(
      new ApiError('Too Many Requests', 429, { status: 429, retryAfterSeconds: 2 }),
    );
    const view = await renderSheet({ taskId: TASK_ID, pipelineId: '777' });

    await waitFor(() => {
      expect(view.getByTestId('suggested-fix-sheet-error')).toBeTruthy();
    });
    expect(view.getByTestId('suggested-fix-sheet-retry')).toBeDisabled();

    for (let second = 0; second < 2; second += 1) {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
      });
    }
    expect(view.getByTestId('suggested-fix-sheet-retry')).toBeEnabled();

    postSpy.mockResolvedValue(FIX);
    await fireEvent.press(view.getByTestId('suggested-fix-sheet-retry'));
    await waitFor(() => {
      expect(view.getByTestId('suggested-fix-sheet-summary')).toBeTruthy();
    });
  });

  it('aborts the running request when the sheet is closed', async () => {
    let signal: AbortSignal | undefined;
    postSpy.mockImplementation((_path, _body, options?: { signal?: AbortSignal }) => {
      signal = options?.signal;
      return new Promise(() => undefined);
    });
    const view = await renderSheet({ taskId: TASK_ID, pipelineId: '777' });

    await waitFor(() => {
      expect(view.getByTestId('suggested-fix-sheet-running')).toBeTruthy();
    });
    await fireEvent.press(view.getByTestId('suggested-fix-sheet-cancel'));
    expect(view.onClose).toHaveBeenCalledTimes(1);

    await view.setVisible(false);
    await waitFor(() => {
      expect(signal?.aborted).toBe(true);
    });
  });
});
