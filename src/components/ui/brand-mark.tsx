import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { useDevFlowTheme } from '@/theme/theme-provider';
import { DAWN_ARTWORK_PALETTE } from '@/theme/tokens';

export type BrandMarkSize = 'sm' | 'md' | 'lg';

export interface BrandMarkProps {
  size?: BrandMarkSize;
  transparentContainer?: boolean;
  glyphColor?: string;
  containerColor?: string;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

interface BrandMarkGeometry {
  dimension: number;
  rx: number;
  dArcPath: string;
  dStemPath: string;
  branchPath: string;
  dStrokeWidth: number;
  branchStrokeWidth: number;
  dotCx: number;
  dotCy: number;
  dotR: number;
}

const BRAND_MARK_GEOMETRY: Record<BrandMarkSize, BrandMarkGeometry> = {
  sm: {
    dimension: 32,
    rx: 8,
    dArcPath:
      'M10.75 11.875H15.625C16.5201 11.875 17.3785 12.2306 18.0115 12.8635C18.6444 13.4964 19 14.3549 19 15.25C19 16.1451 18.6444 17.0035 18.0115 17.6365C17.3785 18.2694 16.5201 18.625 15.625 18.625H14.125',
    dStemPath: 'M10.75 11.875V20.125',
    branchPath: 'M16.15 18.475L18.7 19.75',
    dStrokeWidth: 1.725,
    branchStrokeWidth: 1.5,
    dotCx: 20.125,
    dotCy: 20.125,
    dotR: 1.6875,
  },
  md: {
    dimension: 36,
    rx: 12,
    dArcPath:
      'M12.1667 13.4167H17.5834C18.5779 13.4167 19.5317 13.8118 20.235 14.515C20.9383 15.2183 21.3334 16.1721 21.3334 17.1667C21.3334 18.1612 20.9383 19.1151 20.235 19.8183C19.5317 20.5216 18.5779 20.9167 17.5834 20.9167H15.9167',
    dStemPath: 'M12.1667 13.4167V22.5833',
    branchPath: 'M18.1667 20.75L21 22.1667',
    dStrokeWidth: 1.91667,
    branchStrokeWidth: 1.66667,
    dotCx: 22.5833,
    dotCy: 22.5833,
    dotR: 1.875,
  },
  lg: {
    dimension: 48,
    rx: 12,
    dArcPath:
      'M15.8333 17.5833H23.4166C24.809 17.5833 26.1444 18.1365 27.129 19.121C28.1135 20.1056 28.6666 21.4409 28.6666 22.8333C28.6666 24.2257 28.1135 25.5611 27.129 26.5456C26.1444 27.5302 24.809 28.0833 23.4166 28.0833H21.0833',
    dStemPath: 'M15.8333 17.5833V30.4167',
    branchPath: 'M24.2333 27.85L28.2 29.8333',
    dStrokeWidth: 2.68333,
    branchStrokeWidth: 2.33333,
    dotCx: 30.4167,
    dotCy: 30.4167,
    dotR: 2.625,
  },
};

export function BrandMark({
  size = 'md',
  transparentContainer = false,
  glyphColor,
  containerColor,
  accessibilityLabel = 'DevFlow',
  testID,
  style,
}: BrandMarkProps) {
  const { colors } = useDevFlowTheme();
  const geometry = BRAND_MARK_GEOMETRY[size];
  const resolvedContainerFill =
    containerColor ?? colors.bgSurfaceInteractive;
  const resolvedGlyphFill =
    glyphColor ??
    (transparentContainer ? DAWN_ARTWORK_PALETTE.dawnGold : colors.brandPrimary);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      testID={testID ?? `brand-mark-${size}`}
      style={[
        {
          width: geometry.dimension,
          height: geometry.dimension,
        },
        style,
      ]}>
      <Svg
        width={geometry.dimension}
        height={geometry.dimension}
        viewBox={`0 0 ${geometry.dimension} ${geometry.dimension}`}
        fill="none">
        {!transparentContainer ? (
          <Rect
            width={geometry.dimension}
            height={geometry.dimension}
            rx={geometry.rx}
            fill={resolvedContainerFill}
          />
        ) : null}
        <Path
          d={geometry.dArcPath}
          stroke={resolvedGlyphFill}
          strokeWidth={geometry.dStrokeWidth}
          strokeLinecap="round"
        />
        <Path
          d={geometry.dStemPath}
          stroke={resolvedGlyphFill}
          strokeWidth={geometry.dStrokeWidth}
          strokeLinecap="round"
        />
        <Path
          d={geometry.branchPath}
          stroke={resolvedGlyphFill}
          strokeWidth={geometry.branchStrokeWidth}
          strokeLinecap="round"
        />
        <Circle
          cx={geometry.dotCx}
          cy={geometry.dotCy}
          r={geometry.dotR}
          fill={resolvedGlyphFill}
        />
      </Svg>
    </View>
  );
}
