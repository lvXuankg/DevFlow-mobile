import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ReactNode } from 'react';

import {
  GitHubConnectionsScreen,
  GitOutboxScreen,
  MemberActionsModal,
  WebhookSecretModal,
  WorkspaceCrudModal,
} from '@/components/workspace';
import { boardApi } from '@/lib/board-api';
import { ApiError } from '@/lib/problem-detail';
import { workspaceOpsApi } from '@/lib/workspace-ops-api';
import { useLocaleStore } from '@/stores/locale-store';
import { useSecurityStore } from '@/stores/security-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { DevFlowThemeProvider } from '@/theme';
import type { WorkspaceSummary } from '@/types/auth';
import type { BoardSummary } from '@/types/board';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
  }),
  DarkTheme: { dark: true, colors: {}, fonts: {} },
  DefaultTheme: { dark: false, colors: {}, fonts: {} },
  ThemeProvider: ({ children }: { children?: ReactNode }) => children ?? null,
}));

jest.mock('expo-clipboard', () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ''),
}));

jest.mock('@/lib/workspace-ops-api', () => {
  const actual = jest.requireActual('@/lib/workspace-ops-api');
  return {
    ...actual,
    workspaceOpsApi: {
      listWorkspaces: jest.fn(),
      createWorkspace: jest.fn(),
      patchWorkspaceSettings: jest.fn(),
      deleteWorkspace: jest.fn(),
      listWorkspaceMembers: jest.fn(),
      updateMemberRole: jest.fn(),
      removeWorkspaceMember: jest.fn(),
      transferWorkspaceOwnership: jest.fn(),
      listWorkspaceInvitations: jest.fn(),
      createWorkspaceInvitation: jest.fn(),
      revokeWorkspaceInvitation: jest.fn(),
      listGitHubRepositories: jest.fn(),
      registerGitHubRepository: jest.fn(),
      rotateGitHubRepositorySecret: jest.fn(),
      checkGitHubRepository: jest.fn(),
      disconnectGitHubRepository: jest.fn(),
      listFailedOutboxEvents: jest.fn(),
      requeueOutboxEvent: jest.fn(),
      requeueAllFailedOutbox: jest.fn(),
    },
  };
});

jest.mock('@/lib/board-api', () => ({
  boardApi: {
    listWorkspaceBoards: jest.fn(),
  },
}));

const WORKSPACE_OWNER: WorkspaceSummary = {
  id: 'ws-1',
  name: 'DevFlow Core',
  slug: 'devflow-core',
  role: 'OWNER',
  createdAt: '2026-01-01T00:00:00Z',
  defaultBoardId: 'board-1',
};

const BOARDS: BoardSummary[] = [
  {
    id: 'board-1',
    workspaceId: 'ws-1',
    name: 'Core Sprint',
    description: null,
    archived: false,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  } as BoardSummary,
];

function createWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false, gcTime: 0 },
    },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <DevFlowThemeProvider>{children}</DevFlowThemeProvider>
      </QueryClientProvider>
    );
  }

  return Wrapper;
}

describe('M-017 Workspace Ops & GitHub Webhooks/Outbox', () => {
  afterEach(async () => {
    await cleanup();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useLocaleStore.setState({ locale: 'vi', isHydrated: true });
    useWorkspaceStore.setState({ activeWorkspaceId: 'ws-1', activeBoardId: 'board-1' });
    useSecurityStore.setState({
      biometricEnabled: false,
      autoLockTimeout: '5m',
      requireBiometricForSecrets: false,
      isLocked: false,
      isHydrated: true,
    });
    (workspaceOpsApi.listWorkspaces as jest.Mock).mockResolvedValue([WORKSPACE_OWNER]);
    (boardApi.listWorkspaceBoards as jest.Mock).mockResolvedValue({
      items: BOARDS,
      page: 0,
      size: 50,
      totalElements: 1,
      totalPages: 1,
    });
    (workspaceOpsApi.listFailedOutboxEvents as jest.Mock).mockResolvedValue({
      items: [],
      page: 0,
      size: 20,
      totalElements: 0,
      totalPages: 0,
    });
  });

  it('SCR-29 disables Connect Repo and shows warning banner when callbackUrl === null', async () => {
    (workspaceOpsApi.listGitHubRepositories as jest.Mock).mockResolvedValue({
      repositories: [
        {
          id: 'repo-1',
          workspaceId: 'ws-1',
          boardId: 'board-1',
          repository: 'acme/devflow-mobile',
          repositoryUrl: 'https://github.com/acme/devflow-mobile',
          callbackUrl: null,
          status: 'PENDING',
          verified: false,
          managedSecret: true,
          lastDeliveryAt: null,
          recentFailureCount: 0,
          previousSecretValidUntil: null,
        },
      ],
    });

    const { getByTestId, queryByTestId } = await render(<GitHubConnectionsScreen />, {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(getByTestId('github-callback-missing-banner')).toBeTruthy();
    });

    const connectBtn = getByTestId('github-connect-repo-button');
    expect(connectBtn.props.accessibilityState?.disabled).toBe(true);
    expect(queryByTestId('github-repo-card-repo-1')).toBeTruthy();
  });

  it('SCR-29 lets only the owner check and disconnect a repository', async () => {
    const repository = {
      id: 'repo-1',
      workspaceId: 'ws-1',
      boardId: 'board-1',
      repository: 'acme/devflow-mobile',
      repositoryUrl: 'https://github.com/acme/devflow-mobile',
      callbackUrl: 'https://api.devflow.io/webhooks/github/repo-1',
      status: 'PENDING',
      verified: false,
      managedSecret: true,
      lastDeliveryAt: null,
      recentFailureCount: 0,
      previousSecretValidUntil: null,
    };
    (workspaceOpsApi.listGitHubRepositories as jest.Mock).mockResolvedValue({
      repositories: [repository],
    });
    (workspaceOpsApi.checkGitHubRepository as jest.Mock).mockResolvedValue({
      repositoryId: 'repo-1',
      result: 'WAITING_FOR_PING',
      healthy: false,
      lastDeliveryAt: null,
      lastDeliveryEvent: null,
      lastDeliveryFailed: null,
      recentFailureCount: 0,
      checkedAt: '2026-12-25T05:00:00Z',
    });
    (workspaceOpsApi.disconnectGitHubRepository as jest.Mock).mockResolvedValue(undefined);

    const view = await render(<GitHubConnectionsScreen />, { wrapper: createWrapper() });
    await waitFor(() => expect(view.getByTestId('github-test-repo-1')).toBeTruthy());

    await fireEvent.press(view.getByTestId('github-test-repo-1'));
    await waitFor(() => expect(view.getByText(/GitHub chưa gửi gì tới/)).toBeTruthy());

    await fireEvent.press(view.getByTestId('github-disconnect-repo-1'));
    expect(workspaceOpsApi.disconnectGitHubRepository).not.toHaveBeenCalled();
    (workspaceOpsApi.listGitHubRepositories as jest.Mock).mockResolvedValue({ repositories: [] });
    await fireEvent.press(view.getByTestId('github-disconnect-dialog-confirm'));
    await waitFor(() => expect(view.getByTestId('github-disconnected-banner')).toBeTruthy());
    expect(workspaceOpsApi.disconnectGitHubRepository).toHaveBeenCalledWith('ws-1', 'repo-1');
    await waitFor(() => expect(view.queryByTestId('github-repo-card-repo-1')).toBeNull());
    await view.unmount();

    (workspaceOpsApi.listGitHubRepositories as jest.Mock).mockResolvedValue({
      repositories: [repository],
    });
    (workspaceOpsApi.listWorkspaces as jest.Mock).mockResolvedValue([
      { ...WORKSPACE_OWNER, role: 'ADMIN' },
    ]);
    const adminView = await render(<GitHubConnectionsScreen />, { wrapper: createWrapper() });
    await waitFor(() => expect(adminView.getByTestId('github-rotate-repo-1')).toBeTruthy());
    expect(adminView.queryByTestId('github-test-repo-1')).toBeNull();
    expect(adminView.queryByTestId('github-disconnect-repo-1')).toBeNull();
  });

  it('MOD-40 reveals whsec_ once on rotate with 24h grace notice, gates biometrics, wipes on close, and never logs or persists secret', async () => {
    const fakeSecret = 'whsec_test_ephemeral_secret_987654';
    const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    useSecurityStore.setState({ requireBiometricForSecrets: true });
    (LocalAuthentication.authenticateAsync as jest.Mock).mockResolvedValueOnce({
      success: true,
    });

    (workspaceOpsApi.rotateGitHubRepositorySecret as jest.Mock).mockResolvedValue({
      repository: {
        id: 'repo-1',
        workspaceId: 'ws-1',
        boardId: 'board-1',
        repository: 'acme/devflow-mobile',
        repositoryUrl: 'https://github.com/acme/devflow-mobile',
        callbackUrl: 'https://api.devflow.io/webhooks/github/repo-1',
        status: 'VERIFIED',
        verified: true,
        managedSecret: true,
        lastDeliveryAt: null,
        recentFailureCount: 0,
        previousSecretValidUntil: '2026-12-21T12:00:00Z',
      },
      webhookSecret: fakeSecret,
      previousSecretValidUntil: '2026-12-21T12:00:00Z',
    });

    const onClose = jest.fn();
    const onSuccess = jest.fn();

    const { getByTestId, queryByTestId, rerender } = await render(
      <WebhookSecretModal
        visible
        workspaceId="ws-1"
        mode={{
          kind: 'rotate',
          repository: {
            id: 'repo-1',
            workspaceId: 'ws-1',
            boardId: 'board-1',
            repository: 'acme/devflow-mobile',
            repositoryUrl: 'https://github.com/acme/devflow-mobile',
            callbackUrl: 'https://api.devflow.io/webhooks/github/repo-1',
            status: 'VERIFIED',
            verified: true,
            managedSecret: true,
            lastDeliveryAt: null,
            recentFailureCount: 0,
            previousSecretValidUntil: null,
          },
        }}
        boards={BOARDS}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
      { wrapper: createWrapper() },
    );

    await fireEvent.press(getByTestId('mod-40-rotate-submit'));

    await waitFor(() => {
      expect(getByTestId('mod-40-reveal-box')).toBeTruthy();
      expect(getByTestId('mod-40-reveal-secret').props.children).toBe(fakeSecret);
      expect(getByTestId('mod-40-grace-notice')).toBeTruthy();
    });

    expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledTimes(1);

    await fireEvent.press(getByTestId('mod-40-copy-secret'));
    await waitFor(() => {
      expect(Clipboard.setStringAsync).toHaveBeenCalledWith(fakeSecret);
    });

    // Assert zero leakage to console or storage
    for (const spy of [consoleLogSpy, consoleWarnSpy, consoleErrorSpy]) {
      for (const call of spy.mock.calls) {
        expect(JSON.stringify(call)).not.toContain(fakeSecret);
      }
    }
    expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining(fakeSecret),
    );
    expect(AsyncStorage.setItem).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.stringContaining(fakeSecret),
    );

    await fireEvent.press(getByTestId('mod-40-saved-close'));
    expect(onClose).toHaveBeenCalledTimes(1);

    await rerender(
      <WebhookSecretModal
        visible={false}
        workspaceId="ws-1"
        mode={{
          kind: 'rotate',
          repository: {
            id: 'repo-1',
            workspaceId: 'ws-1',
            boardId: 'board-1',
            repository: 'acme/devflow-mobile',
            repositoryUrl: 'https://github.com/acme/devflow-mobile',
            callbackUrl: 'https://api.devflow.io/webhooks/github/repo-1',
            status: 'VERIFIED',
            verified: true,
            managedSecret: true,
            lastDeliveryAt: null,
            recentFailureCount: 0,
            previousSecretValidUntil: null,
          },
        }}
        boards={BOARDS}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );
    expect(queryByTestId('mod-40-reveal-secret')).toBeNull();

    consoleLogSpy.mockRestore();
    consoleWarnSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  it('MOD-39 enforces RBAC visibility for Owner, Admin, Member, self-guard, and owner-immutable rule', async () => {
    const targetMember = {
      userId: 'user-2',
      fullName: 'Nguyen Van B',
      avatarUrl: null,
      role: 'MEMBER',
    };
    const ownerMember = {
      userId: 'user-1',
      fullName: 'Owner A',
      avatarUrl: null,
      role: 'OWNER',
    };

    // Owner acting on another MEMBER sees all 3 actions and Transfer warning mentions ADMIN
    const ownerView = await render(
      <MemberActionsModal
        visible
        workspaceId="ws-1"
        currentUserId="user-1"
        currentUserRole="OWNER"
        state={{ kind: 'member', member: targetMember }}
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(ownerView.getByTestId('mod-39-action-change-role')).toBeTruthy();
    expect(ownerView.getByTestId('mod-39-action-transfer')).toBeTruthy();
    expect(ownerView.getByTestId('mod-39-action-remove')).toBeTruthy();
    await fireEvent.press(ownerView.getByTestId('mod-39-action-transfer'));
    expect(ownerView.getByTestId('mod-39-transfer-warning').props.children).toContain('Quản trị');
    await ownerView.unmount();

    // Admin cannot change role, transfer, or remove members
    const adminView = await render(
      <MemberActionsModal
        visible
        workspaceId="ws-1"
        currentUserId="user-3"
        currentUserRole="ADMIN"
        state={{ kind: 'member', member: targetMember }}
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(adminView.queryByTestId('mod-39-action-change-role')).toBeNull();
    expect(adminView.queryByTestId('mod-39-action-transfer')).toBeNull();
    expect(adminView.queryByTestId('mod-39-action-remove')).toBeNull();
    expect(adminView.getByTestId('mod-39-non-owner-note')).toBeTruthy();
    await adminView.unmount();

    // Admin invite modal disables ADMIN role option
    const adminInviteView = await render(
      <MemberActionsModal
        visible
        workspaceId="ws-1"
        currentUserId="user-3"
        currentUserRole="ADMIN"
        state={{ kind: 'invite' }}
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(
      adminInviteView.getByTestId('mod-39-invite-role-admin').props.accessibilityState?.disabled,
    ).toBe(true);
    await adminInviteView.unmount();

    // Owner viewing self shows self-guard & owner-immutable note
    const selfView = await render(
      <MemberActionsModal
        visible
        workspaceId="ws-1"
        currentUserId="user-1"
        currentUserRole="OWNER"
        state={{ kind: 'member', member: ownerMember }}
        onClose={jest.fn()}
        onSuccess={jest.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(selfView.getByTestId('mod-39-owner-immutable-note')).toBeTruthy();
    expect(selfView.getByTestId('mod-39-self-guard-note')).toBeTruthy();
    expect(selfView.queryByTestId('mod-39-action-remove')).toBeNull();
    await selfView.unmount();
  });

  it('SCR-30 filters with real backend eventType and supports single and bulk requeue', async () => {
    (workspaceOpsApi.listGitHubRepositories as jest.Mock).mockResolvedValue({
      repositories: [],
    });
    (workspaceOpsApi.listFailedOutboxEvents as jest.Mock).mockResolvedValue({
      items: [
        {
          id: 'evt-1',
          repositoryId: 'repo-1',
          taskId: 'task-1',
          eventType: 'git.commit_linked',
          repo: 'acme/devflow-mobile',
          attempts: 5,
          occurredAt: '2026-12-20T10:00:00Z',
          createdAt: '2026-12-20T10:00:00Z',
        },
      ],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    });
    (workspaceOpsApi.requeueOutboxEvent as jest.Mock).mockResolvedValue({
      requeuedCount: 1,
      requeuedIds: ['evt-1'],
    });
    (workspaceOpsApi.requeueAllFailedOutbox as jest.Mock).mockResolvedValue({
      requeuedCount: 1,
      requeuedIds: ['evt-1'],
    });

    const { getByTestId } = await render(<GitOutboxScreen />, {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(getByTestId('outbox-item-evt-1')).toBeTruthy();
    });

    // Single requeue
    await fireEvent.press(getByTestId('outbox-retry-evt-1'));
    await waitFor(() => {
      expect(workspaceOpsApi.requeueOutboxEvent).toHaveBeenCalledWith('ws-1', 'evt-1');
    });

    // Filter with exact backend eventType enum
    await fireEvent.press(getByTestId('outbox-filter-type-git.pr_merged'));
    await waitFor(() => {
      expect(workspaceOpsApi.listFailedOutboxEvents).toHaveBeenCalledWith(
        'ws-1',
        expect.objectContaining({ eventType: 'git.pr_merged' }),
        expect.anything(),
      );
    });

    // The bulk button stays disabled until the filtered list has loaded
    await waitFor(() => {
      expect(getByTestId('outbox-item-evt-1')).toBeTruthy();
    });

    // Bulk requeue passes selected eventType filter
    await fireEvent.press(getByTestId('outbox-retry-all-button'));
    await waitFor(() => {
      expect(workspaceOpsApi.requeueAllFailedOutbox).toHaveBeenCalledWith('ws-1', {
        eventType: 'git.pr_merged',
      });
    });
  });

  it('MOD-38 enforces 10-workspace limit and handles exact-name workspace deletion', async () => {
    const createView = await render(
      <WorkspaceCrudModal
        visible
        mode="create"
        workspace={null}
        ownedWorkspaceCount={10}
        onClose={jest.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(
      createView.getByTestId('workspace-crud-create-submit').props.accessibilityState?.disabled,
    ).toBe(true);
    await createView.unmount();

    (workspaceOpsApi.deleteWorkspace as jest.Mock).mockRejectedValueOnce(
      new ApiError('Mismatch', 409, { status: 409, code: 'WORKSPACE_NAME_MISMATCH' }),
    );
    const editView = await render(
      <WorkspaceCrudModal
        visible
        mode="edit"
        workspace={WORKSPACE_OWNER}
        ownedWorkspaceCount={1}
        onClose={jest.fn()}
      />,
      { wrapper: createWrapper() },
    );
    expect(
      editView.getByTestId('workspace-crud-delete-submit').props.accessibilityState?.disabled,
    ).toBe(true);
    await fireEvent.changeText(
      editView.getByTestId('workspace-crud-delete-confirm-input'),
      'DevFlow Core',
    );
    expect(
      editView.getByTestId('workspace-crud-delete-submit').props.accessibilityState?.disabled,
    ).toBe(false);
    await fireEvent.press(editView.getByTestId('workspace-crud-delete-submit'));
    await waitFor(() => {
      expect(workspaceOpsApi.deleteWorkspace).toHaveBeenCalledWith('ws-1', {
        confirmationName: 'DevFlow Core',
      });
      expect(editView.getByTestId('workspace-crud-error')).toBeTruthy();
    });
  });
});
