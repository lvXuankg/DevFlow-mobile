/**
 * Checks every request the app can send against `contracts/backend-api.json`, which
 * `scripts/extract-api-contract.mjs` reads from the backend source: the endpoint exists, query and
 * body names are known, required ones are present, and enum and scalar values have the right type.
 * Bodies are typed `Required<…>`, so a field added to a request type must be added here to compile.
 */
import contract from '../contracts/backend-api.json';

import { buildCalendarMonthGrid } from '@/components/board/board-schedule-math';
import * as accountModule from '@/lib/account-api';
import * as agileModule from '@/lib/agile-api';
import * as aiChatModule from '@/lib/ai-chat-api';
import * as aiToolsModule from '@/lib/ai-tools-api';
import { authApi } from '@/lib/api-client';
import * as apiClientModule from '@/lib/api-client';
import { authFlowApi } from '@/lib/auth-api';
import * as automationModule from '@/lib/automation-api';
import * as boardModule from '@/lib/board-api';
import * as discoveryModule from '@/lib/discovery-api';
import * as fileUploadModule from '@/lib/file-upload';
import * as gitciModule from '@/lib/gitci-api';
import * as notificationModule from '@/lib/notification-api';
import * as offlineModule from '@/lib/offline-mutations';
import * as suggestedFixModule from '@/lib/suggested-fix-api';
import * as taskModule from '@/lib/task-api';
import * as workspaceAdminModule from '@/lib/workspace-admin-api';
import * as workspaceOpsModule from '@/lib/workspace-ops-api';
import type {
  ChangePasswordRequest,
  GitHubAccountAuthorizeRequest,
  UpdateProfileRequest,
} from '@/types/account';
import type { CreateSprintRequest, PatchSprintRequest, StartSprintRequest } from '@/types/agile';
import type { CreateBoardFromDraftRequest } from '@/types/ai-tools';
import type {
  ForgotPasswordRequest,
  MobileOAuthAuthorizeRequest,
  MobileOAuthExchangeRequest,
  RegisterRequest,
} from '@/types/auth';
import type {
  CreateAutomationRuleRequest,
  CreateRecurringTaskRequest,
  PatchAutomationRuleRequest,
  PatchRecurringTaskRequest,
} from '@/types/automation';
import type {
  BoardFilterCriteria,
  CreateBoardRequest,
  CreateColumnRequest,
  CreateTaskTemplateRequest,
  UpdateBoardCustomFieldRequest,
  UpdateBoardLabelRequest,
  UpdateBoardRequest,
  UpdateColumnRequest,
  UpdateTaskTemplateRequest,
} from '@/types/board';
import type { MyTasksQueryParams } from '@/types/discovery';
import type { UpdateNotificationPreferencesRequest } from '@/types/notifications';
import type {
  CreateTaskCommentRequest,
  CreateTaskFromTemplateRequest,
  CreateTaskRequest,
  PatchTaskEstimationRequest,
  PatchTaskScheduleRequest,
  UpdateChecklistItemRequest,
  UpdateTaskRequest,
} from '@/types/task';
import type { AuditLogFilter, UpsertChatWebhookRequest } from '@/types/workspace-admin';
import type { RequeueFailedOutboxRequest } from '@/types/workspace-ops';

interface SentRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
}

const mockSent: SentRequest[] = [];

// Queued requests are replayed as stored, so the stored form is what has to match the contract.
jest.mock('@/lib/offline-sync-engine', () => ({
  discardOutboxItem: jest.fn(),
  executeOrQueue: async (item: {
    method: string;
    path: string;
    body?: unknown;
    baseEtag?: string;
  }) => {
    mockSent.push({
      method: item.method,
      url: item.path,
      headers: item.baseEtag ? { 'If-Match': item.baseEtag } : {},
      body: item.body,
    });
  },
}));

interface FieldShape {
  required?: boolean;
  type?: string;
  enum?: string[];
  fields?: Record<string, FieldShape>;
  items?: FieldShape;
}

interface Endpoint {
  method: string;
  path: string;
  query?: Record<string, { required: boolean }>;
  headers?: Record<string, { required: boolean }>;
  body?: FieldShape;
}

const endpoints = contract.endpoints as unknown as Endpoint[];

const ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const ETAG = `"task-${ID}-v1"`;
const DAY = '2026-12-31';
const INSTANT = '2026-12-31T00:00:00Z';

const updateTask: Required<UpdateTaskRequest> = {
  title: 'Task',
  description: null,
  priority: 'HIGH',
  assigneeIds: [OTHER_ID],
  startDate: INSTANT,
  dueDate: INSTANT,
  issueType: 'BUG',
  storyPoints: 3,
};
const createTask: Required<CreateTaskRequest> = updateTask;
const calendar = buildCalendarMonthGrid(new Date(2026, 11, 15));
const scheduleRange = { from: calendar.fromIso, to: calendar.toIso };
const estimation: Required<PatchTaskEstimationRequest> = { issueType: 'FEATURE', storyPoints: 5 };
const schedule: Required<PatchTaskScheduleRequest> = { startDate: INSTANT, dueDate: null };
const fromTemplate: Required<CreateTaskFromTemplateRequest> = {
  templateId: ID,
  title: 'Task',
  description: null,
  priority: 'LOW',
  assigneeId: OTHER_ID,
  dueDate: INSTANT,
  issueType: 'TASK',
  storyPoints: 1,
};
const comment: Required<CreateTaskCommentRequest> = {
  content: '@An hello',
  mentions: [{ userId: OTHER_ID, start: 0, end: 3 }],
};
const checklistItem: Required<UpdateChecklistItemRequest> = {
  title: 'Item',
  completed: true,
  position: 1,
};
const updateBoard: Required<UpdateBoardRequest> = {
  name: 'Board',
  description: null,
  archived: false,
};
const createBoard: Required<CreateBoardRequest> = {
  workspaceId: ID,
  name: 'Board',
  description: 'Text',
};
const createColumn: Required<CreateColumnRequest> = {
  name: 'Doing',
  statusCategory: 'IN_PROGRESS',
  wipLimit: 3,
};
const updateColumn: Required<UpdateColumnRequest> = createColumn;
const template: Required<CreateTaskTemplateRequest> = {
  name: 'Bug report',
  descriptionTemplate: 'Steps',
  defaultIssueType: 'BUG',
  defaultPriority: 'MEDIUM',
  defaultStoryPoints: 2,
  checklistItems: ['Reproduce'],
};
const updateTemplate: Required<UpdateTaskTemplateRequest> = template;
const criteria: Required<BoardFilterCriteria> = {
  text: 'login',
  assigneeId: OTHER_ID,
  priority: 'HIGH',
  labelIds: [ID],
  due: 'OVERDUE',
  issueType: 'BUG',
  blockedOnly: true,
};
const label: Required<UpdateBoardLabelRequest> = { name: 'UI', color: '#112233' };
const customField: Required<UpdateBoardCustomFieldRequest> = {
  name: 'Env',
  fieldType: 'SELECT',
  options: ['dev', 'prod'],
  required: true,
  position: 1,
};
const automationRule: Required<CreateAutomationRuleRequest> = {
  name: 'Rule',
  enabled: true,
  triggerType: 'TASK_MOVED_TO_COLUMN',
  triggerConfig: {
    columnId: ID,
    statusCategory: 'DONE',
    priority: 'HIGH',
    assigneeId: OTHER_ID,
  },
  actionType: 'ADD_COMMENT',
  actionConfig: {
    columnId: ID,
    priority: 'LOW',
    assigneeId: OTHER_ID,
    labelId: ID,
    content: 'Done',
  },
};
const patchAutomationRule: Required<PatchAutomationRuleRequest> = automationRule;
const recurring: Required<CreateRecurringTaskRequest> = {
  columnId: ID,
  templateId: ID,
  title: 'Weekly report',
  description: null,
  priority: 'MEDIUM',
  issueType: 'TASK',
  storyPoints: 1,
  assigneeId: OTHER_ID,
  cadence: 'WEEKLY',
  intervalValue: 1,
  dayOfWeek: 1,
  dayOfMonth: null,
  nextRunAt: INSTANT,
  enabled: true,
};
const patchRecurring: Required<PatchRecurringTaskRequest> = recurring;
const createSprint: Required<CreateSprintRequest> = {
  name: 'Sprint 1',
  goal: 'Ship',
  startDate: DAY,
  endDate: DAY,
};
const patchSprint: Required<PatchSprintRequest> = createSprint;
const startSprint: Required<StartSprintRequest> = { goal: 'Ship', startDate: DAY, endDate: DAY };
const channel = { inApp: true, email: 'DAILY' } as const;
const preferences: Required<UpdateNotificationPreferencesRequest> = {
  version: 1,
  zoneId: 'Asia/Ho_Chi_Minh',
  digestTime: '08:00',
  channels: {
    ASSIGNMENT: channel,
    COMMENT: channel,
    MENTION: channel,
    CI_FAILURE: channel,
    DEADLINE_RISK: channel,
  },
  pushEnabled: true,
  quietHoursEnabled: true,
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  criticalBypassEnabled: true,
  snoozeUntil: INSTANT,
  clearSnooze: false,
};
const webhook: Required<UpsertChatWebhookRequest> = {
  label: 'Team',
  platform: 'SLACK',
  url: 'https://hooks.slack.com/services/x',
  events: ['CI_FAILURE'],
  enabled: true,
};
const auditFilter: Required<AuditLogFilter> = {
  source: 'AUTH',
  actor: OTHER_ID,
  action: 'WORKSPACE_SETTINGS_UPDATED',
  from: INSTANT,
  to: INSTANT,
};
const requeue: Required<RequeueFailedOutboxRequest> = {
  repositoryId: ID,
  eventType: 'git.pr_opened',
  limit: 10,
};
const boardDraft: CreateBoardFromDraftRequest = {
  name: 'Draft',
  columns: [{ name: 'To do', statusCategory: 'TODO' }],
  tasks: [{ columnIndex: 0, title: 'Task', description: null }],
};
const oauthAuthorize: Required<MobileOAuthAuthorizeRequest> = {
  codeChallenge: 'a'.repeat(43),
  codeChallengeMethod: 'S256',
  redirectUri: 'devflow://oauth/github/callback',
  state: 's'.repeat(43),
};
const accountAuthorize: Required<GitHubAccountAuthorizeRequest> = {
  ...oauthAuthorize,
  intent: 'LINK',
};
const oauthExchange: Required<MobileOAuthExchangeRequest> = {
  code: 'code',
  codeVerifier: 'v'.repeat(43),
};
const register: Required<RegisterRequest> = {
  email: 'an@devflow.test',
  password: 'placeholder',
  fullName: 'An',
  turnstileToken: 'token',
};
const forgotPassword: Required<ForgotPasswordRequest> = {
  email: 'an@devflow.test',
  turnstileToken: 'token',
};
const profile: Required<UpdateProfileRequest> = {
  fullName: 'An',
  avatarUrl: 'https://avatars.githubusercontent.com/u/1',
};
const passwords: Required<ChangePasswordRequest> = {
  currentPassword: 'placeholder',
  newPassword: 'placeholder-2',
};
const myTasks: Required<MyTasksQueryParams> = {
  workspaceId: ID,
  priority: 'HIGH',
  status: 'TODO',
  blocked: true,
  dueFrom: DAY,
  dueTo: DAY,
  sort: 'dueDate',
  direction: 'asc',
  page: 0,
  size: 20,
};

type Call = () => unknown;

/** Path builders are used by the export screens, which hand them to a binary download. */
const download = (path: string) =>
  mockSent.push({ method: 'GET', url: path, headers: {}, body: undefined });

const cases: Record<string, Record<string, Call | Call[]>> = {
  account: {
    getCurrentUser: () => accountModule.getCurrentUser(),
    getSignInMethods: () => accountModule.getSignInMethods(),
    authorizeGitHubAccountFlow: () => accountModule.authorizeGitHubAccountFlow(accountAuthorize),
    completeGitHubAccountFlow: () => accountModule.completeGitHubAccountFlow(oauthExchange),
    unlinkGitHubIdentity: () => accountModule.unlinkGitHubIdentity(),
    listPersonalAccessTokens: () => accountModule.listPersonalAccessTokens(),
    createPersonalAccessToken: () =>
      accountModule.createPersonalAccessToken({ name: 'CI', expiresInDays: 30 }),
    revokePersonalAccessToken: () => accountModule.revokePersonalAccessToken(ID),
    deleteAccount: [
      () => accountModule.deleteAccount({ password: 'placeholder' }),
      () => accountModule.deleteAccount({ reauthToken: 'token' }),
    ],
    fetchOwnedBlockingWorkspaces: () =>
      accountModule.fetchOwnedBlockingWorkspaces([
        {
          id: ID,
          name: 'Team',
          slug: 'team',
          role: 'OWNER',
          createdAt: INSTANT,
          defaultBoardId: null,
        },
      ]),
    listSessions: () => accountModule.listSessions({ limit: 20, cursor: 'next' }),
    revokeSession: () => accountModule.revokeSession(ID),
    revokeAllOtherSessions: () =>
      accountModule.revokeAllOtherSessions([{ sessionId: ID, current: false }]),
    patchProfile: () => accountModule.patchProfile(profile),
    changePassword: () => accountModule.changePassword(passwords),
    getMfaStatus: () => accountModule.getMfaStatus(),
    startMfaEnrollment: () => accountModule.startMfaEnrollment('placeholder'),
    confirmMfaEnrollment: () => accountModule.confirmMfaEnrollment(ID, '123456'),
    replaceMfaRecoveryCodes: () => accountModule.replaceMfaRecoveryCodes('123456'),
  },
  agile: {
    getBacklog: () => agileModule.getBacklog(ID),
    reorderBacklogTask: () =>
      agileModule.reorderBacklogTask(ID, {
        taskId: ID,
        previousTaskId: OTHER_ID,
        nextTaskId: null,
      }),
    listSprints: () => agileModule.listSprints(ID),
    createSprint: () => agileModule.createSprint(ID, createSprint),
    updateSprint: () => agileModule.updateSprint(ID, patchSprint),
    assignSprintTasks: () => agileModule.assignSprintTasks(ID, [ID]),
    removeSprintTask: () => agileModule.removeSprintTask(ID, OTHER_ID),
    startSprint: [
      () => agileModule.startSprint(ID, startSprint),
      () => agileModule.startSprint(ID),
    ],
    completeSprint: [
      () =>
        agileModule.completeSprint(ID, {
          unfinishedAction: 'MOVE_TO_NEXT_SPRINT',
          targetSprintId: OTHER_ID,
        }),
      () => agileModule.completeSprint(ID, { unfinishedAction: 'MOVE_TO_BACKLOG' }),
    ],
    getBurndownReport: () => agileModule.getBurndownReport(ID, OTHER_ID),
    getCfdReport: () => agileModule.getCfdReport(ID, 30, OTHER_ID),
    getCycleTimeReport: () => agileModule.getCycleTimeReport(ID, 30, OTHER_ID),
    getLeadTimeReport: () => agileModule.getLeadTimeReport(ID, 30, OTHER_ID),
    getWorkloadReport: () =>
      agileModule.getWorkloadReport(ID, { sprintId: OTHER_ID, maxTasks: 5, maxPoints: 13 }),
  },
  aiChat: {
    requestTaskBreakdown: () =>
      aiChatModule.requestTaskBreakdown({ workspaceId: ID, description: 'Build login' }),
    requestProjectQuery: () =>
      aiChatModule.requestProjectQuery({ projectId: ID, question: 'What is late?' }),
    saveProposalChecklist: () => aiChatModule.saveProposalChecklist(ID, ['Item']),
    createConfirmedProposalTask: () =>
      aiChatModule.createConfirmedProposalTask({
        columnId: ID,
        title: 'Task',
        description: 'Text',
        priority: 'HIGH',
        storyPoints: 3,
        checklist: ['Item'],
      }),
  },
  aiTools: {
    requestTaskSummary: () => aiToolsModule.requestTaskSummary(ID),
    requestChecklistProposal: () => aiToolsModule.requestChecklistProposal(ID),
    requestBoardDraft: () => aiToolsModule.requestBoardDraft(ID, 'Mobile app'),
    createBoardFromDraft: () => aiToolsModule.createBoardFromDraft(ID, boardDraft, OTHER_ID),
    saveReviewedChecklist: () => aiToolsModule.saveReviewedChecklist(ID, ['Item']),
  },
  authApi: {
    checkHealth: () => authApi.checkHealth(),
    getProviders: () => authApi.getProviders(),
    login: () => authApi.login('an@devflow.test', 'placeholder'),
    getCurrentUser: () => authApi.getCurrentUser(),
    getWorkspaces: () => authApi.getWorkspaces(),
  },
  authFlowApi: {
    getProviders: () => authFlowApi.getProviders(),
    getMe: () => authFlowApi.getMe(),
    login: () =>
      authFlowApi.login({
        email: 'an@devflow.test',
        password: 'placeholder',
        turnstileToken: 'token',
      }),
    verifyMfaChallenge: [
      () =>
        authFlowApi.verifyMfaChallenge({ challenge: 'c', factor: 'TOTP', code: '123456' }),
      () =>
        authFlowApi.verifyMfaChallenge({ challenge: 'c', factor: 'RECOVERY_CODE', code: 'x' }),
    ],
    register: () => authFlowApi.register(register),
    verifyEmail: () => authFlowApi.verifyEmail({ token: 't', newPassword: 'placeholder' }),
    resendVerification: () => authFlowApi.resendVerification({ email: 'an@devflow.test' }),
    forgotPassword: () => authFlowApi.forgotPassword(forgotPassword),
    resetPassword: () => authFlowApi.resetPassword({ token: 't', newPassword: 'placeholder' }),
    logout: [() => authFlowApi.logout('token'), () => authFlowApi.logout()],
    mobileOAuthAuthorize: () => authFlowApi.mobileOAuthAuthorize(oauthAuthorize),
    mobileOAuthExchange: () => authFlowApi.mobileOAuthExchange(oauthExchange),
    getInvitationPreview: () => authFlowApi.getInvitationPreview('token'),
    acceptInvitation: () => authFlowApi.acceptInvitation({ token: 'token' }),
  },
  automation: {
    listAutomationRules: () => automationModule.listAutomationRules(ID),
    listAutomationExecutions: () => automationModule.listAutomationExecutions(ID),
    createAutomationRule: () => automationModule.createAutomationRule(ID, automationRule),
    updateAutomationRule: () =>
      automationModule.updateAutomationRule(ID, OTHER_ID, patchAutomationRule),
    deleteAutomationRule: () => automationModule.deleteAutomationRule(ID, OTHER_ID),
    listRecurringTasks: () => automationModule.listRecurringTasks(ID),
    createRecurringTask: () => automationModule.createRecurringTask(ID, recurring),
    updateRecurringTask: () =>
      automationModule.updateRecurringTask(ID, OTHER_ID, patchRecurring),
    deleteRecurringTask: () => automationModule.deleteRecurringTask(ID, OTHER_ID),
  },
  board: {
    listWorkspaceBoards: () =>
      boardModule.listWorkspaceBoards(ID, { page: 0, size: 20, includeArchived: true }),
    getBoard: () => boardModule.getBoard(ID),
    createBoard: () => boardModule.createBoard(createBoard),
    createBoardWithOptionalDefaults: () =>
      boardModule.createBoardWithOptionalDefaults(createBoard, true),
    updateBoard: () => boardModule.updateBoard(ID, updateBoard),
    deleteBoard: () => boardModule.deleteBoard(ID),
    listColumns: () => boardModule.listColumns(ID),
    createColumn: () => boardModule.createColumn(ID, createColumn),
    seedDefaultBoardColumns: () => boardModule.seedDefaultBoardColumns(ID),
    updateColumn: () => boardModule.updateColumn(ID, updateColumn),
    reorderColumn: () => boardModule.reorderColumn(ID, { position: 2 }),
    deleteColumn: () => boardModule.deleteColumn(ID),
    listColumnTasks: () => boardModule.listColumnTasks(ID, { page: 0, size: 20 }),
    listArchivedTasks: () => boardModule.listArchivedTasks(ID, { page: 0, size: 20 }),
    listTaskTemplates: () => boardModule.listTaskTemplates(ID),
    createTaskTemplate: () => boardModule.createTaskTemplate(ID, template),
    updateTaskTemplate: () => boardModule.updateTaskTemplate(ID, OTHER_ID, updateTemplate),
    deleteTaskTemplate: () => boardModule.deleteTaskTemplate(ID, OTHER_ID),
    listFilterPresets: () => boardModule.listFilterPresets(ID),
    createFilterPreset: () =>
      boardModule.createFilterPreset(ID, { name: 'Mine', scope: 'USER', criteria }),
    deleteFilterPreset: () => boardModule.deleteFilterPreset(ID, OTHER_ID),
    getBoardPresence: () => boardModule.getBoardPresence(ID),
    executeBulkAction: [
      () =>
        boardModule.executeBulkAction(ID, {
          action: 'MOVE',
          taskIds: [ID],
          destinationColumnId: OTHER_ID,
        }),
      () =>
        boardModule.executeBulkAction(ID, {
          action: 'ASSIGN',
          taskIds: [ID],
          assigneeIds: [OTHER_ID],
        }),
      () =>
        boardModule.executeBulkAction(ID, { action: 'PRIORITY', taskIds: [ID], priority: 'LOW' }),
      () =>
        boardModule.executeBulkAction(ID, { action: 'ARCHIVE', taskIds: [ID], archived: true }),
    ],
    getBoardSchedule: () => boardModule.getBoardSchedule(ID, scheduleRange),
    getBoardProgress: () => boardModule.getBoardProgress(ID, 14),
    getBoardActivity: () => boardModule.getBoardActivity(ID, { page: 0, size: 20 }),
    listBoardLabels: () => boardModule.listBoardLabels(ID),
    createBoardLabel: () => boardModule.createBoardLabel(ID, label),
    updateBoardLabel: () => boardModule.updateBoardLabel(ID, OTHER_ID, label),
    deleteBoardLabel: () => boardModule.deleteBoardLabel(ID, OTHER_ID),
    listBoardCustomFields: () => boardModule.listBoardCustomFields(ID),
    createBoardCustomField: () => boardModule.createBoardCustomField(ID, customField),
    updateBoardCustomField: () => boardModule.updateBoardCustomField(ID, OTHER_ID, customField),
    deleteBoardCustomField: () => boardModule.deleteBoardCustomField(ID, OTHER_ID),
    boardExportPath: [
      () => download(boardModule.boardExportPath(ID, 'csv', { days: 30, includeArchived: true })),
      () => download(boardModule.boardExportPath(ID, 'pdf', { days: 30, includeArchived: true })),
    ],
  },
  discovery: {
    getMyTasks: () => discoveryModule.getMyTasks(myTasks),
    searchWorkspaceTasksDiscovery: () =>
      discoveryModule.searchWorkspaceTasksDiscovery(ID, 'login', { page: 0, size: 20 }),
  },
  fileUpload: {
    presignTaskAttachment: () =>
      fileUploadModule.presignTaskAttachment(ID, {
        filename: 'a.png',
        contentType: 'image/png',
        byteSize: 10,
      }),
    confirmTaskAttachment: () =>
      fileUploadModule.confirmTaskAttachment(ID, { attachmentId: OTHER_ID }),
  },
  gitci: {
    getTaskGitSummariesChunk: () => gitciModule.getTaskGitSummariesChunk(ID, [OTHER_ID]),
    getTaskGitSummariesBatched: () => gitciModule.getTaskGitSummariesBatched(ID, [OTHER_ID]),
    getGitCiRepositories: () => gitciModule.getGitCiRepositories(ID),
    getCiFailureClusters: () =>
      gitciModule.getCiFailureClusters({ workspaceId: ID, repositoryId: ID, page: 0, size: 10 }),
    getTaskPullRequests: () => gitciModule.getTaskPullRequests(ID, OTHER_ID, 0),
    getPullRequestChecks: () => gitciModule.getPullRequestChecks(ID, OTHER_ID, ID),
    getTaskGitActivity: () =>
      gitciModule.getTaskGitActivity(ID, OTHER_ID, {
        commitsLimit: 5,
        prsLimit: 5,
        ciRunsLimit: 5,
      }),
  },
  notification: {
    getNotifications: () => notificationModule.getNotifications({ page: 0, size: 20 }),
    getUnreadCount: () => notificationModule.getUnreadCount(),
    markNotificationRead: () => notificationModule.markNotificationRead(ID),
    markAllNotificationsRead: () => notificationModule.markAllNotificationsRead(),
    deleteNotification: () => notificationModule.deleteNotification(ID),
    getNotificationPreferences: () => notificationModule.getNotificationPreferences(),
    updateNotificationPreferences: () =>
      notificationModule.updateNotificationPreferences(preferences),
    getMutes: () => notificationModule.getMutes(ID),
    setMute: () =>
      notificationModule.setMute({ workspaceId: ID, scope: 'BOARD', targetId: OTHER_ID, muted: true }),
    getDigestPreview: () => notificationModule.getDigestPreview(),
    registerDevice: () =>
      notificationModule.registerDevice({
        token: 'ExponentPushToken[x]',
        platform: 'ANDROID',
        deviceName: 'Pixel',
      }),
    getDevices: () => notificationModule.getDevices(),
    deleteDevice: () => notificationModule.deleteDevice(ID),
  },
  offline: {
    offlineUpdateTask: () => offlineModule.offlineUpdateTask(ID, updateTask, ETAG),
    offlineCreateTaskComment: () => offlineModule.offlineCreateTaskComment(ID, comment),
    offlineUpdateTaskComment: () =>
      offlineModule.offlineUpdateTaskComment(ID, OTHER_ID, 'Text', ETAG),
    offlineCreateChecklistItem: () => offlineModule.offlineCreateChecklistItem(ID, 'Item'),
    offlineUpdateChecklistItem: () =>
      offlineModule.offlineUpdateChecklistItem(ID, OTHER_ID, checklistItem),
    offlineMarkNotificationRead: () => offlineModule.offlineMarkNotificationRead(ID),
    offlineMarkAllNotificationsRead: () => offlineModule.offlineMarkAllNotificationsRead(),
  },
  suggestedFix: {
    requestSuggestedFix: [
      () => suggestedFixModule.requestSuggestedFix(ID, OTHER_ID),
      () => suggestedFixModule.requestSuggestedFix(ID),
    ],
  },
  task: {
    getTaskWithEtag: () => taskModule.getTaskWithEtag(ID),
    createTask: () => taskModule.createTask(ID, createTask),
    createTaskFromTemplate: () => taskModule.createTaskFromTemplate(ID, fromTemplate),
    updateTask: () => taskModule.updateTask(ID, updateTask, ETAG),
    patchTaskEstimation: () => taskModule.patchTaskEstimation(ID, estimation, ETAG),
    patchTaskSchedule: () => taskModule.patchTaskSchedule(ID, schedule, ETAG),
    moveTask: () => taskModule.moveTask(ID, { columnId: OTHER_ID, position: 0 }),
    archiveTask: () => taskModule.archiveTask(ID, ETAG),
    restoreTask: () => taskModule.restoreTask(ID, ETAG),
    deleteTask: () => taskModule.deleteTask(ID),
    attachTaskLabel: () => taskModule.attachTaskLabel(ID, OTHER_ID),
    detachTaskLabel: () => taskModule.detachTaskLabel(ID, OTHER_ID),
    getTaskCustomFields: () => taskModule.getTaskCustomFields(ID),
    updateTaskCustomFields: () =>
      taskModule.updateTaskCustomFields(ID, { values: [{ fieldId: ID, value: 'dev' }] }),
    listChecklistItems: () => taskModule.listChecklistItems(ID),
    createChecklistItem: () => taskModule.createChecklistItem(ID, { title: 'Item' }),
    updateChecklistItem: () => taskModule.updateChecklistItem(ID, OTHER_ID, checklistItem),
    deleteChecklistItem: () => taskModule.deleteChecklistItem(ID, OTHER_ID),
    getTaskLinks: () => taskModule.getTaskLinks(ID),
    createTaskLink: () =>
      taskModule.createTaskLink(ID, { direction: 'BLOCKED_BY', targetTaskId: OTHER_ID }),
    deleteTaskLink: () => taskModule.deleteTaskLink(ID, OTHER_ID),
    listTaskAttachments: () => taskModule.listTaskAttachments(ID),
    getAttachmentDownloadUrl: () => taskModule.getAttachmentDownloadUrl(ID),
    deleteTaskAttachment: () => taskModule.deleteTaskAttachment(ID),
    getTaskWatchers: () => taskModule.getTaskWatchers(ID),
    watchTask: () => taskModule.watchTask(ID),
    unwatchTask: () => taskModule.unwatchTask(ID),
    listTaskComments: () => taskModule.listTaskComments(ID, { page: 0, size: 20 }),
    createTaskComment: () => taskModule.createTaskComment(ID, comment),
    updateTaskComment: () => taskModule.updateTaskComment(ID, OTHER_ID, { content: 'x' }, ETAG),
    deleteTaskComment: () => taskModule.deleteTaskComment(ID, OTHER_ID, ETAG),
    addCommentReaction: () => taskModule.addCommentReaction(ID, OTHER_ID, 'THUMBS_UP'),
    removeCommentReaction: () => taskModule.removeCommentReaction(ID, OTHER_ID, 'THUMBS_UP'),
    getTaskActivity: () => taskModule.getTaskActivity(ID, { page: 0, size: 20 }),
    searchWorkspaceMembers: () =>
      taskModule.searchWorkspaceMembers(ID, { q: 'an', page: 0, size: 20 }),
    searchWorkspaceTasks: () =>
      taskModule.searchWorkspaceTasks(ID, 'login', { page: 0, size: 20 }),
  },
  workspaceAdmin: {
    listAuditLogs: () =>
      workspaceAdminModule.listAuditLogs(ID, auditFilter, { page: 1, cutoff: INSTANT }),
    auditExportPath: () =>
      download(workspaceAdminModule.auditExportPath(ID, auditFilter, INSTANT)),
    listChatWebhooks: () => workspaceAdminModule.listChatWebhooks(ID),
    createChatWebhook: () => workspaceAdminModule.createChatWebhook(ID, webhook),
    updateChatWebhook: () => workspaceAdminModule.updateChatWebhook(ID, OTHER_ID, webhook),
    deleteChatWebhook: () => workspaceAdminModule.deleteChatWebhook(ID, OTHER_ID),
    testChatWebhook: () => workspaceAdminModule.testChatWebhook(ID, OTHER_ID),
  },
  workspaceOps: {
    listWorkspaces: () => workspaceOpsModule.listWorkspaces(),
    createWorkspace: () => workspaceOpsModule.createWorkspace({ name: 'Team' }),
    patchWorkspaceSettings: () =>
      workspaceOpsModule.patchWorkspaceSettings(ID, { name: 'Team', defaultBoardId: null }),
    deleteWorkspace: () => workspaceOpsModule.deleteWorkspace(ID, { confirmationName: 'Team' }),
    listWorkspaceMembers: () =>
      workspaceOpsModule.listWorkspaceMembers(ID, { q: 'an', page: 0, size: 20 }),
    updateMemberRole: () => workspaceOpsModule.updateMemberRole(ID, OTHER_ID, { role: 'ADMIN' }),
    removeWorkspaceMember: () => workspaceOpsModule.removeWorkspaceMember(ID, OTHER_ID),
    transferWorkspaceOwnership: () =>
      workspaceOpsModule.transferWorkspaceOwnership(ID, { newOwnerId: OTHER_ID }),
    listWorkspaceInvitations: () => workspaceOpsModule.listWorkspaceInvitations(ID),
    createWorkspaceInvitation: () =>
      workspaceOpsModule.createWorkspaceInvitation(ID, {
        email: 'an@devflow.test',
        role: 'MEMBER',
      }),
    revokeWorkspaceInvitation: () => workspaceOpsModule.revokeWorkspaceInvitation(ID, OTHER_ID),
    listGitHubRepositories: () => workspaceOpsModule.listGitHubRepositories(ID),
    registerGitHubRepository: () =>
      workspaceOpsModule.registerGitHubRepository(ID, { repository: 'a/b', boardId: OTHER_ID }),
    rotateGitHubRepositorySecret: () =>
      workspaceOpsModule.rotateGitHubRepositorySecret(ID, OTHER_ID),
    checkGitHubRepository: () => workspaceOpsModule.checkGitHubRepository(ID, OTHER_ID),
    disconnectGitHubRepository: () => workspaceOpsModule.disconnectGitHubRepository(ID, OTHER_ID),
    listFailedOutboxEvents: () =>
      workspaceOpsModule.listFailedOutboxEvents(ID, {
        page: 0,
        size: 20,
        repositoryId: ID,
        eventType: 'git.pr_opened',
      }),
    requeueOutboxEvent: () => workspaceOpsModule.requeueOutboxEvent(ID, OTHER_ID),
    requeueAllFailedOutbox: () => workspaceOpsModule.requeueAllFailedOutbox(ID, requeue),
  },
};

const modules: Record<string, Record<string, unknown>> = {
  account: accountModule,
  agile: agileModule,
  aiChat: aiChatModule,
  aiTools: aiToolsModule,
  authApi,
  authFlowApi,
  automation: automationModule,
  board: boardModule,
  discovery: discoveryModule,
  fileUpload: fileUploadModule,
  gitci: gitciModule,
  notification: notificationModule,
  offline: offlineModule,
  suggestedFix: suggestedFixModule,
  task: taskModule,
  workspaceAdmin: workspaceAdminModule,
  workspaceOps: workspaceOpsModule,
};

/** Exported helpers that never call the backend. */
const LOCAL_HELPERS = new Set([
  'getMcpSseUrl',
  'buildMcpJsonConfig',
  'parseProposalList',
  'extractChatErrorCode',
  'extractChatRetryAfterSeconds',
  'isAiRateLimitCode',
  'resolveRetryAfterSeconds',
  'invalidateCachesAfterProposalCreate',
  'isUnknownOutcome',
  'useAiProposal',
  'countUnicodeCodePoints',
  'extractExactTaskKey',
  'validateSearchQuery',
  'isValidIsoDateString',
  'formatLocalIsoDate',
  'addDaysIsoDate',
  'sanitizeDiscoveryPageSize',
  'sanitizeDiscoveryPage',
  'buildMyTasksQueryString',
  'countActiveMyTaskFilters',
  'isTaskOverdue',
  'isTaskDueSoon',
  'highlightSearchMatches',
  'chunkTaskIds',
  'formatTaskEtag',
  'formatCommentEtag',
  'ensureStrongIfMatch',
  'isValidCommentReactionEmoji',
  'notifyOutboxQueued',
  'getOutboxFullMessage',
  'isOutboxFullError',
]);

/** Dates the backend takes as a plain String and parses itself, so the contract cannot name their type. */
const QUERY_DATES: Record<string, 'Instant' | 'LocalDate'> = {
  '/api/v1/boards/{boardId}/schedule from': 'LocalDate',
  '/api/v1/boards/{boardId}/schedule to': 'LocalDate',
  '/api/v1/tasks/me dueFrom': 'LocalDate',
  '/api/v1/tasks/me dueTo': 'LocalDate',
  '/api/v1/audit-logs from': 'Instant',
  '/api/v1/audit-logs to': 'Instant',
  '/api/v1/audit-logs/export from': 'Instant',
  '/api/v1/audit-logs/export to': 'Instant',
};

function findEndpoint(method: string, path: string): Endpoint | undefined {
  const matches = endpoints.filter((endpoint) => {
    const pattern = endpoint.path.replace(/\{\w+\}/g, '[^/]+');
    return endpoint.method === method && new RegExp(`^${pattern}$`).test(path);
  });
  // `/tasks/me` also matches `/tasks/{taskId}`; the more literal path wins, as in Spring.
  return matches.sort((a, b) => a.path.split('{').length - b.path.split('{').length)[0];
}

const SCALAR_CHECKS: Record<string, (value: unknown) => boolean> = {
  String: (value) => typeof value === 'string',
  UUID: (value) => typeof value === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-/.test(value),
  Integer: (value) => Number.isInteger(value),
  int: (value) => Number.isInteger(value),
  Long: (value) => Number.isInteger(value),
  long: (value) => Number.isInteger(value),
  Boolean: (value) => typeof value === 'boolean',
  boolean: (value) => typeof value === 'boolean',
  // Jackson parses these strictly: a bare date is not an Instant, a timestamp is not a LocalDate.
  Instant: (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\dT.+(Z|[+-]\d\d:\d\d)$/.test(value),
  LocalDate: (value) => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value),
};

function bodyProblems(shape: FieldShape, value: unknown, at: string): string[] {
  if (value === undefined || value === null) {
    return shape.required ? [`${at} is required`] : [];
  }
  if (shape.items) {
    const { items } = shape;
    if (!Array.isArray(value)) {
      return [`${at} must be a list`];
    }
    return value.flatMap((item, index) => bodyProblems(items, item, `${at}[${index}]`));
  }
  if (shape.enum) {
    return shape.enum.includes(value as string) ? [] : [`${at} has unknown value ${String(value)}`];
  }
  if (shape.fields) {
    const { fields } = shape;
    const sent = value as Record<string, unknown>;
    return [
      ...Object.keys(sent)
        .filter((name) => !(name in fields))
        .map((name) => `${at}.${name} is unknown to the backend`),
      ...Object.entries(fields).flatMap(([name, field]) =>
        bodyProblems(field, sent[name], `${at}.${name}`),
      ),
    ];
  }
  const check = shape.type ? SCALAR_CHECKS[shape.type] : undefined;
  return check && !check(value) ? [`${at} must be ${shape.type}`] : [];
}

function problemsOf(request: SentRequest): string[] {
  const url = new URL(request.url, 'http://backend');
  const endpoint = findEndpoint(request.method, url.pathname);
  if (!endpoint) {
    return ['no such endpoint'];
  }
  const query = endpoint.query ?? {};
  const headerNames = Object.keys(request.headers).map((name) => name.toLowerCase());
  return [
    ...[...url.searchParams.keys()]
      .filter((name) => !(name in query))
      .map((name) => `query ${name} is unknown to the backend`),
    ...[...url.searchParams]
      .map(([name, value]) => ({ name, value, type: QUERY_DATES[`${endpoint.path} ${name}`] }))
      .filter(({ value, type }) => type && !SCALAR_CHECKS[type](value))
      .map(({ name, type }) => `query ${name} must be ${type}`),
    ...Object.entries(query)
      .filter(([name, { required }]) => required && !url.searchParams.has(name))
      .map(([name]) => `query ${name} is required`),
    // The backend declares these as optional only to answer with its own error code.
    ...['If-Match', 'Idempotency-Key']
      .filter((name) => endpoint.headers?.[name] && !headerNames.includes(name.toLowerCase()))
      .map((name) => `header ${name} is required`),
    ...(endpoint.body
      ? bodyProblems(endpoint.body, request.body, 'body')
      : request.body === undefined
        ? []
        : ['the backend reads no body here']),
  ];
}

/** Enough of every response for multi-request helpers to reach their next call. */
const RESPONSE = { id: ID, version: 1, items: [], totalElements: 1, accessToken: 'a', refreshToken: 'r' };

beforeEach(() => {
  mockSent.length = 0;
  global.fetch = jest.fn(async (input: unknown, init: RequestInit = {}) => {
    const url = new URL(String(input));
    mockSent.push({
      method: init.method ?? 'GET',
      url: `${url.pathname}${url.search}`,
      headers: init.headers as Record<string, string>,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
    });
    const isList = init.method === 'GET' && url.pathname.endsWith('/checklist-items');
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      text: async () => JSON.stringify(isList ? [] : RESPONSE),
    } as unknown as Response;
  }) as unknown as typeof fetch;
});

describe('backend contract', () => {
  it('was extracted without gaps', () => {
    expect(endpoints.length).toBeGreaterThan(150);
    expect(JSON.stringify(contract)).not.toContain('"unresolved"');
  });

  it.each(Object.keys(modules))('covers every request function of %s', (moduleName) => {
    // Compared by identity, because some modules re-export another module's functions.
    const covered = new Set(
      Object.entries(cases).flatMap(([key, calls]) =>
        Object.keys(calls).map((name) => modules[key][name]),
      ),
    );
    const uncovered = Object.entries(modules[moduleName])
      .filter(([name, value]) => typeof value === 'function' && !LOCAL_HELPERS.has(name))
      .filter(([, value]) => !covered.has(value))
      .map(([name]) => name)
      // The third step of an upload goes to object storage; the other two are covered.
      .filter((name) => moduleName !== 'fileUpload' || /^(presign|confirm)/.test(name));
    expect(uncovered).toEqual([]);
  });

  it('keeps raw HTTP calls inside the covered modules', () => {
    // A new generic helper here would let requests bypass the table above.
    const helpers = Object.entries(apiClientModule)
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => name)
      .sort();
    expect(helpers).toEqual([
      'apiRequest',
      'apiRequestBinaryWithMeta',
      'apiRequestWithMeta',
      'postSessionRotation',
      'refreshAccessTokenSingleFlight',
      'setUnauthorizedHandler',
      'subscribeTokenRefresh',
    ]);
  });

  const table = Object.entries(cases).flatMap(([moduleName, calls]) =>
    Object.entries(calls).flatMap(([name, value]) =>
      [value].flat().map((call, index, all) => ({
        label: `${moduleName}.${name}${all.length > 1 ? ` #${index + 1}` : ''}`,
        call,
      })),
    ),
  );

  it.each(table)('$label', async ({ call }) => {
    await call();
    expect(mockSent.length).toBeGreaterThan(0);
    const problems = mockSent.flatMap((request) =>
      problemsOf(request).map((problem) => `${request.method} ${request.url}: ${problem}`),
    );
    expect(problems).toEqual([]);
  });

  it('reports a wrong name, a missing field and a bad value', () => {
    const send = (method: string, url: string, body: unknown, headers = {}) =>
      problemsOf({ method, url, body, headers });
    expect(send('PATCH', `/api/v1/columns/${ID}`, { title: 'x' })).toEqual([
      'body.title is unknown to the backend',
    ]);
    expect(send('PATCH', `/api/v1/tasks/${ID}`, { issueType: 'NOPE' })).toEqual([
      'header If-Match is required',
      'body.issueType has unknown value NOPE',
    ]);
    expect(send('POST', '/api/v1/auth/refresh', {})).toEqual(['body.refreshToken is required']);
    expect(send('GET', '/api/v1/nope', undefined)).toEqual(['no such endpoint']);
  });
});
