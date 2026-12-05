/**
 * approvals — פענוח גיליון האימות (אימות-B1.md) והחלת ההחלטות על קובצי ה-JSON (פונקציות טהורות).
 * כל פריט בגיליון נפתח בשורת סימון נסתרת `<!-- item: <id> -->` ומסתיים בשורת ההחלטה:
 *   - [ ] אושר   - [ ] נדחה   הערה: ___
 */

export const ITEM_MARK = (id: string) => `<!-- item: ${id} -->`;
export const DECISION_LINE = '- [ ] אושר   - [ ] נדחה   הערה: ___';

export interface Approvals {
  approved: string[];
  rejected: string[];
  untouched: string[];
  /** סומנו גם "אושר" וגם "נדחה" — לא נוגעים ומדווחים */
  conflicts: string[];
  /** הערות שהמשתמש כתב (רק כשאינן ריקות / "___") */
  comments: Record<string, string>;
}

const ITEM_RE = /^<!-- item: (.+?) -->\s*$/;

export function parseApprovals(md: string): Approvals {
  const res: Approvals = { approved: [], rejected: [], untouched: [], conflicts: [], comments: {} };
  const blocks: { id: string; lines: string[] }[] = [];
  for (const line of md.split(/\r?\n/)) {
    const m = ITEM_RE.exec(line.trim());
    if (m) blocks.push({ id: m[1]!.trim(), lines: [] });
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
}

/**
 * מחיל החלטות על עץ JSON (משנה במקום). מחזיר את המזהים שעודכנו.
 * - אובייקט עם `id` ו-`verification` → verification.status/by/at (batch נשמר).
 * - שאלה רשמית (פרטי) עם `explanationBatch` ובלי verification → `explanationVerification`.
 */
export function applyDecisions(tree: Json, decisions: Map<string, Decision>): string[] {
  const touched: string[] = [];
  const walk = (node: Json) => {
    if (Array.isArray(node)) {
      for (const x of node) walk(x);
      return;
    }
    if (!isObj(node)) return;
    const id = typeof node.id === 'string' ? node.id : null;
    const d = id ? decisions.get(id) : undefined;
    if (id && d) {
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
