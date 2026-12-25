export interface QueryFilterParams {
  [key: string]: string | number | boolean | null | undefined;
}

export interface NotificationListFilters {
  unreadOnly?: boolean;
  workspaceId?: string | null;
}

export interface SearchScopeFilters {
  workspaceId?: string | null;
  boardId?: string | null;
}

export const queryKeys = {
  auth: {
    all: ['auth'] as const,
    health: () => ['auth', 'health'] as const,
    providers: () => ['auth', 'providers'] as const,
    me: () => ['auth', 'me'] as const,
    sessions: () => ['auth', 'sessions'] as const,
    invitationPreview: (tokenKey: string) => ['auth', 'invitation-preview', tokenKey] as const,
  },

  workspaces: {
    all: ['workspaces'] as const,
    list: () => ['workspaces', 'list'] as const,
    detail: (workspaceId: string) => ['workspaces', 'detail', workspaceId] as const,
    members: (workspaceId: string) => ['workspaces', workspaceId, 'members'] as const,
    membersSearch: (workspaceId: string, query: string, page = 0, size = 20) =>
      ['workspaces', workspaceId, 'members', { q: query, page, size }] as const,
    invitations: (workspaceId: string) => ['workspaces', workspaceId, 'invitations'] as const,
  },

  triage: {
    all: ['triage'] as const,
    summary: (workspaceId?: string | null) =>
      ['triage', 'summary', workspaceId ?? 'all'] as const,
    feed: (workspaceId?: string | null, filters?: QueryFilterParams) =>
      ['triage', 'feed', workspaceId ?? 'all', filters ?? {}] as const,
  },

  notifications: {
    all: ['notifications'] as const,
    list: (filters?: NotificationListFilters) =>
      ['notifications', 'list', filters ?? {}] as const,
    unreadCount: () => ['notifications', 'unread-count'] as const,
    preferences: () => ['notifications', 'preferences'] as const,
    mutes: (workspaceId?: string | null) =>
      ['notifications', 'mutes', workspaceId ?? 'all'] as const,
    mute: (workspaceId: string, scope: string, targetId: string) =>
      ['notifications', 'mute', workspaceId, scope, targetId] as const,
    devices: () => ['notifications', 'devices'] as const,
    digestPreview: () => ['notifications', 'digest-preview'] as const,
  },

  boards: {
    all: ['boards'] as const,
    byWorkspace: (workspaceId: string) => ['boards', 'workspace', workspaceId] as const,
    byWorkspaceList: (workspaceId: string, includeArchived = false, page = 0, size = 20) =>
      ['boards', 'workspace', workspaceId, { includeArchived, page, size }] as const,
    detail: (boardId: string) => ['boards', 'detail', boardId] as const,
    columns: (boardId: string) => ['boards', boardId, 'columns'] as const,
    columnTasksRoot: (boardId: string) => ['boards', boardId, 'column-tasks'] as const,
    columnTasks: (boardId: string, columnId: string, page = 0, size = 20) =>
      ['boards', boardId, 'column-tasks', columnId, { page, size }] as const,
    labels: (boardId: string) => ['boards', boardId, 'labels'] as const,
    customFields: (boardId: string) => ['boards', boardId, 'custom-fields'] as const,
    filterPresets: (boardId: string) => ['boards', boardId, 'filter-presets'] as const,
    taskTemplates: (boardId: string) => ['boards', boardId, 'task-templates'] as const,
    presence: (boardId: string) => ['boards', boardId, 'presence'] as const,
    scheduleRoot: (boardId: string) => ['boards', boardId, 'schedule'] as const,
    schedule: (boardId: string, from: string, to: string) =>
      ['boards', boardId, 'schedule', { from, to }] as const,
    progressRoot: (boardId: string) => ['boards', boardId, 'progress'] as const,
    progress: (boardId: string, days: number) =>
      ['boards', boardId, 'progress', days] as const,
    activityRoot: (boardId: string) => ['boards', boardId, 'activity'] as const,
    activity: (boardId: string, page = 0, size = 20) =>
      ['boards', boardId, 'activity', { page, size }] as const,
    archived: (boardId: string) => ['boards', boardId, 'archived'] as const,
    archivedPage: (boardId: string, page = 0, size = 20) =>
      ['boards', boardId, 'archived', { page, size }] as const,
    automations: (boardId: string) => ['boards', boardId, 'automations'] as const,
  },

  tasks: {
    all: ['tasks'] as const,
    byBoard: (boardId: string, filters?: QueryFilterParams) =>
      ['tasks', 'board', boardId, filters ?? {}] as const,
    myTasks: (workspaceId?: string | null, filters?: QueryFilterParams) =>
      ['tasks', 'my-tasks', workspaceId ?? 'all', filters ?? {}] as const,
    me: (workspaceId?: string | null, filters?: QueryFilterParams) =>
      ['tasks', 'me', workspaceId ?? 'all', filters ?? {}] as const,
    search: (workspaceId: string, query: string, page = 0, size = 20) =>
      ['tasks', 'search', workspaceId, { q: query, page, size }] as const,
    detail: (taskId: string) => ['tasks', 'detail', taskId] as const,
    watchers: (taskId: string) => ['tasks', taskId, 'watchers'] as const,
    customFields: (taskId: string) => ['tasks', taskId, 'custom-fields'] as const,
    links: (taskId: string) => ['tasks', taskId, 'links'] as const,
    comments: (taskId: string) => ['tasks', taskId, 'comments'] as const,
    commentsPage: (taskId: string, page = 0, size = 20) =>
      ['tasks', taskId, 'comments', { page, size }] as const,
    attachments: (taskId: string) => ['tasks', taskId, 'attachments'] as const,
    checklist: (taskId: string) => ['tasks', taskId, 'checklist'] as const,
    activity: (taskId: string) => ['tasks', taskId, 'activity'] as const,
    activityPage: (taskId: string, page = 0, size = 20) =>
      ['tasks', taskId, 'activity', { page, size }] as const,
  },

  sprints: {
    all: ['sprints'] as const,
    byBoard: (boardId: string) => ['sprints', 'board', boardId] as const,
    detail: (sprintId: string) => ['sprints', 'detail', sprintId] as const,
    backlog: (boardId: string) => ['sprints', 'backlog', boardId] as const,
  },

  reports: {
    all: ['reports'] as const,
    burndown: (boardId: string, sprintId: string) =>
      ['reports', 'burndown', boardId, sprintId] as const,
    velocity: (boardId: string) => ['reports', 'velocity', boardId] as const,
    summary: (boardId: string, range?: string) =>
      ['reports', 'summary', boardId, range ?? 'default'] as const,
  },

  gitci: {
    all: ['gitci'] as const,
    integrations: (workspaceId: string) => ['gitci', 'integrations', workspaceId] as const,
    repositories: (workspaceId: string) => ['gitci', 'repositories', workspaceId] as const,
    failureClusters: (
      workspaceId: string,
      repositoryId: string,
      filters?: QueryFilterParams,
    ) => ['gitci', 'failure-clusters', workspaceId, repositoryId, filters ?? {}] as const,
    taskSummaries: (workspaceId: string, taskIds: readonly string[]) =>
      ['gitci', 'task-summaries', workspaceId, [...taskIds].sort()] as const,
    taskLinks: (taskId: string) => ['gitci', 'task', taskId] as const,
    taskActivity: (
      workspaceId: string,
      taskId: string,
      commitsLimit = 20,
      prsLimit = 20,
      ciRunsLimit = 10,
    ) =>
      [
        'gitci',
        'task-activity',
        workspaceId,
        taskId,
        { commitsLimit, prsLimit, ciRunsLimit },
      ] as const,
    pullRequests: (scopeId: string, taskId?: string, page?: number) =>
      taskId === undefined
        ? (['gitci', 'prs', scopeId] as const)
        : (['gitci', 'prs', scopeId, taskId, page ?? 0] as const),
    pullRequestChecks: (workspaceId: string, taskId: string, prId: string) =>
      ['gitci', 'pr-checks', workspaceId, taskId, prId] as const,
    pipelines: (boardId: string) => ['gitci', 'pipelines', boardId] as const,
  },

  search: {
    all: ['search'] as const,
    query: (term: string, scope?: SearchScopeFilters) =>
      ['search', 'query', term, scope ?? {}] as const,
  },

  ai: {
    all: ['ai'] as const,
    conversations: (workspaceId?: string | null) =>
      ['ai', 'conversations', workspaceId ?? 'all'] as const,
    conversation: (conversationId: string) => ['ai', 'conversation', conversationId] as const,
    breakdown: (taskId: string) => ['ai', 'breakdown', taskId] as const,
    suggestedFix: (taskId: string, pipelineId?: string | null) =>
      ['ai', 'suggested-fix', taskId, pipelineId ?? 'latest'] as const,
  },
} as const;
