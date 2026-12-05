import { getOfficialQuestions, idiomById, questionsFor, ruleById } from '@/content';
import type { Idiom, Question, Rule, Source, Topic, Verification } from '@/content/schema';
import { mistakeIds } from './progress';
import { hasUsableMeaning } from './idioms';
import type { ItemState } from './srs';

/**
 * דף חזרה אחרון (spec: docs/superpowers/specs/2026-11-30-phase3-review-design.md).
 * מציג רק תוכן קיים — כללים, תשובות ופירושים מהמאגר, עם המקור שלהם.
 */

export type MistakeWhy = 'rule' | 'misread' | 'confused';
export const WHY_LABEL: Record<MistakeWhy, string> = { rule: 'לא ידעתי את הכלל', misread: 'קראתי לא נכון', confused: 'התבלבלתי בין אפשרויות' };

export interface ReviewEntry {
  id: string;
  topic: Topic;
  prompt: string;
  stem: string | null;
  correct: string;
  source: Source;
  verification: Verification;
  why?: MistakeWhy;
}
export interface RuleGroup {
  rule: Rule;
  entries: ReviewEntry[];
}
export interface IdiomEntry {
  id: string;
  text: string;
  meaning: string | null;
  verification: Verification;
  source: Source | undefined;
  why?: MistakeWhy;
}
export interface ReviewSheet {
  confident: ReviewEntry[];
  rules: RuleGroup[];
  noRule: ReviewEntry[];
  idioms: IdiomEntry[];
  whyCounts: Record<MistakeWhy, number>;
}

let questionIndex: Map<string, Question> | null = null;
let indexedOfficial: Question[] | null = null;
function questionById(id: string): Question | undefined {
  // החבילה הרשמית יכולה להגיע מהשרת אחרי הטעינה — בונים מחדש כשהיא משתנה
  const official = getOfficialQuestions();
  if (!questionIndex || indexedOfficial !== official) {
    indexedOfficial = official;
    questionIndex = new Map(
      [...(['shibbushim', 'spelling', 'punctuation'] as Topic[]).flatMap((t) => questionsFor(t)), ...official].map((q) => [q.id, q]),
    );
  }
  return questionIndex.get(id);
}

function toEntry(q: Question, why: MistakeWhy | undefined): ReviewEntry {
  const correct = q.type === 'spot_error' ? `${q.errorText} ← ${q.fixText}` : (q.options.find((o) => o.id === q.correct)?.text ?? '');
  return {
    id: q.id,
    topic: q.topic,
    prompt: q.prompt,
    stem: q.type === 'spot_error' ? q.sentence : (q.stem ?? null),
    correct,
    source: q.source,
    verification: q.verification,
    why,
  };
}

function toIdiom(i: Idiom, why: MistakeWhy | undefined): IdiomEntry {
  // טיוטה לא משמשת כהסבר (כלל זהב 4) — "טרם אומת" מותר עם תג, טיוטה/נפסל לא
  const meaning = hasUsableMeaning(i, true) ? (i.meaningShort ?? i.meaning ?? null) : null;
  return { id: i.id, text: i.text, meaning, verification: i.verification, source: i.sources.at(-1), why };
}

/** כמה פריטים יופיעו בדף בפועל — כדי שהמספר בדף הבית יתאים לדף */
export function reviewCount(items: Record<string, ItemState>): number {
  const s = buildReviewSheet(items, {});
  return s.confident.length + s.rules.reduce((n, r) => n + r.entries.length, 0) + s.noRule.length + s.idioms.length;
}

export function buildReviewSheet(items: Record<string, ItemState>, why: Record<string, MistakeWhy>): ReviewSheet {
  const confident: ReviewEntry[] = [];
  const byRule = new Map<string, RuleGroup>();
  const noRule: ReviewEntry[] = [];
  const idioms: IdiomEntry[] = [];
  const whyCounts: Record<MistakeWhy, number> = { rule: 0, misread: 0, confused: 0 };

  for (const id of mistakeIds(items)) {
    const w = why[id];
    const idiom = idiomById.get(id);
    if (idiom) {
      idioms.push(toIdiom(idiom, w));
      if (w) whyCounts[w]++;
      continue;
    }
    const q = questionById(id);
    if (!q) continue; // מושג שאינו שאלה או ניב (למשל מילת קישור) — לא בדף הזה
    if (q.verification.status === 'rejected') continue; // נפסל בסקירת התוכן — לא מציגים כאילו ודאי
    if (w) whyCounts[w]++;
    const entry = toEntry(q, w);
    if (items[id]?.misconception) {
      confident.push(entry);
      continue;
    }
    const found = q.ruleId ? ruleById.get(q.ruleId) : undefined;
    const rule = found && found.verification.status !== 'rejected' && found.verification.status !== 'draft' ? found : undefined;
    if (!rule) {
      noRule.push(entry);
      continue;
    }
    const g = byRule.get(rule.id) ?? { rule, entries: [] };
    g.entries.push(entry);
    byRule.set(rule.id, g);
  }
  const rules = [...byRule.values()].sort((a, b) => b.entries.length - a.entries.length);
  return { confident, rules, noRule, idioms, whyCounts };
}
