import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

import { getLibCopy } from '@/i18n/lib-copy';
import {
  AUTO_LOCK_TIMEOUT_MS,
  type AutoLockTimeoutKey,
} from '@/types/account';

export const SECURITY_AUTO_LOCK_KEY = 'devflow_security_auto_lock_timeout';
export const SECURITY_PROTECT_SECRETS_KEY = 'devflow_security_protect_secrets';
export const AUTH_BIOMETRIC_ENABLED_KEY = 'devflow_biometric_enabled';
export const AUTH_LAST_PROFILE_KEY = 'devflow_last_profile';

const isWeb = process.env.EXPO_OS === 'web';

export interface BiometricCapability {
  available: boolean;
  enrolled: boolean;
  supportedTypes: LocalAuthentication.AuthenticationType[];
}

export type BiometricAuthFailureReason =
  | 'unavailable'
  | 'not_enrolled'
  | 'cancelled'
  | 'failed';

export interface BiometricAuthResult {
  ok: boolean;
  reason?: BiometricAuthFailureReason;
}

export interface PersistedSecurityConfig {
  autoLockTimeout: AutoLockTimeoutKey;
  requireBiometricForSecrets: boolean;
}

export function isAutoLockTimeoutKey(value: unknown): value is AutoLockTimeoutKey {
  return (
    value === 'immediately' ||
    value === '1m' ||
    value === '5m' ||
    value === '15m'
  );
}

/**
 * Pure elapsed-time calculator used by `BiometricAppLockObserver` and unit tests.
 */
export function computeBackgroundElapsedMs(
  backgroundedAtMs: number | null,
  nowMs: number,
): number {
  if (
    backgroundedAtMs === null ||
    !Number.isFinite(backgroundedAtMs) ||
    !Number.isFinite(nowMs)
  ) {
    return 0;
  }
  return Math.max(0, nowMs - backgroundedAtMs);
}

/**
 * Determines whether the app should lock upon returning to foreground.
 */
export function shouldLockAfterBackground(params: {
  biometricEnabled: boolean;
  backgroundedAtMs: number | null;
  nowMs: number;
  timeoutKey: AutoLockTimeoutKey;
}): boolean {
  if (!params.biometricEnabled || params.backgroundedAtMs === null) {
    return false;
  }
  const thresholdMs = AUTO_LOCK_TIMEOUT_MS[params.timeoutKey];
  const elapsedMs = computeBackgroundElapsedMs(params.backgroundedAtMs, params.nowMs);
  return elapsedMs >= thresholdMs;
}

async function readItem(key: string): Promise<string | null> {
  try {
    if (isWeb) {
      return typeof globalThis.localStorage !== 'undefined'
        ? globalThis.localStorage.getItem(key)
        : null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeItem(key: string, value: string): Promise<void> {
  try {
    if (isWeb) {
      globalThis.localStorage?.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Keep in-memory state resilient if storage is unavailable.
  }
}

async function deleteItem(key: string): Promise<void> {
  try {
    if (isWeb) {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore cleanup errors.
  }
}

export async function readSecurityConfig(): Promise<PersistedSecurityConfig> {
  const [rawTimeout, rawProtectSecrets] = await Promise.all([
    readItem(SECURITY_AUTO_LOCK_KEY),
    readItem(SECURITY_PROTECT_SECRETS_KEY),
  ]);

  return {
    autoLockTimeout: isAutoLockTimeoutKey(rawTimeout) ? rawTimeout : '5m',
    requireBiometricForSecrets: rawProtectSecrets === 'true',
  };
}

export async function saveAutoLockTimeout(timeout: AutoLockTimeoutKey): Promise<void> {
  await writeItem(SECURITY_AUTO_LOCK_KEY, timeout);
}

export async function saveProtectSecretsFlag(enabled: boolean): Promise<void> {
  await writeItem(SECURITY_PROTECT_SECRETS_KEY, enabled ? 'true' : 'false');
}

export async function clearSecurityConfig(): Promise<void> {
  await Promise.allSettled([
    deleteItem(SECURITY_AUTO_LOCK_KEY),
    deleteItem(SECURITY_PROTECT_SECRETS_KEY),
    deleteItem(AUTH_BIOMETRIC_ENABLED_KEY),
    deleteItem(AUTH_LAST_PROFILE_KEY),
  ]);
}

export async function checkBiometricCapability(): Promise<BiometricCapability> {
  if (isWeb) {
    return { available: false, enrolled: false, supportedTypes: [] };
  }
  try {
    const [available, enrolled, supportedTypes] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync().catch(() => []),
    ]);
    return { available, enrolled, supportedTypes };
  } catch {
    return { available: false, enrolled: false, supportedTypes: [] };
  }
}

export async function promptBiometricVerification(
  promptMessage: string,
  cancelLabel = getLibCopy().cancel,
): Promise<BiometricAuthResult> {
  if (isWeb) {
    return { ok: false, reason: 'unavailable' };
  }
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync();
    if (!hasHardware) {
      return { ok: false, reason: 'unavailable' };
    }
    const isEnrolled = await LocalAuthentication.isEnrolledAsync();
    if (!isEnrolled) {
      return { ok: false, reason: 'not_enrolled' };
    }
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel,
      disableDeviceFallback: false,
    });
    if (result.success) {
      return { ok: true };
    }
    if (
      result.error === 'user_cancel' ||
      result.error === 'system_cancel' ||
      result.error === 'app_cancel'
    ) {
      return { ok: false, reason: 'cancelled' };
    }
    if (result.error === 'not_enrolled') {
      return { ok: false, reason: 'not_enrolled' };
    }
    if (result.error === 'not_available') {
      return { ok: false, reason: 'unavailable' };
    }
    return { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}
