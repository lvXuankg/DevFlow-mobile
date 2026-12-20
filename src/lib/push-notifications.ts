import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import type { Href } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { Linking } from 'react-native';

import { isValidDeepLinkResourceId } from '@/lib/deep-links';
import { getSessionPlatformHeaders } from '@/lib/device-info';
import { deleteDevice, registerDevice } from '@/lib/notification-api';
import type { NotificationDevicePlatform } from '@/types/notifications';

/**
 * Stores ONLY the backend-assigned push registration ID so logout can best-effort
 * DELETE /api/v1/notifications/devices/{deviceId}. JWTs stay exclusively in `token-storage.ts`.
 */
export const PUSH_DEVICE_ID_KEY = 'devflow_push_device_id' as const;

export const EXPO_PUSH_TOKEN_REGEX =
  /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9\-_]{8,128}\]$/;

const TASK_NOTIFICATION_TYPES: ReadonlySet<string> = new Set([
  'ci.task_failed',
  'ci.failure_summarized',
  'risk.deadline_flagged',
  'task.assigned',
  'task.created',
  'task.commented',
  'task.comment_mentioned',
  'task.status_changed',
  'task.watcher_subscribed',
  'git.pr_opened',
  'git.pr_merged',
]);

const DEFAULT_NOTIFICATION_ROUTE: Href = '/(tabs)/inbox/notifications';

export type PushPermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export interface PushRegistrationResult {
  status: 'unsupported' | 'denied' | 'granted';
  token?: string;
  deviceId?: string;
  error?: unknown;
}

function getNativePushPlatform(): NotificationDevicePlatform | null {
  if (process.env.EXPO_OS === 'ios') {
    return 'IOS';
  }
  if (process.env.EXPO_OS === 'android') {
    return 'ANDROID';
  }
  return null;
}

function readEasProjectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as
    | { eas?: { projectId?: unknown } }
    | undefined;
  const fromExpoConfig = extra?.eas?.projectId;
  if (typeof fromExpoConfig === 'string' && fromExpoConfig.trim().length > 0) {
    return fromExpoConfig.trim();
  }

  const easConfig = Constants.easConfig as { projectId?: unknown } | null | undefined;
  if (typeof easConfig?.projectId === 'string' && easConfig.projectId.trim().length > 0) {
    return easConfig.projectId.trim();
  }

  return undefined;
}

function mapPermissionStatus(raw: string | undefined): PushPermissionStatus {
  if (raw === 'granted' || raw === 'denied' || raw === 'undetermined') {
    return raw;
  }
  return 'undetermined';
}

export async function getPushPermissionStatus(): Promise<PushPermissionStatus> {
  if (
    process.env.EXPO_OS === 'web' ||
    typeof Notifications.getPermissionsAsync !== 'function'
  ) {
    return 'unsupported';
  }

  try {
    const permission = await Notifications.getPermissionsAsync();
    return mapPermissionStatus(permission?.status);
  } catch {
    return 'unsupported';
  }
}

export async function requestPushPermissionAndRegister(): Promise<PushRegistrationResult> {
  const platform = getNativePushPlatform();
  if (
    !platform ||
    !Device.isDevice ||
    typeof Notifications.getPermissionsAsync !== 'function' ||
    typeof Notifications.requestPermissionsAsync !== 'function' ||
    typeof Notifications.getExpoPushTokenAsync !== 'function'
  ) {
    return { status: 'unsupported' };
  }

  if (
    process.env.EXPO_OS === 'android' &&
    typeof Notifications.setNotificationChannelAsync === 'function'
  ) {
    try {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'DevFlow',
        importance: AndroidImportance.HIGH,
      });
    } catch {
      // Channel configuration failure should not crash registration.
    }
  }

  let permissionStatus: PushPermissionStatus;
  try {
    const current = await Notifications.getPermissionsAsync();
    permissionStatus = mapPermissionStatus(current?.status);
    if (permissionStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      permissionStatus = mapPermissionStatus(requested?.status);
    }
  } catch {
    return { status: 'unsupported' };
  }

  if (permissionStatus !== 'granted') {
    return { status: 'denied' };
  }

  let token: string;
  try {
    const projectId = readEasProjectId();
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    token = typeof tokenResponse?.data === 'string' ? tokenResponse.data.trim() : '';
  } catch {
    // Expected on Expo Go Android SDK 53+ or builds missing push entitlements/projectId.
    return { status: 'unsupported' };
  }

  if (!EXPO_PUSH_TOKEN_REGEX.test(token)) {
    return { status: 'unsupported' };
  }

  const deviceName = getSessionPlatformHeaders()['X-DevFlow-Device-Name'];
  try {
    const registered = await registerDevice({
      token,
      platform,
      ...(deviceName ? { deviceName } : {}),
    });
    if (registered?.id) {
      try {
        await SecureStore.setItemAsync(PUSH_DEVICE_ID_KEY, registered.id);
      } catch {
        // Non-fatal: device is still registered server-side.
      }
    }
    return {
      status: 'granted',
      token,
      deviceId: registered?.id,
    };
  } catch (error) {
    return {
      status: 'granted',
      token,
      error,
    };
  }
}

export async function unregisterCurrentPushDevice(): Promise<void> {
  if (process.env.EXPO_OS === 'web') {
    return;
  }

  let deviceId: string | null = null;
  try {
    deviceId = await SecureStore.getItemAsync(PUSH_DEVICE_ID_KEY);
  } catch {
    deviceId = null;
  }

  if (deviceId) {
    try {
      await deleteDevice(deviceId);
    } catch {
      // Best-effort cleanup during logout (ignores 404 or transient network failures).
    }
  }

  try {
    await SecureStore.deleteItemAsync(PUSH_DEVICE_ID_KEY);
  } catch {
    // Ignore SecureStore deletion errors during sign-out teardown.
  }
}

export async function openNotificationSettings(): Promise<boolean> {
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

/**
 * Safely maps push notification `data` (`{ referenceId, type }`) to an allowlisted app route.
 * Falls back to `/(tabs)/inbox/notifications` for unknown types or invalid identifiers.
 */
export function resolvePushNotificationRoute(
  data: Record<string, unknown> | null | undefined,
): Href {
  if (!data || typeof data !== 'object') {
    return DEFAULT_NOTIFICATION_ROUTE;
  }

  const rawType = typeof data.type === 'string' ? data.type.trim() : '';
  const rawReferenceId =
    typeof data.referenceId === 'string' ? data.referenceId.trim() : '';

  if (
    rawType.length > 0 &&
    TASK_NOTIFICATION_TYPES.has(rawType) &&
    rawReferenceId.length > 0 &&
    isValidDeepLinkResourceId(rawReferenceId)
  ) {
    return `/tasks/${rawReferenceId}` as Href;
  }

  return DEFAULT_NOTIFICATION_ROUTE;
}
