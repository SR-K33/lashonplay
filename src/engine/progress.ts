import { essayBank, officialIdioms, questionsFor } from '@/content';
import type { Topic } from '@/content/schema';
import { MCQ_TOPICS, TOPICS } from '@/content/topics';
import { masteryOf, type ItemState, type Mastery } from './srs';

export interface TopicProgress {
  topic: Topic;
  total: number;
  seen: number;
  mastered: number;
  accuracy: number | null; // 0..1 על 30 ניסיונות אחרונים
  ratio: number; // 0..1 — מד ההתקדמות
  /** רמזור: כמה פריטים בכל רמת שליטה (בחיבור — הכול 0) */
  counts: Record<Mastery, number>;
}

export function topicProgress(
  topic: Topic,
  items: Record<string, ItemState>,
  recent: { topic: Topic; correct: boolean }[],
  essayStats: { taskWords: number; outlines: number; written: number },
): TopicProgress {
  if (topic === 'essay') {
    // מוכנות לחיבור: פענוח משימות, שלדים, חיבורים מלאים ומילות קישור
    const conn = essayBank.connectives.filter((c) => masteryOf(items[c.id]) !== 'new').length;
    const parts = [
      Math.min(essayStats.taskWords / 4, 1),
      Math.min(essayStats.outlines / 3, 1),
      Math.min(essayStats.written / 3, 1),
      essayBank.connectives.length ? Math.min(conn / essayBank.connectives.length, 1) : 0,
    ];
    const ratio = parts.reduce((a, b) => a + b, 0) / parts.length;
    return { topic, total: 4, seen: parts.filter((p) => p > 0).length, mastered: parts.filter((p) => p >= 1).length, accuracy: null, ratio, counts: { new: 0, learning: 0, review: 0, mastered: 0 } };
  }
  const ids = topicItemIds(topic);
  let seen = 0;
  let mastered = 0;
  let partial = 0;
  const counts: Record<Mastery, number> = { new: 0, learning: 0, review: 0, mastered: 0 };
  for (const id of ids) {
    const m = masteryOf(items[id]);
    counts[m]++;
    if (m !== 'new') seen++;
    if (m === 'mastered') mastered++;
    partial += m === 'mastered' ? 1 : m === 'review' ? 0.5 : m === 'learning' ? 0.15 : 0;
  }
  const last = recent.filter((a) => a.topic === topic).slice(-30);
  const accuracy = last.length ? last.filter((a) => a.correct).length / last.length : null;
  return { topic, total: ids.length, seen, mastered, accuracy, ratio: ids.length ? partial / ids.length : 0, counts };
}

/** מזהי הפריטים שנספרים בנושא (בחיבור — אין פריטים) */
function topicItemIds(topic: Topic): string[] {
  if (topic === 'essay') return [];
  return topic === 'idioms' ? officialIdioms.map((i) => i.id) : questionsFor(topic, { includeOfficial: true }).map((q) => q.id);
}

/** רמת השליטה בכל פריט בנושא, לפי סדר התוכן — לפסיפס */
export function topicCells(topic: Topic, items: Record<string, ItemState>): Mastery[] {
  return topicItemIds(topic).map((id) => masteryOf(items[id]));
}

/** מוכנות כללית — ממוצע משוקלל לפי משקלי המבחן */
export function readiness(progress: TopicProgress[]): number {
  let sum = 0;
  let w = 0;
  for (const p of progress) {
    const weight = TOPICS[p.topic].weight;
    sum += weight * p.ratio;
    w += weight;
  }
  return w ? sum / w : 0;
}

export function mistakeIds(items: Record<string, ItemState>): string[] {
  return Object.entries(items)
    .filter(([, s]) => !s.lastCorrect || s.misconception)
    .sort((a, b) => Number(b[1].misconception) - Number(a[1].misconception) || b[1].updatedAt - a[1].updatedAt)
    .map(([id]) => id);
}

export { MCQ_TOPICS };
