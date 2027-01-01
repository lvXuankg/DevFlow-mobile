import '@testing-library/react-native';
import type { ReactNode } from 'react';

jest.mock(
  '@react-native-async-storage/async-storage',
  () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('react-native-safe-area-context', () => {
  const mockSafeAreaContext = require('react-native-safe-area-context/jest/mock');
  return mockSafeAreaContext.default ?? mockSafeAreaContext;
});

jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));

jest.mock('react-native-reanimated', () => {
  const ReactLib = require('react');
  const {
    FlatList,
    Image,
    ScrollView,
    Text,
    View,
  } = require('react-native');

  const createLayoutAnimationMock = () => {
    const chain: Record<string, (...args: unknown[]) => unknown> = {};
    const self = () => chain;
    chain.duration = self;
    chain.delay = self;
    chain.springify = self;
    chain.damping = self;
    chain.stiffness = self;
    chain.mass = self;
    chain.easing = self;
    chain.withInitialValues = self;
    chain.withCallback = self;
    chain.reduceMotion = self;
    return chain;
  };

  const Animated = {
    View,
    Text,
    Image,
    ScrollView,
    FlatList,
    createAnimatedComponent: (Component: unknown) => Component,
    call: () => {},
  };

  const withTiming = (
    toValue: unknown,
    _config?: unknown,
    callback?: (finished?: boolean) => void,
  ) => {
    callback?.(true);
    return toValue;
  };

  const withSpring = (
    toValue: unknown,
    _config?: unknown,
    callback?: (finished?: boolean) => void,
  ) => {
    callback?.(true);
    return toValue;
  };

  const withDecay = (
    config?: { clamp?: [number, number] },
    callback?: (finished?: boolean) => void,
  ) => {
    callback?.(true);
    return config?.clamp?.[1] ?? 0;
  };

  return {
    __esModule: true,
    default: Animated,
    ...Animated,
    useSharedValue: <T,>(initial: T) => {
      const [shared] = ReactLib.useState(() => {
        const box = {
          value: initial,
          get: () => box.value,
          set: (next: T) => {
            box.value = next;
          },
        };
        return box;
      });
      return shared;
    },
    useAnimatedStyle: (updater: () => Record<string, unknown>) => updater(),
    useAnimatedProps: (updater: () => Record<string, unknown>) => updater(),
    useDerivedValue: <T,>(updater: () => T) => ({ value: updater() }),
    useAnimatedReaction: jest.fn(),
    useAnimatedRef: () => ReactLib.useRef(null),
    useAnimatedScrollHandler: () => jest.fn(),
    useReducedMotion: () => false,
    withTiming,
    withSpring,
    withDecay,
    withDelay: (_delayMs: number, animation: unknown) => animation,
    withRepeat: (animation: unknown) => animation,
    withSequence: (...animations: unknown[]) => animations[animations.length - 1],
    cancelAnimation: jest.fn(),
    interpolate: (value: number, input: number[], output: number[]) => {
      if (input.length < 2 || output.length < 2) {
        return output[0] ?? value;
      }
      if (value <= input[0]) {
        return output[0];
      }
      if (value >= input[input.length - 1]) {
        return output[output.length - 1];
      }
      const ratio = (value - input[0]) / (input[input.length - 1] - input[0]);
      return output[0] + ratio * (output[output.length - 1] - output[0]);
    },
    interpolateColor: (value: number, input: number[], output: string[]) => {
      if (value <= input[0]) {
        return output[0];
      }
      return output[output.length - 1];
    },
    Extrapolation: {
      CLAMP: 'clamp',
      EXTEND: 'extend',
      IDENTITY: 'identity',
    },
    Easing: {
      linear: (t: number) => t,
      ease: (t: number) => t,
      quad: (t: number) => t * t,
      cubic: (t: number) => t * t * t,
      bezier: () => (t: number) => t,
      in: (fn: (t: number) => number) => fn,
      out: (fn: (t: number) => number) => fn,
      inOut: (fn: (t: number) => number) => fn,
    },
    FadeIn: createLayoutAnimationMock(),
    FadeOut: createLayoutAnimationMock(),
    FadeInDown: createLayoutAnimationMock(),
    FadeOutDown: createLayoutAnimationMock(),
    FadeInUp: createLayoutAnimationMock(),
    FadeOutUp: createLayoutAnimationMock(),
    SlideInDown: createLayoutAnimationMock(),
    SlideOutDown: createLayoutAnimationMock(),
    SlideInUp: createLayoutAnimationMock(),
    SlideOutUp: createLayoutAnimationMock(),
    Layout: createLayoutAnimationMock(),
    LinearTransition: createLayoutAnimationMock(),
    runOnJS: (fn: (...args: unknown[]) => unknown) => fn,
    runOnUI: (fn: (...args: unknown[]) => unknown) => fn,
    measure: jest.fn(() => null),
  };
});

jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  // Every builder method returns the gesture itself, like the real chainable API.
  const createGestureMock = (): object => {
    const gesture: object = new Proxy({}, { get: () => () => gesture });
    return gesture;
  };
  return {
    GestureHandlerRootView: View,
    GestureDetector: ({ children }: { children?: ReactNode }) => children ?? null,
    Gesture: {
      Pan: createGestureMock,
      Tap: createGestureMock,
      Pinch: createGestureMock,
      LongPress: createGestureMock,
      Native: createGestureMock,
      Simultaneous: createGestureMock,
      Race: createGestureMock,
      Exclusive: createGestureMock,
    },
    Directions: {},
    State: {},
    PanGestureHandler: View,
    TapGestureHandler: View,
    LongPressGestureHandler: View,
    ScrollView: View,
    FlatList: View,
    TouchableOpacity: View,
  };
});

jest.mock('react-native-svg', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');

  const createSvgMock = (name: string) => {
    const MockSvgComponent = ReactLib.forwardRef(
      (props: Record<string, unknown>, ref: unknown) =>
        ReactLib.createElement(View, { ...props, ref, accessibilityLabel: props.accessibilityLabel ?? name }),
    );
    MockSvgComponent.displayName = name;
    return MockSvgComponent;
  };

  const Svg = createSvgMock('Svg');

  return {
    __esModule: true,
    default: Svg,
    Svg,
    Circle: createSvgMock('Circle'),
    ClipPath: createSvgMock('ClipPath'),
    Defs: createSvgMock('Defs'),
    Ellipse: createSvgMock('Ellipse'),
    G: createSvgMock('G'),
    Line: createSvgMock('Line'),
    LinearGradient: createSvgMock('LinearGradient'),
    Mask: createSvgMock('Mask'),
    Path: createSvgMock('Path'),
    Polygon: createSvgMock('Polygon'),
    Polyline: createSvgMock('Polyline'),
    RadialGradient: createSvgMock('RadialGradient'),
    Rect: createSvgMock('Rect'),
    Stop: createSvgMock('Stop'),
    Symbol: createSvgMock('Symbol'),
    Text: createSvgMock('SvgText'),
    TSpan: createSvgMock('TSpan'),
    Use: createSvgMock('Use'),
  };
});

jest.mock('lucide-react-native', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');

  return new Proxy(
    {},
    {
      get: (_target, prop: string) => {
        if (prop === '__esModule') {
          return true;
        }
        const IconComponent = ReactLib.forwardRef(
          (props: Record<string, unknown>, ref: unknown) =>
            ReactLib.createElement(View, {
              ...props,
              ref,
              testID: props.testID ?? `lucide-icon-${String(prop)}`,
            }),
        );
        IconComponent.displayName = `Lucide(${String(prop)})`;
        return IconComponent;
      },
    },
  );
});

jest.mock('expo-font', () => ({
  useFonts: jest.fn(() => [true, null]),
  loadAsync: jest.fn(async () => undefined),
  isLoaded: jest.fn(() => true),
  isLoading: jest.fn(() => false),
  processFontFamily: jest.fn((name: string | null | undefined) => name ?? null),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
    Soft: 'soft',
    Rigid: 'rigid',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
}));

jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => store.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      store.delete(key);
    }),
    isAvailableAsync: jest.fn(async () => true),
    __clearStore: () => store.clear(),
  };
});

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(async () => true),
  hideAsync: jest.fn(async () => true),
  setOptions: jest.fn(),
}));

jest.mock('expo-system-ui', () => ({
  setBackgroundColorAsync: jest.fn(async () => undefined),
  getBackgroundColorAsync: jest.fn(async () => null),
}));

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn(async () => ({
    isConnected: true,
    isInternetReachable: true,
    type: 'wifi',
  })),
  useNetInfo: jest.fn(() => ({
    isConnected: true,
    isInternetReachable: true,
    type: 'wifi',
  })),
}));

jest.mock('nativewind', () => {
  const ReactLib = require('react');
  const { Appearance, useColorScheme } = require('react-native');

  return {
    __esModule: true,
    VariableContextProvider: ({ children }: { children?: ReactNode }) =>
      ReactLib.createElement(ReactLib.Fragment, null, children),
    vars: jest.fn((variables: Record<string, string | number>) => variables),
    styled: jest.fn((component: unknown) => component),
    useCssElement: jest.fn((component: unknown, props: Record<string, unknown>) =>
      ReactLib.createElement(component, props),
    ),
    useUnstableNativeVariable: jest.fn(() => undefined),
    useColorScheme: () => ({
      colorScheme: useColorScheme() ?? 'light',
      setColorScheme: (scheme: 'light' | 'dark' | 'system') => {
        Appearance.setColorScheme(scheme === 'system' ? null : scheme);
      },
      toggleColorScheme: () => {
        const current = Appearance.getColorScheme();
        Appearance.setColorScheme(current === 'dark' ? 'light' : 'dark');
      },
    }),
  };
});

jest.mock('react-native-css', () => {
  const ReactLib = require('react');
  return {
    __esModule: true,
    VariableContextProvider: ({ children }: { children?: ReactNode }) =>
      ReactLib.createElement(ReactLib.Fragment, null, children),
    vars: jest.fn((variables: Record<string, string | number>) => variables),
    styled: jest.fn((component: unknown) => component),
    useCssElement: jest.fn((component: unknown, props: Record<string, unknown>) =>
      ReactLib.createElement(component, props),
    ),
    useUnstableNativeVariable: jest.fn(() => undefined),
  };
});

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => true),
  supportedAuthenticationTypesAsync: jest.fn(async () => [1, 2]),
  isEnrolledAsync: jest.fn(async () => true),
  getEnrolledLevelAsync: jest.fn(async () => 3),
  authenticateAsync: jest.fn(async () => ({ success: true })),
  cancelAuthenticate: jest.fn(async () => undefined),
  AuthenticationType: {
    FINGERPRINT: 1,
    FACIAL_RECOGNITION: 2,
    IRIS: 3,
  },
  SecurityLevel: {
    NONE: 0,
    SECRET: 1,
    BIOMETRIC: 2,
    BIOMETRIC_WEAK: 2,
    BIOMETRIC_STRONG: 3,
  },
}));

jest.mock('expo-crypto', () => {
  const nodeCrypto = require('node:crypto');

  const fillBytes = (byteCount: number) => {
    const buffer = nodeCrypto.randomBytes(byteCount);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  };

  const mapAlgorithm = (algorithm: string) => {
    switch (algorithm) {
      case 'SHA-1':
        return 'sha1';
      case 'SHA-384':
        return 'sha384';
      case 'SHA-512':
        return 'sha512';
      case 'MD5':
        return 'md5';
      default:
        return 'sha256';
    }
  };

  return {
    CryptoDigestAlgorithm: {
      SHA1: 'SHA-1',
      SHA256: 'SHA-256',
      SHA384: 'SHA-384',
      SHA512: 'SHA-512',
      MD2: 'MD2',
      MD4: 'MD4',
      MD5: 'MD5',
    },
    CryptoEncoding: {
      HEX: 'hex',
      BASE64: 'base64',
    },
    getRandomBytes: jest.fn((byteCount: number) => fillBytes(byteCount)),
    getRandomBytesAsync: jest.fn(async (byteCount: number) => fillBytes(byteCount)),
    getRandomValues: jest.fn(<T extends ArrayBufferView>(typedArray: T): T => {
      const view = new Uint8Array(
        typedArray.buffer,
        typedArray.byteOffset,
        typedArray.byteLength,
      );
      nodeCrypto.randomFillSync(view);
      return typedArray;
    }),
    randomUUID: jest.fn(() => nodeCrypto.randomUUID()),
    digestStringAsync: jest.fn(
      async (
        algorithm: string,
        data: string,
        options?: { encoding?: 'hex' | 'base64' },
      ) => {
        const encoding = options?.encoding === 'base64' ? 'base64' : 'hex';
        return nodeCrypto.createHash(mapAlgorithm(algorithm)).update(data, 'utf8').digest(encoding);
      },
    ),
    digest: jest.fn(async (algorithm: string, data: ArrayBuffer | ArrayBufferView) => {
      const bytes = ArrayBuffer.isView(data)
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : new Uint8Array(data);
      const out = nodeCrypto.createHash(mapAlgorithm(algorithm)).update(bytes).digest();
      return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
    }),
  };
});

jest.mock('expo-notifications', () => {
  const createSubscription = () => ({ remove: jest.fn() });
  return {
    AndroidImportance: {
      UNKNOWN: 0,
      UNSPECIFIED: 1,
      NONE: 2,
      MIN: 3,
      LOW: 4,
      DEFAULT: 5,
      HIGH: 6,
      MAX: 7,
    },
    AndroidNotificationVisibility: {
      UNKNOWN: 0,
      PUBLIC: 1,
      PRIVATE: 2,
      SECRET: 3,
    },
    IosAuthorizationStatus: {
      NOT_DETERMINED: 0,
      DENIED: 1,
      AUTHORIZED: 2,
      PROVISIONAL: 3,
      EPHEMERAL: 4,
    },
    setNotificationHandler: jest.fn(),
    getPermissionsAsync: jest.fn(async () => ({
      status: 'granted',
      granted: true,
      canAskAgain: true,
      expires: 'never',
    })),
    requestPermissionsAsync: jest.fn(async () => ({
      status: 'granted',
      granted: true,
      canAskAgain: true,
      expires: 'never',
    })),
    getExpoPushTokenAsync: jest.fn(async () => ({
      type: 'expo',
      data: 'ExponentPushToken[mock-token-123456]',
    })),
    getDevicePushTokenAsync: jest.fn(async () => ({
      type: 'fcm',
      data: 'mock-device-token',
    })),
    getNotificationChannelsAsync: jest.fn(async () => []),
    getNotificationChannelAsync: jest.fn(async () => null),
    setNotificationChannelAsync: jest.fn(async () => null),
    deleteNotificationChannelAsync: jest.fn(async () => undefined),
    getBadgeCountAsync: jest.fn(async () => 0),
    setBadgeCountAsync: jest.fn(async () => true),
    dismissNotificationAsync: jest.fn(async () => undefined),
    dismissAllNotificationsAsync: jest.fn(async () => undefined),
    scheduleNotificationAsync: jest.fn(async () => 'mock-notification-id'),
    cancelScheduledNotificationAsync: jest.fn(async () => undefined),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
    addNotificationReceivedListener: jest.fn(() => createSubscription()),
    addNotificationResponseReceivedListener: jest.fn(() => createSubscription()),
    useLastNotificationResponse: jest.fn(() => null),
  };
});

jest.mock('react-native-webview', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');

  const WebView = ReactLib.forwardRef(
    (props: Record<string, unknown>, ref: unknown) =>
      ReactLib.createElement(View, {
        ...props,
        ref,
        testID: props.testID ?? 'mock-webview',
      }),
  );
  WebView.displayName = 'WebView';

  return {
    __esModule: true,
    default: WebView,
    WebView,
  };
});
