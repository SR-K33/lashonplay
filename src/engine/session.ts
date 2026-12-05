import {
  essayBank,
  getOfficialQuestions,
  idioms as allIdioms,
  officialIdioms,
  questionsFor,
  ruleById,
} from '@/content';
import type { Question, Rule, Topic, Verification } from '@/content/schema';
import { MCQ_TOPICS, TOPICS } from '@/content/topics';
import { idiomItem } from './idioms';
import { shuffle, type Rng } from './random';
import { isDue, type ItemState } from './srs';
import type { PracticeItem, SessionMode } from './types';
import { connectiveLabel } from './connectives';

export interface BuildCtx {
  items: Record<string, ItemState>;
  showUnverified: boolean;
  includeOfficial: boolean;
  now: number;
  rng: Rng;
}

/** חלק הניבים בתרגול המותאם (היה 0.4) */
export const MIXED_IDIOM_SHARE = 0.25;

export interface SessionSpec {
  mode: SessionMode;
  topic?: Topic;
  subtopic?: string;
  size?: number;
}

export function isVisible(v: Verification, showUnverified: boolean): boolean {
  if (v.status === 'rejected') return false;
  if (v.status === 'verified' || v.status === 'source_verified') return true;
  return showUnverified;
}

export function questionToItem(q: Question, rng: Rng, keepOrder = false): PracticeItem {
  const base = {
    key: q.id,
    conceptId: q.id,
    topic: q.topic,
    subtopic: q.subtopic,
    prompt: q.prompt,
    explanation: q.explanation,
    ruleId: q.ruleId,
    source: q.source,
    verification: q.verification,
    official: q.origin === 'official',
  };
  if (q.type === 'spot_error') {
    return { ...base, kind: 'spot', sentence: q.sentence, errorText: q.errorText, fixText: q.fixText };
  }
  return {
    ...base,
    kind: 'choice',
    stem: q.stem,
    options: keepOrder ? q.options : shuffle(q.options, rng),
    correctId: q.correct,
  };
}

/** ציון עדיפות למושג (ARCHITECTURE.md §7.2) */
function priority(conceptId: string, topic: Topic, ctx: BuildCtx): number {
  const s = ctx.items[conceptId];
  let p = ctx.rng() * 0.8;
  if (!s) return p + 1 + TOPICS[topic].weight / 15;
  if (s.misconception) p += 4;
  if (!s.lastCorrect) p += 2.5;
  if (isDue(s, ctx.now)) p += 3;
  if (s.correctStreak >= 3) p -= 2;
  return p;
}

function bankItems(topic: Topic, ctx: BuildCtx, subtopic?: string): { q: Question; score: number }[] {
  return questionsFor(topic, { includeOfficial: ctx.includeOfficial })
    .filter((q) => isVisible(q.verification, ctx.showUnverified))
    .filter((q) => !subtopic || q.subtopic === subtopic)
    .map((q) => ({ q, score: priority(q.id, topic, ctx) }));
}

function idiomItems(n: number, ctx: BuildCtx, onlyKnown = false): PracticeItem[] {
  const ranked = officialIdioms
    .filter((i) => !onlyKnown || ctx.items[i.id])
    .map((i) => ({ i, score: priority(i.id, 'idioms', ctx) }))
    .sort((a, b) => b.score - a.score);
  const out: PracticeItem[] = [];
  for (const { i } of ranked) {
    if (out.length >= n) break;
    const it = idiomItem(i, allIdioms, ctx.showUnverified, ctx.rng);
    if (it) out.push(it);
  }
  return out;
}

function topN<T extends { score: number }>(arr: T[], n: number): T[] {
  return [...arr].sort((a, b) => b.score - a.score).slice(0, n);
}

export function buildSession(spec: SessionSpec, ctx: BuildCtx): PracticeItem[] {
  const size = spec.size ?? 10;
  switch (spec.mode) {
    case 'topic': {
      const topic = spec.topic ?? 'idioms';
      if (topic === 'idioms') return idiomItems(size, ctx);
      return topN(bankItems(topic, ctx, spec.subtopic), size).map(({ q }) => questionToItem(q, ctx.rng));
    }
    case 'official':
      return getOfficialQuestions()
        .filter((q) => !spec.topic || q.topic === spec.topic)
        .map((q) => questionToItem(q, ctx.rng, true));
    case 'mistakes': {
      const wrongIds = new Set(
        Object.entries(ctx.items)
          .filter(([, s]) => !s.lastCorrect || s.misconception)
          .map(([id]) => id),
      );
      const fromBanks = MCQ_TOPICS.filter((t) => t !== 'idioms')
        .flatMap((t) => bankItems(t, ctx))
        .filter(({ q }) => wrongIds.has(q.id))
        .map(({ q }) => questionToItem(q, ctx.rng));
      const fromIdioms = officialIdioms
        .filter((i) => wrongIds.has(i.id))
        .map((i) => idiomItem(i, allIdioms, ctx.showUnverified, ctx.rng))
        .filter((x): x is PracticeItem => !!x);
      return shuffle([...fromBanks, ...fromIdioms], ctx.rng).slice(0, Math.max(size, 15));
    }
    case 'diagnostic': {
      const plan: [Topic, number][] = [
        ['idioms', 4],
        ['shibbushim', 4],
        ['spelling', 2],
        ['punctuation', 2],
      ];
      return plan.flatMap(([t, n]) =>
        t === 'idioms'
          ? idiomItems(n, ctx)
          : shuffle(bankItems(t, ctx), ctx.rng)
              .slice(0, n)
              .map(({ q }) => questionToItem(q, ctx.rng)),
      );
    }
    case 'sprint': {
      const mixed = [
        ...idiomItems(12, ctx),
        ...MCQ_TOPICS.filter((t) => t !== 'idioms').flatMap((t) =>
          shuffle(bankItems(t, ctx), ctx.rng)
            .slice(0, 8)
            .map(({ q }) => questionToItem(q, ctx.rng)),
        ),
      ];
      return shuffle(mixed.filter((i) => i.kind === 'choice'), ctx.rng);
    }
    case 'connectives':
      return connectiveItems(size, ctx);
    case 'continue':
    default: {
      // תמהיל אדפטיבי: עדיפות לפריטים שהגיע זמנם, טעויות בביטחון ונושאים חלשים
      const idiomsPart = idiomItems(Math.ceil(size * MIXED_IDIOM_SHARE), ctx);
      const rest = topN(
        MCQ_TOPICS.filter((t) => t !== 'idioms').flatMap((t) => bankItems(t, ctx)),
        size - idiomsPart.length,
      ).map(({ q }) => questionToItem(q, ctx.rng));
      return shuffle([...idiomsPart, ...rest], ctx.rng);
    }
  }
}

/** קשרים שמותר להציע כמסיח: לא הקשר הנכון ולא קשר קרוב שאפשר להגן עליו (notDistractors) */
export function distractorRelations(c: { relation: string; notDistractors?: string[] }, relations: string[]): string[] {
  const banned = new Set([c.relation, ...(c.notDistractors ?? [])]);
  return relations.filter((r) => !banned.has(r));
}

/** משחק מילות קישור: "איזה קשר לוגי מבטאת המילה?" */
function connectiveItems(n: number, ctx: BuildCtx): PracticeItem[] {
  const conns = essayBank.connectives.filter((c) => isVisible(c.verification, ctx.showUnverified));
  const relations = [...new Set(conns.map((c) => c.relation))];
  if (relations.length < 3) return [];
  return shuffle(conns, ctx.rng)
    .slice(0, n)
    .map((c) => {
      const others = shuffle(distractorRelations(c, relations), ctx.rng).slice(0, 3);
      return {
        key: `conn:${c.id}`,
        conceptId: c.id,
        topic: 'essay' as const,
        subtopic: 'connectives',
        kind: 'choice' as const,
        prompt: 'איזה קשר לוגי מבטאת מילת הקישור?',
        stem: connectiveLabel(c.word),
        options: shuffle(
          [c.relation, ...others].map((r) => ({ id: r, text: r })),
          ctx.rng,
        ),
        correctId: c.relation,
        explanation: [c.example ? `דוגמה: ${c.example}` : null, c.note].filter(Boolean).join(' · ') || null,
        source: c.source,
        verification: c.verification,
      };
    });
}

/** כמה פריטים זמינים לכל נושא (לתצוגה) */
export function availableCount(topic: Topic, showUnverified: boolean, includeOfficial: boolean): number {
  if (topic === 'idioms') return officialIdioms.length;
  if (topic === 'essay') return essayBank.prompts.length;
  return questionsFor(topic, { includeOfficial }).filter((q) => isVisible(q.verification, showUnverified)).length;
}

/**
 * "אחזור לזה": השאלה הנוכחית עוברת לסוף התור בלי שנרשמה תשובה.
 * פעם אחת לכל שאלה — מפתח שמסתיים ב-":later" לא נדחה שוב.
 */
export function deferItem<T extends { key: string }>(queue: T[], idx: number): T[] {
  const item = queue[idx];
  if (!item || item.key.endsWith(':later')) return queue;
  return [...queue.slice(0, idx), ...queue.slice(idx + 1), { ...item, key: `${item.key}:later` }];
}

/**
 * ניסיון חוזר אחרי טעות: שאלה אחרת (גלויה, לא בתור) על אותו כלל.
 * null — אין שאלה כזו; אז חוזרים לאותה שאלה.
 */
export function siblingFor(item: PracticeItem, queue: PracticeItem[], ctx: BuildCtx): PracticeItem | null {
  if (!item.ruleId || item.idiom) return null;
  const inQueue = new Set(queue.map((x) => x.conceptId));
  const candidates = questionsFor(item.topic, { includeOfficial: ctx.includeOfficial }).filter(
    (q) => q.ruleId === item.ruleId && q.id !== item.conceptId && !inQueue.has(q.id) && isVisible(q.verification, ctx.showUnverified),
  );
  const best = topN(
    candidates.map((q) => ({ q, score: priority(q.id, q.topic, ctx) })),
    1,
  )[0];
  return best ? questionToItem(best.q, ctx.rng) : null;
}

/** מצבים שבהם לומדים (ולא נבחנים) — רק בהם מוצג כרטיס הכלל לפני שאלה */
const LEARNING_MODES: ReadonlySet<SessionMode> = new Set<SessionMode>(['continue', 'topic', 'mistakes']);

/**
 * "קודם לומדים": הכלל שיש להציג לפני הפריט, או null.
 * לא בשאלון הרשמי, בספרינט ובמבחן המיפוי; לא לפני שאלה רשמית; רק כלל קיים, גלוי ולא מוצא משימוש.
 */
export function ruleToTeach(item: PracticeItem, mode: SessionMode, seenRules: Record<string, number>, showUnverified: boolean): Rule | null {
  if (!LEARNING_MODES.has(mode) || item.official || !item.ruleId || seenRules[item.ruleId]) return null;
  const rule = ruleById.get(item.ruleId);
  if (!rule || rule.retired || !isVisible(rule.verification, showUnverified)) return null;
  return rule;
}
