/**
 * make-ledger — סקריפט חד־פעמי: יוצר את content/exams/biu-hebrew-l1/id-ledger.json מהבאנדל הנוכחי.
 * ה-ledger הוא רשימת כל המזהים שכבר הוגשו ללומדים (שאלות, כללים, ניבים, פריטי חיבור).
 * content:validate נכשל אם מזהה מהרשימה נעלם מהבאנדל (ולא מוחזק בשער האימות).
 * הרצה: npx tsx scripts/make-ledger.ts [--add]   (‎--add — מוסיף מזהים חדשים לרשימה הקיימת בלי למחוק)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IdLedger } from './lib/gate';

const EXAM = join(import.meta.dirname, '..', 'content', 'exams', 'biu-hebrew-l1');
const bundlePath = join(EXAM, 'generated', 'bundle.json');
const ledgerPath = join(EXAM, 'id-ledger.json');

type WithId = { id: string };
const b = JSON.parse(readFileSync(bundlePath, 'utf8')) as {
  idioms: WithId[];
  banks: { rules: WithId[]; questions: WithId[] }[];
  essay: Record<string, WithId[] | undefined>;
};
const ids = (arr: WithId[] | undefined) => (arr ?? []).map((x) => x.id);

const fresh: IdLedger = {
  questions: b.banks.flatMap((x) => ids(x.questions)),
  rules: b.banks.flatMap((x) => ids(x.rules)),
  idioms: ids(b.idioms),
  essay: {
    connectives: ids(b.essay.connectives),
    prompts: ids(b.essay.prompts),
    outlineExercises: ids(b.essay.outlineExercises),
    selfCheck: ids(b.essay.selfCheck),
    paragraphTemplates: ids(b.essay.paragraphTemplates),
    lessons: ids(b.essay.lessons),
    modelPairs: ids(b.essay.modelPairs),
  },
};

let ledger = fresh;
if (process.argv.includes('--add') && existsSync(ledgerPath)) {
  const old = JSON.parse(readFileSync(ledgerPath, 'utf8')) as IdLedger;
  const merge = (a: string[], c: string[]) => [...new Set([...a, ...c])];
  ledger = {
    questions: merge(old.questions, fresh.questions),
    rules: merge(old.rules, fresh.rules),
    idioms: merge(old.idioms, fresh.idioms),
    essay: Object.fromEntries(
      [...new Set([...Object.keys(old.essay), ...Object.keys(fresh.essay)])].map((k) => [k, merge(old.essay[k] ?? [], fresh.essay[k] ?? [])]),
    ),
  };
} else if (existsSync(ledgerPath)) {
  console.error('id-ledger.json כבר קיים. כדי להוסיף מזהים חדשים: --add (הרשימה לעולם לא מתקצרת).');
  process.exit(1);
}

writeFileSync(ledgerPath, JSON.stringify(ledger, null, 1) + '\n');
const essayCount = Object.values(ledger.essay).reduce((n, a) => n + a.length, 0);
console.log(`✔ id-ledger: ${ledger.questions.length} שאלות, ${ledger.rules.length} כללים, ${ledger.idioms.length} ניבים, ${essayCount} פריטי חיבור`);
