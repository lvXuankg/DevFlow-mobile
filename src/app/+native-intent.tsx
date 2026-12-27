import { parsedDeepLinkToPath } from '@/components/shell/deep-link-navigation';
import { parseDeepLink } from '@/lib/deep-links';
import { isGitHubAccountFlowInFlight } from '@/lib/github-account-flow';
import { useWorkspaceStore } from '@/stores/workspace-store';

/**
 * Rewrites incoming `devflow://` system intents into actual Expo Router routes
 * before the router tries to match them, keeping sensitive tokens strictly in RAM
 * behind opaque `*Key` params and preventing `Unmatched Route` or double pushes.
 */
export function redirectSystemPath({
  path,
  initial,
}: {
  path: string;
  initial: boolean;
}): string {
  if (isGitHubAccountFlowInFlight()) {
    return initial ? '/' : '';
  }

  if (typeof path !== 'string' || !/^devflow:\/\//i.test(path.trim())) {
    return path;
  }

  const parsed = parseDeepLink(path);
  if (!parsed) {
    return '/';
  }

  if (parsed.kind === 'board') {
    useWorkspaceStore.getState().setActiveBoard(parsed.boardId);
  }

  return parsedDeepLinkToPath(parsed);
}
