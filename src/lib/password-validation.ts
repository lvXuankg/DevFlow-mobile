export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 72;
export const MAX_PASSWORD_UTF8_BYTES = 72;

export interface PasswordValidationResult {
  minAndByteLengthOk: boolean;
  hasUpperAndLower: boolean;
  hasDigit: boolean;
  isValid: boolean;
  byteLength: number;
}

const UPPER_AND_LOWER_REGEX = /(?=.*[a-z])(?=.*[A-Z])/;
const DIGIT_REGEX = /\d/;

/**
 * Computes UTF-8 byte length using `TextEncoder` when available, with a pure
 * JS fallback for older runtimes/test environments without global `TextEncoder`.
 */
export function getUtf8ByteLength(value: string): number {
  if (typeof TextEncoder === 'function') {
    return new TextEncoder().encode(value).length;
  }

  let bytes = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < value.length ? value.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else {
        bytes += 3;
      }
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * Validates password rules matching backend `RegisterRequest`,
 * `VerifyEmailRequest`, and `ResetPasswordRequest` (8..72 chars AND <=72 UTF-8
 * bytes, upper + lower ASCII letters, and at least one digit).
 */
export function validatePassword(value: string): PasswordValidationResult {
  const byteLength = getUtf8ByteLength(value);
  const minAndByteLengthOk =
    value.length >= MIN_PASSWORD_LENGTH &&
    value.length <= MAX_PASSWORD_LENGTH &&
    byteLength <= MAX_PASSWORD_UTF8_BYTES;
  const hasUpperAndLower = UPPER_AND_LOWER_REGEX.test(value);
  const hasDigit = DIGIT_REGEX.test(value);

  return {
    minAndByteLengthOk,
    hasUpperAndLower,
    hasDigit,
    isValid: minAndByteLengthOk && hasUpperAndLower && hasDigit,
    byteLength,
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Masks the middle characters of an email address for display on SCR-01
 * (e.g. `tien.lam@devflow.io` -> `t•••@devflow.io`).
 */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  if (trimmed.length === 0) {
    return '';
  }

  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) {
    return atIndex === 0 ? `•••${trimmed}` : `${trimmed[0]}•••`;
  }

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (domain.length === 0) {
    return `${local[0]}•••`;
  }

  return `${local[0]}•••@${domain}`;
}
