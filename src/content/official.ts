import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { EssayPrompt, Question } from './schema';

/**
 * השאלון הרשמי (32 שאלות + 4 נושאי חיבור) — לא חלק מהבאנדל הציבורי.
 * מקור: קובץ מקומי (content/private, רק בהרצה מקומית) או טבלת official_items בשרת
 * (RLS: רק חברי קבוצה עם official_access). ראו ARCHITECTURE.md, ADR "השאלון הרשמי מהשרת".
 */

export type OfficialOrigin = 'local' | 'server';
export interface RawOfficialPack {
  questions: unknown[];
  essayPrompts: unknown[];
}

const OFFICIAL_SOURCE = {
  tier: 'official' as const,
  name: 'דפי ההדרכה בר-אילן נובמבר 2026 — שאלון לדוגמה',
  url: null,
  locator: "עמ' 9–13, תשובון עמ' 14–19",
};
const PROMPT_SOURCE = { ...OFFICIAL_SOURCE, locator: "עמ' 13; מילות המשימה לפי התשובון עמ' 18–19" };

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** הסבר שנכתב במילים שלנו לשאלה רשמית מוצג רק אחרי אישור סבב האימות שלו */
function explanationApproved(raw: Record<string, unknown>): boolean {
  if (!raw.explanationBatch) return true;
  const v = raw.explanationVerification;
  return isObject(v) && v.status === 'verified';
}

function parseQuestions(list: unknown[]): Question[] {
  const out: Question[] = [];
  for (const raw of list) {
    if (!isObject(raw)) continue;
    const { explanationBatch: _b, explanationVerification: _v, ...rest } = raw;
    const p = Question.safeParse({
      ...rest,
      explanation: explanationApproved(raw) ? rest.explanation : null,
      origin: 'official',
      source: OFFICIAL_SOURCE,
      verification: { status: 'verified', note: 'תשובה לפי ההדגשה בתשובון הרשמי' },
    });
    if (p.success) out.push(p.data);
    else console.warn('official question invalid', raw.id);
  }
  return out;
}

function parsePrompts(list: unknown[]): EssayPrompt[] {
  return list.flatMap((raw) => {
    if (!isObject(raw)) return [];
    const p = EssayPrompt.safeParse({ ...raw, source: PROMPT_SOURCE, verification: { status: 'verified', note: null } });
    return p.success ? [p.data] : [];
  });
}

interface OfficialPackState {
  questions: Question[];
  essayPrompts: EssayPrompt[];
  origin: OfficialOrigin | null;
  /** החשבון שקיבל את החבילה מהשרת — מעבר חשבון מנקה אותה */
  owner: string | null;
  setPack: (raw: RawOfficialPack, origin: OfficialOrigin, owner?: string | null) => void;
  clear: () => void;
}

export const useOfficialPack = create<OfficialPackState>()(
  persist(
    (set) => ({
      questions: [],
      essayPrompts: [],
      origin: null,
      owner: null,
      setPack: (raw, origin, owner = null) =>
        set({ questions: parseQuestions(raw.questions ?? []), essayPrompts: parsePrompts(raw.essayPrompts ?? []), origin, owner }),
      clear: () => set({ questions: [], essayPrompts: [], origin: null, owner: null }),
    }),
    {
      name: 'lashonplay-official',
      version: 1,
      // חבילה מקומית נטענת מחדש מהקובץ בכל הרצה — לא שומרים אותה בדפדפן
      partialize: (s) => (s.origin === 'server' ? { questions: s.questions, essayPrompts: s.essayPrompts, origin: s.origin, owner: s.owner } : {}),
    },
  ),
);

export const getOfficialQuestions = (): Question[] => useOfficialPack.getState().questions;
export const getOfficialEssayPrompts = (): EssayPrompt[] => useOfficialPack.getState().essayPrompts;
export const hasOfficialPack = (): boolean => useOfficialPack.getState().questions.length > 0;
/** hook — מתעדכן כשהחבילה מגיעה מהשרת או נמחקת */
export const useHasOfficialPack = (): boolean => useOfficialPack((s) => s.questions.length > 0);
export const useOfficialEssayPrompts = (): EssayPrompt[] => useOfficialPack((s) => s.essayPrompts);

/** שורות official_items → חבילה גולמית */
export function packFromRows(rows: { id: string; kind: string; payload: unknown }[]): RawOfficialPack {
  return {
    questions: rows.filter((r) => r.kind === 'question').map((r) => r.payload),
    essayPrompts: rows.filter((r) => r.kind === 'essay_prompt').map((r) => r.payload),
  };
}

/**
 * מה לעשות עם החבילה כשמצב ההתחברות משתנה.
 * permanent — חשבון קבוע (לא אורח / כינוי אנונימי).
 */
export function decideOfficialSync(
  pack: { origin: OfficialOrigin | null; owner: string | null },
  auth: { userId: string | null; permanent: boolean },
): 'none' | 'clear' | 'fetch' | 'clear-fetch' {
  if (pack.origin === 'local') return 'none';
  const eligible = !!auth.userId && auth.permanent;
  if (!eligible) return pack.origin === 'server' ? 'clear' : 'none';
  if (pack.origin === 'server' && pack.owner !== auth.userId) return 'clear-fetch';
  return 'fetch';
}
