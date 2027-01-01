import * as WebBrowser from 'expo-web-browser';
import { Fragment, memo, type ReactNode } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { AppText } from '@/components/ui';
import { FONT_FAMILIES, RADIUS, SPACING, useDevFlowTheme } from '@/theme';

const MAX_URL_LENGTH = 2_048;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const WHITESPACE_RE = /\s/;
const AUTHORITY_PREFIX_RE = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i;
const HEADING_RE = /^(#{1,4})\s+(.*)$/;
const BULLET_ITEM_RE = /^\s*[-*+]\s+(.*)$/;
const ORDERED_ITEM_RE = /^\s*(\d+)\.\s+(.*)$/;
const BLOCKQUOTE_RE = /^\s*>\s?(.*)$/;
const FENCE_RE = /^\s*```([A-Za-z0-9_+-]*)\s*$/;
const BARE_HTTPS_RE = /^https:\/\/[^\s<>"'`]+/;

/**
 * Strictly allows only `https://` URLs with no embedded credentials,
 * control characters, whitespace, or non-HTTPS schemes (`javascript:`, `data:`, `http:`, etc.).
 */
export function isSafeHttpsUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') {
    return false;
  }

  const trimmed = rawUrl.trim();
  if (
    trimmed.length === 0 ||
    trimmed.length > MAX_URL_LENGTH ||
    CONTROL_CHAR_RE.test(trimmed) ||
    WHITESPACE_RE.test(trimmed)
  ) {
    return false;
  }

  if (!/^https:\/\//i.test(trimmed)) {
    return false;
  }

  const authorityMatch = AUTHORITY_PREFIX_RE.exec(trimmed);
  if (!authorityMatch || authorityMatch[1].length === 0 || authorityMatch[1].includes('@')) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') {
    return false;
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return false;
  }

  return parsed.hostname.length > 0;
}

/**
 * Opens an external URL in the in-app browser strictly when it passes `isSafeHttpsUrl`.
 */
export async function openSafeExternalHttpsUrl(rawUrl: string): Promise<boolean> {
  if (!isSafeHttpsUrl(rawUrl)) {
    return false;
  }

  try {
    await WebBrowser.openBrowserAsync(rawUrl.trim());
    return true;
  } catch {
    return false;
  }
}

/** Extracts unique safe `https://` URLs from plain text (for custom field previews). */
export function extractSafeHttpsLinks(text: string): string[] {
  if (!text || text.trim().length === 0) {
    return [];
  }
  const matches = text.match(/https:\/\/[^\s<>"'`)\]]+/gi);
  if (!matches) {
    return [];
  }
  const seen = new Set<string>();
  const safe: string[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?]+$/, '');
    if (isSafeHttpsUrl(cleaned) && !seen.has(cleaned)) {
      seen.add(cleaned);
      safe.push(cleaned);
    }
  }
  return safe;
}

type InlineToken =
  | { kind: 'text'; value: string }
  | { kind: 'bold'; value: string }
  | { kind: 'italic'; value: string }
  | { kind: 'code'; value: string }
  | { kind: 'link'; label: string; url: string };

function findClosingDelimiter(input: string, from: number, delimiter: string): number {
  let cursor = from;
  while (cursor < input.length) {
    const idx = input.indexOf(delimiter, cursor);
    if (idx === -1) {
      return -1;
    }
    if (delimiter.length === 1 && input[idx + 1] === delimiter) {
      cursor = idx + 2;
      continue;
    }
    return idx;
  }
  return -1;
}

function tokenizeInline(input: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let plainBuffer = '';
  let index = 0;

  const flushPlain = () => {
    if (plainBuffer.length > 0) {
      tokens.push({ kind: 'text', value: plainBuffer });
      plainBuffer = '';
    }
  };

  while (index < input.length) {
    const ch = input[index];

    // Inline code span: `code`
    if (ch === '`') {
      const closeIdx = input.indexOf('`', index + 1);
      if (closeIdx > index + 1) {
        flushPlain();
        tokens.push({ kind: 'code', value: input.slice(index + 1, closeIdx) });
        index = closeIdx + 1;
        continue;
      }
    }

    // Markdown link: [label](url) with balanced parenthesis support
    if (ch === '[') {
      const labelEnd = input.indexOf(']', index + 1);
      if (labelEnd > index + 1 && input[labelEnd + 1] === '(') {
        let parenDepth = 1;
        let cursor = labelEnd + 2;
        while (cursor < input.length && parenDepth > 0) {
          if (input[cursor] === '(') {
            parenDepth += 1;
          } else if (input[cursor] === ')') {
            parenDepth -= 1;
          }
          if (parenDepth > 0) {
            cursor += 1;
          }
        }
        if (parenDepth === 0 && cursor > labelEnd + 2) {
          const label = input.slice(index + 1, labelEnd);
          const url = input.slice(labelEnd + 2, cursor).trim();
          flushPlain();
          tokens.push({ kind: 'link', label, url });
          index = cursor + 1;
          continue;
        }
      }
    }

    // Bold: **text** or __text__
    if ((ch === '*' && input[index + 1] === '*') || (ch === '_' && input[index + 1] === '_')) {
      const delimiter = input.slice(index, index + 2);
      const closeIdx = input.indexOf(delimiter, index + 2);
      if (closeIdx > index + 2) {
        flushPlain();
        tokens.push({ kind: 'bold', value: input.slice(index + 2, closeIdx) });
        index = closeIdx + 2;
        continue;
      }
    }

    // Italic: *text* or _text_
    if (ch === '*' || ch === '_') {
      const closeIdx = findClosingDelimiter(input, index + 1, ch);
      if (closeIdx > index + 1) {
        flushPlain();
        tokens.push({ kind: 'italic', value: input.slice(index + 1, closeIdx) });
        index = closeIdx + 1;
        continue;
      }
    }

    // Bare https:// autolink only at word boundary
    const prev = index === 0 ? '' : input[index - 1];
    if (
      ch === 'h' &&
      (index === 0 || WHITESPACE_RE.test(prev) || prev === '(') &&
      input.slice(index).startsWith('https://')
    ) {
      const match = BARE_HTTPS_RE.exec(input.slice(index));
      if (match) {
        const candidate = match[0].replace(/[.,;:!?)]+$/, '');
        if (candidate.length > 'https://'.length) {
          flushPlain();
          tokens.push({ kind: 'link', label: candidate, url: candidate });
          index += candidate.length;
          continue;
        }
      }
    }

    plainBuffer += ch;
    index += 1;
  }

  flushPlain();
  return tokens;
}

type MarkdownBlock =
  | { kind: 'heading'; level: 1 | 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'code'; language: string; code: string }
  | { kind: 'bullet'; items: string[] }
  | { kind: 'ordered'; items: { marker: string; text: string }[] }
  | { kind: 'quote'; text: string };

function parseMarkdownBlocks(source: string): MarkdownBlock[] {
  const normalized = source.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().length === 0) {
      i += 1;
      continue;
    }

    const fenceMatch = FENCE_RE.exec(line);
    if (fenceMatch) {
      const language = fenceMatch[1] ?? '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE_RE.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        i += 1;
      }
      blocks.push({ kind: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    const headingMatch = HEADING_RE.exec(line);
    if (headingMatch) {
      const level = Math.min(4, Math.max(1, headingMatch[1].length)) as 1 | 2 | 3 | 4;
      blocks.push({ kind: 'heading', level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    const bulletMatch = BULLET_ITEM_RE.exec(line);
    if (bulletMatch) {
      const items: string[] = [];
      while (i < lines.length) {
        const nextBullet = BULLET_ITEM_RE.exec(lines[i]);
        if (!nextBullet) {
          break;
        }
        items.push(nextBullet[1].trim());
        i += 1;
      }
      blocks.push({ kind: 'bullet', items });
      continue;
    }

    const orderedMatch = ORDERED_ITEM_RE.exec(line);
    if (orderedMatch) {
      const items: { marker: string; text: string }[] = [];
      while (i < lines.length) {
        const nextOrdered = ORDERED_ITEM_RE.exec(lines[i]);
        if (!nextOrdered) {
          break;
        }
        items.push({ marker: nextOrdered[1], text: nextOrdered[2].trim() });
        i += 1;
      }
      blocks.push({ kind: 'ordered', items });
      continue;
    }

    const quoteMatch = BLOCKQUOTE_RE.exec(line);
    if (quoteMatch) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const nextQuote = BLOCKQUOTE_RE.exec(lines[i]);
        if (!nextQuote) {
          break;
        }
        quoteLines.push(nextQuote[1]);
        i += 1;
      }
      blocks.push({ kind: 'quote', text: quoteLines.join('\n') });
      continue;
    }

    const paragraphLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim().length > 0 &&
      !FENCE_RE.test(lines[i]) &&
      !HEADING_RE.test(lines[i]) &&
      !BULLET_ITEM_RE.test(lines[i]) &&
      !ORDERED_ITEM_RE.test(lines[i]) &&
      !BLOCKQUOTE_RE.test(lines[i])
    ) {
      paragraphLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ kind: 'paragraph', text: paragraphLines.join('\n') });
  }

  return blocks;
}

export interface SafeMarkdownPreviewProps {
  content: string | null | undefined;
  emptyText?: string;
  onOpenUrl?: (url: string) => Promise<boolean | void> | boolean | void;
  testID?: string;
}

/**
 * Pure React Native safe Markdown preview renderer.
 * Supports headings, bold/italic, inline code, fenced code blocks, bullet/ordered lists,
 * blockquotes, and strictly allowlisted `https://` links via `expo-web-browser`.
 * Never renders raw HTML or executes `javascript:` / `data:` / non-HTTPS URLs.
 */
/** Memoized: parsing is the expensive part of a chat or comment list. */
export const SafeMarkdownPreview = memo(function SafeMarkdownPreview({
  content,
  emptyText = '—',
  onOpenUrl,
  testID = 'safe-markdown-preview',
}: SafeMarkdownPreviewProps) {
  const { colors } = useDevFlowTheme();

  const rawText = typeof content === 'string' ? content : '';
  if (rawText.trim().length === 0) {
    return (
      <AppText variant="bodySmall" tone="muted" testID={`${testID}-empty`}>
        {emptyText}
      </AppText>
    );
  }

  const handleLinkPress = (url: string) => {
    if (!isSafeHttpsUrl(url)) {
      return;
    }
    if (onOpenUrl) {
      void onOpenUrl(url.trim());
      return;
    }
    void openSafeExternalHttpsUrl(url);
  };

  const renderInline = (text: string, baseStyle: TextStyle, keyPrefix: string): ReactNode[] => {
    const tokens = tokenizeInline(text);
    return tokens.map((token, idx) => {
      const key = `${keyPrefix}-${idx}`;
      switch (token.kind) {
        case 'text':
          return <Fragment key={key}>{token.value}</Fragment>;
        case 'bold':
          return (
            <Text key={key} style={[baseStyle, styles.bold]}>
              {token.value}
            </Text>
          );
        case 'italic':
          return (
            <Text key={key} style={[baseStyle, styles.italic]}>
              {token.value}
            </Text>
          );
        case 'code':
          return (
            <Text
              key={key}
              style={[
                styles.inlineCode,
                {
                  backgroundColor: colors.bgSurfaceInteractive,
                  color: colors.brandCyan,
                },
              ]}>
              {` ${token.value} `}
            </Text>
          );
        case 'link': {
          const safe = isSafeHttpsUrl(token.url);
          if (!safe) {
            // Render non-HTTPS / unsafe schemes strictly as plain unclickable text.
            return (
              <Text
                key={key}
                testID={`${testID}-blocked-link`}
                style={[baseStyle, { color: colors.textMuted }]}>
                {token.label}
              </Text>
            );
          }
          return (
            <Text
              key={key}
              accessibilityRole="link"
              accessibilityHint={token.url}
              testID={`${testID}-link-${idx}`}
              onPress={() => handleLinkPress(token.url)}
              style={[baseStyle, styles.link, { color: colors.brandCyan }]}>
              {token.label}
            </Text>
          );
        }
      }
    });
  };

  const blocks = parseMarkdownBlocks(rawText);
  const bodyBaseStyle: TextStyle = {
    fontFamily: FONT_FAMILIES.sansRegular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.textSecondary,
  };

  return (
    <View testID={testID} style={styles.container}>
      {blocks.map((block, blockIdx) => {
        const key = `${testID}-block-${blockIdx}`;
        switch (block.kind) {
          case 'heading': {
            const variant =
              block.level === 1
                ? 'displayMedium'
                : block.level === 2
                  ? 'headingSmall'
                  : 'cardTitle';
            const headingStyle: TextStyle = {
              color: colors.textPrimary,
              fontFamily:
                block.level <= 2 ? FONT_FAMILIES.displayBold : FONT_FAMILIES.sansSemiBold,
              fontSize: block.level === 1 ? 20 : block.level === 2 ? 17 : 15,
              lineHeight: block.level === 1 ? 28 : block.level === 2 ? 24 : 21,
            };
            return (
              <AppText
                key={key}
                variant={variant}
                tone="primary"
                selectable
                testID={`${testID}-heading-${block.level}`}>
                {renderInline(block.text, headingStyle, key)}
              </AppText>
            );
          }
          case 'code':
            return (
              <View
                key={key}
                testID={`${testID}-code-block`}
                style={[
                  styles.codeBlock,
                  {
                    backgroundColor: colors.bgCanvas,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                {block.language.length > 0 ? (
                  <AppText variant="eyebrow" tone="muted">
                    {block.language}
                  </AppText>
                ) : null}
                <AppText variant="monoCode" tone="secondary" selectable>
                  {block.code}
                </AppText>
              </View>
            );
          case 'bullet':
            return (
              <View key={key} style={styles.list}>
                {block.items.map((item, itemIdx) => (
                  <View key={`${key}-li-${itemIdx}`} style={styles.listRow}>
                    <AppText variant="bodyMedium" tone="muted" style={styles.bulletMarker}>
                      {'•'}
                    </AppText>
                    <Text selectable style={[bodyBaseStyle, styles.listText]}>
                      {renderInline(item, bodyBaseStyle, `${key}-li-${itemIdx}`)}
                    </Text>
                  </View>
                ))}
              </View>
            );
          case 'ordered':
            return (
              <View key={key} style={styles.list}>
                {block.items.map((item, itemIdx) => (
                  <View key={`${key}-ol-${itemIdx}`} style={styles.listRow}>
                    <AppText variant="bodySmall" tone="muted" style={styles.orderedMarker}>
                      {`${item.marker}.`}
                    </AppText>
                    <Text selectable style={[bodyBaseStyle, styles.listText]}>
                      {renderInline(item.text, bodyBaseStyle, `${key}-ol-${itemIdx}`)}
                    </Text>
                  </View>
                ))}
              </View>
            );
          case 'quote':
            return (
              <View
                key={key}
                style={[
                  styles.quoteBlock,
                  {
                    borderLeftColor: colors.borderStrong,
                    backgroundColor: colors.bgSurfaceElevated,
                  },
                ]}>
                <Text selectable style={bodyBaseStyle}>
                  {renderInline(block.text, bodyBaseStyle, key)}
                </Text>
              </View>
            );
          case 'paragraph':
            return (
              <Text key={key} selectable style={bodyBaseStyle}>
                {renderInline(block.text, bodyBaseStyle, key)}
              </Text>
            );
        }
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
  },
  bold: {
    fontFamily: FONT_FAMILIES.sansBold,
  },
  italic: {
    fontStyle: 'italic',
  },
  inlineCode: {
    fontFamily: FONT_FAMILIES.monoRegular,
    fontSize: 12,
    borderRadius: 4,
  },
  link: {
    textDecorationLine: 'underline',
    fontFamily: FONT_FAMILIES.sansMedium,
  },
  codeBlock: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.xs,
  },
  list: {
    gap: SPACING.xs,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  bulletMarker: {
    width: 12,
    textAlign: 'center',
  },
  orderedMarker: {
    minWidth: 18,
    fontVariant: ['tabular-nums'],
  },
  listText: {
    flex: 1,
  },
  quoteBlock: {
    borderLeftWidth: 3,
    borderTopRightRadius: RADIUS.sm,
    borderBottomRightRadius: RADIUS.sm,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
});
