/// <reference types="node" />

import fs from 'node:fs';
import path from 'node:path';

import { isPersistableQueryKey } from '@/lib/offline-cache';
import { isAllowedGitHubActionsUrl, isAllowedGitHubAuthorizeUrl } from '@/lib/url-allowlist';

const ROOT = path.resolve(__dirname, '../../..');
const SRC = path.join(ROOT, 'src');

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') {
        continue;
      }
      out.push(...listSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const SOURCE_FILES = listSourceFiles(SRC).map((file) => ({
  file: path.relative(ROOT, file).replace(/\\/g, '/'),
  text: fs.readFileSync(file, 'utf8'),
}));

describe('M-020 security audit — secrets & storage', () => {
  it('keeps auth tokens strictly in expo-secure-store', () => {
    const tokenStorage = SOURCE_FILES.find((entry) => entry.file === 'src/lib/token-storage.ts');
    expect(tokenStorage?.text).toContain('expo-secure-store');
    expect(tokenStorage?.text).not.toContain('async-storage');

    const leaks = SOURCE_FILES.filter(
      ({ text }) =>
        /from '@react-native-async-storage\/async-storage'/.test(text) &&
        /(accessToken|refreshToken|devflow_access_token|devflow_refresh_token|dfp_|whsec_)/.test(text),
    ).map(({ file }) => file);
    expect(leaks).toEqual([]);
  });

  it('only exposes public, non-secret EXPO_PUBLIC_* variables', () => {
    const allowed = new Set([
      'EXPO_PUBLIC_API_URL',
      'EXPO_PUBLIC_TURNSTILE_SITE_KEY',
      'EXPO_PUBLIC_TURNSTILE_BASE_URL',
    ]);
    const used = new Set<string>();
    for (const { text } of SOURCE_FILES) {
      for (const match of text.matchAll(/EXPO_PUBLIC_[A-Z0-9_]+/g)) {
        used.add(match[0]);
      }
    }
    const unexpected = [...used].filter((name) => !allowed.has(name));
    expect(unexpected).toEqual([]);
    expect([...used].some((name) => /SECRET|PASSWORD|TOKEN|PRIVATE/.test(name))).toBe(false);
  });

  it('never logs to the console from app code (no PII / token leakage)', () => {
    const offenders = SOURCE_FILES.filter(({ text }) =>
      /\bconsole\.(log|info|debug|warn|error|trace)\s*\(/.test(text),
    ).map(({ file }) => file);
    expect(offenders).toEqual([]);
  });

  it('never persists search, AI chat, auth or account caches offline', () => {
    expect(isPersistableQueryKey(['tasks', 'search', { q: 'secret' }])).toBe(false);
    expect(isPersistableQueryKey(['ai', 'chat', 'session-1'])).toBe(false);
    expect(isPersistableQueryKey(['auth', 'me'])).toBe(false);
    expect(isPersistableQueryKey(['account', 'tokens'])).toBe(false);
  });
});

describe('M-020 security audit — URL & deep-link allowlists', () => {
  it('accepts only the GitHub OAuth authorize endpoint', () => {
    expect(
      isAllowedGitHubAuthorizeUrl(
        'https://github.com/login/oauth/authorize?client_id=abc&state=xyz&code_challenge=c',
      ),
    ).toBe(true);
    for (const url of [
      'http://github.com/login/oauth/authorize',
      'https://github.com.evil.example/login/oauth/authorize',
      'https://evil.example/login/oauth/authorize',
      'https://user:pass@github.com/login/oauth/authorize',
      'https://github.com:8443/login/oauth/authorize',
      'https://github.com/settings/tokens',
      'javascript:alert(1)',
      '',
    ]) {
      expect(isAllowedGitHubAuthorizeUrl(url)).toBe(false);
    }
  });

  it('keeps GitHub Actions links on https://github.com only', () => {
    expect(isAllowedGitHubActionsUrl('https://github.com/org/repo/actions/runs/1')).toBe(true);
    expect(isAllowedGitHubActionsUrl('https://gist.github.com/x')).toBe(false);
    expect(isAllowedGitHubActionsUrl('https://github.com@evil.example/x')).toBe(false);
  });

  it('registers only the expected devflow:// deep-link hosts', () => {
    const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8')) as {
      expo: {
        scheme: string;
        android: { intentFilters: { data: { scheme: string; host?: string }[] }[] };
      };
    };
    expect(appJson.expo.scheme).toBe('devflow');
    const hosts = appJson.expo.android.intentFilters
      .flatMap((filter) => filter.data)
      .map((data) => `${data.scheme}://${data.host ?? ''}`)
      .sort();
    expect(hosts).toEqual(
      [
        'devflow://boards',
        'devflow://invite',
        'devflow://notifications',
        'devflow://oauth',
        'devflow://reset-password',
        'devflow://tasks',
        'devflow://verify-email',
      ].sort(),
    );
  });

  it('pins the OAuth redirect to devflow://oauth/github/callback', () => {
    const oauthScreen = SOURCE_FILES.find(
      (entry) => entry.file === 'src/app/(auth)/oauth/github.tsx',
    );
    expect(oauthScreen?.text).toContain("'devflow://oauth/github/callback'");
    expect(oauthScreen?.text).toContain('isAllowedGitHubAuthorizeUrl(authorizationUrl)');
  });
});
