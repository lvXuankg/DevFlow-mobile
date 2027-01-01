import { act, render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { shouldDismissSheet } from '@/components/molecules/bottom-sheet-shell';
import { resolveSwipeStep, SwipeNavigator } from '@/components/molecules/swipe-navigator';
import { shouldSwipeBack, SwipeBackLayout } from '@/components/shell/swipe-back-layout';

interface PanEvent {
  translationX: number;
  velocityX: number;
}

interface RecordedPan {
  calls: Record<string, unknown[]>;
}

const mockPans: RecordedPan[] = [];

// Records the builder calls so a test can finish a drag the way the native side would.
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children?: unknown }) => children ?? null,
  Gesture: {
    Pan: () => {
      const calls: Record<string, unknown[]> = {};
      const gesture: object = new Proxy(
        {},
        {
          get: (_target, name: string) => (...args: unknown[]) => {
            calls[name] = args;
            return gesture;
          },
        },
      );
      mockPans.push({ calls });
      return gesture;
    },
  },
}));

const latestPan = () => mockPans[mockPans.length - 1];
const release = (event: PanEvent) => {
  const onEnd = latestPan().calls.onEnd[0] as (value: PanEvent) => void;
  return act(async () => onEnd(event));
};

beforeEach(() => {
  mockPans.length = 0;
});

describe('resolveSwipeStep', () => {
  it('moves after a long drag or a short flick', () => {
    expect(resolveSwipeStep(-80, 0, true, true)).toBe(1);
    expect(resolveSwipeStep(80, 0, true, true)).toBe(-1);
    expect(resolveSwipeStep(-25, -900, true, true)).toBe(1);
  });

  it('stays for a short drag, a reversed flick, or a missing neighbour', () => {
    expect(resolveSwipeStep(-30, -100, true, true)).toBe(0);
    expect(resolveSwipeStep(-25, 900, true, true)).toBe(0);
    expect(resolveSwipeStep(-80, 0, true, false)).toBe(0);
    expect(resolveSwipeStep(80, 0, false, true)).toBe(0);
  });
});

describe('shouldSwipeBack', () => {
  it('only accepts rightward drags that are long or fast enough', () => {
    expect(shouldSwipeBack(90, 0)).toBe(true);
    expect(shouldSwipeBack(30, 900)).toBe(true);
    expect(shouldSwipeBack(30, 100)).toBe(false);
    expect(shouldSwipeBack(-90, -900)).toBe(false);
  });
});

describe('shouldDismissSheet', () => {
  it('closes on a long or fast downward drag', () => {
    expect(shouldDismissSheet(120, 0, 800)).toBe(true);
    expect(shouldDismissSheet(20, 1200, 800)).toBe(true);
    expect(shouldDismissSheet(60, 100, 800)).toBe(false);
    expect(shouldDismissSheet(-200, -1500, 800)).toBe(false);
  });

  it('needs a shorter drag for a short sheet', () => {
    expect(shouldDismissSheet(80, 0, 200)).toBe(true);
  });
});

describe('SwipeNavigator', () => {
  it('moves to the neighbour of the current index', async () => {
    const onIndexChange = jest.fn();
    await render(
      <SwipeNavigator index={1} count={3} onIndexChange={onIndexChange}>
        <Text>body</Text>
      </SwipeNavigator>,
    );

    await release({ translationX: -90, velocityX: 0 });
    expect(onIndexChange).toHaveBeenLastCalledWith(2);
    await release({ translationX: 90, velocityX: 0 });
    expect(onIndexChange).toHaveBeenLastCalledWith(0);
  });

  it('leaves the blocked direction free for an outer gesture at the first position', async () => {
    await render(
      <SwipeNavigator index={0} count={3} onIndexChange={jest.fn()}>
        <Text>body</Text>
      </SwipeNavigator>,
    );
    const { activeOffsetX, failOffsetX } = latestPan().calls;
    expect(activeOffsetX[0]).toBeLessThan(0);
    expect(failOffsetX[0]).toBeGreaterThan(0);
  });

  it('turns the gesture off when there is nowhere to go', async () => {
    await render(
      <SwipeNavigator index={0} count={1} onIndexChange={jest.fn()}>
        <Text>body</Text>
      </SwipeNavigator>,
    );
    expect(latestPan().calls.enabled[0]).toBe(false);
  });
});

describe('SwipeBackLayout', () => {
  const routes = [{ key: 'root' }, { key: 'pushed' }];

  it('goes back from a pushed screen', async () => {
    const goBack = jest.fn();
    await render(
      <SwipeBackLayout navigation={{ getState: () => ({ routes }), goBack }} route={routes[1]}>
        <Text>pushed</Text>
      </SwipeBackLayout>,
    );

    expect(latestPan().calls.enabled[0]).toBe(true);
    await release({ translationX: 20, velocityX: 0 });
    expect(goBack).not.toHaveBeenCalled();
    await release({ translationX: 120, velocityX: 0 });
    expect(goBack).toHaveBeenCalledTimes(1);
  });

  it('keeps the gesture off on the first screen of a stack', async () => {
    const view = await render(
      <SwipeBackLayout
        navigation={{ getState: () => ({ routes }), goBack: jest.fn() }}
        route={routes[0]}>
        <Text>root</Text>
      </SwipeBackLayout>,
    );
    expect(view.getByText('root')).toBeTruthy();
    expect(latestPan().calls.enabled[0]).toBe(false);
  });
});
