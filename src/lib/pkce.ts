import * as Crypto from 'expo-crypto';

const BASE64URL_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const CODE_VERIFIER_BYTES = 48; // 64 URL-safe chars (RFC 7636 requires 43..128)
const STATE_BYTES = 32; // 43 URL-safe chars (backend requires 16..128)

export interface PkceChallenge {
  readonly codeVerifier: string;
  readonly codeChallenge: string;
  readonly codeChallengeMethod: 'S256';
  readonly state: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let output = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triplet = (b0 << 16) | (b1 << 8) | b2;
    output += BASE64URL_ALPHABET[(triplet >> 18) & 0x3f];
    output += BASE64URL_ALPHABET[(triplet >> 12) & 0x3f];
    if (hasB1) {
      output += BASE64URL_ALPHABET[(triplet >> 6) & 0x3f];
    }
    if (hasB2) {
      output += BASE64URL_ALPHABET[triplet & 0x3f];
    }
  }
  return output;
}

function base64ToBase64Url(base64: string): string {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

/**
 * Generates an RFC 7636 S256 PKCE verifier/challenge pair and CSRF `state`
 * using `expo-crypto`. Works consistently across Hermes, Web, and Jest.
 */
export async function generatePkceChallenge(): Promise<PkceChallenge> {
  const [verifierBytes, stateBytes] = await Promise.all([
    Crypto.getRandomBytesAsync(CODE_VERIFIER_BYTES),
    Crypto.getRandomBytesAsync(STATE_BYTES),
  ]);

  const codeVerifier = bytesToBase64Url(verifierBytes);
  const state = bytesToBase64Url(stateBytes);

  const digestBase64 = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    codeVerifier,
    { encoding: Crypto.CryptoEncoding.BASE64 },
  );
  const codeChallenge = base64ToBase64Url(digestBase64);

  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: 'S256',
    state,
  };
}

/**
 * Constant-time-style exact equality check for OAuth CSRF `state` values.
 * Rejects empty, non-string, or mismatched values.
 */
export function verifyOAuthState(
  returnedState: string | null | undefined,
  expectedState: string | null | undefined,
): boolean {
  if (
    typeof returnedState !== 'string' ||
    typeof expectedState !== 'string' ||
    returnedState.length === 0 ||
    expectedState.length === 0
  ) {
    return false;
  }

  if (returnedState.length !== expectedState.length) {
    return false;
  }

  let diff = 0;
  for (let i = 0; i < returnedState.length; i += 1) {
    diff |= returnedState.charCodeAt(i) ^ expectedState.charCodeAt(i);
  }
  return diff === 0;
}
