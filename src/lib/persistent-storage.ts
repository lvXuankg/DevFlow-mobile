import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * `true` while Expo Router statically renders web routes in Node (`expo export --platform web`),
 * where AsyncStorage's web backend would touch the missing `window.localStorage`.
 */
function isServerRender(): boolean {
  return process.env.EXPO_OS === 'web' && typeof window === 'undefined';
}

/**
 * AsyncStorage facade for persisted stores / query cache: delegates at call time
 * (so test spies still observe writes) and becomes a no-op during static web rendering.
 */
export const persistentStorage = {
  getItem: (key: string): Promise<string | null> =>
    isServerRender() ? Promise.resolve(null) : AsyncStorage.getItem(key),
  setItem: (key: string, value: string): Promise<void> =>
    isServerRender() ? Promise.resolve() : AsyncStorage.setItem(key, value),
  removeItem: (key: string): Promise<void> =>
    isServerRender() ? Promise.resolve() : AsyncStorage.removeItem(key),
};
