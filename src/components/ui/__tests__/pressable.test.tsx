import { render } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Pressable, resolveTouchSlop } from '@/components/ui/pressable';

describe('resolveTouchSlop', () => {
  it('grows small controls up to the cap', () => {
    expect(resolveTouchSlop({ height: 40 })).toEqual({ top: 2, bottom: 2, left: 0, right: 0 });
    expect(resolveTouchSlop({ width: 20, height: 20 })).toEqual({
      top: 6,
      bottom: 6,
      left: 3,
      right: 3,
    });
  });

  it('adds nothing to controls that are large enough or sized by their content', () => {
    expect(resolveTouchSlop({ height: 44, width: 60 })).toBeUndefined();
    expect(resolveTouchSlop({ width: '100%' })).toBeUndefined();
    expect(resolveTouchSlop(undefined)).toBeUndefined();
  });
});

describe('Pressable', () => {
  it('applies the touch area and keeps an explicit one', async () => {
    const view = await render(
      <>
        <Pressable testID="auto" style={{ height: 32 }}>
          <Text>a</Text>
        </Pressable>
        <Pressable testID="explicit" hitSlop={20} style={{ height: 32 }}>
          <Text>b</Text>
        </Pressable>
      </>,
    );
    expect(view.getByTestId('auto').props.hitSlop).toEqual({ top: 6, bottom: 6, left: 0, right: 0 });
    expect(view.getByTestId('explicit').props.hitSlop).toBe(20);
  });
});
