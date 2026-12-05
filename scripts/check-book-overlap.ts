/**
 * check-book-overlap — מוודא שאין בתוכן שלנו משפטים מועתקים מספרי הקריאה (הריפו ציבורי).
 * לכל מחרוזת ב-content/research/*.json, ב-content/private/*.json (שדות explanation בלבד) וב-src/copy/he.ts:
 * חלון של 6 מילים רצופות (אחרי הסרת ניקוד ופיסוק) שמופיע באחד מ-materials/books-2026-12-05/*.txt → ממצא.
 * הרצה: npx tsx scripts/check-book-overlap.ts   · יציאה 1 אם יש ממצאים.
 * הספרים נקראים רק בזמן ריצה ולא נכתבים לשום קובץ.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildBookIndex, findOverlaps, WINDOW } from './lib/overlap';

const REPO = join(import.meta.dirname, '..');
const BOOKS = join(REPO, 'materials', 'books-2026-12-05');
const t0 = Date.now();

if (!existsSync(BOOKS)) {
  console.error(`✖ תיקיית הספרים חסרה: ${BOOKS}`);
  process.exit(2);
}
const bookFiles = readdirSync(BOOKS).filter((f) => f.endsWith('.txt') && f !== 'README.txt');
const index = buildBookIndex(bookFiles.map((file) => ({ file, text: readFileSync(join(BOOKS, file), 'utf8') })));

interface Target {
  file: string;
  id: string;
  text: string;
}
const targets: Target[] = [];
const SKIP_KEYS = new Set(['source', 'sources', 'alsoSources', 'url']);

/** כל המחרוזות בעץ JSON, עם המזהה של האובייקט הקרוב ביותר */
function collect(file: string, node: unknown, id: string, key: string, onlyKeys?: Set<string>) {
  if (typeof node === 'string') {
    if (!onlyKeys || onlyKeys.has(key)) targets.push({ file, id: `${id}${key ? `.${key}` : ''}`, text: node });
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((x) => collect(file, x, id, key, onlyKeys));
    return;
  }
  if (node && typeof node === 'object') {
    const o = node as Record<string, unknown>;
    const ownId = typeof o.id === 'string' ? o.id : o.officialNo != null ? `ניב ${String(o.officialNo)}` : id;
    for (const [k, v] of Object.entries(o)) if (!SKIP_KEYS.has(k)) collect(file, v, ownId, k, onlyKeys);
  }
}

const readJson = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, ''));
for (const [dir, only] of [
  ['content/research', undefined],
  ['content/private', new Set(['explanation'])],
] as const) {
  const abs = join(REPO, dir);
  if (!existsSync(abs)) continue;
  for (const f of readdirSync(abs).filter((n) => n.endsWith('.json'))) collect(`${dir}/${f}`, readJson(join(abs, f)), f, '', only);
}

const copyPath = join(REPO, 'src', 'copy', 'he.ts');
if (existsSync(copyPath)) {
  const lines = readFileSync(copyPath, 'utf8').split(/\r?\n/);
  lines.forEach((line, n) => {
    for (const m of line.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
      const text = m[1] ?? m[2] ?? m[3] ?? '';
      if (text) targets.push({ file: 'src/copy/he.ts', id: `שורה ${n + 1}`, text });
    }
  });
}

let findings = 0;
for (const t of targets) {
  for (const hit of findOverlaps(t.text, index)) {
    findings++;
    console.log(`${t.file}:${t.id} — "${hit.text}" ← ${hit.file} עמ' ${hit.page}`);
  }
}

const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(
  `\n${findings ? '✖' : '✔'} ${findings} ממצאים · ${targets.length} מחרוזות · ${index.size} חלונות של ${WINDOW} מילים ב-${bookFiles.length} ספרים · ${secs} שנ'`,
);
process.exit(findings ? 1 : 0);
