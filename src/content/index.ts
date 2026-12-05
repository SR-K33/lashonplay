import bundleJson from '@content/exams/biu-hebrew-l1/generated/bundle.json';
import {
  Blueprint,
  EssayBank,
  EssayPrompt,
  type EssayPrompt as EssayPromptT,
  Idiom,
  Question,
  type Rule,
  type Topic,
  type TopicBank,
} from './schema';
import { z } from 'zod';

/**
 * טעינת תוכן.
 * - bundle.json — נוצר ע"י `npm run content:build` (נכנס לריפו).
 * - content/private/*.json — חומר רשמי מילולי; gitignored; נטען רק כשקיים מקומית.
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

const OFFICIAL_SOURCE = {
  tier: 'official' as const,
  name: 'דפי ההדרכה בר-אילן נובמבר 2026 — שאלון לדוגמה',
  url: null,
  locator: 'עמ\' 9–13, תשובון עמ\' 14–19',
};

function loadPrivate(): Question[] {
  const out: Question[] = [];
  for (const mod of Object.values(privateModules)) {
    for (const raw of mod.default.questions ?? []) {
      const p = Question.safeParse({
        ...(raw as object),
        origin: 'official',
        source: OFFICIAL_SOURCE,
        verification: { status: 'verified', note: 'תשובה לפי ההדגשה בתשובון הרשמי' },
      });
      if (p.success) out.push(p.data);
      else console.warn('private question invalid', raw, p.error);
    }
  }
  return out;
}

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

export const officialQuestions: Question[] = loadPrivate();

/** נושאי החיבור הרשמיים (פרטי) — מילות המשימה לפי ההדגשה בתשובון, עמ' 18–19 */
export const officialEssayPrompts: EssayPromptT[] = Object.values(privateModules).flatMap((mod) =>
  (mod.default.essayPrompts ?? []).flatMap((raw) => {
    const p = EssayPrompt.safeParse({
      ...(raw as object),
      source: { tier: 'official', name: 'דפי ההדרכה בר-אילן נובמבר 2026 — שאלון לדוגמה', url: null, locator: "עמ' 13; מילות המשימה לפי התשובון עמ' 18–19" },
      verification: { status: 'verified', note: null },
    });
    return p.success ? [p.data] : [];
  }),
);
export const hasOfficialPack = officialQuestions.length > 0;

export function rulesFor(topic: Topic): Rule[] {
  return active(banks.get(topic)?.rules ?? []);
}
export const ruleById = new Map<string, Rule>(
  [...banks.values()].flatMap((b) => b.rules.map((r) => [r.id, r] as const)),
);

/** שאלות מקוריות + (אם קיימות מקומית) שאלות רשמיות */
export function questionsFor(topic: Topic, opts: { includeOfficial?: boolean } = {}): Question[] {
  const own = banks.get(topic)?.questions ?? [];
  const off = opts.includeOfficial ? officialQuestions.filter((q) => q.topic === topic) : [];
  return active([...own, ...off]);
}

export function subtopicsFor(topic: Topic): string[] {
  return [...new Set(active(banks.get(topic)?.questions ?? []).map((q) => q.subtopic))];
}
