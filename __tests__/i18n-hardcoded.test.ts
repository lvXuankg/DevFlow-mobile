import fs from 'node:fs';
import path from 'node:path';

import ts from 'typescript';

import { getBoardAdminCopy } from '@/i18n/board-admin-copy';
import { getLibCopy } from '@/i18n/lib-copy';
import { getShellCopy } from '@/i18n/shell-copy';
import { getTaskFilesCopy } from '@/i18n/task-files-copy';
import { getUploadCopy } from '@/i18n/upload-copy';

const VIETNAMESE =
  /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
const SRC_DIR = path.join(__dirname, '..', 'src');

/** Files that hold their own vi/en pairs, dev-only screens, or defaults no screen renders. */
const ALLOWED_FILES = new Set<string>([
  'components/board/board-more-menu-sheet.tsx',
  'components/board/board-schedule-math.ts',
  'components/board/quick-capture-sheet.tsx',
  'components/dev-kit-preview.tsx',
  'components/molecules/board-sub-nav.tsx',
  'components/molecules/bottom-tab-bar.tsx',
  'components/task-detail/comment-reaction-bar.tsx',
  'components/task-detail/schedule-estimation-sheet.tsx',
  'lib/error-code-copy.ts',
  'lib/error-messages.ts',
  'theme/tokens.ts',
]);

function listSourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === '__tests__' ? [] : listSourceFiles(full);
    }
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

function findVietnameseLiterals(file: string): string[] {
  const text = fs.readFileSync(file, 'utf8');
  if (!VIETNAMESE.test(text)) {
    return [];
  }
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    const isText =
      ts.isStringLiteralLike(node) || ts.isJsxText(node) || ts.isTemplateExpression(node);
    if (isText && VIETNAMESE.test(node.getText())) {
      const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
      found.push(`${line}: ${node.getText().trim()}`);
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function collectStrings(value: unknown, prefix = ''): [string, string][] {
  if (typeof value === 'function') {
    const args = Array.from({ length: value.length }, (_, index) => index + 2);
    return [[prefix, String(value(...args))]];
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, child]) =>
      collectStrings(child, prefix ? `${prefix}.${key}` : key),
    );
  }
  return [[prefix, String(value)]];
}

describe('hardcoded Vietnamese copy', () => {
  it('keeps user-facing Vietnamese inside src/i18n so English mode stays English', () => {
    const offenders = listSourceFiles(SRC_DIR).flatMap((file) => {
      const relative = path.relative(SRC_DIR, file).split(path.sep).join('/');
      if (relative.startsWith('i18n/') || ALLOWED_FILES.has(relative)) {
        return [];
      }
      return findVietnameseLiterals(file).map((hit) => `${relative}:${hit}`);
    });
    expect(offenders).toEqual([]);
  });

  it.each([
    ['board admin', getBoardAdminCopy],
    ['task files', getTaskFilesCopy],
    ['shell', getShellCopy],
    ['upload', getUploadCopy],
    ['lib', getLibCopy],
  ] as const)('has no Vietnamese or empty text in the English %s copy', (_name, getCopy) => {
    const english = collectStrings(getCopy('en'));
    const vietnamese = collectStrings(getCopy('vi'));
    expect(english.map(([key]) => key)).toEqual(vietnamese.map(([key]) => key));
    expect(english.filter(([, text]) => !text.trim() || VIETNAMESE.test(text))).toEqual([]);
  });
});
