import { useCallback, useEffect, useState } from 'react';
import { myRooms, socialEnabled, type MyRoom } from './api';
import { useSocial } from './useSocial';

/** החדרים שלי, עם רענון תקופתי. activeOnly — רק חדרים שלא הסתיימו */
export function useMyRooms(pollMs = 15_000) {
  const userId = useSocial((s) => s.userId);
  const [rooms, setRooms] = useState<MyRoom[] | null>(null);

  const reload = useCallback(async () => {
    if (!socialEnabled || !userId) return;
    try {
      setRooms(await myRooms(userId));
    } catch {
      /* שקט — ננסה שוב בסבב הבא */
    }
  }, [userId]);

  useEffect(() => {
    void reload();
    if (!userId) return;
    const t = setInterval(reload, pollMs);
    return () => clearInterval(t);
  }, [reload, userId, pollMs]);

  const active = (rooms ?? []).filter((r) => r.status !== 'finished');
  const finished = (rooms ?? []).filter((r) => r.status === 'finished');
  return { rooms, active, finished, reload };
}

export const ROOM_TOPIC_HE: Record<string, string> = {
  mixed: 'מעורב',
  idioms: 'ניבים',
  shibbushim: 'שיבושים',
  spelling: 'כתיב',
  punctuation: 'פיסוק',
};

export function roomStatusLabel(r: { status: string; current_index: number; question_count: number }): string {
  if (r.status === 'lobby') return 'בלובי — מחכה להתחלה';
  if (r.status === 'finished') return 'הסתיים';
  return `במשחק — שאלה ${r.current_index + 1}/${r.question_count}`;
}
