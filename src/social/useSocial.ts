import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { officialIdioms } from '@/content';
import { TOPIC_ORDER } from '@/content/topics';
import { masteryOf } from '@/engine/srs';
import { readiness, topicProgress } from '@/engine/progress';
import { streakAlive, useProgress } from '@/store/useProgress';
import { pullProgress, pushProgress, reportProgress, signOutAccount, socialEnabled } from './api';
import { mergeProgress, type ProgressSnapshot } from './mergeProgress';

interface SocialState {
  userId: string | null;
  nickname: string;
  /** שם משתמש — קיים רק לחשבון קבוע (לא לכניסה בכינוי) */
  username: string | null;
  activeGroupId: string | null;
  lastReportedXp: number | null;
  setSignedIn: (userId: string, nickname: string, username?: string | null) => void;
  setActiveGroup: (id: string | null) => void;
  setLastReported: (xp: number) => void;
  clear: () => void;
}

export const useSocial = create<SocialState>()(
  persist(
    (set) => ({
      userId: null,
      nickname: '',
      username: null,
      activeGroupId: null,
      lastReportedXp: null,
      setSignedIn: (userId, nickname, username = null) => set({ userId, nickname, username }),
      setActiveGroup: (activeGroupId) => set({ activeGroupId }),
      setLastReported: (lastReportedXp) => set({ lastReportedXp }),
      clear: () => set({ userId: null, nickname: '', username: null, activeGroupId: null, lastReportedXp: null }),
    }),
    { name: 'lashonplay-social', version: 2 },
  ),
);

/* ===== סנכרון ההתקדמות המלאה ===== */

/** מה נשמר בשרת — כל מצב הלמידה (בלי פעולות) */
function snapshot(): ProgressSnapshot {
  const s = useProgress.getState();
  return {
    v: 1,
    profile: s.profile,
    settings: s.settings,
    xp: s.xp,
    bestCombo: s.bestCombo,
    day: s.day,
    streak: s.streak,
    items: s.items,
    attempts: s.attempts.slice(-800),
    diagnostic: s.diagnostic,
    essays: s.essays,
    essayStats: s.essayStats,
    essayLastDay: s.essayLastDay,
    sims: s.sims,
    sprintBest: s.sprintBest,
    matchBest: s.matchBest,
    seenRules: s.seenRules,
    diagnostics: s.diagnostics,
  };
}

let applyingRemote = false;

/**
 * ממזג את מה שבשרת (מכשיר אחר של אותו משתמש) לתוך המכשיר הזה.
 * takeProfile — בהתחברות הפרופיל מהשרת גובר; בסנכרון שוטף העדפות המכשיר נשארות.
 */
function applyRemote(data: unknown, opts: { takeProfile: boolean }) {
  if (!data || typeof data !== 'object') return;
  const remote = data as Partial<ProgressSnapshot>;
  const local = useProgress.getState();
  const before = local.xp;
  // ההיסטוריה המלאה במכשיר (עד 3000) — snapshot() חותך ל-800 רק לשרת
  const { v: _v, ...merged } = mergeProgress({ ...snapshot(), attempts: local.attempts }, remote);
  applyingRemote = true;
  useProgress.setState({
    ...merged,
    profile: opts.takeProfile ? { ...local.profile, ...(remote.profile ?? {}), onboarded: true } : local.profile,
  });
  applyingRemote = false;
  // XP שהגיע ממכשיר אחר כבר דווח לדירוג משם — לא לדווח אותו שוב
  const gained = merged.xp - before;
  if (gained > 0) {
    const last = useSocial.getState().lastReportedXp;
    useSocial.getState().setLastReported((last ?? before) + gained);
  }
}

let inFlight: Promise<void> | null = null;
let again = false;

/**
 * סנכרון דו־כיווני: מושכים מהשרת, ממזגים, ומעלים את התוצאה הממוזגת.
 * כך מכשיר שלא היה מעודכן לא דורס את מה שנעשה במכשיר אחר.
 */
export function syncNow(uid: string): Promise<void> {
  if (inFlight) {
    again = true;
    return inFlight;
  }
  inFlight = (async () => {
    try {
      do {
        again = false;
        const remote = await pullProgress(uid);
        if (remote) applyRemote(remote.data, { takeProfile: false });
        await pushProgress(uid, snapshot(), useProgress.getState().xp);
      } while (again);
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

/**
 * אחרי התחברות/הרשמה. ההתקדמות המקומית עוברת לחשבון רק אם היא "שלו":
 *  - prev.userId ריק (תרגול במכשיר בלי חשבון) או זהה ל-uid (משתמש בכינוי שהומר לחשבון).
 * אם במכשיר הייתה התקדמות של חשבון אחר — היא לא עוברת: המכשיר מתאפס לפני הסנכרון.
 *  - create: חשבון חדש — מעלים את המקומי (אם הוא שלו).
 *  - login: ההתקדמות מהשרת ממוזגת עם המקומית (אם היא שלו), והתוצאה מועלית.
 */
export async function syncAfterLogin(uid: string, opts: { mode: 'create' | 'login'; prev: { userId: string | null } }) {
  const localIsTheirs = !opts.prev.userId || opts.prev.userId === uid;
  if (!localIsTheirs) {
    applyingRemote = true;
    const keep = useProgress.getState().profile;
    useProgress.getState().resetAll();
    useProgress.getState().setProfile({ ...keep, onboarded: true });
    applyingRemote = false;
  }
  const remote = opts.mode === 'create' ? null : await pullProgress(uid);
  if (remote && remote.data && typeof remote.data === 'object') {
    applyRemote(remote.data, { takeProfile: true });
    useSocial.getState().setLastReported(useProgress.getState().xp);
  }
  await pushProgress(uid, snapshot(), useProgress.getState().xp);
}

/** יציאה: שומרים בשרת ומנקים את המכשיר — כדי שמשתמש הבא לא יקבל התקדמות לא שלו */
export async function signOutAndClear() {
  const uid = useSocial.getState().userId;
  if (uid) {
    try {
      await syncNow(uid);
    } catch {
      /* גם אם נכשל — ממשיכים ביציאה */
    }
  }
  await signOutAccount();
  useSocial.getState().clear();
  useProgress.getState().resetAll();
  useProgress.getState().setProfile({ name: '', onboarded: false });
}

const POLL_MS = 60_000;

/**
 * סנכרון אוטומטי עם השרת: בפתיחה, בחזרה לאפליקציה, כל דקה כשהיא פתוחה,
 * וכמה שניות אחרי כל שינוי.
 */
export function useProgressSync() {
  const userId = useSocial((s) => s.userId);
  useEffect(() => {
    if (!socialEnabled || !userId) return;
    const run = () => void syncNow(userId).catch(() => undefined);
    const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
    let t: ReturnType<typeof setTimeout> | undefined;
    const unsub = useProgress.subscribe(() => {
      if (applyingRemote) return;
      clearTimeout(t);
      t = setTimeout(run, 4000);
    });
    const onVisible = () => {
      if (visible()) run();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', run);
    const poll = setInterval(() => {
      if (visible()) run();
    }, POLL_MS);
    run();
    return () => {
      clearTimeout(t);
      clearInterval(poll);
      unsub();
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', run);
    };
  }, [userId]);
}

/** דיווח לדירוג ולעמוד הקבוצה — כמה שניות אחרי שה-XP משתנה */
export function useProgressReporter() {
  const xp = useProgress((s) => s.xp);
  const userId = useSocial((s) => s.userId);
  useEffect(() => {
    if (!socialEnabled || !userId) return;
    const t = setTimeout(async () => {
      const p = useProgress.getState();
      const last = useSocial.getState().lastReportedXp;
      const delta = last == null ? p.xp : p.xp - last;
      const recent = p.attempts.slice(-50);
      const accuracy = recent.length ? recent.filter((a) => a.correct).length / recent.length : null;
      const idioms = officialIdioms.filter((i) => masteryOf(p.items[i.id]) === 'mastered').length;
      const prog = TOPIC_ORDER.map((tp) => topicProgress(tp, p.items, p.attempts, p.essayStats));
      const topics = Object.fromEntries(prog.map((x) => [x.topic, Math.round(x.ratio * 1000) / 1000]));
      try {
        await reportProgress({
          delta: Math.max(0, delta),
          total: p.xp,
          streak: streakAlive(p.streak.lastDay) ? p.streak.current : 0,
          idioms,
          accuracy,
          topics,
          readiness: Math.round(readiness(prog) * 1000) / 1000,
        });
        useSocial.getState().setLastReported(p.xp);
      } catch {
        /* ננסה שוב בשינוי הבא */
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [xp, userId]);
}
