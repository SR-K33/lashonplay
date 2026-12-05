/**
 * content-validate — בדיקות שלמות לחבילת התוכן (מעבר לסכמה).
 * שגיאה = יציאה עם קוד 1. אזהרה = מדווחת בלבד.
 * --deploy — בנוסף: שגיאה אם הבאנדל נבנה עם LP_INCLUDE_PENDING (פריטים שלא אושרו).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { Blueprint, EssayBank, Idiom, Question, Rule, type Source, type Verification } from '../src/content/schema';
import { checkLedger, isLatTOnly, retiredRuleRefs, type IdLedger } from './lib/gate';

const ROOT = join(import.meta.dirname, '..', 'content');
const bundlePath = join(ROOT, 'exams', 'biu-hebrew-l1', 'generated', 'bundle.json');
const ledgerPath = join(ROOT, 'exams', 'biu-hebrew-l1', 'id-ledger.json');
const DEPLOY = process.argv.includes('--deploy');
const errors: string[] = [];
const warnings: string[] = [];

const Bundle = z.object({
  version: z.string(),
  meta: z.object({ pendingIncluded: z.boolean(), held: z.array(z.string()) }).default({ pendingIncluded: false, held: [] }),
  blueprint: Blueprint,
  idioms: z.array(Idiom),
  banks: z.array(z.object({ topic: z.string(), rules: z.array(Rule), questions: z.array(Question) })),
  essay: EssayBank,
});

if (!existsSync(bundlePath)) {
  console.error('✖ bundle.json חסר — הריצו npm run content:build');
  process.exit(1);
}
const parsed = Bundle.safeParse(JSON.parse(readFileSync(bundlePath, 'utf8')));
if (!parsed.success) {
  console.error('✖ החבילה לא עוברת סכמה:\n' + z.prettifyError(parsed.error));
  process.exit(1);
}
const b = parsed.data;

/* ניבים */
const official = b.idioms.filter((i) => i.officialNo != null);
if (official.length !== 149) errors.push(`צפויים 149 ניבים רשמיים, נמצאו ${official.length}`);
const nos = new Set(official.map((i) => i.officialNo));
for (let n = 1; n <= 149; n++) if (!nos.has(n)) errors.push(`ניב מס' ${n} חסר`);
for (const i of b.idioms) {
  const ok = i.verification.status === 'verified' || i.verification.status === 'source_verified';
  if (ok && i.meaning && !i.sources.some((s) => s.url || s.tier === 'official')) warnings.push(`ניב ${i.officialNo}: מאומת ללא URL`);
  if (i.meaning && !i.meaningShort) warnings.push(`ניב ${i.officialNo}: חסר meaningShort`);
}
const shorts = new Map<string, number>();
for (const i of official) if (i.meaningShort) shorts.set(i.meaningShort, (shorts.get(i.meaningShort) ?? 0) + 1);
for (const [s, c] of shorts) if (c > 1) warnings.push(`פירוש קצר כפול (${c}): "${s}" — עלול לבלבל במשחקי התאמה`);

/* שאלות */
const allQ: z.infer<typeof Question>[] = b.banks.flatMap((x) => x.questions);
const privateDir = join(ROOT, 'private');
if (existsSync(privateDir)) {
  for (const f of readdirSync(privateDir).filter((n) => n.endsWith('.json'))) {
    const raw = JSON.parse(readFileSync(join(privateDir, f), 'utf8')) as { questions?: unknown[] };
    for (const q of raw.questions ?? []) {
      const p = Question.safeParse({
        ...(q as object),
        source: { tier: 'official', name: 'official', url: null },
        verification: { status: 'verified' },
      });
      if (p.success) allQ.push(p.data);
      else errors.push(`private/${f}: ${z.prettifyError(p.error)}`);
    }
  }
}
const ruleIds = new Set(b.banks.flatMap((x) => x.rules.map((r) => r.id)));
// פורמט מבחן בלבד (החלטת בעל המוצר 30.11): בחלק א' — רק בחירת התשובה הנכונה
for (const q of allQ) if (q.type !== 'choose_correct') errors.push(`${q.id}: סוג ${q.type} אינו בפורמט המבחן`);
const ids = new Set<string>();
for (const q of allQ) {
  if (ids.has(q.id)) errors.push(`מזהה שאלה כפול: ${q.id}`);
  ids.add(q.id);
  if (q.ruleId && !ruleIds.has(q.ruleId)) warnings.push(`${q.id}: ruleId לא קיים (${q.ruleId})`);
  if (q.type === 'spot_error') {
    const n = q.sentence.split(q.errorText).length - 1;
    if (n !== 1) errors.push(`${q.id}: errorText מופיע ${n} פעמים במשפט`);
  } else {
    if (!q.options.some((o) => o.id === q.correct)) errors.push(`${q.id}: correct לא קיים באפשרויות`);
    const texts = q.options.map((o) => o.text.trim());
    if (new Set(texts).size !== texts.length) errors.push(`${q.id}: אפשרויות כפולות`);
    if (new Set(q.options.map((o) => o.id)).size !== q.options.length) errors.push(`${q.id}: מזהי אפשרויות כפולים`);
  }
}

/* כלל שהוצא משימוש — אסור ששאלה פעילה תפנה אליו */
for (const id of retiredRuleRefs(b.banks.flatMap((x) => x.rules), allQ)) errors.push(`${id}: ruleId מפנה לכלל שהוצא משימוש (retired)`);

/* חיבור */
for (const p of b.essay.prompts) for (const w of p.taskWords) if (!p.text.includes(w)) errors.push(`${p.id}: מילת משימה "${w}" לא נמצאת בטקסט`);
for (const e of b.essay.outlineExercises) {
  const cardIds = new Set(e.cards.map((c) => c.id));
  if (e.correctOrder.length !== e.cards.length || !e.correctOrder.every((id) => cardIds.has(id))) errors.push(`${e.id}: correctOrder לא תואם לקלפים`);
}

/* source_verified שנשען רק על לשון לתיכון — תחביר (ספר בלי מפתח) — אסור; needs_review + reason */
const latT = (kind: string, id: string, v: Verification | null | undefined, sources: Source[]) => {
  if (v?.status === 'source_verified' && isLatTOnly(sources)) errors.push(`${kind} ${id}: source_verified שנשען רק על לשון לתיכון — תחביר (צריך needs_review + reason)`);
};
for (const bank of b.banks) {
  for (const r of bank.rules) latT('כלל', r.id, r.verification, [r.source, ...(r.alsoSources ?? [])]);
  for (const q of bank.questions) latT('שאלה', q.id, q.verification, [q.source]);
}
for (const i of b.idioms) latT('ניב', i.id, i.verification, i.sources);
const e = b.essay;
for (const x of [...e.connectives, ...e.prompts, ...e.paragraphTemplates]) latT('חיבור', x.id, x.verification, [x.source]);
for (const x of [...e.outlineExercises]) if (x.source) latT('חיבור', x.id, x.verification, [x.source]);
for (const x of e.selfCheck) latT('חיבור', x.id, x.verification, [x.source]);
for (const x of [...e.lessons, ...e.modelPairs]) latT('חיבור', x.id, x.verification, x.sources);

/* יציבות מזהים (SRS / התקדמות חברים): כל מזהה שהוגש אי פעם — קיים, או מוחזק בשער האימות */
if (existsSync(ledgerPath)) {
  const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as IdLedger;
  const present = new Set<string>([
    ...b.idioms.map((i) => i.id),
    ...b.banks.flatMap((x) => [...x.rules.map((r) => r.id), ...x.questions.map((q) => q.id)]),
    ...Object.values(e).flatMap((arr: { id: string }[]) => arr.map((x) => x.id)),
  ]);
  const res = checkLedger(ledger, present, new Set(b.meta.held));
  errors.push(...res.errors);
  warnings.push(...res.warnings);
} else errors.push('id-ledger.json חסר');

/* פריסה: אסור באנדל עם פריטים שלא אושרו */
if (b.meta.pendingIncluded) (DEPLOY ? errors : warnings).push('הבאנדל נבנה עם LP_INCLUDE_PENDING=1 — כולל פריטים שטרם אושרו (לא לפריסה)');

const count = (s: string) => allQ.filter((q) => q.verification.status === s).length;
console.log(`ניבים: ${official.length} רשמיים · שאלות: ${allQ.length} (verified ${count('verified')}, source_verified ${count('source_verified')}, needs_review ${count('needs_review')})`);
for (const w of warnings) console.log('⚠ ' + w);
if (errors.length) {
  for (const e of errors) console.error('✖ ' + e);
  process.exit(1);
}
console.log(`✔ content:validate עבר${DEPLOY ? ' (--deploy)' : ''}${b.meta.held.length ? ` · ${b.meta.held.length} פריטים מוחזקים בשער` : ''}`);
