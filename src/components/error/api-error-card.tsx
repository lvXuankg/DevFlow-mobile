import type { StyleProp, ViewStyle } from 'react-native';

import {
  ProblemDetailCard,
  resolveProblemCardKind,
  type ProblemCardKind,
} from '@/components/error/problem-detail-card';
import { useOfflineCopy, type OfflineCopy, type ProblemCardCopy } from '@/i18n/offline-copy';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';

/** `load`: a screen could not read its data. `mutation`: a change could not be sent. */
export type ApiErrorContext = 'load' | 'mutation';

interface ErrorPresentation {
  kind: ProblemCardKind;
  /** Replaces the default SCR-35 wording where it does not fit the context. */
  override: ProblemCardCopy | null;
}

function resolvePresentation(
  error: unknown,
  context: ApiErrorContext,
  problems: OfflineCopy['problems'],
): ErrorPresentation {
  const kind = resolveProblemCardKind(error);
  if (context === 'load') {
    // Nothing was sent, so "not sure it was saved" and "create a card" would both be wrong here.
    if (kind === 'uncertainMutation') return { kind, override: problems.loadOffline };
    if (kind === 'notFoundSafe') return { kind, override: problems.loadNotFound };
  }
  if (kind) {
    return { kind, override: null };
  }
  return {
    kind: 'serviceUnavailable',
    override: {
      ...problems.loadUnknown,
      body: getErrorMessage(error) ?? problems.loadUnknown.body,
    },
  };
}

/** Mutation errors with a dedicated SCR-35 card; the rest keep their inline message. */
export function hasMutationProblemCard(error: unknown): boolean {
  const kind = resolveProblemCardKind(error);
  return kind === 'rateLimited' || kind === 'serviceUnavailable' || kind === 'uncertainMutation';
}

export interface ApiErrorCardProps {
  error: unknown;
  context?: ApiErrorContext;
  onRetry?: () => void;
  retryTestID?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

/** Single place that turns any thrown value into one of the SCR-35 (RFC 7807) states. */
export function ApiErrorCard({
  error,
  context = 'load',
  onRetry,
  retryTestID,
  testID,
  style,
}: ApiErrorCardProps) {
  const { problems } = useOfflineCopy();
  const { kind, override } = resolvePresentation(error, context, problems);
  const apiError = error instanceof ApiError ? error : null;

  return (
    <ProblemDetailCard
      kind={kind}
      title={override?.title}
      body={override?.body}
      ctaLabel={override?.cta}
      onPressCta={onRetry}
      ctaTestID={retryTestID}
      retryAfterSeconds={apiError?.retryAfterSeconds}
      correlationId={kind === 'serviceUnavailable' ? apiError?.correlationId : undefined}
      testID={testID}
      style={style}
    />
  );
}
