import { act, renderHook } from '@testing-library/react-native';

import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { useStableCallback } from '@/hooks/use-stable-callback';

describe('useStableCallback', () => {
  it('keeps its identity and runs the latest callback', async () => {
    const first = jest.fn();
    const second = jest.fn();
    const { result, rerender } = await renderHook(
      ({ callback }: { callback: (value: number) => void }) => useStableCallback(callback),
      { initialProps: { callback: first } },
    );
    const initial = result.current;

    await rerender({ callback: second });
    result.current(7);

    expect(result.current).toBe(initial);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(7);
  });
});

describe('usePullRefresh', () => {
  it('ignores background refetches and spins for a pull until it finishes', async () => {
    const refresh = jest.fn();
    const { result, rerender } = await renderHook(
      ({ isFetching }: { isFetching: boolean }) => usePullRefresh(isFetching, refresh),
      { initialProps: { isFetching: true } },
    );
    expect(result.current.refreshing).toBe(false);

    await rerender({ isFetching: false });
    await act(async () => result.current.onRefresh());
    expect(refresh).toHaveBeenCalledTimes(1);

    await rerender({ isFetching: true });
    expect(result.current.refreshing).toBe(true);
    await rerender({ isFetching: false });
    await rerender({ isFetching: true });
    expect(result.current.refreshing).toBe(false);
  });
});
