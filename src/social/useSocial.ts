import { useEffect } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { officialIdioms } from '@/content';
import { masteryOf } from '@/engine/srs';
import { streakAlive, useProgress } from '@/store/useProgress';
import { reportProgress, socialEnabled } from './api';

interface SocialState {
  userId: string | null;
  nickname: string;
  activeGroupId: string | null;
  lastReportedXp: number | null;
  setSignedIn: (userId: string, nickname: string) => void;
  setActiveGroup: (id: string | null) => void;
  setLastReported: (xp: number) => void;
}

export const useSocial = create<SocialState>()(
  persist(
    (set) => ({
      userId: null,
      nickname: '',
      activeGroupId: null,
      lastReportedXp: null,
      setSignedIn: (userId, nickname) => set({ userId, nickname }),
      setActiveGroup: (activeGroupId) => set({ activeGroupId }),
      setLastReported: (lastReportedXp) => set({ lastReportedXp }),
    }),
    { name: 'lashonplay-social', version: 1 },
  ),
);

/** דיווח התקדמות לשרת (לדירוג) — כמה שניות אחרי שה-XP משתנה */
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
      try {
        await reportProgress({
          delta: Math.max(0, delta),
          total: p.xp,
          streak: streakAlive(p.streak.lastDay) ? p.streak.current : 0,
          idioms,
          accuracy,
        });
        useSocial.getState().setLastReported(p.xp);
      } catch {
        /* ננסה שוב בשינוי הבא */
      }
    }, 2500);
    return () => clearTimeout(t);
  }, [xp, userId]);
}
