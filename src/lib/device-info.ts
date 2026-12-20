import * as Device from 'expo-device';

const MAX_DEVICE_NAME_LENGTH = 120;
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/g;

function sanitizeDeviceName(raw: string | null | undefined, fallback: string): string {
  const candidate = typeof raw === 'string' ? raw : '';
  const cleaned = candidate.replace(CONTROL_CHAR_REGEX, ' ').replace(/\s+/g, ' ').trim();
  const value = cleaned.length > 0 ? cleaned : fallback;
  return value.length > MAX_DEVICE_NAME_LENGTH
    ? value.slice(0, MAX_DEVICE_NAME_LENGTH)
    : value;
}

/**
 * Returns `X-DevFlow-Platform` and `X-DevFlow-Device-Name` headers expected by
 * backend auth/OAuth session endpoints (`IOS` or `ANDROID` on native; omits
 * `X-DevFlow-Platform` on web so the backend applies its `WEB` default).
 */
export function getSessionPlatformHeaders(): Record<string, string> {
  const os = process.env.EXPO_OS;
  const fallbackName =
    os === 'ios' ? 'iOS Device' : os === 'android' ? 'Android Device' : 'DevFlow Web';
  const deviceName = sanitizeDeviceName(
    Device.deviceName ?? Device.modelName,
    fallbackName,
  );

  if (os === 'ios') {
    return {
      'X-DevFlow-Platform': 'IOS',
      'X-DevFlow-Device-Name': deviceName,
    };
  }

  if (os === 'android') {
    return {
      'X-DevFlow-Platform': 'ANDROID',
      'X-DevFlow-Device-Name': deviceName,
    };
  }

  return {
    'X-DevFlow-Device-Name': deviceName,
  };
}
