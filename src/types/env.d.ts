declare global {
  namespace NodeJS {
    interface ProcessEnv {
      EXPO_PUBLIC_API_URL?: string;
      EXPO_PUBLIC_TURNSTILE_SITE_KEY?: string;
      EXPO_PUBLIC_TURNSTILE_BASE_URL?: string;
    }
  }
}

export {};
