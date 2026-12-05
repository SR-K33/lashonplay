import type { useProgress } from '@/store/useProgress';

type ProgressState = ReturnType<typeof useProgress.getState>;

/** מה נשמר בשרת — כל מצב הלמידה (בלי פעולות) */
export type ProgressSnapshot = { v: 1 } & Pick<
  ProgressState,
  | 'profile'
  | 'settings'
  | 'xp'
  | 'bestCombo'
  | 'day'
  | 'streak'
  | 'items'
  | 'attempts'
  | 'diagnostic'
  | 'essays'
  | 'essayStats'
  | 'essayLastDay'
  | 'sims'
  | 'sprintBest'
  | 'matchBest'
  | 'seenRules'
  | 'diagnostics'
>;

const MAX_ATTEMPTS = 3000;
const MAX_SIMS = 50;
const MAX_DIAGNOSTICS = 20;

/** union של מפות זמן — לכל מפתח נשמר המוקדם */
function earlierByKey(a: Record<string, number>, b: Record<string, number> | undefined): Record<string, number> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) {
    const cur = out[k];
    if (cur == null || v < cur) out[k] = v;
  }
  return out;
}

function laterDay(a: string | null | undefined, b: string | null | undefined): string | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return a >= b ? a : b; // YYYY-MM-DD — השוואה מילונית = השוואת תאריכים
}

function newerByKey<T>(a: Record<string, T>, b: Record<string, T> | undefined, stamp: (x: T) => number): Record<string, T> {
  const out = { ...a };
  for (const [k, v] of Object.entries(b ?? {})) {
    const cur = out[k];
    if (!cur || stamp(v) > stamp(cur)) out[k] = v;
  }
  return out;
}

function unionBy<T>(a: T[], b: T[] | undefined, key: (x: T) => string, at: (x: T) => number, max: number): T[] {
  const seen = new Map<string, T>();
  for (const x of [...a, ...(b ?? [])]) if (!seen.has(key(x))) seen.set(key(x), x);
  return [...seen.values()].sort((x, y) => at(x) - at(y)).slice(-max);
}

/**
 * מיזוג ההתקדמות של המכשיר עם מה שבשרת (מכשיר אחר של אותו משתמש).
 * שום דבר לא נמחק: תשובות וסימולציות מאוחדות, לכל ניב — המצב העדכני יותר,
 * מונים ושיאים — הגבוה. העדפות המכשיר (פרופיל, הגדרות) נשארות מקומיות.
 */
export function mergeProgress(local: ProgressSnapshot, remote: Partial<ProgressSnapshot>): ProgressSnapshot {
  const r = remote;

  let day = local.day;
  if (r.day) {
    if (r.day.key === local.day.key) {
      day = {
        key: local.day.key,
        xp: Math.max(local.day.xp, r.day.xp),
        answers: Math.max(local.day.answers, r.day.answers),
        sessions: Math.max(local.day.sessions, r.day.sessions),
        done: [...new Set([...(local.day.done ?? []), ...(r.day.done ?? [])])],
      };
    } else if (r.day.key > local.day.key) {
      day = { ...r.day, done: r.day.done ?? [] };
    }
  }

  let streak = local.streak;
  if (r.streak) {
    const best = Math.max(local.streak.best, r.streak.best);
    const lastDay = laterDay(local.streak.lastDay, r.streak.lastDay);
    let current: number;
    if (local.streak.lastDay === r.streak.lastDay) current = Math.max(local.streak.current, r.streak.current);
    else current = lastDay === local.streak.lastDay ? local.streak.current : r.streak.current;
    streak = { current, best: Math.max(best, current), lastDay };
  }

  const diagnostic =
    !r.diagnostic ? local.diagnostic : !local.diagnostic || r.diagnostic.at > local.diagnostic.at ? r.diagnostic : local.diagnostic;

  // snapshot ישן מהשרת (לפני v6) מחזיק רק diagnostic יחיד — גם הוא נכנס להיסטוריה
  const withLegacy = (list: ProgressSnapshot['diagnostics'] | undefined, one: ProgressSnapshot['diagnostic'] | undefined) =>
    list && list.length ? list : one ? [one] : [];
  const diagnostics = unionBy(
    withLegacy(local.diagnostics, local.diagnostic),
    withLegacy(r.diagnostics, r.diagnostic),
    (x) => String(x.at),
    (x) => x.at,
    MAX_DIAGNOSTICS,
  );

  const matchBest =
    local.matchBest == null ? (r.matchBest ?? null) : r.matchBest == null ? local.matchBest : Math.min(local.matchBest, r.matchBest);

  const es = r.essayStats;

  return {
    v: 1,
    profile: local.profile,
    settings: local.settings,
    xp: Math.max(local.xp, r.xp ?? 0),
    bestCombo: Math.max(local.bestCombo, r.bestCombo ?? 0),
    day,
    streak,
    items: newerByKey(local.items, r.items, (x) => x.updatedAt ?? 0),
    attempts: unionBy(local.attempts, r.attempts, (x) => `${x.conceptId}|${x.at}`, (x) => x.at, MAX_ATTEMPTS),
    diagnostic,
    essays: newerByKey(local.essays, r.essays, (x) => x.updatedAt ?? 0),
    essayStats: es
      ? {
          taskWords: Math.max(local.essayStats.taskWords, es.taskWords ?? 0),
          outlines: Math.max(local.essayStats.outlines, es.outlines ?? 0),
          written: Math.max(local.essayStats.written, es.written ?? 0),
        }
      : local.essayStats,
    essayLastDay: laterDay(local.essayLastDay, r.essayLastDay),
    sims: unionBy(local.sims ?? [], r.sims, (x) => x.id, (x) => x.at, MAX_SIMS),
    sprintBest: Math.max(local.sprintBest, r.sprintBest ?? 0),
    matchBest,
    seenRules: earlierByKey(local.seenRules ?? {}, r.seenRules),
    diagnostics,
  };
}
