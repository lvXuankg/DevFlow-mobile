import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { apiClient } from '@/lib/api-client';
import { createAbortError } from '@/lib/problem-detail';

export const EXPORT_TIMEOUT_MS = 60_000;
export const MAX_EXPORT_TASKS = 5_000;
export const UTF8_BOM = '\uFEFF';
const UTF8_BOM_BYTES: readonly number[] = [0xef, 0xbb, 0xbf];
const MAX_FILENAME_LENGTH = 120;

const FORMULA_PREFIX_CHARS: ReadonlySet<string> = new Set([
  '=',
  '+',
  '-',
  '@',
  '\t',
  '\r',
  '\n',
  '\u000B',
  '\u000C',
]);

const UNSAFE_FILENAME_CHARS_REGEX = /[<>:"/\\|?*\u0000-\u001F\u007F]/g;

export type ExportFileFormat = 'csv' | 'pdf';

export interface SaveAndShareExportOptions {
  data: ArrayBuffer;
  filename: string;
  mimeType: string;
  dialogTitle?: string;
}

export interface SaveAndShareExportResult {
  filename: string;
  shared: boolean;
  platform: 'web' | 'native';
}

export interface DownloadAndShareExportOptions {
  path: string;
  format: ExportFileFormat;
  fallbackFilename: string;
  dialogTitle?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

function isIgnorablePrefixChar(codePoint: number): boolean {
  if (codePoint <= 0x20 || (codePoint >= 0x7f && codePoint <= 0x9f)) {
    return true;
  }
  const ch = String.fromCodePoint(codePoint);
  // Matches Unicode whitespace, zero-width/format chars (BOM, ZWSP, LRM/RLM, etc.)
  return /[\s\u00A0\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/.test(ch);
}

/**
 * Checks whether a raw CSV cell value is a spreadsheet formula injection risk,
 * matching backend `CsvExportSanitizer.isFormulaInjectionRisk` (checks both raw
 * leading trigger chars and triggers after ignorable whitespace/control/format chars).
 */
export function isFormulaInjectionRisk(value: string): boolean {
  if (value.length === 0) {
    return false;
  }
  if (FORMULA_PREFIX_CHARS.has(value[0])) {
    return true;
  }
  let index = 0;
  while (index < value.length) {
    const codePoint = value.codePointAt(index);
    if (codePoint === undefined) {
      break;
    }
    if (!isIgnorablePrefixChar(codePoint)) {
      return (
        codePoint === 0x3d || // '='
        codePoint === 0x2b || // '+'
        codePoint === 0x2d || // '-'
        codePoint === 0x40    // '@'
      );
    }
    index += codePoint > 0xffff ? 2 : 1;
  }
  return false;
}

/**
 * Strips NUL bytes, prefixes formula-triggering CSV cells with a single quote (`'`),
 * normalizes CR/CRLF inside cells to LF, and applies RFC 4180 quoting when required.
 */
export function escapeCsvCell(rawValue: string | number | boolean | null | undefined): string {
  if (rawValue === null || rawValue === undefined) {
    return '';
  }
  const withoutNul = String(rawValue).replace(/\0/g, '');
  if (withoutNul.length === 0) {
    return '';
  }
  const dangerous = isFormulaInjectionRisk(withoutNul);
  const normalized = withoutNul.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const safeText = dangerous ? `'${normalized}` : normalized;
  const needsQuoting =
    /^\s|\s$/.test(safeText) ||
    (safeText.length > 1 && safeText[0] === "'" && /\s/.test(safeText[1])) ||
    /[",\r\n\t]/.test(safeText);
  if (needsQuoting) {
    return `"${safeText.replace(/"/g, '""')}"`;
  }
  return safeText;
}

/**
 * Serializes rows into a UTF-8 BOM-prefixed CSV string with formula injection protection.
 */
export function buildSafeCsvContent(
  rows: readonly (readonly (string | number | boolean | null | undefined)[])[],
): string {
  const body = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  return ensureUtf8Bom(body);
}

/**
 * Ensures a text CSV payload begins with a UTF-8 BOM (`\uFEFF`) for Excel compatibility.
 */
export function ensureUtf8Bom(csvText: string): string {
  return csvText.startsWith(UTF8_BOM) ? csvText : `${UTF8_BOM}${csvText}`;
}

/**
 * Checks whether binary CSV bytes start with the UTF-8 BOM (`EF BB BF`).
 */
export function hasUtf8BomBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 3 &&
    bytes[0] === UTF8_BOM_BYTES[0] &&
    bytes[1] === UTF8_BOM_BYTES[1] &&
    bytes[2] === UTF8_BOM_BYTES[2]
  );
}

/**
 * Ensures binary CSV bytes start with the UTF-8 BOM (`EF BB BF`).
 */
export function ensureUtf8BomBytes(data: ArrayBuffer): Uint8Array {
  const view = new Uint8Array(data);
  if (hasUtf8BomBytes(view)) {
    return view;
  }
  const withBom = new Uint8Array(view.length + 3);
  withBom.set(UTF8_BOM_BYTES, 0);
  withBom.set(view, 3);
  return withBom;
}

/**
 * Scans a CSV string (respecting quoted fields) and returns true when any cell
 * starts with an unescaped formula trigger character (`=`, `+`, `-`, `@`, `\t`, `\r`).
 */
export function containsUnescapedCsvFormula(csvText: string): boolean {
  const text = csvText.startsWith(UTF8_BOM) ? csvText.slice(1) : csvText;
  let inQuotes = false;
  let atCellStart = true;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          i += 1;
        } else {
          inQuotes = false;
        }
      } else if (atCellStart) {
        if (isFormulaInjectionRisk(ch)) {
          return true;
        }
        atCellStart = false;
      }
      continue;
    }

    if (atCellStart && ch === '"') {
      inQuotes = true;
      continue;
    }

    if (ch === ',') {
      atCellStart = true;
      continue;
    }

    if (ch === '\n' || ch === '\r') {
      if (atCellStart && ch === '\r' && text[i + 1] !== '\n') {
        return true;
      }
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      atCellStart = true;
      continue;
    }

    if (atCellStart) {
      if (isFormulaInjectionRisk(ch)) {
        return true;
      }
      atCellStart = false;
    }
  }

  return false;
}

/**
 * Sanitizes an untrusted export filename for safe filesystem storage and sharing.
 * Strips directory components, traversal tokens, control chars, and invalid characters.
 */
export function sanitizeExportFilename(
  rawFilename: string | null | undefined,
  fallbackFilename: string,
  expectedExtension?: ExportFileFormat,
): string {
  const safeFallback = sanitizeBasename(fallbackFilename, expectedExtension ?? 'csv');
  if (!rawFilename || typeof rawFilename !== 'string') {
    return safeFallback;
  }

  // Strip directory path segments from either POSIX or Windows paths.
  const withoutDirs = rawFilename.split(/[\\/]/).pop() ?? '';
  const cleaned = withoutDirs
    .replace(UNSAFE_FILENAME_CHARS_REGEX, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .trim();

  if (cleaned.length === 0 || cleaned === '.' || cleaned === '..') {
    return safeFallback;
  }

  const ensured = ensureExtension(cleaned, expectedExtension);
  if (ensured.length <= MAX_FILENAME_LENGTH) {
    return ensured;
  }

  const extSuffix = expectedExtension ? `.${expectedExtension}` : '';
  const maxBase = Math.max(1, MAX_FILENAME_LENGTH - extSuffix.length);
  const base = extSuffix && ensured.toLowerCase().endsWith(extSuffix)
    ? ensured.slice(0, ensured.length - extSuffix.length)
    : ensured;
  return `${base.slice(0, maxBase).replace(/[\s.]+$/g, '') || 'export'}${extSuffix}`;
}

function sanitizeBasename(name: string, ext: ExportFileFormat): string {
  const stripped = (name.split(/[\\/]/).pop() ?? '')
    .replace(UNSAFE_FILENAME_CHARS_REGEX, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .trim();
  const base = stripped.length > 0 ? stripped : `devflow-export.${ext}`;
  return ensureExtension(base, ext);
}

function ensureExtension(filename: string, ext?: ExportFileFormat): string {
  if (!ext) {
    return filename;
  }
  const suffix = `.${ext}`;
  return filename.toLowerCase().endsWith(suffix) ? filename : `${filename}${suffix}`;
}

/**
 * Extracts and sanitizes a filename from an HTTP `Content-Disposition` header
 * (supporting RFC 5987 `filename*=` and quoted/unquoted `filename=`).
 */
export function extractContentDispositionFilename(
  headerValue: string | null | undefined,
  fallbackFilename: string,
  expectedExtension?: ExportFileFormat,
): string {
  if (!headerValue || typeof headerValue !== 'string') {
    return sanitizeExportFilename(null, fallbackFilename, expectedExtension);
  }

  const extMatch = /filename\*\s*=\s*(?:UTF-8''|utf-8'')?([^;]+)/i.exec(headerValue);
  if (extMatch && extMatch[1]) {
    const rawValue = extMatch[1].trim().replace(/^"(.*)"$/, '$1');
    try {
      const decoded = decodeURIComponent(rawValue);
      return sanitizeExportFilename(decoded, fallbackFilename, expectedExtension);
    } catch {
      return sanitizeExportFilename(rawValue, fallbackFilename, expectedExtension);
    }
  }

  const basicMatch = /filename\s*=\s*(?:"([^"]*)"|([^;\s]+))/i.exec(headerValue);
  const extracted = basicMatch?.[1] ?? basicMatch?.[2] ?? null;
  return sanitizeExportFilename(extracted, fallbackFilename, expectedExtension);
}

/**
 * Saves exported bytes to `Paths.cache` and presents the native share sheet
 * (`expo-sharing`), or triggers a Blob download on web. Always cleans up temp files.
 */
export async function saveAndShareExportFile(
  options: SaveAndShareExportOptions,
): Promise<SaveAndShareExportResult> {
  const { data, filename, mimeType, dialogTitle } = options;
  const safeFilename = sanitizeExportFilename(filename, 'devflow-export');

  if (process.env.EXPO_OS === 'web') {
    if (
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined' ||
      typeof URL.createObjectURL !== 'function' ||
      typeof document === 'undefined'
    ) {
      return { filename: safeFilename, shared: false, platform: 'web' };
    }

    const blob = new Blob([data], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = safeFilename;
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return { filename: safeFilename, shared: true, platform: 'web' };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const tempFile = new File(Paths.cache, safeFilename);
  try {
    tempFile.create({ intermediates: true, overwrite: true });
    await tempFile.write(new Uint8Array(data));

    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      return { filename: safeFilename, shared: false, platform: 'native' };
    }

    await Sharing.shareAsync(tempFile.uri, {
      mimeType,
      dialogTitle,
    });
    return { filename: safeFilename, shared: true, platform: 'native' };
  } finally {
    try {
      if (tempFile.exists) {
        tempFile.delete();
      }
    } catch {
      // Best-effort cleanup of cache export file.
    }
  }
}

/**
 * Downloads a board export with an explicit 60s timeout + AbortSignal cancellation,
 * validates filename/BOM, shares via OS sheet (or web Blob download), and cleans up.
 */
export async function downloadAndShareExport(
  options: DownloadAndShareExportOptions,
): Promise<SaveAndShareExportResult> {
  const {
    path,
    format,
    fallbackFilename,
    dialogTitle,
    signal,
    timeoutMs = EXPORT_TIMEOUT_MS,
  } = options;

  if (signal?.aborted) {
    throw createAbortError();
  }

  const acceptHeader =
    format === 'csv'
      ? 'text/csv, application/problem+json'
      : 'application/pdf, application/problem+json';
  const defaultMime = format === 'csv' ? 'text/csv; charset=utf-8' : 'application/pdf';

  const response = await apiClient.getBinaryWithMeta(path, {
    signal,
    timeoutMs,
    headers: {
      Accept: acceptHeader,
      'Cache-Control': 'no-store',
    },
  });

  const filename = extractContentDispositionFilename(
    response.contentDisposition,
    fallbackFilename,
    format,
  );

  let payloadBuffer = response.data;
  if (format === 'csv') {
    const bomBytes = ensureUtf8BomBytes(response.data);
    payloadBuffer = bomBytes.buffer.slice(
      bomBytes.byteOffset,
      bomBytes.byteOffset + bomBytes.byteLength,
    ) as ArrayBuffer;
  }

  return saveAndShareExportFile({
    data: payloadBuffer,
    filename,
    mimeType: response.contentType ?? defaultMime,
    dialogTitle,
  });
}
