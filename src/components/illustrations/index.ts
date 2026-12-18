export {
  DawnHeroArtwork,
  type DawnHeroArtworkProps,
  type DawnHeroFade,
} from './dawn-hero-artwork';
export { DawnEmailSent, type DawnEmailSentProps } from './dawn-email-sent';
export { DawnFirstBoard, type DawnFirstBoardProps } from './dawn-first-board';
export { DawnOffline, type DawnOfflineProps } from './dawn-offline';

/**
 * Shared dark-sky geometric palette used across all DevFlow Dawn illustrations
 * in both Dark and Daylight Light themes.
 */
export const DAWN_ILLUSTRATION_PALETTE = {
  sky: '#161A20',
  deepRidge: '#222831',
  midSlope: '#393E46',
  heroPeak: '#8996A6',
  statePeak: '#8493A8',
  dawnGold: '#FFD369',
} as const;
