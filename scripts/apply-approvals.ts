/**
 * apply-approvals — מחיל את סימוני המשתמש בגיליון האימות על קובצי התוכן.
 * הרצה: npx tsx scripts/apply-approvals.ts materials/books-2026-12-05/אימות-B1.md [--dry-run]
 * [x] אושר → verification: { status:'verified', by:'user', at:<היום> } · [x] נדחה → status:'rejected' · לא מסומן → לא נוגעים.
 * פועל על content/research/*.json ו-content/private/*.json (בשאלה רשמית עם explanationBatch — explanationVerification).
 * אחרי ההחלה: npm run content:build && npm run content:validate
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { applyDecisions, parseApprovals, stringifyLike, today, type Decision } from './lib/approvals';

const sheetArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
const DRY = process.argv.includes('--dry-run');
if (!sheetArg || !existsSync(resolve(sheetArg))) {
  console.error('שימוש: npx tsx scripts/apply-approvals.ts <גיליון.md> [--dry-run]');
  process.exit(1);
}
const REPO = join(import.meta.dirname, '..');
const ap = parseApprovals(readFileSync(resolve(sheetArg), 'utf8'));
const at = today();

const decisions = new Map<string, Decision>();
// אישור נקשר לטביעת התוכן שבגיליון; פריט בלי טביעה (גיליון ישן) — לא מוחל
const noHash = [...ap.approved, ...ap.rejected].filter((id) => !ap.hashes[id]);
for (const id of ap.approved) if (ap.hashes[id]) decisions.set(id, { status: 'verified', at, comment: ap.comments[id], hash: ap.hashes[id] });
for (const id of ap.rejected) if (ap.hashes[id]) decisions.set(id, { status: 'rejected', at, comment: ap.comments[id], hash: ap.hashes[id] });
const stale: string[] = [];

const found = new Set<string>();
for (const dir of ['content/research', 'content/private']) {
  const abs = join(REPO, dir);
  if (!existsSync(abs)) continue;
  for (const f of readdirSync(abs).filter((n) => n.endsWith('.json'))) {
    const path = join(abs, f);
    const original = readFileSync(path, 'utf8');
    const tree = JSON.parse(original.replace(/^﻿/, ''));
    const touched = applyDecisions(tree, decisions, stale);
    if (!touched.length) continue;
    touched.forEach((id) => found.add(id));
    if (!DRY) writeFileSync(path, stringifyLike(original, tree));
    console.log(`${DRY ? '(dry-run) ' : ''}${dir}/${f}: ${touched.length} פריטים`);
  }
}

stale.forEach((id) => found.add(id));
const missing = [...decisions.keys()].filter((id) => !found.has(id));
if (stale.length || noHash.length) {
  console.error(`✖ ${stale.length + noHash.length} פריטים השתנו מאז שהגיליון נוצר (או שהגיליון ישן) ולא הוחלו: ${[...stale, ...noHash].join(', ')}`);
  console.error('  צרו גיליון חדש (verification-sheet.ts) ובדקו שוב את הפריטים האלה.');
  console.error(`  שאר ההחלטות (${found.size - stale.length}) ${DRY ? 'היו מוחלות' : 'הוחלו'} כרגיל.`);
}
console.log(`\nאושרו ${ap.approved.length} · נדחו ${ap.rejected.length} · לא סומנו ${ap.untouched.length}${ap.conflicts.length ? ` · סתירה (סומנו שניהם, לא נגעתי) ${ap.conflicts.length}: ${ap.conflicts.join(', ')}` : ''}`);
for (const [id, c] of Object.entries(ap.comments)) console.log(`  הערה ל-${id}: ${c}`);
if (missing.length) {
  console.error(`✖ ${missing.length} מזהים מהגיליון לא נמצאו בקובצי התוכן: ${missing.join(', ')}`);
  process.exit(1);
}
if (stale.length || noHash.length) process.exit(1);
console.log(DRY ? '✔ dry-run — לא נכתב דבר' : '✔ עודכן. עכשיו: npm run content:build && npm run content:validate');
