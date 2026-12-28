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

export interface DawnFirstBoardProps {
  /** Container width in dp or percentage string (e.g. `'100%'`). Defaults to `'100%'`. */
  width?: number | string;
  /** Container height in dp. When omitted, maintains the 465:240 aspect ratio. */
  height?: number;
  /** Corner radius in dp. Defaults to `18` (matching `DS-04` card framing); pass `0` for full-bleed. */
  borderRadius?: number;
  /** SVG `preserveAspectRatio` attribute. Defaults to `'xMidYMid slice'`. */
  preserveAspectRatio?: string;
  /** Screen-reader description. Defaults to a localized description of First Board illustration. */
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
 * DevFlow Dawn first board / empty state illustration (`Dawn / Bảng đầu tiên`, Figma `76:1673`).
 *
 * Retains its dark night-sky geometric palette in both Dark and Daylight Light themes.
 */
export function DawnFirstBoard({
  width = '100%',
  height,
  borderRadius = 18,
  preserveAspectRatio = 'xMidYMid slice',
  accessibilityLabel: accessibilityLabelProp,
  testID,
  style,
}: DawnFirstBoardProps) {
  const copy = useShellCopy();
  const accessibilityLabel = accessibilityLabelProp ?? copy.illustrations.firstBoard;
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `dawn-first-board-clip-${safeId}`;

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
            d="M41.9998 67.5002L74.9998 63.7502L87.7498 58.5002L113.25 60.7502L126 65.2502L158.25 67.5002L109.5 69.7502L84.7498 66.7502L41.9998 67.5002Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M344.25 108.75L368.25 105L385.5 97.5L405 99.75L416.25 104.25L443.25 106.5L402.75 109.5L382.5 105.75L367.5 108.75H344.25Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M0 155.25L27 138.75L41.25 144.75L81 107.25L102 124.5L115.5 117.75L143.25 143.25L166.5 126.75L184.5 139.5L206.25 117.75L228.75 138L246.75 132L273.75 152.25L306 135.75L327 147L348.75 129L362.25 138L396.75 114.75L416.25 132.75L434.25 126L465 145.5V240H0V155.25Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M51.75 134.25L81 107.25L102 124.5L115.5 117.75L134.25 135L114 126L105 134.25L84 118.5L73.5 134.25L75 122.25L51.75 134.25Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M187.5 136.5L206.25 117.75L228.75 138L208.5 129L201.75 133.5L204.75 125.25L187.5 136.5Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M368.25 134.25L396.75 114.75L416.25 132.75L401.25 125.25L393.75 128.25L395.25 121.5L368.25 134.25Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M0 177.75L32.25 163.5L55.5 168L96.75 141L120.75 158.25L139.5 149.25L162.75 169.5L190.5 156L213 166.5L240.75 152.25L261 165.75L287.25 149.25L309 165L335.25 156L357.75 168.75L386.25 144L411.75 159.75L433.5 148.5L465 169.5V240H0V177.75Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M32.25 163.5L55.5 168L96.75 141L84.75 160.5L66.75 171.75L41.25 177L0 193.5V177.75L32.25 163.5Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M357.75 168.75L386.25 144L376.5 165L393 176.25L411.75 159.75L398.25 185.25L361.5 188.25L341.25 197.25L357.75 168.75Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M69 240L136.5 209.25L171.75 180L201 171.75L239.25 138L258.75 141L285.75 117.75L297.75 120L319.5 141L329.25 163.5L355.5 183L368.25 204.75L418.5 240H69Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M171.75 180L201 171.75L239.25 138L258.75 141L285.75 117.75L297.75 120L279 130.5L264.75 150.75L242.25 147.75L222.75 162.75L204.75 180L189.75 183L173.25 196.5L143.25 208.5L171.75 180Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M297.75 120L319.5 141L329.25 163.5L355.5 183L368.25 204.75L418.5 240H277.5L288.75 213L275.25 194.25L291.75 171L282.75 156L304.5 147L297.75 120Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M319.5 141L329.25 163.5L355.5 183L368.25 204.75L418.5 240H356.25L333 207.75L332.25 189L314.25 174L321 163.5L319.5 141Z"
            fill={STATE_PALETTE.sky}
          />
          <Path
            d="M183.75 240L220.5 211.5L252.75 195L246.75 183.75L264.75 162L268.5 147.75L288.75 124.5H291.75L273 150L270 164.25L256.5 183.75L264 197.25L229.5 217.5L203.25 240H183.75Z"
            fill={STATE_PALETTE.dawnGold}
          />
          <Path
            d="M290.25 126V33.75"
            fill="none"
            stroke={STATE_PALETTE.dawnGold}
            strokeWidth={2.25}
            strokeLinecap="square"
          />
          <Path
            d="M291.75 35.25L319.5 36.75L347.25 48L379.5 45.75L369.75 66L375 84L345 85.5L317.25 74.25L291.75 72.75V35.25Z"
            fill={STATE_PALETTE.dawnGold}
          />
          <Path
            d="M0 202.5L30.75 197.25L61.5 210L86.25 206.25L117.75 223.5L135 221.25L165.75 240H0V202.5Z"
            fill={STATE_PALETTE.sky}
          />
          <Path
            d="M367.5 240L397.5 216.75L417 221.25L442.5 201.75L465 206.25V240H367.5Z"
            fill={STATE_PALETTE.sky}
          />
        </G>
      </Svg>
    </View>
  );
}
