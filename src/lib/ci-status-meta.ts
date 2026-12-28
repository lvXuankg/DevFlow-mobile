import type { TFunction } from 'i18next';

import type { BadgeTone, IconName } from '@/components/ui';

/** Badge and icon for a CI run or check. The provider conclusion wins over our own status. */
export function resolveCiStatusMeta(
  status: string | null | undefined,
  conclusion: string | null | undefined,
  t: TFunction,
): { tone: BadgeTone; label: string; icon: IconName; isFailure: boolean } {
  const key = (conclusion ?? status ?? '').toUpperCase();
  switch (key) {
    case 'SUCCESS':
    case 'PASSED':
      return {
        tone: 'success',
        label: t('gitci.checkPassed'),
        icon: 'CheckCircle',
        isFailure: false,
      };
    case 'FAILED':
    case 'FAILURE':
    case 'TIMED_OUT':
    case 'ACTION_REQUIRED':
    case 'STARTUP_FAILURE':
      return {
        tone: 'danger',
        label: t('gitci.checkFailed'),
        icon: 'AlertTriangle',
        isFailure: true,
      };
    case 'RUNNING':
    case 'IN_PROGRESS':
    case 'QUEUED':
    case 'PENDING':
    case 'WAITING':
      return {
        tone: 'info',
        label: t('gitci.checkRunning'),
        icon: 'Clock',
        isFailure: false,
      };
    case 'CANCELLED':
      return { tone: 'neutral', label: t('gitci.checkCancelled'), icon: 'Ban', isFailure: false };
    case 'SKIPPED':
      return { tone: 'neutral', label: t('gitci.checkSkipped'), icon: 'Ban', isFailure: false };
    case 'NEUTRAL':
      return { tone: 'neutral', label: t('gitci.checkNeutral'), icon: 'Ban', isFailure: false };
    case 'STALE':
      return { tone: 'neutral', label: t('gitci.checkStale'), icon: 'Ban', isFailure: false };
    default:
      return {
        tone: 'neutral',
        label: t('gitci.checkUnknown'),
        icon: 'Clock',
        isFailure: false,
      };
  }
}
