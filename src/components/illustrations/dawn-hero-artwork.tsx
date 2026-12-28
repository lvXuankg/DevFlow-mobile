import { useId } from 'react';
import {
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { ClipPath, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useShellCopy } from '@/i18n/shell-copy';

const VIEWBOX_WIDTH = 780;
const VIEWBOX_HEIGHT = 360;
const VIEWBOX = `0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`;

const HERO_PALETTE = {
  sky: '#161A20',
  deepRidge: '#222831',
  midSlope: '#393E46',
  moonlitPeak: '#8996A6',
  dawnGold: '#FFD369',
} as const;

export type DawnHeroFade = 'none' | 'left' | 'bottom';

export interface DawnHeroArtworkProps {
  /** Container width in dp or percentage string (e.g. `'100%'`). Defaults to `'100%'`. */
  width?: number | string;
  /** Container height in dp. When omitted, maintains the 780:360 aspect ratio. */
  height?: number;
  /** Corner radius in dp. Defaults to `0` (full-bleed hero); pass `18` for card framing. */
  borderRadius?: number;
  /** SVG `preserveAspectRatio` attribute. Defaults to `'xMidYMid slice'`. */
  preserveAspectRatio?: string;
  /**
   * Optional dark-sky gradient mask matching Figma `Dawn / Chuyển sắc` (`77:1632`).
   * - `'left'`: horizontal `#161A20` -> transparent fade across the left edge (`DS-01` header).
   * - `'bottom'`: vertical transparent -> `#161A20` fade along the bottom edge.
   */
  fade?: DawnHeroFade;
  /** Screen-reader description. Defaults to a localized description of DevFlow Dawn artwork. */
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
 * DevFlow Dawn primary hero vector artwork (`Artwork / DevFlow Dawn`, Figma `60:3811`).
 *
 * Retains its dark night-sky geometric palette in both Dark and Daylight Light themes.
 */
export function DawnHeroArtwork({
  width = '100%',
  height,
  borderRadius = 0,
  preserveAspectRatio = 'xMidYMid slice',
  fade = 'none',
  accessibilityLabel: accessibilityLabelProp,
  testID,
  style,
}: DawnHeroArtworkProps) {
  const copy = useShellCopy();
  const accessibilityLabel = accessibilityLabelProp ?? copy.illustrations.hero;
  const rawId = useId();
  const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `dawn-hero-clip-${safeId}`;
  const fadeId = `dawn-hero-fade-${safeId}`;

  const containerStyle: ViewStyle = {
    width: toDimensionValue(width),
    ...(height !== undefined
      ? { height }
      : { aspectRatio: VIEWBOX_WIDTH / VIEWBOX_HEIGHT }),
    borderRadius,
    overflow: 'hidden',
    backgroundColor: HERO_PALETTE.sky,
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
          {fade === 'left' ? (
            <LinearGradient id={fadeId} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={HERO_PALETTE.sky} stopOpacity={1} />
              <Stop offset="1" stopColor={HERO_PALETTE.sky} stopOpacity={0} />
            </LinearGradient>
          ) : null}
          {fade === 'bottom' ? (
            <LinearGradient id={fadeId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={HERO_PALETTE.sky} stopOpacity={0} />
              <Stop offset="1" stopColor={HERO_PALETTE.sky} stopOpacity={1} />
            </LinearGradient>
          ) : null}
        </Defs>
        <G clipPath={`url(#${clipId})`}>
          <Path d="M0 0H780V360H0V0Z" fill={HERO_PALETTE.sky} />
          <Path
            d="M546 209.2C578.033 209.2 604 183.233 604 151.2C604 119.167 578.033 93.2 546 93.2C513.967 93.2 488 119.167 488 151.2C488 183.233 513.967 209.2 546 209.2Z"
            fill={HERO_PALETTE.dawnGold}
          />
          <Path
            d="M625 71L641 69L652 65L669 66L679 70L707 72L685 74H645L625 71Z"
            fill={HERO_PALETTE.dawnGold}
          />
          <Path
            d="M692 106L706 104L715 101L728 102L737 106L758 108L738 110L710 109L692 106Z"
            fill={HERO_PALETTE.dawnGold}
          />
          <Path
            d="M0 215L56 205L91 189L126 197L176 166L203 173L245 144L272 160L313 133L340 151L365 141L407 170L447 136L477 148L519 116L542 137L559 128L595 161L625 145L669 169L702 156L738 178L780 166V360H0V215Z"
            fill={HERO_PALETTE.moonlitPeak}
          />
          <Path
            d="M176 166L203 173L245 144L228 175L211 185L260 180L313 133L297 171L278 193L338 172L365 141L358 168L407 195L447 136L440 167L460 186L477 148L486 175L519 116L506 157L522 179L542 137L551 155L559 128L567 157L595 183L625 145L616 178L669 194L702 156L694 185L738 199L780 178V360H0V232L91 204L176 166Z"
            fill={HERO_PALETTE.midSlope}
          />
          <Path
            d="M0 163L38 175L76 170L115 190L151 183L193 204L222 196L266 217L301 214L350 236L390 240L433 224L467 207L502 213L537 191L565 185L601 164L630 181L657 175L694 196L725 190L753 202L780 198V360H0V163Z"
            fill={HERO_PALETTE.deepRidge}
          />
          <Path
            d="M0 163L38 175L76 170L115 190L151 183L193 204L222 196L266 217L301 214L350 236L390 240L363 247L322 237L282 232L249 227L216 214L186 215L144 196L114 201L72 184L38 185L0 163Z"
            fill={HERO_PALETTE.midSlope}
          />
          <Path
            d="M433 224L467 207L502 213L537 191L565 185L601 164L585 188L559 203L540 206L512 228L480 222L454 236L410 249L433 224Z"
            fill={HERO_PALETTE.midSlope}
          />
          <Path
            d="M601 164L630 181L657 175L694 196L725 190L753 202L780 198V220L747 215L721 204L690 209L651 189L626 194L601 164Z"
            fill={HERO_PALETTE.midSlope}
          />
          <Path
            d="M0 225L49 224L91 237L127 232L180 250L215 249L254 266L294 270L343 290L389 299L433 278L476 265L515 247L550 245L596 224L632 226L676 214L716 223L752 218L780 226V360H0V225Z"
            fill={HERO_PALETTE.midSlope}
          />
          <Path
            d="M0 235L48 238L94 252L128 249L181 266L215 267L256 284L294 288L346 307L319 310L284 301L246 298L205 281L172 280L122 262L90 265L44 250L0 247V235Z"
            fill={HERO_PALETTE.deepRidge}
          />
          <Path
            d="M780 235L741 230L706 241L678 232L639 247L606 243L564 261L528 265L490 281L456 287L415 307L447 301L483 299L526 283L563 280L608 259L642 263L681 248L711 255L749 245L780 253V235Z"
            fill={HERO_PALETTE.deepRidge}
          />
          <Path
            d="M451 222C438 232 426 238 413 246C401 253 399 259 410 265C425 273 431 280 423 288C416 296 396 301 387 310C378 321 370 330 352 340L317 360H343L371 342C380 335 386 329 392 322C404 330 419 336 437 343L475 360H508L456 338C435 329 414 324 404 315C401 310 413 305 428 298C445 290 445 280 432 272L418 263C411 258 415 253 423 247C432 240 443 232 454 223L451 222Z"
            fill={HERO_PALETTE.dawnGold}
          />
          <Path
            d="M0 281L44 290L77 287L122 304L164 309L205 324L246 328L277 341L309 347L291 360H0V281Z"
            fill={HERO_PALETTE.sky}
          />
          <Path
            d="M780 274L743 283L711 281L672 299L635 302L601 318L563 323L534 337L505 341L535 360H780V274Z"
            fill={HERO_PALETTE.sky}
          />
          <Path
            d="M394 337L414 347L446 360H362L381 346L394 337Z"
            fill={HERO_PALETTE.sky}
          />
          {fade === 'left' ? (
            <Rect
              x={0}
              y={0}
              width={214}
              height={VIEWBOX_HEIGHT}
              fill={`url(#${fadeId})`}
            />
          ) : null}
          {fade === 'bottom' ? (
            <Rect
              x={0}
              y={252}
              width={VIEWBOX_WIDTH}
              height={108}
              fill={`url(#${fadeId})`}
            />
          ) : null}
        </G>
      </Svg>
    </View>
  );
}
