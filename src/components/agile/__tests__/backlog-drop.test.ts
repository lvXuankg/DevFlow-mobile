import { resolveDropIndex, resolveDropOffset } from '@/components/agile/backlog-reorder-list';

const HEIGHTS = [100, 60, 140, 80];
const GAP = 10;

describe('resolveDropIndex', () => {
  it('moves past a neighbour once half of it is crossed', () => {
    expect(resolveDropIndex(HEIGHTS, 0, 30, GAP)).toBe(0);
    expect(resolveDropIndex(HEIGHTS, 0, 40, GAP)).toBe(1);
    expect(resolveDropIndex(HEIGHTS, 3, -80, GAP)).toBe(2);
  });

  it('stops at both ends of the list', () => {
    expect(resolveDropIndex(HEIGHTS, 1, 5000, GAP)).toBe(3);
    expect(resolveDropIndex(HEIGHTS, 2, -5000, GAP)).toBe(0);
  });
});

describe('resolveDropOffset', () => {
  it('sums the heights of the cards stepped over', () => {
    expect(resolveDropOffset(HEIGHTS, 0, 2, GAP)).toBe(220);
    expect(resolveDropOffset(HEIGHTS, 3, 1, GAP)).toBe(-220);
    expect(resolveDropOffset(HEIGHTS, 2, 2, GAP)).toBe(0);
  });
});
