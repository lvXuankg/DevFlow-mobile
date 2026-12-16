import { render } from '@testing-library/react-native';
import { StyleSheet, View } from 'react-native';

import {
  DAWN_ILLUSTRATION_PALETTE,
  DawnEmailSent,
  DawnFirstBoard,
  DawnHeroArtwork,
  DawnOffline,
} from '@/components/illustrations';

interface SerializedNode {
  type?: string;
  props?: Record<string, unknown>;
  children?: (SerializedNode | string)[] | null;
}

function collectNodes(
  node: SerializedNode | string | null | undefined,
  predicate: (item: SerializedNode) => boolean,
  acc: SerializedNode[] = [],
): SerializedNode[] {
  if (!node || typeof node === 'string') {
    return acc;
  }
  if (predicate(node)) {
    acc.push(node);
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      collectNodes(child, predicate, acc);
    }
  }
  return acc;
}

describe('DevFlow Dawn SVG Illustrations', () => {
  it('exports the verified DevFlow Dawn 5-color illustration palette', () => {
    expect(DAWN_ILLUSTRATION_PALETTE).toEqual({
      sky: '#161A20',
      deepRidge: '#222831',
      midSlope: '#393E46',
      heroPeak: '#8996A6',
      statePeak: '#8493A8',
      dawnGold: '#FFD369',
    });
  });

  describe('DawnHeroArtwork (60:3811)', () => {
    it('renders default full-bleed hero with exact viewBox, 17 paths, and Vietnamese a11y label', async () => {
      const screen = await render(<DawnHeroArtwork testID="dawn-hero" />);

      const container = screen.getByRole('image', {
        name: /Minh họa bình minh DevFlow/,
      });
      expect(container).toBeOnTheScreen();

      const flatStyle = StyleSheet.flatten(container.props.style);
      expect(flatStyle).toMatchObject({
        width: '100%',
        aspectRatio: 780 / 360,
        borderRadius: 0,
        overflow: 'hidden',
        backgroundColor: '#161A20',
      });

      const svg = screen.getByTestId('dawn-hero-svg', { includeHiddenElements: true });
      expect(svg.props.viewBox).toBe('0 0 780 360');
      expect(svg.props.preserveAspectRatio).toBe('xMidYMid slice');
      expect(svg.props.accessibilityElementsHidden).toBe(true);
      expect(svg.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(svg.props['aria-hidden']).toBeUndefined();

      const tree = screen.toJSON() as SerializedNode | null;
      const paths = collectNodes(tree, (n) => n.props?.accessibilityLabel === 'Path');
      expect(paths).toHaveLength(17);

      const fills = new Set(paths.map((p) => p.props?.fill).filter(Boolean));
      expect(fills).toEqual(new Set(['#161A20', '#222831', '#393E46', '#8996A6', '#FFD369']));

      const gradients = collectNodes(
        tree,
        (n) => n.props?.accessibilityLabel === 'LinearGradient',
      );
      expect(gradients).toHaveLength(0);
    });

    it('supports custom dimensions, rounded card framing, custom a11y label, and left/bottom fade masks', async () => {
      const screen = await render(
        <DawnHeroArtwork
          width={387}
          height={179}
          borderRadius={18}
          preserveAspectRatio="xMidYMid meet"
          fade="left"
          accessibilityLabel="Ảnh nền đăng nhập DevFlow"
          testID="dawn-hero-framed"
          style={{ marginBottom: 12 }}
        />,
      );

      const container = screen.getByRole('image', { name: 'Ảnh nền đăng nhập DevFlow' });
      const flatStyle = StyleSheet.flatten(container.props.style);
      expect(flatStyle).toMatchObject({
        width: 387,
        height: 179,
        borderRadius: 18,
        marginBottom: 12,
        backgroundColor: '#161A20',
      });
      expect(flatStyle.aspectRatio).toBeUndefined();

      const svg = screen.getByTestId('dawn-hero-framed-svg', { includeHiddenElements: true });
      expect(svg.props.preserveAspectRatio).toBe('xMidYMid meet');

      const leftFadeTree = screen.toJSON() as SerializedNode | null;
      const leftGradients = collectNodes(
        leftFadeTree,
        (n) => n.props?.accessibilityLabel === 'LinearGradient',
      );
      expect(leftGradients).toHaveLength(1);
      expect(leftGradients[0].props).toMatchObject({ x1: '0', y1: '0', x2: '1', y2: '0' });

      await screen.rerender(
        <DawnHeroArtwork fade="bottom" testID="dawn-hero-framed" />,
      );
      const bottomFadeTree = screen.toJSON() as SerializedNode | null;
      const bottomGradients = collectNodes(
        bottomFadeTree,
        (n) => n.props?.accessibilityLabel === 'LinearGradient',
      );
      expect(bottomGradients).toHaveLength(1);
      expect(bottomGradients[0].props).toMatchObject({ x1: '0', y1: '0', x2: '0', y2: '1' });
    });
  });

  describe('DawnEmailSent (76:1646)', () => {
    it('renders default rounded card with exact viewBox, 18 paths, and stroked flight trail', async () => {
      const screen = await render(<DawnEmailSent testID="dawn-email" />);

      const container = screen.getByRole('image', {
        name: /Minh họa thư đã gửi/,
      });
      expect(container).toBeOnTheScreen();

      const flatStyle = StyleSheet.flatten(container.props.style);
      expect(flatStyle).toMatchObject({
        width: '100%',
        aspectRatio: 465 / 240,
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: '#161A20',
      });

      const svg = screen.getByTestId('dawn-email-svg', { includeHiddenElements: true });
      expect(svg.props.viewBox).toBe('0 0 465 240');
      expect(svg.props.accessibilityElementsHidden).toBe(true);
      expect(svg.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(svg.props['aria-hidden']).toBeUndefined();

      const tree = screen.toJSON() as SerializedNode | null;
      const paths = collectNodes(tree, (n) => n.props?.accessibilityLabel === 'Path');
      expect(paths).toHaveLength(18);

      const strokedPaths = paths.filter((p) => p.props?.stroke !== undefined);
      expect(strokedPaths).toHaveLength(2);
      expect(strokedPaths[0].props).toMatchObject({ stroke: '#FFD369', strokeWidth: 2.25 });
      expect(strokedPaths[1].props).toMatchObject({ stroke: '#161A20', strokeWidth: 1.5 });
    });

    it('supports full-bleed borderRadius={0}, custom dimensions, and custom accessibilityLabel', async () => {
      const screen = await render(
        <DawnEmailSent
          width={320}
          height={165}
          borderRadius={0}
          accessibilityLabel="Email xác minh đã được gửi"
          testID="dawn-email-custom"
        />,
      );

      const container = screen.getByLabelText('Email xác minh đã được gửi');
      const flatStyle = StyleSheet.flatten(container.props.style);
      expect(flatStyle).toMatchObject({
        width: 320,
        height: 165,
        borderRadius: 0,
      });
    });
  });

  describe('DawnFirstBoard (76:1673)', () => {
    it('renders default rounded card with exact viewBox, 19 paths, and golden summit flagpole', async () => {
      const screen = await render(<DawnFirstBoard testID="dawn-board" />);

      const container = screen.getByRole('image', {
        name: /Minh họa bảng việc đầu tiên/,
      });
      expect(container).toBeOnTheScreen();

      const flatStyle = StyleSheet.flatten(container.props.style);
      expect(flatStyle).toMatchObject({
        width: '100%',
        aspectRatio: 465 / 240,
        borderRadius: 18,
        backgroundColor: '#161A20',
      });

      const svg = screen.getByTestId('dawn-board-svg', { includeHiddenElements: true });
      expect(svg.props.viewBox).toBe('0 0 465 240');
      expect(svg.props.accessibilityElementsHidden).toBe(true);
      expect(svg.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(svg.props['aria-hidden']).toBeUndefined();

      const tree = screen.toJSON() as SerializedNode | null;
      const paths = collectNodes(tree, (n) => n.props?.accessibilityLabel === 'Path');
      expect(paths).toHaveLength(19);

      const flagpole = paths.find((p) => p.props?.stroke === '#FFD369');
      expect(flagpole?.props).toMatchObject({
        stroke: '#FFD369',
        strokeWidth: 2.25,
        strokeLinecap: 'square',
      });
    });

    it('supports custom width, height, borderRadius, and accessibilityLabel', async () => {
      const screen = await render(
        <DawnFirstBoard
          width="80%"
          height={160}
          borderRadius={12}
          accessibilityLabel="Bắt đầu tạo bảng đầu tiên"
        />,
      );

      const container = screen.getByRole('image', { name: 'Bắt đầu tạo bảng đầu tiên' });
      const flatStyle = StyleSheet.flatten(container.props.style);
      expect(flatStyle).toMatchObject({
        width: '80%',
        height: 160,
        borderRadius: 12,
      });
    });
  });

  describe('DawnOffline (76:1703)', () => {
    it('renders default rounded card with exact viewBox, 24 paths, radio masts, and broken link dashes', async () => {
      const screen = await render(<DawnOffline testID="dawn-offline" />);

      const container = screen.getByRole('image', {
        name: /Minh họa mất kết nối/,
      });
      expect(container).toBeOnTheScreen();

      const flatStyle = StyleSheet.flatten(container.props.style);
      expect(flatStyle).toMatchObject({
        width: '100%',
        aspectRatio: 465 / 240,
        borderRadius: 18,
        backgroundColor: '#161A20',
      });

      const svg = screen.getByTestId('dawn-offline-svg', { includeHiddenElements: true });
      expect(svg.props.viewBox).toBe('0 0 465 240');
      expect(svg.props.accessibilityElementsHidden).toBe(true);
      expect(svg.props.importantForAccessibility).toBe('no-hide-descendants');
      expect(svg.props['aria-hidden']).toBeUndefined();

      const tree = screen.toJSON() as SerializedNode | null;
      const paths = collectNodes(tree, (n) => n.props?.accessibilityLabel === 'Path');
      expect(paths).toHaveLength(24);

      const brokenDashes = paths.filter(
        (p) => p.props?.stroke === '#FFD369' && p.props?.strokeWidth === 3.75,
      );
      expect(brokenDashes).toHaveLength(3);

      const broadcastArcs = paths.filter(
        (p) =>
          p.props?.stroke === '#FFD369' &&
          p.props?.strokeWidth === 1.875 &&
          p.props?.strokeLinecap === 'round',
      );
      expect(broadcastArcs).toHaveLength(2);

      const radioMasts = paths.filter(
        (p) => p.props?.stroke === '#8493A8' && p.props?.strokeWidth === 1.5,
      );
      expect(radioMasts).toHaveLength(2);
    });

    it('matches DS-04 Offline framing (358x150, borderRadius=18) and custom a11y label', async () => {
      const screen = await render(
        <DawnOffline
          width={358}
          height={150}
          borderRadius={18}
          accessibilityLabel="Không có kết nối mạng"
          testID="dawn-offline-ds04"
        />,
      );

      const container = screen.getByRole('image', { name: 'Không có kết nối mạng' });
      const flatStyle = StyleSheet.flatten(container.props.style);
      expect(flatStyle).toMatchObject({
        width: 358,
        height: 150,
        borderRadius: 18,
        overflow: 'hidden',
        backgroundColor: '#161A20',
      });
    });
  });

  it('generates distinct ClipPath IDs when multiple illustrations mount together', async () => {
    const screen = await render(
      <View>
        <DawnHeroArtwork />
        <DawnHeroArtwork />
        <DawnEmailSent />
        <DawnFirstBoard />
        <DawnOffline />
      </View>,
    );

    const tree = screen.toJSON() as SerializedNode | null;
    const clipPaths = collectNodes(tree, (n) => n.props?.accessibilityLabel === 'ClipPath');
    expect(clipPaths).toHaveLength(5);

    const ids = clipPaths.map((c) => c.props?.id);
    expect(new Set(ids).size).toBe(5);
    for (const id of ids) {
      expect(typeof id).toBe('string');
      expect(id).toMatch(/^[a-zA-Z0-9_-]+$/);
    }
  });
});
