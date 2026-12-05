/**
 * gate — "שער האימות" של content-build ובדיקות היציבות של content-validate (פונקציות טהורות).
 * פריט שנושא verification.batch נכנס לבאנדל רק כשהוא verified.
 * build עם LP_INCLUDE_PENDING=1 כולל פריטים ממתינים (לתצוגה מקומית בלבד) — אבל לא פריטים שנדחו.
 */
import type { Question, Rule, Source, Verification } from '../../src/content/schema';

/** שמות המקור הקבועים לספרי הקריאה (Global Constraints בתוכנית) */
export const BOOK_SOURCE_NAMES = {
  shalavB: 'ליפקין ובדיחי־קלפוס, שלב ב (מט"ח 2007)',
  avinon: 'אבינון, עיין ערך (מט"ח)',
  ltTachbir: 'לשון לתיכון — תחביר 70% (מט"ח 2017)',
  ltTzurot: 'לשון לתיכון — צורות 30% (מט"ח 2017)',
  zanaZinger: 'זנה־זינגר, בין הספל לבזיך (2006)',
} as const;
export const LT_TACHBIR = BOOK_SOURCE_NAMES.ltTachbir;

type Gated = { verification?: Pick<Verification, 'status' | 'batch'> | null };

/** פריט בסבב אימות שטרם אושר */
export function isPending(v: Pick<Verification, 'status' | 'batch'> | null | undefined): boolean {
  return !!v && !!v.batch && v.status !== 'verified';
}

function isRejectedBatch(v: Pick<Verification, 'status' | 'batch'> | null | undefined): boolean {
  return !!v && !!v.batch && v.status === 'rejected';
}

export function applyGate<T extends Gated>(items: T[], includePending: boolean): { kept: T[]; held: T[] } {
  const kept: T[] = [];
  const held: T[] = [];
  for (const it of items) {
    const hold = includePending ? isRejectedBatch(it.verification) : isPending(it.verification);
    (hold ? held : kept).push(it);
  }
  return { kept, held };
}

/** שער לבנק נושא: כלל מוחזק → גם השאלות שתלויות בו מוחזקות */
export function gateBank(
  rules: Rule[],
  questions: Question[],
  includePending: boolean,
): { rules: Rule[]; questions: Question[]; held: string[] } {
  const r = applyGate(rules, includePending);
  const heldRuleIds = new Set(r.held.map((x) => x.id));
  const q = applyGate(questions, includePending);
  const keptQ: Question[] = [];
  const heldQ: Question[] = [...q.held];
  for (const x of q.kept) (x.ruleId && heldRuleIds.has(x.ruleId) ? heldQ : keptQ).push(x);
  return { rules: r.kept, questions: keptQ, held: [...r.held.map((x) => x.id), ...heldQ.map((x) => x.id)] };
}

/** id-ledger.json — כל המזהים שהיו בבאנדל; מזהה לא נעלם (SRS / התקדמות חברים) */
export interface IdLedger {
  questions: string[];
  rules: string[];
  idioms: string[];
  essay: Record<string, string[]>;
}

export function ledgerEntries(ledger: IdLedger): { kind: string; id: string }[] {
  return [
    ...ledger.questions.map((id) => ({ kind: 'שאלה', id })),
    ...ledger.rules.map((id) => ({ kind: 'כלל', id })),
    ...ledger.idioms.map((id) => ({ kind: 'ניב', id })),
    ...Object.entries(ledger.essay).flatMap(([k, ids]) => ids.map((id) => ({ kind: `חיבור/${k}`, id }))),
  ];
}

/** מזהה מה-ledger שחסר בבאנדל: מוחזק בשער → אזהרה; אחרת → שגיאה */
export function checkLedger(ledger: IdLedger, present: Set<string>, held: Set<string>): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const { kind, id } of ledgerEntries(ledger)) {
    if (present.has(id)) continue;
    if (held.has(id)) warnings.push(`${kind} ${id}: מוחזק בשער האימות (ממתין לאישור)`);
    else errors.push(`${kind} ${id}: נעלם מהבאנדל — מזהים לא נמחקים (להשתמש ב-retired: true)`);
  }
  return { errors, warnings };
}

/** כל המקורות הם לשון לתיכון — תחביר (ספר בלי מפתח תשובות) */
export function isLatTOnly(sources: Pick<Source, 'name'>[]): boolean {
  return sources.length > 0 && sources.every((s) => s.name.trim() === LT_TACHBIR);
}

/** שאלות פעילות שמפנות לכלל שהוצא משימוש */
export function retiredRuleRefs(rules: Pick<Rule, 'id' | 'retired'>[], questions: Pick<Question, 'id' | 'ruleId' | 'retired'>[]): string[] {
  const retired = new Set(rules.filter((r) => r.retired).map((r) => r.id));
  return questions.filter((q) => !q.retired && q.ruleId && retired.has(q.ruleId)).map((q) => q.id);
}
