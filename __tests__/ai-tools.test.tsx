import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { CreateBoardModal } from '@/components/board/create-board-modal';
import { AiChecklistSheet } from '@/components/task-detail/ai-checklist-sheet';
import { AiTaskSummarySheet } from '@/components/task-detail/ai-task-summary-sheet';
import { apiClient } from '@/lib/api-client';
import { ApiError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';
import { DevFlowThemeProvider } from '@/theme';

jest.mock('expo-router', () => ({
  DarkTheme: { dark: true, colors: {}, fonts: {} },
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
  ThemeProvider: ({ children }: { children?: ReactNode }) => children ?? null,
}));

jest.mock('@/lib/api-client', () => ({
  ...jest.requireActual('@/lib/api-client'),
  apiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), patch: jest.fn(), delete: jest.fn() },
}));

const api = jest.mocked(apiClient);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function problem(status: number, code: string) {
  return new ApiError(code, status, {
    status,
    code,
  } as ConstructorParameters<typeof ApiError>[2]);
}

function renderNode(node: ReactNode) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider>{node}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
}

function callsTo(suffix: string) {
  return api.post.mock.calls.filter(([path]) => path.endsWith(suffix));
}

beforeEach(() => {
  // Not resetAllMocks: that would also wipe the shared mocks from jest.setup.
  Object.values(api).forEach((mock) => jest.mocked(mock).mockReset());
  useLocaleStore.setState({ locale: 'en' });
});
afterEach(cleanup);

describe('AiTaskSummarySheet', () => {
  it('shows the summary with its coverage and only calls AI again on request', async () => {
    api.post.mockResolvedValue({
      workspaceId: 'ws-1',
      taskId: 't-1',
      overview: 'Payment retry is half done.',
      decisions: ['Use exponential backoff'],
      openQuestions: [],
      nextActions: ['Write tests'],
      includedCommentCount: 20,
      totalCommentCount: 35,
      truncated: true,
      selectionStrategy: 'NEWEST_FIRST',
      gitContextIncluded: false,
      gitContext: null,
    });
    const view = await renderNode(<AiTaskSummarySheet taskId="t-1" onClose={jest.fn()} />);

    await waitFor(() => expect(view.getByText('Payment retry is half done.')).toBeTruthy());
    expect(view.getByText('Decided')).toBeTruthy();
    expect(view.queryByText('Still open')).toBeNull();
    expect(view.getByText(/Read 20 of 35 comments\. Only the newest/)).toBeTruthy();
    expect(callsTo('/ai/tasks/t-1/summary')).toHaveLength(1);

    await fireEvent.press(view.getByTestId('ai-task-summary-regenerate'));
    await waitFor(() => expect(callsTo('/ai/tasks/t-1/summary')).toHaveLength(2));
  });

  it('explains why a task cannot be summarized and does not retry by itself', async () => {
    api.post.mockRejectedValue(problem(422, 'AI_SUMMARY_NO_INPUT'));
    const view = await renderNode(<AiTaskSummarySheet taskId="t-1" onClose={jest.fn()} />);
    await waitFor(() =>
      expect(
        view.getByText('This task has no description or comments to summarize yet.'),
      ).toBeTruthy(),
    );
    expect(api.post).toHaveBeenCalledTimes(1);
  });
});

describe('AiChecklistSheet', () => {
  const PROPOSAL = { workspaceId: 'ws-1', taskId: 't-1', items: ['Alpha', 'Beta', 'Gamma'] };

  it('writes nothing until confirmed, then saves the edited selection', async () => {
    api.get.mockResolvedValue([]);
    api.post.mockResolvedValue(PROPOSAL);
    const onClose = jest.fn();
    const onChanged = jest.fn();
    const view = await renderNode(
      <AiChecklistSheet taskId="t-1" remainingSlots={10} onChanged={onChanged} onClose={onClose} />,
    );
    await waitFor(() => expect(view.getByTestId('ai-checklist-title-0')).toBeTruthy());
    expect(callsTo('/checklist-items')).toHaveLength(0);

    await fireEvent.press(view.getByTestId('ai-checklist-select-1'));
    await fireEvent.changeText(view.getByTestId('ai-checklist-title-2'), ' Gamma edited ');
    await fireEvent.press(view.getByTestId('ai-checklist-save'));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(callsTo('/checklist-items').map(([, body]) => body)).toEqual([
      { title: 'Alpha' },
      { title: 'Gamma edited' },
    ]);
    expect(onChanged).toHaveBeenCalled();
  });

  it('retries only what is missing, even when a lost response had been saved', async () => {
    const stored: { title: string }[] = [];
    let dropBeta = true;
    api.get.mockImplementation((() => Promise.resolve([...stored])) as unknown as typeof api.get);
    api.post.mockImplementation(((path: string, body?: { title: string }) => {
      if (path.endsWith('/checklist')) {
        return Promise.resolve(PROPOSAL);
      }
      stored.push({ title: body!.title });
      if (body!.title === 'Beta' && dropBeta) {
        dropBeta = false;
        return Promise.reject(new TypeError('Network request failed'));
      }
      return Promise.resolve({});
    }) as typeof api.post);
    const onClose = jest.fn();
    const view = await renderNode(
      <AiChecklistSheet taskId="t-1" remainingSlots={10} onChanged={jest.fn()} onClose={onClose} />,
    );
    await waitFor(() => expect(view.getByTestId('ai-checklist-title-0')).toBeTruthy());
    await fireEvent.press(view.getByTestId('ai-checklist-save'));
    await waitFor(() => expect(view.getByText(/Added 2\. 1 could not be added/)).toBeTruthy());
    expect(onClose).not.toHaveBeenCalled();

    await fireEvent.press(view.getByTestId('ai-checklist-save'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(stored.map((item) => item.title)).toEqual(['Alpha', 'Beta', 'Gamma']);
  });

  it('does not allow more items than the task has room for', async () => {
    api.post.mockResolvedValue(PROPOSAL);
    const view = await renderNode(
      <AiChecklistSheet taskId="t-1" remainingSlots={2} onChanged={jest.fn()} onClose={jest.fn()} />,
    );
    await waitFor(() => expect(view.getByText('Add 2 items')).toBeTruthy());
    await fireEvent.press(view.getByTestId('ai-checklist-select-2'));
    expect(view.getByText('The task only has room for 2 more.')).toBeTruthy();
    expect(view.getByTestId('ai-checklist-save').props.accessibilityState.disabled).toBe(true);
  });
});

describe('AI board draft', () => {
  const DRAFT = {
    workspaceId: 'ws-1',
    sourceDescriptionSummary: 'A shop app',
    boardName: 'Shop',
    columns: [
      { name: 'To do', statusCategory: 'TODO' },
      { name: 'Done', statusCategory: 'DONE' },
    ],
    tasks: [
      { columnIndex: 0, title: 'Cart', description: 'Build the cart' },
      { columnIndex: 0, title: 'Checkout', description: null },
    ],
  };

  async function openDraft(onCreated = jest.fn(), onClose = jest.fn()) {
    const view = await renderNode(
      <CreateBoardModal
        visible
        workspaceId="ws-1"
        workspaceName="Core"
        onCreated={onCreated}
        onClose={onClose}
      />,
    );
    await fireEvent.press(view.getByTestId('create-board-modal-ai-draft'));
    await fireEvent.changeText(view.getByTestId('ai-board-draft-brief'), 'A shop app');
    await fireEvent.press(view.getByTestId('ai-board-draft-generate'));
    await waitFor(() => expect(view.getByTestId('ai-board-draft-name')).toBeTruthy());
    return view;
  }

  function mockSave(save: () => Promise<unknown>) {
    api.post.mockImplementation(((path: string) =>
      path.endsWith('/board-drafts') ? Promise.resolve(DRAFT) : save()) as typeof api.post);
  }

  it('reviews the draft, blocks duplicate columns and creates the edited board', async () => {
    mockSave(() => Promise.resolve({ id: 'board-9' }));
    const onCreated = jest.fn();
    const onClose = jest.fn();
    const view = await openDraft(onCreated, onClose);
    expect(callsTo('/from-draft')).toHaveLength(0);

    await fireEvent.changeText(view.getByTestId('ai-board-draft-column-1'), 'TO DO');
    await fireEvent.press(view.getByTestId('ai-board-draft-create'));
    expect(view.getByText('Another column has this name.')).toBeTruthy();
    expect(callsTo('/from-draft')).toHaveLength(0);

    await fireEvent.changeText(view.getByTestId('ai-board-draft-column-1'), 'Shipped');
    await fireEvent.press(view.getByTestId('ai-board-draft-task-remove-1'));
    await fireEvent.press(view.getByTestId('ai-board-draft-create'));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('board-9'));
    expect(onClose).toHaveBeenCalled();
    const [path, body, options] = callsTo('/from-draft')[0];
    expect(path).toBe('/api/v1/workspaces/ws-1/boards/from-draft');
    expect(body).toEqual({
      name: 'Shop',
      columns: [
        { name: 'To do', statusCategory: 'TODO' },
        { name: 'Shipped', statusCategory: 'DONE' },
      ],
      tasks: [{ columnIndex: 0, title: 'Cart', description: 'Build the cart' }],
    });
    expect((options as { idempotencyKey: string }).idempotencyKey).toMatch(UUID);
  });

  it('locks the draft after a lost response and retries with the same key', async () => {
    let attempts = 0;
    mockSave(() => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(new TypeError('Network request failed'))
        : Promise.resolve({ id: 'board-9' });
    });
    const onCreated = jest.fn();
    const view = await openDraft(onCreated);
    await fireEvent.press(view.getByTestId('ai-board-draft-create'));
    await waitFor(() => expect(view.getByText(/it will not be created twice/)).toBeTruthy());
    expect(view.getByTestId('ai-board-draft-back').props.accessibilityState.disabled).toBe(true);

    await fireEvent.press(view.getByTestId('ai-board-draft-create'));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('board-9'));
    const [first, second] = callsTo('/from-draft');
    expect(second).toEqual(first);
  });

  it('uses a new key when the draft changed after a definite rejection', async () => {
    let attempts = 0;
    mockSave(() => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(problem(400, 'VALIDATION_FAILED'))
        : Promise.resolve({ id: 'board-9' });
    });
    const onCreated = jest.fn();
    const view = await openDraft(onCreated);
    await fireEvent.press(view.getByTestId('ai-board-draft-create'));
    await waitFor(() => expect(view.getByTestId('ai-board-draft-error')).toBeTruthy());
    await fireEvent.changeText(view.getByTestId('ai-board-draft-name'), 'Shop 2');
    await fireEvent.press(view.getByTestId('ai-board-draft-create'));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const keys = callsTo('/from-draft').map(
      ([, , options]) => (options as { idempotencyKey: string }).idempotencyKey,
    );
    expect(keys[0]).not.toBe(keys[1]);
  });
});
