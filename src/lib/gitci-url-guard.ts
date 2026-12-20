import * as WebBrowser from 'expo-web-browser';

import type { PullRequestSummary } from '@/types/gitci';

const MAX_GITHUB_URL_LENGTH = 2_048;
const SAFE_GITHUB_PATH_RE =
  /^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(commit\/([0-9a-f]{40}|[0-9a-f]{64})|pull\/[1-9][0-9]*|actions\/runs\/[1-9][0-9]*\/attempts\/[1-9][0-9]*)$/;
const PR_BASE_URL_RE =
  /^https:\/\/github\.com\/([a-z0-9_.-]+)\/([a-z0-9_.-]+)\/pull\/([1-9][0-9]*)$/i;
const GITHUB_REPO_PREFIX_RE =
  /^https:\/\/github\.com\/([a-z0-9_.-]+)\/([a-z0-9_.-]+)(\/[^\s]*)$/i;
const NUMERIC_ID_RE = /^[1-9][0-9]{0,18}$/;
const JOB_PATH_RE =
  /^(?:\/actions\/runs\/[1-9][0-9]{0,18}\/job\/|\/runs\/[1-9][0-9]{0,18}\/jobs\/)([1-9][0-9]{0,18})$/;

/**
 * Strict port of web `frontend/src/types/gitci.ts#isSafeGitHubUrl` (SEC-10).
 * Accepts only `https://github.com/<owner>/<repo>/(commit/<sha>|pull/<n>|actions/runs/<n>/attempts/<n>)`
 * with no leading/trailing whitespace, credentials, port, query, hash, or dot path traversal.
 */
export function isSafeGitHubUrl(raw: unknown): raw is string {
  if (
    typeof raw !== 'string' ||
    raw.length === 0 ||
    raw.length > MAX_GITHUB_URL_LENGTH ||
    raw.trim() !== raw ||
    !/^https:\/\/github\.com\//i.test(raw)
  ) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }

  if (
    parsed.protocol !== 'https:' ||
    parsed.hostname.toLowerCase() !== 'github.com' ||
    parsed.port !== '' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.search !== '' ||
    parsed.hash !== ''
  ) {
    return false;
  }

  const match = SAFE_GITHUB_PATH_RE.exec(parsed.pathname);
  if (!match) {
    return false;
  }

  const [, owner, repo] = match;
  if (owner === '.' || owner === '..' || repo === '.' || repo === '..') {
    return false;
  }

  return true;
}

/**
 * Strict port of web `frontend/src/api/taskPullRequestApi.ts#scopedGitHubCheckLink` (SEC-10).
 * Ensures check/log URLs strictly share the parent PR's `<owner>/<repo>` and match `checkId`.
 */
export function scopedGitHubCheckLink(
  url: string | null | undefined,
  pr: Pick<PullRequestSummary, 'url' | 'prNumber'>,
  checkId: string,
  kind: 'job' | 'check',
): string | null {
  if (
    !url ||
    url.trim() !== url ||
    url.length > MAX_GITHUB_URL_LENGTH ||
    !/^https:\/\/github\.com\//i.test(url) ||
    !pr.url ||
    pr.url.trim() !== pr.url ||
    pr.url.length > MAX_GITHUB_URL_LENGTH ||
    !/^https:\/\/github\.com\//i.test(pr.url)
  ) {
    return null;
  }

  let parsedCheck: URL;
  try {
    parsedCheck = new URL(url);
  } catch {
    return null;
  }

  if (
    parsedCheck.protocol !== 'https:' ||
    parsedCheck.hostname.toLowerCase() !== 'github.com' ||
    parsedCheck.port !== '' ||
    parsedCheck.username !== '' ||
    parsedCheck.password !== '' ||
    parsedCheck.search !== '' ||
    parsedCheck.hash !== ''
  ) {
    return null;
  }

  const base = PR_BASE_URL_RE.exec(pr.url);
  const parts = GITHUB_REPO_PREFIX_RE.exec(url);
  if (
    !base ||
    !parts ||
    !NUMERIC_ID_RE.test(checkId) ||
    base[3] !== String(pr.prNumber) ||
    base[1] === '.' ||
    base[1] === '..' ||
    base[2] === '.' ||
    base[2] === '..' ||
    base[1].toLowerCase() !== parts[1].toLowerCase() ||
    base[2].toLowerCase() !== parts[2].toLowerCase()
  ) {
    return null;
  }

  const path = parts[3];
  if (kind === 'check') {
    return path === `/runs/${checkId}` ? url : null;
  }

  const job = JOB_PATH_RE.exec(path);
  return job?.[1] === checkId ? url : null;
}

/**
 * Opens a pre-validated GitHub URL in the in-app secure browser (`expo-web-browser`),
 * never falling back to untrusted `Linking.openURL`.
 */
export async function openSafeGitHubBrowserUrl(url: string): Promise<boolean> {
  if (!isSafeGitHubUrl(url)) {
    return false;
  }
  try {
    await WebBrowser.openBrowserAsync(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens a pre-validated check run or job log URL scoped to its parent Pull Request.
 */
export async function openScopedGitHubCheckUrl(
  url: string | null | undefined,
  pr: Pick<PullRequestSummary, 'url' | 'prNumber'>,
  checkId: string,
  kind: 'job' | 'check',
): Promise<boolean> {
  const safeUrl = scopedGitHubCheckLink(url, pr, checkId, kind);
  if (!safeUrl) {
    return false;
  }
  try {
    await WebBrowser.openBrowserAsync(safeUrl);
    return true;
  } catch {
    return false;
  }
}
