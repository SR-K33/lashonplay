import bundleJson from '@content/exams/biu-hebrew-l1/generated/bundle.json';
import { Blueprint, EssayBank, Idiom, type Question, type Rule, type Topic, type TopicBank } from './schema';
import { z } from 'zod';
import { getOfficialQuestions, useOfficialPack } from './official';

export {
  getOfficialEssayPrompts,
  getOfficialQuestions,
  hasOfficialPack,
  useHasOfficialPack,
  useOfficialEssayPrompts,
  useOfficialPack,
} from './official';

/**
 * טעינת תוכן.
 * - bundle.json — נוצר ע"י `npm run content:build` (נכנס לריפו).
 * - content/private/*.json — חומר רשמי מילולי; gitignored; נטען רק כשקיים מקומית.
 *   בפריסה (Vercel) התיקייה לא נשלחת (.vercelignore) — הגלוב ריק והשאלון מגיע מהשרת (official.ts).
 */
const Bundle = z.object({
  version: z.string(),
  blueprint: Blueprint,
  idioms: z.array(Idiom),
  banks: z.array(z.object({ topic: z.string(), rules: z.array(z.any()), questions: z.array(z.any()) })),
  essay: EssayBank,
});

const bundle = Bundle.parse(bundleJson);

const privateModules = import.meta.glob<{ default: { questions?: unknown[]; essayPrompts?: unknown[] } }>('/content/private/*.json', {
  eager: true,
});

export const contentVersion = bundle.version;
export const blueprint = bundle.blueprint;
export const idioms: Idiom[] = bundle.idioms;
export const officialIdioms = idioms.filter((i) => i.officialNo != null);
export const idiomById = new Map(idioms.map((i) => [i.id, i]));

/** פריט שהוצא משימוש נשאר בבאנדל (מזהים יציבים ל-SRS ולהערות עמיתים) אבל לא מוגש */
const active = <T extends { retired?: boolean }>(xs: T[]): T[] => xs.filter((x) => !x.retired);

/** בנק החיבור — בלי פריטי בדיקה עצמית שהוצאו משימוש (מרוכז כאן, כדי שהצרכנים לא יצטרכו לסנן) */
export const essayBank = { ...bundle.essay, selfCheck: active(bundle.essay.selfCheck) };

const banks = new Map<Topic, TopicBank>();
for (const b of bundle.banks) {
  banks.set(b.topic as Topic, {
    topic: b.topic as Topic,
    rules: b.rules as Rule[],
    questions: b.questions as Question[],
  });
}

// קובץ מקומי (פיתוח) — גובר על השרת
const localPack = Object.values(privateModules).reduce<{ questions: unknown[]; essayPrompts: unknown[] }>(
  (acc, mod) => ({ questions: [...acc.questions, ...(mod.default.questions ?? [])], essayPrompts: [...acc.essayPrompts, ...(mod.default.essayPrompts ?? [])] }),
  { questions: [], essayPrompts: [] },
);
if (localPack.questions.length || localPack.essayPrompts.length) useOfficialPack.getState().setPack(localPack, 'local');

export function rulesFor(topic: Topic): Rule[] {
  return active(banks.get(topic)?.rules ?? []);
}
export const ruleById = new Map<string, Rule>(
  [...banks.values()].flatMap((b) => b.rules.map((r) => [r.id, r] as const)),
);

/** שאלות מקוריות + (אם יש חבילה — מקומית או מהשרת) שאלות רשמיות */
export function questionsFor(topic: Topic, opts: { includeOfficial?: boolean } = {}): Question[] {
  const own = banks.get(topic)?.questions ?? [];
  const off = opts.includeOfficial ? getOfficialQuestions().filter((q) => q.topic === topic) : [];
  return active([...own, ...off]);
}

export function subtopicsFor(topic: Topic): string[] {
  return [...new Set(active(banks.get(topic)?.questions ?? []).map((q) => q.subtopic))];
}
