import { blueprint, idioms as allIdioms, officialIdioms, questionsFor } from '@/content';
import type { Topic } from '@/content/schema';
import { idiomItem } from './idioms';
import { shuffle, type Rng } from './random';
import { weightedPartA } from './scoring';
import { questionToItem } from './session';
import type { ItemState } from './srs';
import type { PracticeItem } from './types';

/**
 * סימולציות (spec: docs/superpowers/specs/2026-11-30-phase2-simulations-design.md).
 * מבנה לפי השאלון לדוגמה (blueprint.sampleCount); רק שאלות מקוריות מאומתות — כדי שהציון יהיה הוגן.
 */

export const SIM_SECTIONS: { topic: Topic; count: number }[] = blueprint.sections
  .filter((s) => s.topic !== 'essay')
  .map((s) => ({ topic: s.topic, count: s.sampleCount }));

export type SimKind = 'a' | 'full';
export type SimTimer = 'off' | 'double' | 'exam';

/** "קצב מבחן" לחלק א' = שעתיים פחות 70 דק' שאנחנו ממליצים לחיבור — המלצה שלנו, לא רשמית */
export const ESSAY_RECOMMENDED_MIN = 70;
export const FULL_MINUTES = blueprint.durationMinutes;
export const PART_A_PACE_MIN = FULL_MINUTES - ESSAY_RECOMMENDED_MIN;
export const SIM_TIMER_MINUTES: Record<SimTimer, number | null> = { off: null, double: PART_A_PACE_MIN * 2, exam: PART_A_PACE_MIN };

const OK = new Set(['verified', 'source_verified']);

export function buildSimulation(ctx: { items: Record<string, ItemState>; seenInSims: Set<string>; rng: Rng }): PracticeItem[] {
  // קודם מה שלא הופיע בסימולציה קודמת, ואז הכי פחות טרי; בתוך כל קבוצה — אקראי
  const rank = (id: string) => (ctx.seenInSims.has(id) ? 1e15 : 0) + (ctx.items[id]?.updatedAt ?? 0);
  const pick = <T>(arr: T[], id: (t: T) => string): T[] =>
    shuffle(arr, ctx.rng)
      .map((t, n) => ({ t, r: rank(id(t)), n }))
      .sort((a, b) => a.r - b.r || a.n - b.n)
      .map((x) => x.t);

  const out: PracticeItem[] = [];
  for (const { topic, count } of SIM_SECTIONS) {
    let section: PracticeItem[];
    if (topic === 'idioms') {
      section = [];
      for (const i of pick(officialIdioms, (i) => i.id)) {
        if (section.length >= count) break;
        const it = idiomItem(i, allIdioms, false, ctx.rng);
        if (it && it.kind === 'choice' && OK.has(it.verification.status)) section.push(it);
      }
    } else {
      const pool = questionsFor(topic, { includeOfficial: false }).filter((q) => q.origin !== 'official' && q.type !== 'spot_error' && OK.has(q.verification.status));
      section = pick(pool, (q) => q.id)
        .slice(0, count)
        .map((q) => questionToItem(q, ctx.rng));
    }
    out.push(...section.map((it, n) => ({ ...it, key: `sim:${topic}:${n}:${it.conceptId}` })));
  }
  return out;
}

export interface SimScore {
  scores: Partial<Record<Topic, number>>;
  partA: number;
  answered: number;
  correct: Record<string, boolean>;
}

/** תשובה שלא נענתה = שגויה (כמו במבחן) */
export function scoreSimulation(items: PracticeItem[], answers: Record<string, string>): SimScore {
  const correct: Record<string, boolean> = {};
  const tally: Partial<Record<Topic, { ok: number; n: number }>> = {};
  let answered = 0;
  for (const it of items) {
    const a = answers[it.key];
    if (a) answered++;
    const ok = it.kind === 'choice' && a === it.correctId;
    correct[it.key] = ok;
    const t = (tally[it.topic] ??= { ok: 0, n: 0 });
    t.n++;
    if (ok) t.ok++;
  }
  const scores: Partial<Record<Topic, number>> = {};
  for (const [topic, t] of Object.entries(tally) as [Topic, { ok: number; n: number }][]) scores[topic] = t.n ? t.ok / t.n : 0;
  return { scores, partA: weightedPartA(scores), answered, correct };
}

/**
 * מה נרשם לחזרה המרווחת: רק שאלות שנענו. שאלה שלא נענתה נחשבת שגויה בציון,
 * אבל לא נכנסת למחברת הטעויות — ייתכן שהלומד בכלל לא ראה אותה.
 */
export function answersToRecord(items: PracticeItem[], answers: Record<string, string>, correct: Record<string, boolean>): { conceptId: string; topic: Topic; correct: boolean }[] {
  return items.filter((it) => answers[it.key]).map((it) => ({ conceptId: it.conceptId, topic: it.topic, correct: correct[it.key] ?? false }));
}

/** כמה החיבור (מתוך 50) צריך כדי להגיע לציון העובר */
export function essayNeeded(partA: number): number {
  return Math.max(0, blueprint.passScore - partA);
}

/** לחץ זמן בהדרגה: בלי לחץ ⇒ זמן כפול ⇒ קצב מבחן */
export function suggestedTimer(pastCount: number): SimTimer {
  return pastCount <= 0 ? 'off' : pastCount === 1 ? 'double' : 'exam';
}
