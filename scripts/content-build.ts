/**
 * content-build — מאחד את קובצי התוכן (בסיס רשמי + תוצרי מחקר) לחבילה אחת מאומתת-סכמה.
 * קלט:  content/exams/biu-hebrew-l1/idioms.base.json, content/research/*.json
 * פלט:  content/exams/biu-hebrew-l1/generated/bundle.json
 * פריט שלא עובר סכמה — לא נכנס לחבילה ומדווח.
 * שער אימות: פריט עם verification.batch שאינו verified מוחזק (meta.held). LP_INCLUDE_PENDING=1 — כולל אותם (תצוגה מקומית בלבד).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import {
  Blueprint,
  EssayBank,
  EssayLesson,
  Idiom,
  ModelPair,
  Question,
  Rule,
  type Source,
  type Topic,
  type Verification,
} from '../src/content/schema';
import { applyGate, gateBank } from './lib/gate';

const ROOT = join(import.meta.dirname, '..', 'content');
const EXAM = join(ROOT, 'exams', 'biu-hebrew-l1');
const RESEARCH = join(ROOT, 'research');
const OUT_DIR = join(EXAM, 'generated');

const problems: string[] = [];
const INCLUDE_PENDING = process.env.LP_INCLUDE_PENDING === '1';
/** מזהי פריטים שמוחזקים בשער האימות */
const held: string[] = [];
function gate<T extends { id: string; verification?: Verification | null }>(items: T[]): T[] {
  const g = applyGate(items, INCLUDE_PENDING);
  held.push(...g.held.map((x) => x.id));
  return g.kept;
}
const readJson = (p: string): unknown => JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, ''));
const tryRead = (p: string): unknown | null => (existsSync(p) ? readJson(p) : null);

type Loose = Record<string, unknown>;

const OFFICIAL_GUIDE: Source = {
  tier: 'official',
  name: 'דפי ההדרכה בר-אילן נובמבר 2026',
  url: null,
  locator: null,
};

/* ---------- ניבים ---------- */
function buildIdioms() {
  const base = readJson(join(EXAM, 'idioms.base.json')) as { source: Source; idioms: Loose[] };
  const research = new Map<string, Loose>();
  if (existsSync(RESEARCH)) {
    for (const f of readdirSync(RESEARCH).filter((n) => /^idioms-batch-\d+\.json$/.test(n))) {
      const arr = readJson(join(RESEARCH, f));
      if (!Array.isArray(arr)) {
        problems.push(`${f}: לא מערך`);
        continue;
      }
      for (const r of arr as Loose[]) {
        const key = r.officialNo != null ? `no:${r.officialNo}` : `t:${String(r.text).trim()}`;
        research.set(key, r);
      }
    }
  }
  // מסיחים בסגנון המבחן (פירושים שגויים + צורות שגויות)
  const distractors = new Map<string, { trapMeanings?: string[]; wrongForms?: string[] }>();
  const dPath = join(RESEARCH, 'idiom-distractors.json');
  if (existsSync(dPath)) {
    for (const d of readJson(dPath) as Loose[]) {
      const key = d.officialNo != null ? `no:${d.officialNo}` : `t:${String(d.text).trim()}`;
      distractors.set(key, { trapMeanings: d.trapMeanings as string[], wrongForms: d.wrongForms as string[] });
    }
  }
  const out: Idiom[] = [];
  for (const b of base.idioms) {
    const key = b.officialNo != null ? `no:${b.officialNo}` : `t:${String(b.text).trim()}`;
    const r = research.get(key);
    if (r && String(r.text).replace(/[֑-ׇ]/g, '') !== String(b.text).replace(/[֑-ׇ]/g, '')) {
      problems.push(`ניב ${String(b.officialNo)}: טקסט המחקר "${String(r.text)}" שונה מהרשמי "${String(b.text)}" — נשמר הרשמי`);
    }
    const rawSources = (r?.sources as Loose[] | undefined) ?? [];
    const sources: Source[] = [
      { ...base.source },
      ...rawSources.map((s) => ({
        tier: (s.url ? 'reference' : 'official') as Source['tier'],
        name: String(s.name ?? 'מקור'),
        url: (s.url as string | null) ?? null,
        locator: (s.locator as string | null) ?? null,
        accessed: (s.accessed as string | null) ?? null,
      })),
    ];
    const candidate = {
      id: b.id,
      officialNo: b.officialNo ?? null,
      text: b.text, // הנוסח הרשמי תמיד גובר
      meaning: r?.meaning ?? null,
      meaningShort: r?.meaningShort ?? null,
      literal: r?.literal ?? null,
      example: r?.example ?? null,
      mnemonic: r?.mnemonic ?? null,
      origin: r?.origin ?? null,
      note: b.note ?? null,
      trapMeanings: distractors.get(key)?.trapMeanings,
      wrongForms: distractors.get(key)?.wrongForms,
      sources,
      verification: r?.verification ?? { status: 'draft', note: 'פירוש טרם נאסף' },
    };
    // פירוש ללא שום מקור חיצוני (ולא רשמי) — לא יוצג כהסבר: מורד ל-draft
    const hasExternal = rawSources.length > 0;
    if (r && !hasExternal && candidate.verification && (candidate.verification as Loose).status !== 'verified') {
      candidate.verification = { status: 'draft', note: 'לא נמצא מקור לפירוש — ממתין לבדיקה' };
    }
    const parsed = Idiom.safeParse(candidate);
    if (parsed.success) out.push(parsed.data);
    else problems.push(`ניב ${String(b.id)}: ${z.prettifyError(parsed.error)}`);
  }
  return out;
}

/* ---------- המרה לפורמט המבחן (החלטת בעל המוצר 30.11: "רק פורמט מבחן") ----------
 * שיבושים  — spot_error  → "בחרו את המשפט התקין": המשפט המקורי (עם השיבוש) מול המשפט המתוקן (2 אפשרויות, כמו בשאלון).
 * כתיב     — spelling_choice (מילה במשפט) → "בחרו את המשפט הכתוב נכון": כל אפשרות היא המשפט המלא.
 * פיסוק    — gershayim → בחירת משפט (כבר בפורמט משפט).
 * המזהים נשמרים — ההתקדמות של המשתמשים ממשיכה.
 */
function toExamFormat(q: Loose, topic: Topic): Loose {
  if (q.type === 'spot_error') {
    const sentence = String(q.sentence);
    const fixed = sentence.replace(String(q.errorText), String(q.fixText));
    if (fixed === sentence) {
      problems.push(`${String(q.id)}: לא ניתן להמיר (errorText לא נמצא)`);
      return q;
    }
    return {
      id: q.id,
      topic,
      subtopic: q.subtopic,
      ruleId: q.ruleId,
      difficulty: q.difficulty,
      type: 'choose_correct',
      prompt: 'בחרו את המשפט התקין',
      stem: null,
      options: [
        { id: 'orig', text: sentence },
        { id: 'fixed', text: fixed },
      ],
      correct: 'fixed',
      explanation: q.explanation,
      verification: q.verification,
    };
  }
  if (q.type === 'spelling_choice' && typeof q.stem === 'string' && q.stem.includes('___')) {
    const stem = q.stem;
    const options = (q.options as { id: string; text: string }[]).map((o) => ({ id: o.id, text: stem.replace('___', o.text) }));
    return {
      ...q,
      topic,
      type: 'choose_correct',
      prompt: 'בחרו את המשפט הכתוב נכון לפי כללי הכתיב חסר הניקוד',
      stem: null,
      options,
    };
  }
  if (q.type === 'gershayim') return { ...q, topic, type: 'choose_correct' };
  return { ...q, topic };
}

/* ---------- ניסוח ניטרלי (החלטת בעל המוצר: בלי פנייה ברבים) ----------
 * השאלות משותפות לכל המשתמשים (חדרים, אתגר יומי, דו-קרב) — לכן ניסוח שאלה סתמי, לא פנייה בגוף שני.
 * לא חל על התוכן הרשמי (content/private) — שם הנוסח מועתק מהחוברת.
 */
const NEUTRAL: [RegExp, string][] = [
  [/^לפניכם (.+?)\. בחרו את הכתיבה הנכונה$/, 'לפניך $1. מהי הכתיבה הנכונה?'],
  [/^בחרו את המשפט התקין$/, 'איזה משפט תקין?'],
  [/^בחרו את המשפט הכתוב נכון לפי כללי הכתיב חסר הניקוד$/, 'איזה משפט כתוב נכון לפי כללי הכתיב חסר הניקוד?'],
  [/^בחרו את המשפט המפוסק נכון$/, 'איזה משפט מפוסק נכון?'],
  [/^בחרו את הכתיבה הנכונה$/, 'מהי הכתיבה הנכונה?'],
  [/^בחרו את המשפט שאין בו דו־משמעות$/, 'באיזה משפט אין דו־משמעות?'],
  [/^בחרו את המשפט השגוי$/, 'איזה משפט שגוי?'],
];
function neutralPrompt(q: Loose): Loose {
  if (typeof q.prompt !== 'string') return q;
  let prompt = q.prompt.trim();
  for (const [re, to] of NEUTRAL) prompt = prompt.replace(re, to);
  if (/(^|\s)(בחרו|סמנו|לפניכם|כתבו|מצאו)(\s|$)/.test(prompt)) problems.push(`${String(q.id)}: ניסוח בפנייה ברבים — "${prompt}"`);
  return { ...q, prompt };
}

/* ---------- בנקי שאלות ---------- */
function buildBank(file: string, topic: Topic) {
  const raw = tryRead(join(RESEARCH, file)) as { rules?: Loose[]; questions?: Loose[] } | null;
  const rules: Rule[] = [];
  const questions: Question[] = [];
  if (!raw) return { topic, rules, questions };
  for (const r of raw.rules ?? []) {
    const p = Rule.safeParse({ ...r, topic });
    if (p.success) rules.push(p.data);
    else problems.push(`${file} rule ${String(r.id)}: ${z.prettifyError(p.error)}`);
  }
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  for (const q of raw.questions ?? []) {
    const rule = q.ruleId ? ruleById.get(String(q.ruleId)) : undefined;
    const source = (q.source as Source | undefined) ?? rule?.source ?? { ...OFFICIAL_GUIDE, tier: 'draft', name: 'מקורי' };
    const p = Question.safeParse({ ...neutralPrompt(toExamFormat(q, topic)), origin: 'original', source });
    if (p.success) questions.push(p.data);
    else problems.push(`${file} q ${String(q.id)}: ${z.prettifyError(p.error)}`);
  }
  const g = gateBank(rules, questions, INCLUDE_PENDING);
  held.push(...g.held);
  return { topic, rules: g.rules, questions: g.questions };
}

function buildEssay() {
  const raw = tryRead(join(RESEARCH, 'essay.json'));
  const empty = { connectives: [], prompts: [], outlineExercises: [], selfCheck: [], paragraphTemplates: [], lessons: [], modelPairs: [] };
  if (!raw) return empty;
  const r = raw as Record<string, Loose[]>;
  const pick = <T extends z.ZodType>(schema: T, arr: Loose[] | undefined, label: string): z.infer<T>[] => {
    const res: z.infer<T>[] = [];
    for (const it of arr ?? []) {
      const p = schema.safeParse(it);
      if (p.success) res.push(p.data);
      else problems.push(`essay ${label} ${String(it.id)}: ${z.prettifyError(p.error)}`);
    }
    return gate(res as (z.infer<T> & { id: string })[]);
  };
  return {
    connectives: pick(EssayBank.shape.connectives.element, r.connectives, 'connective'),
    prompts: pick(EssayBank.shape.prompts.element, r.prompts, 'prompt'),
    outlineExercises: pick(EssayBank.shape.outlineExercises.element, r.outlineExercises, 'outline'),
    selfCheck: pick(EssayBank.shape.selfCheck.element, r.selfCheck, 'selfCheck'),
    paragraphTemplates: pick(EssayBank.shape.paragraphTemplates.element, r.paragraphTemplates, 'template'),
    lessons: pick(EssayLesson, r.lessons, 'lesson'),
    modelPairs: pick(ModelPair, r.modelPairs, 'modelPair'),
  };
}

const blueprint = Blueprint.parse(readJson(join(EXAM, 'blueprint.json')));
const idioms = gate(buildIdioms());
const banks = [
  buildBank('shibbushim.json', 'shibbushim'),
  buildBank('punctuation.json', 'punctuation'),
  buildBank('spelling.json', 'spelling'),
];
const essay = buildEssay();

const version = new Date().toISOString();
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(
  join(OUT_DIR, 'bundle.json'),
  JSON.stringify({ version, meta: { pendingIncluded: INCLUDE_PENDING, held }, blueprint, idioms, banks, essay }, null, 1),
);

const count = (s: string) => idioms.filter((i) => i.verification.status === s).length;
console.log(`✔ bundle ${version}`);
console.log(
  `  ניבים: ${idioms.length} (source_verified ${count('source_verified')}, needs_review ${count('needs_review')}, draft ${count('draft')})`,
);
for (const b of banks) console.log(`  ${b.topic}: ${b.rules.length} כללים, ${b.questions.length} שאלות`);
console.log(`  חיבור: ${essay.prompts.length} נושאים, ${essay.connectives.length} מילות קישור, ${essay.outlineExercises.length} תרגילי שלד, ${essay.lessons.length} שיעורים, ${essay.modelPairs.length} זוגות דגם`);
if (INCLUDE_PENDING) console.log('  ⚠ LP_INCLUDE_PENDING=1 — הבאנדל כולל פריטים שטרם אושרו. לא לפריסה!');
else if (held.length) console.log(`  שער אימות: ${held.length} פריטים מוחזקים (ממתינים לאישור) — ${held.slice(0, 8).join(', ')}${held.length > 8 ? '…' : ''}`);
if (problems.length) {
  console.log(`\n⚠ ${problems.length} בעיות (הפריטים לא נכללו):`);
  for (const p of problems) console.log('  - ' + p);
}
