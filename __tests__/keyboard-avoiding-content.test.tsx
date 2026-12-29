import { act, fireEvent, render } from '@testing-library/react-native';
import { Keyboard, StyleSheet, Text, View, type KeyboardEvent } from 'react-native';

import { KeyboardAvoidingContent } from '@/components/molecules';

type MeasureFn = (
  callback: (x: number, y: number, w: number, h: number, pageX: number, pageY: number) => void,
) => void;

const SCREEN_HEIGHT = 800;
const KEYBOARD_TOP = 500;

describe('KeyboardAvoidingContent', () => {
  const listeners = new Map<string, (event: KeyboardEvent) => void>();
  let frame = { pageY: 100, height: SCREEN_HEIGHT - 100 };

  beforeEach(() => {
    listeners.clear();
    frame = { pageY: 100, height: SCREEN_HEIGHT - 100 };
    jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener as (event: KeyboardEvent) => void);
      return { remove: () => listeners.delete(name) } as unknown as ReturnType<
        typeof Keyboard.addListener
      >;
    });
  });

  afterEach(() => jest.restoreAllMocks());

  function emit(kind: 'Show' | 'Hide') {
    const name = [...listeners.keys()].find((key) => key.endsWith(kind));
    return act(async () => {
      listeners.get(name ?? '')?.({
        duration: 0,
        easing: 'keyboard',
        endCoordinates: {
          screenX: 0,
          screenY: kind === 'Show' ? KEYBOARD_TOP : SCREEN_HEIGHT,
          width: 400,
          height: kind === 'Show' ? SCREEN_HEIGHT - KEYBOARD_TOP : 0,
        },
      });
    });
  }

  async function renderContent() {
    jest
      .spyOn(View.prototype as unknown as { measure: MeasureFn }, 'measure')
      .mockImplementation((callback) => callback(0, 0, 400, frame.height, 0, frame.pageY));
    const view = await render(
      <KeyboardAvoidingContent testID="content">
        <Text>Save</Text>
      </KeyboardAvoidingContent>,
    );
    const container = () => {
      const parent = view.getByTestId('content').parent;
      if (!parent) throw new Error('container missing');
      return parent;
    };
    return {
      layout: () => fireEvent(container(), 'layout', { nativeEvent: { layout: frame } }),
      visibleBottom: () =>
        frame.pageY + frame.height - StyleSheet.flatten(container().props.style).paddingBottom,
    };
  }

  it('docks content on the keyboard and gives the space back when it closes', async () => {
    const { layout, visibleBottom } = await renderContent();
    await layout();
    expect(visibleBottom()).toBe(SCREEN_HEIGHT);

    await emit('Show');
    expect(visibleBottom()).toBe(KEYBOARD_TOP);

    await emit('Hide');
    expect(visibleBottom()).toBe(SCREEN_HEIGHT);
  });

  it('stays on the keyboard when the offline banner pushes the screen down', async () => {
    const { layout, visibleBottom } = await renderContent();
    await layout();
    await emit('Show');

    frame = { pageY: 134, height: SCREEN_HEIGHT - 134 };
    await layout();

    expect(visibleBottom()).toBe(KEYBOARD_TOP);
  });
});
