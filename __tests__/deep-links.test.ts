import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  clearDeepLinkSecrets,
  consumeDeepLinkSecret,
  DEEP_LINK_ALLOWLIST,
  DEEP_LINK_SCHEME,
  parseDeepLink,
  stashDeepLinkSecret,
} from '@/lib/deep-links';

describe('devflow:// deep-links parser & volatile secret hygiene', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    clearDeepLinkSecrets();
    await AsyncStorage.clear();
  });

  it('exports the audited 7-entry allowlist for devflow://', () => {
    expect(DEEP_LINK_SCHEME).toBe('devflow');
    expect(DEEP_LINK_ALLOWLIST).toHaveLength(7);
    expect(DEEP_LINK_ALLOWLIST.map((entry) => entry.kind)).toEqual([
      'verify-email',
      'reset-password',
      'oauth-github',
      'invite',
      'task-detail',
      'board',
      'notifications',
    ]);
  });

  it('parses all 7 allowlisted devflow:// paths and strips unknown query params', () => {
    // 1. verify-email
    const verify = parseDeepLink(
      'devflow://verify-email?token=verify_tok_123&utm_source=email&evil=1',
    );
    expect(verify?.kind).toBe('verify-email');
    if (verify?.kind === 'verify-email') {
      expect(verify.route).toBe('/(auth)/verify-email');
      expect(verify.requiresAuth).toBe(false);
      expect(verify.tokenKey).toBeDefined();
      expect(JSON.stringify(verify)).not.toContain('verify_tok_123');
      expect(JSON.stringify(verify)).not.toContain('utm_source');
      expect(consumeDeepLinkSecret(verify.tokenKey)).toBe('verify_tok_123');
      expect(consumeDeepLinkSecret(verify.tokenKey)).toBeNull();
    }

    // 2. reset-password
    const reset = parseDeepLink('devflow://reset-password?token=reset_tok_456&redirect=evil');
    expect(reset?.kind).toBe('reset-password');
    if (reset?.kind === 'reset-password') {
      expect(reset.route).toBe('/(auth)/reset-password');
      expect(reset.requiresAuth).toBe(false);
      expect(JSON.stringify(reset)).not.toContain('reset_tok_456');
      expect(consumeDeepLinkSecret(reset.tokenKey)).toBe('reset_tok_456');
      expect(consumeDeepLinkSecret(reset.tokenKey)).toBeNull();
    }

    // 3. oauth/github/callback
    const oauth = parseDeepLink(
      'devflow://oauth/github/callback?code=gh_code_789&state=csrf_state_321&error=access_denied&extra=drop',
    );
    expect(oauth?.kind).toBe('oauth-github');
    if (oauth?.kind === 'oauth-github') {
      expect(oauth.route).toBe('/(auth)/oauth/github');
      expect(oauth.requiresAuth).toBe(false);
      expect(oauth.error).toBe('access_denied');
      expect(oauth.params.error).toBe('access_denied');
      expect(JSON.stringify(oauth)).not.toContain('gh_code_789');
      expect(JSON.stringify(oauth)).not.toContain('csrf_state_321');
      expect(JSON.stringify(oauth)).not.toContain('extra');
      expect(consumeDeepLinkSecret(oauth.codeKey)).toBe('gh_code_789');
      expect(consumeDeepLinkSecret(oauth.codeKey)).toBeNull();
      expect(consumeDeepLinkSecret(oauth.stateKey)).toBe('csrf_state_321');
      expect(consumeDeepLinkSecret(oauth.stateKey)).toBeNull();
    }

    // 4. invite
    const invite = parseDeepLink('devflow://invite?token=invite_tok_999&foo=bar');
    expect(invite?.kind).toBe('invite');
    if (invite?.kind === 'invite') {
      expect(invite.route).toBe('/(auth)/invite');
      expect(invite.requiresAuth).toBe(false);
      expect(JSON.stringify(invite)).not.toContain('invite_tok_999');
      expect(consumeDeepLinkSecret(invite.tokenKey)).toBe('invite_tok_999');
      expect(consumeDeepLinkSecret(invite.tokenKey)).toBeNull();
    }

    // 5. tasks/<taskId>
    const task = parseDeepLink(
      'devflow://tasks/550e8400-e29b-41d4-a716-446655440000?unknown=ignored',
    );
    expect(task).toEqual({
      kind: 'task-detail',
      route: '/tasks/550e8400-e29b-41d4-a716-446655440000',
      requiresAuth: true,
      taskId: '550e8400-e29b-41d4-a716-446655440000',
      params: { taskId: '550e8400-e29b-41d4-a716-446655440000' },
    });

    // 6. boards/<boardId>
    const board = parseDeepLink('devflow://boards/board_sprint_14?tab=evil');
    expect(board).toEqual({
      kind: 'board',
      route: '/(tabs)/board',
      requiresAuth: true,
      boardId: 'board_sprint_14',
      params: { boardId: 'board_sprint_14' },
    });

    // 7. notifications
    const notifications = parseDeepLink('devflow://notifications?filter=ignored');
    expect(notifications).toEqual({
      kind: 'notifications',
      route: '/(tabs)/inbox/notifications',
      requiresAuth: true,
      params: {},
    });
  });

  it('rejects non-allowlisted paths, external schemes, path traversal, and malformed URLs', () => {
    const rejectedUrls = [
      '',
      '   ',
      'https://evil.com/tasks/123',
      'http://devflow/tasks/123',
      'javascript:alert(1)',
      'devflow-evil://tasks/123',
      'devflow://evil/x',
      'devflow://admin/settings',
      'devflow://tasks/../admin',
      'devflow://tasks/%2e%2e/admin',
      'devflow://tasks/..',
      'devflow://tasks/123/extra',
      'devflow://tasks/',
      'devflow://boards/../secret',
      'devflow://boards/',
      'devflow://boards/bad id with spaces',
      'devflow://notifications/extra',
      'devflow://user@tasks/123',
      'devflow:///notifications',
      'devflow://tasks/123\\evil',
      'devflow://verify-email?token=%E0%A4%A',
    ];

    for (const url of rejectedUrls) {
      expect(parseDeepLink(url)).toBeNull();
    }
  });

  it('keeps volatile secrets strictly in-memory with zero AsyncStorage or console calls', () => {
    const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => {});
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const parsed = parseDeepLink('devflow://reset-password?token=super_secret_token');
    expect(parsed?.kind).toBe('reset-password');

    const manualKey = stashDeepLinkSecret('another_secret', 'test');
    expect(consumeDeepLinkSecret(manualKey)).toBe('another_secret');
    expect(consumeDeepLinkSecret(manualKey)).toBeNull();

    const clearedKey = stashDeepLinkSecret('will_be_cleared');
    clearDeepLinkSecrets();
    expect(consumeDeepLinkSecret(clearedKey)).toBeNull();

    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(AsyncStorage.getItem).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();
    expect(infoSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(debugSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
    infoSpy.mockRestore();
    warnSpy.mockRestore();
    debugSpy.mockRestore();
    errorSpy.mockRestore();
  });
});
