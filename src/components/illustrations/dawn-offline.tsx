import { useId } from 'react';
import {
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { ClipPath, Defs, G, Path, Rect } from 'react-native-svg';

import { useShellCopy } from '@/i18n/shell-copy';

const VIEWBOX_WIDTH = 465;
const VIEWBOX_HEIGHT = 240;
const VIEWBOX = `0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`;

const STATE_PALETTE = {
  sky: '#161A20',
  deepRidge: '#222831',
  midSlope: '#393E46',
  moonlitPeak: '#8493A8',
  dawnGold: '#FFD369',
} as const;

export interface DawnOfflineProps {
  /** Container width in dp or percentage string (e.g. `'100%'`). Defaults to `'100%'`. */
  width?: number | string;
  /** Container height in dp. When omitted, maintains the 465:240 aspect ratio. */
  height?: number;
  /** Corner radius in dp. Defaults to `18` (matching `DS-04` Offline card); pass `0` for full-bleed. */
  borderRadius?: number;
  /** SVG `preserveAspectRatio` attribute. Defaults to `'xMidYMid slice'`. */
  preserveAspectRatio?: string;
  /** Screen-reader description. Defaults to a localized description of Offline illustration. */
  accessibilityLabel?: string;
  /** Optional test identifier applied to the outer container (`${testID}-svg` on the SVG node). */
  testID?: string;
  /** Optional additional styles for the outer container. */
  style?: StyleProp<ViewStyle>;
}

function toDimensionValue(value: number | string): DimensionValue {
  if (typeof value === 'number') {
    return value;
  }
  if (value === 'auto') {
    return 'auto';
  }
  if (/^\d+(?:\.\d+)?%$/.test(value)) {
    return value as `${number}%`;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : '100%';
}

/**
 * DevFlow Dawn offline / disconnected state illustration (`Dawn / Mất kết nối`, Figma `76:1703`).
 *
 * Retains its dark night-sky geometric palette in both Dark and Daylight Light themes.
 */
export function DawnOffline({
  width = '100%',
  height,
  borderRadius = 18,
  preserveAspectRatio = 'xMidYMid slice',
  accessibilityLabel: accessibilityLabelProp,
  testID,
  style,
}: DawnOfflineProps) {
  const copy = useShellCopy();
  const accessibilityLabel = accessibilityLabelProp ?? copy.illustrations.offline;
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `dawn-offline-clip-${safeId}`;

  const containerStyle: ViewStyle = {
    width: toDimensionValue(width),
    ...(height !== undefined
      ? { height }
      : { aspectRatio: VIEWBOX_WIDTH / VIEWBOX_HEIGHT }),
    borderRadius,
    overflow: 'hidden',
    backgroundColor: STATE_PALETTE.sky,
  };

  const svgA11yProps =
    process.env.EXPO_OS !== 'web'
      ? ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants',
        } as const)
      : ({ 'aria-hidden': true } as const);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[containerStyle, style]}>
      <Svg
        width="100%"
        height="100%"
        viewBox={VIEWBOX}
        fill="none"
        preserveAspectRatio={preserveAspectRatio}
        {...svgA11yProps}
        testID={testID ? `${testID}-svg` : undefined}>
        <Defs>
          <ClipPath id={clipId}>
            <Rect width={VIEWBOX_WIDTH} height={VIEWBOX_HEIGHT} fill="#FFFFFF" />
          </ClipPath>
        </Defs>
        <G clipPath={`url(#${clipId})`}>
          <Path d="M0 0H465V240H0V0Z" fill={STATE_PALETTE.sky} />
          <Path
            d="M0 105.75L29.25 118.5L55.5 102.75L89.25 135L113.25 142.5L152.25 179.25L185.25 195L222 240H0V105.75Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M465 96.7498L438 110.25L417 102.75L390.75 129L364.5 141.75L337.5 176.25L310.5 186L273.75 222L256.5 240H465V96.7498Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M0 150.75L31.5 130.5L91.5 84.0002L120 126.75L135.75 135L162.75 182.25L183.75 201L200.25 240H0V150.75Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M31.5 130.5L91.5 84.0002L120 126.75L106.5 117.75L96.75 119.25L87 104.25L71.25 118.5L57.75 119.25L31.5 130.5Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M91.5 84.0002L98.25 128.25L114.75 150.75L108.75 163.5L138 190.5L150.75 217.5L176.25 240H200.25L183.75 201L162.75 182.25L135.75 135L120 126.75L91.5 84.0002Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M0 150.75L31.5 130.5L57 124.5L33.75 144.75L26.25 158.25L0 176.25V150.75Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M0 200.25L34.5 174L54.75 148.5L47.25 181.5L75.75 168.75L63.75 192.75L93.75 207L112.5 240H0V200.25Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M275.25 240L297.75 204L319.5 183.75L332.25 147.75L348 120L369.75 78.0002L394.5 102.75L414.75 109.5L435 135.75L465 146.25V240H275.25Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M332.25 147.75L348 120L369.75 78.0002L394.5 102.75L414.75 109.5L435 135.75L411 123.75L394.5 118.5L379.5 99.7502L372 108L366 99.0002L357 126L345.75 131.25L332.25 147.75Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M369.75 78.0002L366 130.5L351 160.5L357 171L333.75 191.25L326.25 213.75L306 240H275.25L297.75 204L319.5 183.75L332.25 147.75L348 120L369.75 78.0002Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M465 174L435 155.25L414.75 135.75L423.75 163.5L405 177L393.75 204L363.75 240H465V174Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M394.5 144L387 166.5L369 184.5L375 167.25L394.5 144Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M0 214.5L26.25 205.5L50.25 214.5L75.75 206.25L108.75 228L136.5 240H0V214.5Z"
            fill={STATE_PALETTE.sky}
          />
          <Path
            d="M338.25 240L365.25 222.75L384 225.75L414 203.25L433.5 210L465 196.5V240H338.25Z"
            fill={STATE_PALETTE.sky}
          />
          <Path
            d="M87.0005 87L91.5005 57.75L96.0005 87M88.5005 79.5L93.7505 73.5H89.2505L94.5005 79.5"
            fill="none"
            stroke={STATE_PALETTE.moonlitPeak}
            strokeWidth={1.5}
          />
          <Path
            d="M90 56.2498H93V59.2498H90V56.2498Z"
            fill={STATE_PALETTE.dawnGold}
          />
          <Path
            d="M84 51.75C80 55.75 80 59.75 84 63.75M99 51.75C103 55.75 103 59.75 99 63.75M78 46.5C70.5 54 70.5 61.5 78 69M105 46.5C112.5 54 112.5 61.5 105 69"
            fill="none"
            stroke={STATE_PALETTE.dawnGold}
            strokeWidth={1.875}
            strokeLinecap="round"
          />
          <Path
            d="M365.25 81L369.75 51.75L374.25 81M366.75 73.5L372 67.5H367.5L372.75 73.5"
            fill="none"
            stroke={STATE_PALETTE.moonlitPeak}
            strokeWidth={1.5}
          />
          <Path
            d="M368.25 50.2498H371.25V53.2498H368.25V50.2498Z"
            fill={STATE_PALETTE.dawnGold}
          />
          <Path
            d="M362.25 45.75C358.25 49.75 358.25 53.75 362.25 57.75M377.25 45.75C381.25 49.75 381.25 53.75 377.25 57.75M356.25 40.5C348.75 48 348.75 55.5 356.25 63M383.25 40.5C390.75 48 390.75 55.5 383.25 63"
            fill="none"
            stroke={STATE_PALETTE.dawnGold}
            strokeWidth={1.875}
            strokeLinecap="round"
          />
          <Path
            d="M179.25 109.5L194.25 114"
            fill="none"
            stroke={STATE_PALETTE.dawnGold}
            strokeWidth={3.75}
          />
          <Path
            d="M225 118.5H240"
            fill="none"
            stroke={STATE_PALETTE.dawnGold}
            strokeWidth={3.75}
          />
          <Path
            d="M270.75 114L285.75 109.5"
            fill="none"
            stroke={STATE_PALETTE.dawnGold}
            strokeWidth={3.75}
          />
        </G>
      </Svg>
    </View>
  );
}
