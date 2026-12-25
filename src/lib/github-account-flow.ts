import * as WebBrowser from 'expo-web-browser';

import { accountApi } from '@/lib/account-api';
import { consumeDeepLinkSecret, parseDeepLink } from '@/lib/deep-links';
import { generatePkceChallenge, verifyOAuthState } from '@/lib/pkce';
import { ApiError } from '@/lib/problem-detail';
import { isAllowedGitHubAuthorizeUrl } from '@/lib/url-allowlist';
import type { GitHubAccountIntent, MobileOAuthCompletionResponse } from '@/types/account';
import { GITHUB_OAUTH_REDIRECT_URI } from '@/types/auth';

export type GitHubAccountFlowResult =
  | { status: 'completed'; completion: MobileOAuthCompletionResponse }
  | { status: 'cancelled' };

let flowInFlight = false;

/**
 * True while a link/re-authentication browser session is open. Android also delivers the callback to
 * the global deep-link listener, which must leave it to this flow instead of opening the sign-in screen.
 */
export function isGitHubAccountFlowInFlight(): boolean {
  return flowInFlight;
}

function oauthError(code: string): ApiError {
  return new ApiError(code, 400, { status: 400, code });
}

/**
 * Runs GitHub linking or re-authentication for the signed-in user with PKCE. The verifier and the
 * returned grant stay in memory. Throws `ApiError` with the backend code when a step is rejected.
 */
export async function runGitHubAccountFlow(
  intent: GitHubAccountIntent,
): Promise<GitHubAccountFlowResult> {
  if (flowInFlight) {
    return { status: 'cancelled' };
  }
  flowInFlight = true;
  try {
    const challenge = await generatePkceChallenge();
    const { authorizationUrl } = await accountApi.authorizeGitHubAccountFlow({
      codeChallenge: challenge.codeChallenge,
      codeChallengeMethod: challenge.codeChallengeMethod,
      redirectUri: GITHUB_OAUTH_REDIRECT_URI,
      state: challenge.state,
      intent,
    });
    if (!isAllowedGitHubAuthorizeUrl(authorizationUrl)) {
      throw oauthError('OAUTH_URL_REJECTED');
    }

    const result = await WebBrowser.openAuthSessionAsync(
      authorizationUrl,
      GITHUB_OAUTH_REDIRECT_URI,
    );
    if (result.type !== 'success' || !result.url) {
      return { status: 'cancelled' };
    }

    const parsed = parseDeepLink(result.url);
    if (!parsed || parsed.kind !== 'oauth-github') {
      throw oauthError('OAUTH_STATE_INVALID');
    }
    const code = consumeDeepLinkSecret(parsed.codeKey);
    const state = consumeDeepLinkSecret(parsed.stateKey);
    if (!verifyOAuthState(state, challenge.state)) {
      throw oauthError('OAUTH_STATE_INVALID');
    }
    if (parsed.error === 'OAUTH_CANCELLED') {
      return { status: 'cancelled' };
    }
    if (parsed.error || !code) {
      throw oauthError(parsed.error ?? 'OAUTH_HANDOFF_INVALID');
    }

    const completion = await accountApi.completeGitHubAccountFlow({
      code,
      codeVerifier: challenge.codeVerifier,
    });
    return { status: 'completed', completion };
  } finally {
    flowInFlight = false;
  }
}
