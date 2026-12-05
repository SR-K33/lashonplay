import { questionsFor } from '@/content';
import type { Question, Topic } from '@/content/schema';
import { MCQ_TOPICS, TOPICS } from '@/content/topics';
import { daysBetween } from '@/lib/date';
import { isVisible } from './session';
import { SIM_TIMER_MINUTES, type SimKind, type SimTimer } from './sim';
import type { ItemState } from './srs';

/**
 * התוכנית היומית (spec: docs/superpowers/specs/2026-11-30-phase1-daily-plan-design.md;
 * עדכון 5.12: חיבור כל יומיים ובתוך המינימום, צעד "חלש" לפי תת־נושא; שבוע אחרון לפני המבחן).
 * פונקציות טהורות — "בוצע" נגזר מהפעילות של היום (day.done), לא מסימון ידני.
 */

export type PlanMinutes = 10 | 20 | 40;
export type PlanStepId = 'idioms' | 'mixed' | 'weak' | 'essay' | 'sim' | 'review' | 'mistakes';

export interface PlanStep {
  id: PlanStepId;
  to: string;
  done: boolean;
  newIdioms?: number;
  topic?: Topic;
  subtopic?: string;
  essayKind?: 'write' | 'outline';
  simKind?: SimKind;
}

/** ימים מיוחדים בשבוע האחרון (לפי ההיסט מתאריך המבחן) */
export type FinalWeekSpecial = 'simA' | 'simFull' | 'simShort' | 'reviewOnly' | 'examDay';

export interface DailyPlan {
  steps: PlanStep[];
  /** יום חיבור — צעד החיבור הוא חלק מהמינימום */
  essayDay: boolean;
  /** יום מיוחד בשבוע האחרון, אם יש */
  special: FinalWeekSpecial | null;
  /** כמה צעדים ראשונים הם המינימום (ביום מיוחד — הצעד המיוחד לבדו) */
  minimumSteps: number;
  /** צעדי המינימום בוצעו */
  minimumDone: boolean;
  allDone: boolean;
}

export interface WeakSpot {
  topic: Topic;
  subtopic: string;
}

export type Diagnostics = readonly { at: number; scores: Partial<Record<Topic, number>> }[];
export type SubtopicQuestion = Pick<Question, 'id' | 'topic' | 'subtopic' | 'verification'>;

export const PLAN_MINUTES: PlanMinutes[] = [10, 20, 40];
export const ESSAY_EVERY_DAYS = 2;
/** כמה צעדים ראשונים הם "המינימום" */
export const MINIMUM_STEPS = 2;
const MAX_NEW_PER_DAY = 15;
const STEPS_BY_MINUTES: Record<PlanMinutes, number> = { 10: 2, 20: 3, 40: 4 };
/** תת־נושא שעוד לא תורגל ואין עליו מבחן מיפוי */
const UNSEEN_ACCURACY = 0.5;
const PART_A_BANK_TOPICS: Topic[] = MCQ_TOPICS.filter((t) => t !== 'idioms');

/** כמה ימים לפני המבחן מתחיל "השבוע האחרון" */
export const FINAL_WEEK_DAYS = 7;
/** ההיסט (בימים) מתאריך המבחן לכל יום מיוחד */
const SPECIAL_BY_OFFSET: Record<number, FinalWeekSpecial> = { 5: 'simA', 3: 'simFull', 2: 'simShort', 1: 'reviewOnly', 0: 'examDay' };
/** הטיימר הקצר ביותר שקיים בסימולציה (כרגע "קצב מבחן") */
export const SHORT_SIM_TIMER: SimTimer = (Object.entries(SIM_TIMER_MINUTES) as [SimTimer, number | null][])
  .filter((e): e is [SimTimer, number] => e[1] != null)
  .sort((a, b) => a[1] - b[1])[0]?.[0] ?? 'exam';

/** היום בשבוע האחרון: null כשנשארו יותר מ-7 ימים (או שהמבחן עבר) */
export function finalWeekDay(today: string, examDate: string): { daysLeft: number; special: FinalWeekSpecial | null } | null {
  const daysLeft = daysBetween(today, examDate);
  if (daysLeft > FINAL_WEEK_DAYS || daysLeft < 0) return null;
  return { daysLeft, special: SPECIAL_BY_OFFSET[daysLeft] ?? null };
}

function addDays(key: string, n: number): string {
  const d = new Date(key + 'T00:00:00');
  d.setDate(d.getDate() + n);
  const pad = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** כל ימי השבוע האחרון, מ-7 ימים לפני המבחן ועד יום המבחן */
export function finalWeekDays(examDate: string): { date: string; daysLeft: number; special: FinalWeekSpecial | null }[] {
  return Array.from({ length: FINAL_WEEK_DAYS + 1 }, (_, n) => {
    const daysLeft = FINAL_WEEK_DAYS - n;
    return { date: addDays(examDate, -daysLeft), daysLeft, special: SPECIAL_BY_OFFSET[daysLeft] ?? null };
  });
}

/** כמה ניבים חדשים היום: מה שנשאר ÷ הימים שנשארו (היום האחרון — חזרה בלבד) */
export function newIdiomQuota(newLeft: number, daysLeft: number): number {
  if (daysLeft <= 1 || newLeft <= 0) return 0;
  return Math.min(MAX_NEW_PER_DAY, Math.ceil(newLeft / (daysLeft - 1)));
}

function bankQuestions(): SubtopicQuestion[] {
  return PART_A_BANK_TOPICS.flatMap((t) => questionsFor(t));
}

/**
 * תת־הנושא החלש בחלק א' (בלי ניבים וחיבור): הציון הגבוה ביותר של
 * משקל הנושא × (1 − דיוק בתת־הנושא). דיוק = תשובות נכונות ÷ ניסיונות בשאלות שלו.
 * תת־נושא שלא תורגל — הציון של הנושא במבחן המיפוי האחרון, ואם אין — 50%.
 * רק תת־נושאים שיש בהם שאלות גלויות (אחרת הקישור יוביל לתרגול ריק).
 */
export function weakestSubtopic(
  items: Record<string, ItemState>,
  diagnostics: Diagnostics,
  showUnverified: boolean,
  questions: SubtopicQuestion[] = bankQuestions(),
): WeakSpot {
  const latest = [...diagnostics].sort((a, b) => b.at - a.at);
  const prior = (t: Topic) => latest.find((d) => d.scores[t] != null)?.scores[t] ?? UNSEEN_ACCURACY;

  const tally = new Map<string, { topic: Topic; subtopic: string; seen: number; right: number }>();
  for (const q of questions) {
    if (!PART_A_BANK_TOPICS.includes(q.topic) || !isVisible(q.verification, showUnverified)) continue;
    const key = `${q.topic}\u0000${q.subtopic}`;
    const t = tally.get(key) ?? { topic: q.topic, subtopic: q.subtopic, seen: 0, right: 0 };
    const s = items[q.id];
    if (s && s.seen > 0) {
      t.seen += s.seen;
      t.right += Math.max(0, s.seen - s.lapses);
    }
    tally.set(key, t);
  }

  let best: WeakSpot | null = null;
  let bestScore = -Infinity;
  for (const t of tally.values()) {
    const accuracy = t.seen ? t.right / t.seen : prior(t.topic);
    const score = TOPICS[t.topic].weight * (1 - accuracy);
    if (score > bestScore) {
      best = { topic: t.topic, subtopic: t.subtopic };
      bestScore = score;
    }
  }
  return best ?? { topic: 'shibbushim', subtopic: 'agreement' };
}

export function isEssayDay(lastEssayDay: string | null, today: string): boolean {
  return !lastEssayDay || daysBetween(lastEssayDay, today) >= ESSAY_EVERY_DAYS;
}

export function buildDailyPlan(i: {
  minutes: PlanMinutes;
  newLeft: number;
  daysLeft: number;
  weak: WeakSpot;
  lastEssayDay: string | null;
  today: string;
  examDate: string;
  doneToday: string[];
}): DailyPlan {
  const done = new Set(i.doneToday);
  const special = finalWeekDay(i.today, i.examDate)?.special ?? null;

  // יום לפני המבחן — רק חזרה, בלי חומר חדש; ביום המבחן — פעילות אחת
  if (special === 'reviewOnly' || special === 'examDay') {
    const review: PlanStep = { id: 'review', to: '/review', done: done.has('review') };
    const mistakes: PlanStep = { id: 'mistakes', to: '/mistakes', done: done.has('session:mistakes') };
    const steps = special === 'examDay' ? [review] : [review, mistakes];
    return finish(steps, false, special, 1);
  }

  const newIdioms = newIdiomQuota(i.newLeft, i.daysLeft);
  // מי שכתב חיבור היום — היום נשאר "יום חיבור" (אחרת הצעד היה הופך לשלד)
  const wroteToday = done.has('essay:written') || i.lastEssayDay === i.today;
  const essayDay = wroteToday || isEssayDay(i.lastEssayDay, i.today);

  const idioms: PlanStep = { id: 'idioms', to: `/idioms/cards?new=${newIdioms}`, newIdioms, done: done.has('cards') };
  const mixed: PlanStep = { id: 'mixed', to: '/session?mode=continue', done: done.has('session:continue') };
  const weak: PlanStep = {
    id: 'weak',
    topic: i.weak.topic,
    subtopic: i.weak.subtopic,
    to: `/session?mode=topic&topic=${i.weak.topic}&sub=${encodeURIComponent(i.weak.subtopic)}`,
    done: i.doneToday.some((d) => d.startsWith('session:topic:') && d !== 'session:topic:idioms'),
  };
  // חיבור מלא נחשב גם לצעד השלד
  const outline: PlanStep = { id: 'essay', essayKind: 'outline', to: '/essay/outline', done: done.has('essay:outlines') || done.has('essay:written') };
  const write: PlanStep = { id: 'essay', essayKind: 'write', to: '/essay/write', done: done.has('essay:written') };

  let steps: PlanStep[];
  if (!essayDay) steps = [idioms, mixed, weak, outline].slice(0, STEPS_BY_MINUTES[i.minutes]);
  else if (i.minutes === 10) steps = [mixed, outline];
  // חיבור מלא לא נכנס ב-20 דק' — שלד; חיבור על זמן רק ב-40 (סקירה G, S10)
  else if (i.minutes === 20) steps = [idioms, outline, mixed];
  else steps = [idioms, write, mixed, weak];

  // יום סימולציה: הסימולציה בראש והיא לבדה המינימום; השאר — יעד מורחב.
  // בסימולציה המלאה יש חיבור, ולכן בלי צעד חיבור נוסף.
  if (special === 'simA' || special === 'simFull' || special === 'simShort') {
    const simKind: SimKind = special === 'simFull' ? 'full' : 'a';
    const to = special === 'simFull' ? '/sim?kind=full' : special === 'simShort' ? `/sim?kind=a&timer=${SHORT_SIM_TIMER}` : '/sim?kind=a';
    const sim: PlanStep = { id: 'sim', simKind, to, done: done.has(`sim:${simKind}`) };
    const rest = special === 'simFull' ? steps.filter((s) => s.id !== 'essay') : steps;
    return finish([sim, ...rest], special === 'simFull' ? false : essayDay, special, 1);
  }

  return finish(steps, essayDay, null, MINIMUM_STEPS);
}

function finish(steps: PlanStep[], essayDay: boolean, special: FinalWeekSpecial | null, minimumSteps: number): DailyPlan {
  return {
    steps,
    essayDay,
    special,
    minimumSteps,
    minimumDone: steps.slice(0, minimumSteps).every((s) => s.done),
    allDone: steps.every((s) => s.done),
  };
}
