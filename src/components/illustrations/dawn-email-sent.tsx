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

export interface DawnEmailSentProps {
  /** Container width in dp or percentage string (e.g. `'100%'`). Defaults to `'100%'`. */
  width?: number | string;
  /** Container height in dp. When omitted, maintains the 465:240 aspect ratio. */
  height?: number;
  /** Corner radius in dp. Defaults to `18` (matching `DS-04` card framing); pass `0` for full-bleed. */
  borderRadius?: number;
  /** SVG `preserveAspectRatio` attribute. Defaults to `'xMidYMid slice'`. */
  preserveAspectRatio?: string;
  /** Screen-reader description. Defaults to a localized description of Email Sent illustration. */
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
 * DevFlow Dawn email sent / verify email illustration (`Dawn / Thư đã gửi`, Figma `76:1646`).
 *
 * Retains its dark night-sky geometric palette in both Dark and Daylight Light themes.
 */
export function DawnEmailSent({
  width = '100%',
  height,
  borderRadius = 18,
  preserveAspectRatio = 'xMidYMid slice',
  accessibilityLabel: accessibilityLabelProp,
  testID,
  style,
}: DawnEmailSentProps) {
  const copy = useShellCopy();
  const accessibilityLabel = accessibilityLabelProp ?? copy.illustrations.emailSent;
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `dawn-email-sent-clip-${safeId}`;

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
          <Path d="M465 0H0V240H465V0Z" fill={STATE_PALETTE.sky} />
          <Path
            d="M0 135L36 111L59.25 127.5L108 75L150 120L178.5 105L223.5 153.75L264.75 128.25L294.75 146.25L348.75 96L379.5 127.5L415.5 102.75L465 135.75V240H0V135Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M39 153.75L108 75L97.5 117L116.25 111L138.75 144L150 120L185.25 171.75L228.75 190.5L0 204V180L39 153.75Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M78.75 108.75L108 75L127.5 99L112.5 91.5L101.25 104.25L99 96L78.75 108.75Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M264.75 184.5L348.75 96.0002L337.5 131.25L350.25 123.75L365.25 150.75L379.5 127.5L415.5 166.5L465 181.5V240H264.75V184.5Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M325.5 120.75L348.75 96.0002L363 114L348.75 107.25L339.75 118.5V109.5L325.5 120.75Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M0 110.25L35.25 144.75L53.25 135.75L90 166.5L111.75 156.75L168.75 197.25L222 220.5L0 240V110.25Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M0 110.25L25.5 163.5L48 168.75L53.25 135.75L75.75 180L111.75 156.75L121.5 189L168.75 197.25L222 220.5L0 240V110.25Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M336.75 186L394.5 144L408 153.75L437.25 120.75L465 136.5V240H265.5L336.75 186Z"
            fill={STATE_PALETTE.moonlitPeak}
          />
          <Path
            d="M265.5 240L336.75 186L359.25 178.5L394.5 144L383.25 180L408 153.75L402.75 184.5L437.25 120.75L429 166.5L465 136.5V240H265.5Z"
            fill={STATE_PALETTE.midSlope}
          />
          <Path
            d="M226.5 240L291 213L320.25 207L369.75 183.75L357.75 209.25L408.75 189.75L424.5 201.75L465 174.75V240H226.5Z"
            fill={STATE_PALETTE.deepRidge}
          />
          <Path
            d="M35.25 164.25L42 165.75M54 168L61.5 168.75M74.25 169.5H82.5M96 168.75L104.25 167.25M117 163.5L125.25 160.5M137.25 154.5L144.75 150M156 141.75L162.75 135.75M172.5 125.25L177.75 119.25M186.75 108.75L192.75 102.75M202.5 94.5L209.25 90"
            fill="none"
            stroke={STATE_PALETTE.dawnGold}
            strokeWidth={2.25}
          />
          <Path
            d="M229.5 74.25L417.75 31.5L337.5 127.5L309 93L278.25 110.25L285 86.25L229.5 74.25Z"
            fill={STATE_PALETTE.dawnGold}
          />
          <Path
            d="M229.5 74.25L290.25 81L417.75 31.5L287.25 85.5L229.5 74.25Z"
            fill={STATE_PALETTE.sky}
          />
          <Path
            d="M278.25 110.25L301.5 83.25L417.75 31.5L309 93L278.25 110.25Z"
            fill={STATE_PALETTE.sky}
          />
          <Path
            d="M337.5 127.5L321.75 84L417.75 31.5"
            fill="none"
            stroke={STATE_PALETTE.sky}
            strokeWidth={1.5}
          />
          <Path
            d="M0 188.25L39 198.75L62.25 194.25L111 214.5L133.5 213L189 231.75L219.75 240H0V188.25Z"
            fill={STATE_PALETTE.sky}
          />
          <Path
            d="M265.5 240L307.5 225.75L332.25 228L376.5 209.25L401.25 213.75L433.5 194.25L465 199.5V240H265.5Z"
            fill={STATE_PALETTE.sky}
          />
        </G>
      </Svg>
    </View>
  );
}
