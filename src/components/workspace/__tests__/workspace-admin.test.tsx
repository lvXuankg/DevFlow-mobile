import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { AuditLogScreen, ChatWebhooksScreen } from '@/components/workspace';
import { apiClient } from '@/lib/api-client';
import { downloadAndShareExport } from '@/lib/csv-export';
import { ApiError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  DarkTheme: { dark: true, colors: {}, fonts: {} },
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
  ThemeProvider: ({ children }: { children?: ReactNode }) => children ?? null,
}));

jest.mock('@/lib/api-client', () => ({
  ...jest.requireActual('@/lib/api-client'),
  apiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() },
}));

jest.mock('@/lib/csv-export', () => ({
  ...jest.requireActual('@/lib/csv-export'),
  downloadAndShareExport: jest.fn(),
}));

const api = jest.mocked(apiClient);
const exportMock = jest.mocked(downloadAndShareExport);

const CUTOFF = '2026-12-25T05:00:00Z';
const HOOK = {
  id: 'hook-1',
  label: 'Dev channel',
  platform: 'SLACK',
  maskedUrl: 'https://hooks.slack.com/…',
  enabled: true,
  events: ['CI_FAILURE'],
  circuitBreakerState: 'CLOSED',
};

let role = 'OWNER';
let hooks: unknown[] = [];

function auditItem(id: string, patch: Record<string, unknown> = {}) {
  return {
    id,
    source: 'BOARD',
    action: 'TASK_MOVED',
    resourceType: 'TASK',
    resourceId: 'task-1',
    actorKind: 'USER',
    actorId: 'user-1',
    changedFields: ['columnId'],
    occurredAt: '2026-12-25T04:00:00Z',
    ...patch,
  };
}

let auditPage: (query: URLSearchParams) => unknown;

function routeGet(path: string): Promise<unknown> {
  if (path === '/api/v1/auth/workspaces') {
    return Promise.resolve([{ id: 'ws-1', name: 'Core', slug: 'core', role }]);
  }
  if (path.includes('/members?')) {
    return Promise.resolve({
      items: [{ userId: 'user-1', fullName: 'Lan Tran', avatarUrl: null, role: 'MEMBER' }],
      page: 0,
      size: 50,
      totalElements: 1,
      totalPages: 1,
    });
  }
  if (path.startsWith('/api/v1/audit-logs?')) {
    return Promise.resolve(auditPage(new URLSearchParams(path.split('?')[1])));
  }
  if (path === '/api/v1/workspaces/ws-1/webhooks') {
    return Promise.resolve(hooks);
  }
  return Promise.reject(new Error(`Unexpected GET ${path}`));
}

function auditCalls(): URLSearchParams[] {
  return api.get.mock.calls
    .map(([path]) => path)
    .filter((path) => path.startsWith('/api/v1/audit-logs?'))
    .map((path) => new URLSearchParams(path.split('?')[1]));
}

function renderScreen(node: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DevFlowThemeProvider>{node}</DevFlowThemeProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  role = 'OWNER';
  hooks = [HOOK];
  auditPage = () => ({
    items: [auditItem('BOARD:1')],
    page: 0,
    size: 50,
    hasNext: false,
    pageLimitReached: false,
    cutoff: CUTOFF,
  });
  api.get.mockImplementation(routeGet as typeof api.get);
  useLocaleStore.setState({ locale: 'en' });
  useWorkspaceStore.setState({ activeWorkspaceId: 'ws-1' });
});

afterEach(cleanup);

describe('AuditLogScreen', () => {
  it('shows who did what, including deleted accounts, GitHub sync and unknown actions', async () => {
    auditPage = () => ({
      items: [
        auditItem('BOARD:1'),
        auditItem('BOARD:2', { actorKind: 'DELETED_USER', actorId: null }),
        auditItem('BOARD:3', { actorKind: 'SYSTEM_GIT', actorId: null }),
        auditItem('BOARD:4', { actorId: 'user-gone', action: 'BRAND_NEW_ACTION' }),
      ],
      page: 0,
      size: 50,
      hasNext: false,
      pageLimitReached: true,
      cutoff: CUTOFF,
    });
    const view = await renderScreen(<AuditLogScreen />);

    await waitFor(() => expect(view.getByText('Lan Tran')).toBeTruthy());
    expect(view.getByText('Deleted account')).toBeTruthy();
    expect(view.getByText('GitHub sync')).toBeTruthy();
    expect(view.getByText('Someone no longer in this workspace')).toBeTruthy();
    expect(view.getByText('BRAND_NEW_ACTION')).toBeTruthy();
    expect(view.getByTestId('audit-limit-reached')).toBeTruthy();
  });

  it('keeps the first page cutoff when loading more', async () => {
    auditPage = (query) => {
      const page = Number(query.get('page'));
      return {
        items: [auditItem(`BOARD:${page}`)],
        page,
        size: 50,
        hasNext: page === 0,
        pageLimitReached: false,
        cutoff: CUTOFF,
      };
    };
    const view = await renderScreen(<AuditLogScreen />);
    await waitFor(() => expect(view.getByTestId('audit-item-BOARD:0')).toBeTruthy());
    expect(auditCalls()[0].get('cutoff')).toBeNull();

    await fireEvent(view.getByTestId('audit-log-list'), 'endReached', { distanceFromEnd: 0 });

    await waitFor(() => expect(view.getByTestId('audit-item-BOARD:1')).toBeTruthy());
    const last = auditCalls().at(-1);
    expect(last?.get('page')).toBe('1');
    expect(last?.get('cutoff')).toBe(CUTOFF);
  });

  it('applies filters, drops an action from another area and exports the same view', async () => {
    exportMock.mockResolvedValue({
      filename: 'workspace-audit.csv',
      shared: true,
      platform: 'native',
    } as Awaited<ReturnType<typeof downloadAndShareExport>>);
    const view = await renderScreen(<AuditLogScreen />);
    await waitFor(() => expect(view.getByTestId('audit-item-BOARD:1')).toBeTruthy());

    await fireEvent.press(view.getByTestId('audit-filter-open'));
    await fireEvent.press(view.getByTestId('audit-filter-action-TASK_MOVED'));
    await fireEvent.press(view.getByTestId('audit-filter-source-AUTH'));
    await fireEvent.press(view.getByTestId('audit-filter-range-week'));
    await fireEvent.press(view.getByTestId('audit-filter-actor-user-1'));
    await fireEvent.press(view.getByTestId('audit-filter-apply'));

    await waitFor(() => expect(auditCalls().at(-1)?.get('source')).toBe('AUTH'));
    const applied = auditCalls().at(-1)!;
    expect(applied.get('action')).toBeNull();
    expect(applied.get('actor')).toBe('user-1');
    expect(applied.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}T.*Z$/);

    await waitFor(() => expect(view.getByTestId('audit-item-BOARD:1')).toBeTruthy());
    await fireEvent.press(view.getByTestId('audit-export'));
    await waitFor(() => expect(view.getByText('Exported workspace-audit.csv.')).toBeTruthy());
    const exported = new URLSearchParams(exportMock.mock.calls[0][0].path.split('?')[1]);
    expect(exported.get('source')).toBe('AUTH');
    expect(exported.get('from')).toBe(applied.get('from'));
    expect(exported.get('format')).toBe('csv');
    // The backend rejects `page` on export.
    expect(exported.has('page')).toBe(false);
  });

  it('does not request the log for a plain member', async () => {
    role = 'MEMBER';
    const view = await renderScreen(<AuditLogScreen />);
    await waitFor(() => expect(view.getByTestId('audit-forbidden')).toBeTruthy());
    expect(auditCalls()).toHaveLength(0);
  });
});

describe('ChatWebhooksScreen', () => {
  it('creates a webhook only after the form is valid', async () => {
    hooks = [];
    api.post.mockResolvedValue(HOOK);
    const view = await renderScreen(<ChatWebhooksScreen />);
    await waitFor(() => expect(view.getByTestId('webhooks-empty')).toBeTruthy());

    await fireEvent.press(view.getByTestId('webhooks-add'));
    await fireEvent.press(view.getByTestId('webhook-form-save'));
    expect(view.getByText('Enter a name for the webhook.')).toBeTruthy();
    expect(view.getByText('Enter the webhook address.')).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();

    await fireEvent.changeText(view.getByTestId('webhook-form-label'), '  Dev channel ');
    await fireEvent.changeText(
      view.getByTestId('webhook-form-url'),
      'https://hooks.slack.com/services/x',
    );
    await fireEvent.press(view.getByTestId('webhook-form-events-DEADLINE_RISK'));
    await fireEvent.press(view.getByTestId('webhook-form-save'));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/api/v1/workspaces/ws-1/webhooks', {
        label: 'Dev channel',
        platform: 'SLACK',
        url: 'https://hooks.slack.com/services/x',
        events: ['CI_FAILURE', 'PR_OPENED', 'PR_MERGED'],
        enabled: true,
      }),
    );
    await waitFor(() => expect(view.queryByTestId('webhook-form-sheet')).toBeNull());
  });

  it('keeps the stored address when editing, but asks for a new one after a platform change', async () => {
    api.put.mockResolvedValue(HOOK);
    const view = await renderScreen(<ChatWebhooksScreen />);
    await waitFor(() => expect(view.getByTestId('webhook-hook-1')).toBeTruthy());

    await fireEvent.press(view.getByTestId('webhook-edit-hook-1'));
    expect(view.getByTestId('webhook-form-url').props.value).toBe('');
    await fireEvent.press(view.getByTestId('webhook-form-platform-DISCORD'));
    await fireEvent.press(view.getByTestId('webhook-form-save'));
    expect(api.put).not.toHaveBeenCalled();

    await fireEvent.press(view.getByTestId('webhook-form-platform-SLACK'));
    await fireEvent.press(view.getByTestId('webhook-form-save'));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(api.put.mock.calls[0][1]).not.toHaveProperty('url');
  });

  it('shows a duplicate name on the name field', async () => {
    api.put.mockRejectedValue(
      new ApiError('Invalid', 400, {
        status: 400,
        code: 'INVALID_WEBHOOK_REQUEST',
        errors: { label: 'Label already used.' },
      } as ConstructorParameters<typeof ApiError>[2]),
    );
    const view = await renderScreen(<ChatWebhooksScreen />);
    await waitFor(() => expect(view.getByTestId('webhook-hook-1')).toBeTruthy());
    await fireEvent.press(view.getByTestId('webhook-edit-hook-1'));
    await fireEvent.press(view.getByTestId('webhook-form-save'));
    await waitFor(() =>
      expect(
        view.getByText('This name cannot be used. Pick another one; names must be unique.'),
      ).toBeTruthy(),
    );
  });

  it('reports a rejected test message instead of claiming success', async () => {
    api.post.mockResolvedValue({
      success: false,
      outcome: 'WEBHOOK_REJECTED',
      httpStatus: 404,
      circuitBreakerState: 'CLOSED',
    });
    const view = await renderScreen(<ChatWebhooksScreen />);
    await waitFor(() => expect(view.getByTestId('webhook-hook-1')).toBeTruthy());
    await fireEvent.press(view.getByTestId('webhook-test-hook-1'));
    await waitFor(() => expect(view.getByText(/HTTP 404/)).toBeTruthy());
    expect(api.post).toHaveBeenCalledWith('/api/v1/workspaces/ws-1/webhooks/hook-1/test');
  });

  it('deletes only after confirmation and blocks adding past the limit', async () => {
    hooks = Array.from({ length: 10 }, (_, index) => ({ ...HOOK, id: `hook-${index}` }));
    api.delete.mockResolvedValue(undefined);
    const view = await renderScreen(<ChatWebhooksScreen />);
    await waitFor(() => expect(view.getByTestId('webhooks-full')).toBeTruthy());

    await fireEvent.press(view.getByTestId('webhook-delete-hook-3'));
    expect(api.delete).not.toHaveBeenCalled();
    await fireEvent.press(view.getByTestId('webhook-delete-dialog-confirm'));
    await waitFor(() =>
      expect(api.delete).toHaveBeenCalledWith('/api/v1/workspaces/ws-1/webhooks/hook-3'),
    );
  });
});
