import * as SecureStore from 'expo-secure-store';

const ACCESS_TOKEN_KEY = 'devflow_access_token';
const REFRESH_TOKEN_KEY = 'devflow_refresh_token';

export interface StoredTokens {
  accessToken: string | null;
  refreshToken: string | null;
}

const isWeb = process.env.EXPO_OS === 'web';

async function getItem(key: string): Promise<string | null> {
  if (isWeb) {
    try {
      return typeof globalThis.localStorage !== 'undefined'
        ? globalThis.localStorage.getItem(key)
        : null;
    } catch {
      return null;
    }
  }
  return SecureStore.getItemAsync(key);
}

async function setItem(key: string, value: string): Promise<void> {
  if (isWeb) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      // Ignore storage quota / private mode failures on web
    }
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function deleteItem(key: string): Promise<void> {
  if (isWeb) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      // Ignore storage errors on web
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const tokenStorage = {
  async getTokens(): Promise<StoredTokens> {
    const [accessToken, refreshToken] = await Promise.all([
      getItem(ACCESS_TOKEN_KEY),
      getItem(REFRESH_TOKEN_KEY),
    ]);
    return { accessToken, refreshToken };
  },

  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    await Promise.all([
      setItem(ACCESS_TOKEN_KEY, accessToken),
      setItem(REFRESH_TOKEN_KEY, refreshToken),
    ]);
  },

  async clearTokens(): Promise<void> {
    await Promise.all([deleteItem(ACCESS_TOKEN_KEY), deleteItem(REFRESH_TOKEN_KEY)]);
  },
};
