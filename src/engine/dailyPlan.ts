import type { Topic } from '@/content/schema';
import { MCQ_TOPICS, TOPICS } from '@/content/topics';
import { daysBetween } from '@/lib/date';
import type { TopicProgress } from './progress';

/**
 * התוכנית היומית (spec: docs/superpowers/specs/2026-11-30-phase1-daily-plan-design.md).
 * פונקציות טהורות — "בוצע" נגזר מהפעילות של היום (day.done), לא מסימון ידני.
 */

export type PlanMinutes = 10 | 20 | 40;
export type PlanStepId = 'idioms' | 'mixed' | 'weak' | 'essay';

export interface PlanStep {
  id: PlanStepId;
  to: string;
  done: boolean;
  newIdioms?: number;
  topic?: Topic;
  essayKind?: 'write' | 'outline';
}

export interface DailyPlan {
  steps: PlanStep[];
  /** צעדי המינימום (ניבים + מעורב) בוצעו */
  minimumDone: boolean;
  allDone: boolean;
}

export const PLAN_MINUTES: PlanMinutes[] = [10, 20, 40];
const MAX_NEW_PER_DAY = 15;
const ESSAY_EVERY_DAYS = 3;
const STEPS_BY_MINUTES: Record<PlanMinutes, number> = { 10: 2, 20: 3, 40: 4 };

/** כמה ניבים חדשים היום: מה שנשאר ÷ הימים שנשארו (היום האחרון — חזרה בלבד) */
export function newIdiomQuota(newLeft: number, daysLeft: number): number {
  if (daysLeft <= 1 || newLeft <= 0) return 0;
  return Math.min(MAX_NEW_PER_DAY, Math.ceil(newLeft / (daysLeft - 1)));
}

/** הנושא בחלק א' (בלי ניבים) עם הפער המשוקלל הגדול ביותר */
export function weakestTopic(progress: TopicProgress[]): Topic {
  const candidates: Topic[] = MCQ_TOPICS.filter((t) => t !== 'idioms');
  let best: Topic = candidates[0]!;
  let bestScore = -Infinity;
  for (const p of progress) {
    if (!candidates.includes(p.topic)) continue;
    const score = TOPICS[p.topic].weight * (1 - p.ratio);
    if (score > bestScore) {
      best = p.topic;
      bestScore = score;
    }
  }
  return best;
}

export function isEssayDay(lastEssayDay: string | null, today: string): boolean {
  return !lastEssayDay || daysBetween(lastEssayDay, today) >= ESSAY_EVERY_DAYS;
}

export function buildDailyPlan(i: {
  minutes: PlanMinutes;
  newLeft: number;
  daysLeft: number;
  progress: TopicProgress[];
  lastEssayDay: string | null;
  today: string;
  doneToday: string[];
}): DailyPlan {
  const done = new Set(i.doneToday);
  const newIdioms = newIdiomQuota(i.newLeft, i.daysLeft);
  const weak = weakestTopic(i.progress);
  // מי שכתב חיבור היום — היום נשאר "יום חיבור" (אחרת הצעד היה הופך לשלד ולא מסומן)
  const wroteToday = done.has('essay:written') || i.lastEssayDay === i.today;
  const essayKind = wroteToday || isEssayDay(i.lastEssayDay, i.today) ? 'write' : 'outline';

  const all: PlanStep[] = [
    { id: 'idioms', to: `/idioms/cards?new=${newIdioms}`, newIdioms, done: done.has('cards') },
    { id: 'mixed', to: '/session?mode=continue', done: done.has('session:continue') },
    {
      id: 'weak',
      topic: weak,
      to: `/session?mode=topic&topic=${weak}`,
      done: i.doneToday.some((d) => d.startsWith('session:topic:') && d !== 'session:topic:idioms'),
    },
    essayKind === 'write'
      ? { id: 'essay', essayKind, to: '/essay/write', done: done.has('essay:written') }
      : { id: 'essay', essayKind, to: '/essay/outline', done: done.has('essay:outlines') },
  ];
  const steps = all.slice(0, STEPS_BY_MINUTES[i.minutes]);
  return {
    steps,
    minimumDone: steps.slice(0, 2).every((s) => s.done),
    allDone: steps.every((s) => s.done),
  };
}

export interface HomeHeadline {
  state: 'todo' | 'minimumDone' | 'allDone';
  /** כמה צעדי מינימום (שני הראשונים) עוד לא בוצעו */
  stepsLeft: number;
}

/** כותרת הבית: כמה נשאר למינימום של היום */
export function homeHeadline(plan: DailyPlan): HomeHeadline {
  if (plan.allDone) return { state: 'allDone', stepsLeft: 0 };
  if (plan.minimumDone) return { state: 'minimumDone', stepsLeft: 0 };
  return { state: 'todo', stepsLeft: plan.steps.slice(0, 2).filter((s) => !s.done).length };
}
