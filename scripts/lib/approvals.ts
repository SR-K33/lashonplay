/**
 * approvals — פענוח גיליון האימות (אימות-B1.md) והחלת ההחלטות על קובצי ה-JSON (פונקציות טהורות).
 * כל פריט בגיליון נפתח בשורת סימון נסתרת `<!-- item: <id> -->` ומסתיים בשורת ההחלטה:
 *   - [ ] אושר   - [ ] נדחה   הערה: ___
 */

import { createHash } from 'node:crypto';

/** הסימון כולל טביעת תוכן: אישור חל רק אם הפריט לא השתנה מאז שהגיליון נוצר */
export const ITEM_MARK = (id: string, hash?: string) => `<!-- item: ${id}${hash ? ` #${hash}` : ''} -->`;
export const DECISION_LINE = '- [ ] אושר   - [ ] נדחה   הערה: ___';

export interface Approvals {
  approved: string[];
  rejected: string[];
  untouched: string[];
  /** סומנו גם "אושר" וגם "נדחה" — לא נוגעים ומדווחים */
  conflicts: string[];
  /** הערות שהמשתמש כתב (רק כשאינן ריקות / "___") */
  comments: Record<string, string>;
  /** טביעת התוכן של כל פריט כפי שהוצג בגיליון */
  hashes: Record<string, string>;
}

const ITEM_RE = /^<!-- item: (\S+?)(?: #([0-9a-f]+))? -->\s*$/;

export function parseApprovals(md: string): Approvals {
  const res: Approvals = { approved: [], rejected: [], untouched: [], conflicts: [], comments: {}, hashes: {} };
  const blocks: { id: string; lines: string[] }[] = [];
  for (const line of md.split(/\r?\n/)) {
    const m = ITEM_RE.exec(line.trim());
    if (m) {
      blocks.push({ id: m[1]!.trim(), lines: [] });
      if (m[2]) res.hashes[m[1]!.trim()] = m[2];
    }
    else blocks.at(-1)?.lines.push(line);
  }
  for (const { id, lines } of blocks) {
    const decision = [...lines].reverse().find((l) => /אושר/.test(l) && /נדחה/.test(l) && /\[[ xX]?\]/.test(l));
    if (!decision) {
      res.untouched.push(id);
      continue;
    }
    const ok = /\[[xX]\]\s*אושר/.test(decision);
    const no = /\[[xX]\]\s*נדחה/.test(decision);
    if (ok && no) res.conflicts.push(id);
    else if (ok) res.approved.push(id);
    else if (no) res.rejected.push(id);
    else res.untouched.push(id);
    const comment = /הערה:\s*(.*)$/.exec(decision)?.[1]?.replace(/_{2,}/g, '').trim();
    if (comment) res.comments[id] = comment;
  }
  return res;
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };
const isObj = (v: Json | undefined): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

export interface Decision {
  status: 'verified' | 'rejected';
  at: string;
  comment?: string;
  /** טביעת התוכן מהגיליון; אם התוכן השתנה מאז — לא מחילים */
  hash?: string;
}

/** טביעת תוכן של פריט — בלי שדות האימות (כדי שאישור לא ישנה אותה) */
export function contentHash(node: unknown): string {
  const strip = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(strip);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const k of Object.keys(v).sort()) {
        if (k === 'verification' || k === 'explanationVerification') continue;
        out[k] = strip((v as Record<string, unknown>)[k]);
      }
      return out;
    }
    return v;
  };
  return createHash('sha1').update(JSON.stringify(strip(node))).digest('hex').slice(0, 10);
}

/** מזהה → טביעת תוכן, לכל אובייקט עם id בעץ */
export function collectHashes(tree: unknown, out = new Map<string, string>()): Map<string, string> {
  if (Array.isArray(tree)) for (const x of tree) collectHashes(x, out);
  else if (tree && typeof tree === 'object') {
    const o = tree as Record<string, unknown>;
    if (typeof o.id === 'string' && !out.has(o.id)) out.set(o.id, contentHash(o));
    for (const v of Object.values(o)) collectHashes(v, out);
  }
  return out;
}

/**
 * מחיל החלטות על עץ JSON (משנה במקום). מחזיר את המזהים שעודכנו.
 * - אובייקט עם `id` ו-`verification` → verification.status/by/at (batch נשמר).
 * - שאלה רשמית (פרטי) עם `explanationBatch` ובלי verification → `explanationVerification`.
 */
export function applyDecisions(tree: Json, decisions: Map<string, Decision>, stale: string[] = []): string[] {
  const touched: string[] = [];
  const walk = (node: Json) => {
    if (Array.isArray(node)) {
      for (const x of node) walk(x);
      return;
    }
    if (!isObj(node)) return;
    const id = typeof node.id === 'string' ? node.id : null;
    const d = id ? decisions.get(id) : undefined;
    if (id && d && d.hash && d.hash !== contentHash(node)) {
      stale.push(id);
    } else if (id && d) {
      const stamp: Obj = { status: d.status, by: 'user', at: d.at };
      if (d.comment) stamp.userComment = d.comment;
      if (isObj(node.verification)) {
        Object.assign(node.verification, stamp);
        touched.push(id);
      } else if (typeof node.explanationBatch === 'string') {
        node.explanationVerification = { ...stamp, batch: node.explanationBatch };
        touched.push(id);
      }
    }
    for (const v of Object.values(node)) walk(v);
  };
  walk(tree);
  return touched;
}

/** כתיבה חזרה בלי לשנות BOM / סוף שורה / הזחה של הקובץ המקורי */
export function stringifyLike(original: string, value: unknown): string {
  const bom = original.charCodeAt(0) === 0xfeff;
  const body = bom ? original.slice(1) : original;
  const crlf = body.includes('\r\n');
  const indent = (/\r?\n([ \t]*)\S/.exec(body)?.[1] ?? '  ').length || 2;
  let out = JSON.stringify(value, null, indent);
  if (body.endsWith('\n')) out += '\n';
  if (crlf) out = out.replace(/\r?\n/g, '\r\n');
  return (bom ? '﻿' : '') + out;
}

export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
