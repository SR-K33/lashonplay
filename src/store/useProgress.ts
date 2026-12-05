import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { blueprint } from '@/content';
import type { Topic } from '@/content/schema';
import { dayKey, daysBetween } from '@/lib/date';
import type { AddressForm } from '@/lib/gender';
import { maxIntervalUntil, updateItem, type ItemState } from '@/engine/srs';
import type { Confidence } from '@/engine/types';
import { xpForAnswer } from '@/engine/scoring';
import type { PlanMinutes } from '@/engine/dailyPlan';
import type { SimKind, SimTimer } from '@/engine/sim';
import type { MistakeWhy } from '@/engine/review';
import { clearDraft } from '@/features/sim/simDraft';

/** תוצאה של סימולציה (חלק א' או מלאה) — הבסיס ל"ציון צפוי" */
export interface SimRecord {
  id: string;
  at: number;
  kind: SimKind;
  timer: SimTimer;
  scores: Partial<Record<Topic, number>>;
  partA: number; // 0–50
  answered: number;
  seconds: number;
  essayPromptId?: string;
  itemIds: string[]; // conceptId — כדי שהסימולציה הבאה תהיה שונה
}

export interface DiagnosticRecord {
  at: number;
  scores: Partial<Record<Topic, number>>;
}

export interface Attempt {
  conceptId: string;
  topic: Topic;
  correct: boolean;
  confidence: Confidence;
  at: number;
}

export interface EssayDraft {
  promptId: string;
  text: string;
  seconds: number;
  checks: string[];
  updatedAt: number;
  /** ראשי פרקים (רשות) — נשמרים עם הטיוטה */
  outline?: string;
  /** 2–3 יעדים מרשימת הבדיקה שנבחרו לפני הכתיבה (מזהי selfCheck) */
  goals?: string[];
}

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  textSize: 'md' | 'lg' | 'xl';
  showUnverified: boolean;
  confidenceRequired: boolean;
  includeOfficial: boolean;
  sound: boolean;
  /** כמה זמן יש היום — קובע את גודל התוכנית היומית */
  planMinutes: PlanMinutes;
}

interface State {
  profile: { name: string; addressForm: AddressForm; onboarded: boolean };
  settings: Settings;
  xp: number;
  bestCombo: number;
  /** done — פעילויות שהסתיימו היום ('cards', 'session:<mode>', 'session:topic:<t>', 'essay:<stat>') */
  day: { key: string; xp: number; answers: number; sessions: number; done: string[] };
  streak: { current: number; best: number; lastDay: string | null };
  items: Record<string, ItemState>;
  attempts: Attempt[];
  /** מבחן המיפוי האחרון (תאימות לאחור — זהה לאחרון ב-diagnostics) */
  diagnostic: DiagnosticRecord | null;
  /** היסטוריית מבחני מיפוי (עד 20, מהישן לחדש) */
  diagnostics: DiagnosticRecord[];
  /** "קודם לומדים" — כרטיסי כללים שכבר הוצגו (ruleId → מתי לראשונה) */
  seenRules: Record<string, number>;
  essays: Record<string, EssayDraft>;
  essayStats: { taskWords: number; outlines: number; written: number };
  /** היום שבו נכתב חיבור על זמן לאחרונה */
  essayLastDay: string | null;
  sims: SimRecord[];
  /** "למה טעיתי?" — סימון רשות לכל טעות (מקומי; לא בסנכרון בשלב זה) */
  mistakeWhy: Record<string, MistakeWhy>;
  sprintBest: number;
  matchBest: number | null; // שניות
}

interface Actions {
  setProfile: (p: Partial<State['profile']>) => void;
  setSettings: (s: Partial<Settings>) => void;
  /** רישום תשובה; מחזיר את ה-XP שנצבר */
  recordAnswer: (a: { conceptId: string; topic: Topic; correct: boolean; confidence: Confidence; combo: number }) => number;
  addXp: (n: number) => void;
  /** kind — מזהה הפעילות לתוכנית היומית */
  completeSession: (kind?: string) => void;
  /** סימון פעילות כבוצעה היום בלי XP (למשל חפיסה ריקה — אין מה לתרגל) */
  markDone: (kind: string) => void;
  addSim: (r: SimRecord) => void;
  setMistakeWhy: (id: string, why: MistakeWhy | null) => void;
  setCombo: (n: number) => void;
  setDiagnostic: (scores: Partial<Record<Topic, number>>) => void;
  /** כרטיס הכלל הוצג (נשמר המועד הראשון) */
  markRuleSeen: (ruleId: string) => void;
  saveEssay: (d: EssayDraft) => void;
  bumpEssayStat: (k: keyof State['essayStats']) => void;
  setSprintBest: (n: number) => void;
  setMatchBest: (sec: number) => void;
  resetAll: () => void;
}

export const MAX_DIAGNOSTICS = 20;

const initial: State = {
  profile: { name: '', addressForm: 'm', onboarded: false },
  settings: {
    theme: 'system',
    textSize: 'md',
    showUnverified: true,
    confidenceRequired: true,
    includeOfficial: true,
    sound: true,
    planMinutes: 20,
  },
  xp: 0,
  bestCombo: 0,
  day: { key: dayKey(), xp: 0, answers: 0, sessions: 0, done: [] },
  streak: { current: 0, best: 0, lastDay: null },
  items: {},
  attempts: [],
  diagnostic: null,
  diagnostics: [],
  seenRules: {},
  essays: {},
  essayStats: { taskWords: 0, outlines: 0, written: 0 },
  essayLastDay: null,
  sims: [],
  mistakeWhy: {},
  sprintBest: 0,
  matchBest: null,
};

/** עדכון יום ורצף ימים בכל פעילות */
function touchDay(s: State, xpGain: number, answers = 0, sessions = 0, doneKind?: string): Pick<State, 'day' | 'streak'> {
  const today = dayKey();
  const day = s.day.key === today ? { ...s.day, done: s.day.done ?? [] } : { key: today, xp: 0, answers: 0, sessions: 0, done: [] as string[] };
  if (doneKind && !day.done.includes(doneKind)) day.done = [...day.done, doneKind];
  day.xp += xpGain;
  day.answers += answers;
  day.sessions += sessions;
  let streak = s.streak;
  if (s.streak.lastDay !== today) {
    const gap = s.streak.lastDay ? daysBetween(s.streak.lastDay, today) : null;
    const current = gap === 1 ? s.streak.current + 1 : 1;
    streak = { current, best: Math.max(s.streak.best, current), lastDay: today };
  }
  return { day, streak };
}

function omit<T>(rec: Record<string, T>, key: string): Record<string, T> {
  const { [key]: _drop, ...rest } = rec;
  return rest;
}

export const useProgress = create<State & Actions>()(
  persist(
    (set, get) => ({
      ...initial,
      setProfile: (p) => set((s) => ({ profile: { ...s.profile, ...p } })),
      setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      recordAnswer: ({ conceptId, topic, correct, confidence, combo }) => {
        const now = Date.now();
        const xp = xpForAnswer(correct, confidence, combo);
        set((s) => {
          const next = updateItem(s.items[conceptId], correct, confidence, now, maxIntervalUntil(blueprint.examDate, now));
          // יצא ממחברת הטעויות (אותו תנאי כמו mistakeIds) ⇒ גם "למה טעיתי" כבר לא רלוונטי
          const leftNotebook = next.lastCorrect && !next.misconception && s.mistakeWhy?.[conceptId];
          return {
          items: {
            ...s.items,
            [conceptId]: next,
          },
          attempts: [...s.attempts, { conceptId, topic, correct, confidence, at: now }].slice(-3000),
          xp: s.xp + xp,
          ...touchDay(s, xp, 1),
          ...(leftNotebook ? { mistakeWhy: omit(s.mistakeWhy, conceptId) } : {}),
          };
        });
        return xp;
      },
      addXp: (n) => set((s) => ({ xp: s.xp + n, ...touchDay(s, n) })),
      setMistakeWhy: (id, why) =>
        set((s) => ({ mistakeWhy: why ? { ...(s.mistakeWhy ?? {}), [id]: why } : omit(s.mistakeWhy ?? {}, id) })),
      completeSession: (kind) => set((s) => ({ xp: s.xp + 20, ...touchDay(s, 20, 0, 1, kind) })),
      markDone: (kind) => set((s) => ({ day: touchDay(s, 0, 0, 0, kind).day })),
      addSim: (r) =>
        set((s) =>
          (s.sims ?? []).some((x) => x.id === r.id) ? {} : { sims: [...(s.sims ?? []), r].slice(-50), ...touchDay(s, 0, 0, 0, `sim:${r.kind}`) },
        ),
      setCombo: (n) => set((s) => ({ bestCombo: Math.max(s.bestCombo, n) })),
      setDiagnostic: (scores) =>
        set((s) => {
          const rec = { at: Date.now(), scores };
          return { diagnostic: rec, diagnostics: [...(s.diagnostics ?? []), rec].slice(-MAX_DIAGNOSTICS) };
        }),
      markRuleSeen: (ruleId) =>
        set((s) => (s.seenRules?.[ruleId] ? {} : { seenRules: { ...(s.seenRules ?? {}), [ruleId]: Date.now() } })),
      saveEssay: (d) => set((s) => ({ essays: { ...s.essays, [d.promptId]: d } })),
      bumpEssayStat: (k) =>
        set((s) => ({
          essayStats: { ...s.essayStats, [k]: s.essayStats[k] + 1 },
          ...(k === 'written' ? { essayLastDay: dayKey() } : {}),
          ...touchDay(s, 0, 0, 0, `essay:${k}`),
        })),
      setSprintBest: (n) => set((s) => ({ sprintBest: Math.max(s.sprintBest, n) })),
      setMatchBest: (sec) => set((s) => ({ matchBest: s.matchBest == null ? sec : Math.min(s.matchBest, sec) })),
      resetAll: () => {
        // התנתקות / מעבר חשבון: גם סימולציה שבאמצע (כולל טקסט חיבור) לא נשארת למשתמש הבא
        clearDraft();
        set({ ...initial, profile: get().profile, settings: get().settings });
      },
    }),
    {
      name: 'lashonplay-progress',
      version: 6,
      migrate: (persisted, version) => migrateProgress(persisted, version),
    },
  ),
);

/**
 * מיגרציות של ה-store השמור.
 * v2: פנייה ברבים הוסרה — מי שבחר "רבים" עובר לזכר (אפשר לשנות בהגדרות).
 * v3: תוכנית יומית — day.done, essayLastDay, settings.planMinutes.
 * v4: סימולציות — sims.
 * v5: "למה טעיתי?" — mistakeWhy.
 * v6: "קודם לומדים" — seenRules; היסטוריית מיפוי — diagnostics.
 */
export function migrateProgress(persisted: unknown, version: number): State {
  const s = persisted as State;
  if (version < 2 && s?.profile && (s.profile.addressForm as string) === 'p') {
    s.profile = { ...s.profile, addressForm: 'm' };
  }
  if (version < 3 && s) {
    if (s.day) s.day = { ...s.day, done: s.day.done ?? [] };
    s.essayLastDay = s.essayLastDay ?? null;
    s.settings = { ...initial.settings, ...s.settings, planMinutes: s.settings?.planMinutes ?? 20 };
  }
  if (version < 4 && s) s.sims = s.sims ?? [];
  if (version < 5 && s) s.mistakeWhy = s.mistakeWhy ?? {};
  if (version < 6 && s) {
    s.seenRules = s.seenRules ?? {};
    s.diagnostics = s.diagnostics ?? (s.diagnostic ? [s.diagnostic] : []);
  }
  return s;
}

/** האם היום הנוכחי עדיין "פעיל" לרצף (לתצוגה) */
export function streakAlive(lastDay: string | null): boolean {
  if (!lastDay) return false;
  const gap = daysBetween(lastDay, dayKey());
  return gap <= 1;
}
