import { DAY, HOUR } from '@/lib/date';
import type { Confidence } from './types';

/** מצב חזרה מרווחת לכל מושג (ניב / שאלה) */
export interface ItemState {
  seen: number;
  correctStreak: number;
  lapses: number;
  intervalH: number;
  dueAt: number;
  lastCorrect: boolean;
  lastConfidence: Confidence;
  misconception: boolean; // טעות בביטחון "בטוח"
  updatedAt: number;
}

export type Mastery = 'new' | 'learning' | 'review' | 'mastered';

const MIN_H = 0.17; // ~10 דקות

/**
 * עדכון SRS מבוסס ביטחון (ARCHITECTURE.md §7.1).
 * maxIntervalH — תקרת מרווח (דחיסה לקראת המבחן).
 */
export function updateItem(
  prev: ItemState | undefined,
  correct: boolean,
  confidence: Confidence,
  now: number,
  maxIntervalH: number,
): ItemState {
  const p: ItemState = prev ?? {
    seen: 0,
    correctStreak: 0,
    lapses: 0,
    intervalH: 0,
    dueAt: now,
    lastCorrect: false,
    lastConfidence: confidence,
    misconception: false,
    updatedAt: now,
  };
  let intervalH: number;
  let correctStreak = p.correctStreak;
  let lapses = p.lapses;
  let misconception = p.misconception;

  if (correct) {
    const base = p.intervalH > 0 ? p.intervalH : 6;
    const mult = confidence === 3 ? 2.5 : confidence === 2 ? 1.8 : 1.0;
    intervalH = confidence === 1 ? Math.max(MIN_H * 3, base * 0.5) : base * mult;
    correctStreak = confidence === 1 ? correctStreak : correctStreak + 1;
    if (confidence === 3) misconception = false;
  } else {
    intervalH = MIN_H;
    correctStreak = 0;
    lapses += 1;
    if (confidence === 3) misconception = true;
  }
  intervalH = Math.min(intervalH, Math.max(maxIntervalH, 12));
  return {
    seen: p.seen + 1,
    correctStreak,
    lapses,
    intervalH,
    dueAt: now + intervalH * HOUR,
    lastCorrect: correct,
    lastConfidence: confidence,
    misconception,
    updatedAt: now,
  };
}

export function masteryOf(s: ItemState | undefined): Mastery {
  if (!s || s.seen === 0) return 'new';
  if (s.correctStreak >= 3 && s.lastConfidence === 3) return 'mastered';
  if (s.correctStreak >= 1) return 'review';
  return 'learning';
}

export function isDue(s: ItemState | undefined, now: number): boolean {
  return !!s && s.seen > 0 && s.dueAt <= now;
}

/** תקרת מרווח: חצי מהזמן שנותר עד המבחן — כדי שכל פריט יחזור לפחות פעמיים */
export function maxIntervalUntil(examDateKey: string, now: number): number {
  const exam = new Date(examDateKey + 'T08:00:00').getTime();
  const left = Math.max(exam - now, DAY);
  return left / HOUR / 2;
}
