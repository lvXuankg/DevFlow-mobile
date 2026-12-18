import type { TextStyle, ViewStyle } from 'react-native';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedColorScheme = 'dark' | 'light';

export interface DevFlowColors {
  // Surfaces & Overlays (5 DS-01 core + 2 extra)
  bgCanvas: string;
  bgSurface: string;
  bgSurfaceElevated: string;
  bgSurfaceColumn: string;
  bgSurfaceInteractive: string;
  bgGlass: string;
  bgScrim: string;

  // Borders (2 DS-01 core)
  borderSubtle: string;
  borderStrong: string;

  // Text (3 DS-01 core + 2 extra)
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textDisabled: string;
  textOnBrand: string;

  // Brand Accents (3 DS-01 core + 3 extra)
  brandPrimary: string;
  brandPrimaryHover: string;
  brandPrimarySubtle: string;
  brandViolet: string;
  brandVioletSubtle: string;
  brandCyan: string;

  // Workflow Status (4 DS-01 core)
  statusTodo: string;
  statusInProgress: string;
  statusInReview: string;
  statusDone: string;

  // Semantic Feedback (3 DS-01 core FG + 2 extra FG + 5 subtle BG tints)
  successFg: string;
  successBg: string;
  warningFg: string;
  warningBg: string;
  dangerFg: string;
  dangerBg: string;
  infoFg: string;
  infoBg: string;
  tealFg: string;
  tealBg: string;
}

export type SemanticColorKey = keyof DevFlowColors;

/** All 34 verified DevFlow Dawn Dark (`8:1`) semantic tokens from Figma DS-01 & Semantic Colors. */
export const DARK_COLORS: DevFlowColors = {
  bgCanvas: '#161A20',
  bgSurface: '#222831',
  bgSurfaceElevated: '#303740',
  bgSurfaceColumn: '#1B2027',
  bgSurfaceInteractive: '#393E46',
  bgGlass: '#1C2128',
  bgScrim: '#090C10BD',

  borderSubtle: '#AEBDCB22',
  borderStrong: '#AEBDCB52',

  textPrimary: '#F8F9FA',
  textSecondary: '#D8DDE4',
  textMuted: '#ADB7C3',
  textDisabled: '#818C98',
  textOnBrand: '#222831',

  brandPrimary: '#FFD369',
  brandPrimaryHover: '#FFE3A1',
  brandPrimarySubtle: '#FFD36920',
  brandViolet: '#B5C9E3',
  brandVioletSubtle: '#B5C9E31F',
  brandCyan: '#9FC8EA',

  statusTodo: '#ADB7C3',
  statusInProgress: '#9FC8EA',
  statusInReview: '#BCCDE1',
  statusDone: '#88D7B3',

  successFg: '#88D7B3',
  successBg: '#88D7B31A',
  warningFg: '#FFB477',
  warningBg: '#FFB4771A',
  dangerFg: '#FF938D',
  dangerBg: '#FF8E891A',
  infoFg: '#9FC8EA',
  infoBg: '#9FC8EA1A',
  tealFg: '#84D5CF',
  tealBg: '#84D5CF1A',
};

/** All 34 verified DevFlow Dawn Daylight Light (`8:2`) semantic tokens from Figma DS-01 & Semantic Colors. */
export const LIGHT_COLORS: DevFlowColors = {
  bgCanvas: '#F6F7F8',
  bgSurface: '#FFFFFF',
  bgSurfaceElevated: '#EEEEEE',
  bgSurfaceColumn: '#E9ECF0',
  bgSurfaceInteractive: '#E1E5EA',
  bgGlass: '#FFFFFF',
  bgScrim: '#22283188',

  borderSubtle: '#22283126',
  borderStrong: '#22283165',

  textPrimary: '#222831',
  textSecondary: '#393E46',
  textMuted: '#535F70',
  textDisabled: '#677383',
  textOnBrand: '#FFFFFF',

  brandPrimary: '#775200',
  brandPrimaryHover: '#563800',
  brandPrimarySubtle: '#FFF0C8',
  brandViolet: '#365372',
  brandVioletSubtle: '#E8EEF5',
  brandCyan: '#225B83',

  statusTodo: '#535F70',
  statusInProgress: '#225B83',
  statusInReview: '#385470',
  statusDone: '#196442',

  successFg: '#196442',
  successBg: '#E2F3E9',
  warningFg: '#92400E',
  warningBg: '#FFEDDC',
  dangerFg: '#A62426',
  dangerBg: '#FFE8E6',
  infoFg: '#225B83',
  infoBg: '#E1F0FC',
  tealFg: '#155D59',
  tealBg: '#DFF2F1',
};

export const THEME_COLORS: Record<ResolvedColorScheme, DevFlowColors> = {
  dark: DARK_COLORS,
  light: LIGHT_COLORS,
};

/** The 20 core swatches displayed on Figma `DS-01` (`17:903` / `17:966`). */
export const DS01_CORE_COLOR_KEYS: readonly SemanticColorKey[] = [
  'bgCanvas',
  'bgSurface',
  'bgSurfaceElevated',
  'bgSurfaceColumn',
  'bgSurfaceInteractive',
  'borderSubtle',
  'borderStrong',
  'textPrimary',
  'textSecondary',
  'textMuted',
  'brandPrimary',
  'brandViolet',
  'brandCyan',
  'statusTodo',
  'statusInProgress',
  'statusInReview',
  'statusDone',
  'successFg',
  'warningFg',
  'dangerFg',
] as const;

export const COLOR_CSS_VAR_MAP: Record<SemanticColorKey, `--df-${string}`> = {
  bgCanvas: '--df-bg-canvas',
  bgSurface: '--df-bg-surface',
  bgSurfaceElevated: '--df-bg-surface-elevated',
  bgSurfaceColumn: '--df-bg-surface-column',
  bgSurfaceInteractive: '--df-bg-surface-interactive',
  bgGlass: '--df-bg-glass',
  bgScrim: '--df-bg-scrim',
  borderSubtle: '--df-border-subtle',
  borderStrong: '--df-border-strong',
  textPrimary: '--df-text-primary',
  textSecondary: '--df-text-secondary',
  textMuted: '--df-text-muted',
  textDisabled: '--df-text-disabled',
  textOnBrand: '--df-text-on-brand',
  brandPrimary: '--df-brand-primary',
  brandPrimaryHover: '--df-brand-primary-hover',
  brandPrimarySubtle: '--df-brand-primary-subtle',
  brandViolet: '--df-brand-violet',
  brandVioletSubtle: '--df-brand-violet-subtle',
  brandCyan: '--df-brand-cyan',
  statusTodo: '--df-status-todo',
  statusInProgress: '--df-status-in-progress',
  statusInReview: '--df-status-in-review',
  statusDone: '--df-status-done',
  successFg: '--df-success-fg',
  successBg: '--df-success-bg',
  warningFg: '--df-warning-fg',
  warningBg: '--df-warning-bg',
  dangerFg: '--df-danger-fg',
  dangerBg: '--df-danger-bg',
  infoFg: '--df-info-fg',
  infoBg: '--df-info-bg',
  tealFg: '--df-teal-fg',
  tealBg: '--df-teal-bg',
};

export function getThemeCssVariables(
  scheme: ResolvedColorScheme,
): Record<`--${string}`, string> {
  const palette = THEME_COLORS[scheme];
  const entries = (Object.keys(COLOR_CSS_VAR_MAP) as SemanticColorKey[]).map(
    (key) => [COLOR_CSS_VAR_MAP[key], palette[key]] as const,
  );
  return Object.fromEntries(entries) as Record<`--${string}`, string>;
}

/** Label palette samples verified in `MOD-17` (`45:1507`) & Figma `Primitives`. */
export const LABEL_PALETTE_SAMPLES = [
  { name: 'Bảo mật', hex: '#6366F1', tone: 'brand' },
  { name: 'Di động', hex: '#38BDF8', tone: 'info' },
  { name: 'Cần sửa', hex: '#FB7185', tone: 'danger' },
  { name: 'Chờ kiểm tra', hex: '#34D399', tone: 'success' },
] as const;

/** 6 swatch picker semantic tokens verified in `MOD-17` (`24x24` circles). */
export const LABEL_PICKER_SWATCH_KEYS: readonly SemanticColorKey[] = [
  'brandPrimary',
  'brandViolet',
  'brandCyan',
  'statusDone',
  'warningFg',
  'dangerFg',
] as const;

export const LABEL_PRIMITIVE_PALETTE = {
  indigo: { hex: '#6366F1', darkSubtle: '#6366F129', lightSubtle: '#EEF2FF' },
  violet: { hex: '#8B5CF6', darkSubtle: '#8B5CF629', lightSubtle: '#F5F3FF' },
  sky: {
    hex: '#38BDF8',
    altHex: '#0EA5E9',
    darkSubtle: '#0EA5E929',
    lightSubtle: '#F0F9FF',
  },
  emerald: {
    hex: '#34D399',
    altHex: '#10B981',
    darkSubtle: '#10B98129',
    lightSubtle: '#ECFDF5',
  },
  amber: {
    hex: '#FBBF24',
    altHex: '#F59E0B',
    darkSubtle: '#F59E0B29',
    lightSubtle: '#FFFBEB',
  },
  rose: {
    hex: '#FB7185',
    altHex: '#F43F5E',
    darkSubtle: '#F43F5E29',
    lightSubtle: '#FFF1F2',
  },
  teal: { hex: '#2DD4BF', darkSubtle: '#14B8A629', lightSubtle: '#F0FDFA' },
} as const;

/** Signature warm Dawn Gold spotlight card tokens shared by Dark & Daylight Light (`DS-02`). */
export const DAWN_SPOTLIGHT_COLORS = {
  background: '#FFD369',
  foreground: '#222831',
  ctaBackground: '#222831',
  ctaForeground: '#FFD369',
} as const;

/** Fixed night-sky 5-color palette shared across all 4 Dawn vector scenes in both themes. */
export const DAWN_ARTWORK_PALETTE = {
  nightSky: '#161A20',
  deepRidge: '#222831',
  midSlope: '#393E46',
  peakHighlightHero: '#8996A6',
  peakHighlightState: '#8493A8',
  dawnGold: '#FFD369',
} as const;

/** Loaded Expo Google Font family identifiers (each weight maps to its own TTF to avoid synthetic bolding). */
export const FONT_FAMILIES = {
  displayBold: 'PlusJakartaSans_700Bold',
  displayExtraBold: 'PlusJakartaSans_800ExtraBold',
  sansRegular: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  sansBold: 'Inter_700Bold',
  monoRegular: 'JetBrainsMono_400Regular',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

export type TypographyVariant =
  | 'displayLarge'
  | 'displayMedium'
  | 'headingSmall'
  | 'cardTitle'
  | 'bodyMedium'
  | 'bodySmall'
  | 'labelSmall'
  | 'microCaption'
  | 'eyebrow'
  | 'monoKey'
  | 'monoCode'
  | 'triageTitle'
  | 'taskCardTitle';

export type TypographyStyle = Pick<
  TextStyle,
  'fontFamily' | 'fontSize' | 'lineHeight' | 'letterSpacing' | 'textTransform'
>;

/** All 11 Figma local text styles + 2 component-specific styles (`triageTitle`, `taskCardTitle`). */
export const TYPOGRAPHY: Record<TypographyVariant, TypographyStyle> = {
  displayLarge: {
    fontFamily: FONT_FAMILIES.displayExtraBold,
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.48,
  },
  displayMedium: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: -0.3,
  },
  headingSmall: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 17,
    lineHeight: 24,
    letterSpacing: -0.17,
  },
  cardTitle: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: -0.07,
  },
  bodyMedium: {
    fontFamily: FONT_FAMILIES.sansRegular,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0,
  },
  bodySmall: {
    fontFamily: FONT_FAMILIES.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
  },
  labelSmall: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0,
  },
  microCaption: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.11,
  },
  eyebrow: {
    fontFamily: FONT_FAMILIES.sansBold,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  monoKey: {
    fontFamily: FONT_FAMILIES.monoBold,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0,
  },
  monoCode: {
    fontFamily: FONT_FAMILIES.monoRegular,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0,
  },
  triageTitle: {
    fontFamily: FONT_FAMILIES.displayBold,
    fontSize: 27,
    lineHeight: 34,
    letterSpacing: 0,
  },
  taskCardTitle: {
    fontFamily: FONT_FAMILIES.sansSemiBold,
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: 0,
  },
};

export const SPACING = {
  0: 0,
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
} as const;

export type SpacingToken = keyof typeof SPACING;

export const RADIUS = {
  none: 0,
  micro: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export type RadiusToken = keyof typeof RADIUS;

/** Additional Figma screen-specific radii for floating bars, columns, chips, and artwork cards. */
export const COMPONENT_RADIUS = {
  pill: 10,
  chip: 11,
  switcher: 14,
  illustration: 18,
  column: 20,
  tabPill: 23,
  capsule: 27,
} as const;

export type ShadowTier = 'card' | 'floating' | 'sheet' | 'accent';

export interface ShadowSpec {
  boxShadow: string;
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
}

export const DARK_SHADOW_SPECS: Record<ShadowTier, ShadowSpec> = {
  card: {
    boxShadow: '0px 2px 8px 0px rgba(3, 7, 18, 0.28)',
    shadowColor: '#030712',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 2,
  },
  floating: {
    boxShadow: '0px 8px 20px -3px rgba(3, 7, 18, 0.44)',
    shadowColor: '#030712',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.44,
    shadowRadius: 20,
    elevation: 8,
  },
  sheet: {
    boxShadow: '0px -8px 32px 0px rgba(3, 7, 18, 0.52)',
    shadowColor: '#030712',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.52,
    shadowRadius: 32,
    elevation: 16,
  },
  accent: {
    boxShadow: '0px 4px 18px -4px rgba(99, 102, 241, 0.36)',
    shadowColor: '#6366F1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.36,
    shadowRadius: 18,
    elevation: 6,
  },
};

export const LIGHT_SHADOW_SPECS: Record<ShadowTier, ShadowSpec> = {
  card: {
    boxShadow: '0px 10px 22px -4px rgba(15, 20, 31, 0.141)',
    shadowColor: '#0F141F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 2,
  },
  floating: {
    boxShadow: '0px 8px 20px -3px rgba(15, 20, 31, 0.18)',
    shadowColor: '#0F141F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 6,
  },
  sheet: {
    boxShadow: '0px -8px 32px 0px rgba(15, 20, 31, 0.2)',
    shadowColor: '#0F141F',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 12,
  },
  accent: {
    boxShadow: '0px 4px 18px -4px rgba(119, 82, 0, 0.24)',
    shadowColor: '#775200',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 4,
  },
};

function toPlatformShadowStyle(spec: ShadowSpec): ViewStyle {
  if (process.env.EXPO_OS === 'web') {
    return {
      boxShadow: spec.boxShadow,
    };
  }
  if (process.env.EXPO_OS === 'android') {
    return {
      elevation: spec.elevation,
      shadowColor: spec.shadowColor,
    };
  }
  return {
    shadowColor: spec.shadowColor,
    shadowOffset: spec.shadowOffset,
    shadowOpacity: spec.shadowOpacity,
    shadowRadius: spec.shadowRadius,
  };
}

export type DevFlowShadows = Record<ShadowTier, ViewStyle>;

export function getShadows(scheme: ResolvedColorScheme): DevFlowShadows {
  const specs = scheme === 'dark' ? DARK_SHADOW_SPECS : LIGHT_SHADOW_SPECS;
  return {
    card: toPlatformShadowStyle(specs.card),
    floating: toPlatformShadowStyle(specs.floating),
    sheet: toPlatformShadowStyle(specs.sheet),
    accent: toPlatformShadowStyle(specs.accent),
  };
}

export const SHADOWS: Record<ResolvedColorScheme, DevFlowShadows> = {
  dark: getShadows('dark'),
  light: getShadows('light'),
};
