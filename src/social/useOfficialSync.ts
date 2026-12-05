import { useEffect } from 'react';
import { decideOfficialSync, packFromRows, useOfficialPack } from '@/content/official';
import { currentUserId, fetchOfficialItems, isAnonymousSession, socialEnabled } from './api';
import { useSocial } from './useSocial';

/**
 * השאלון הרשמי מהשרת: נטען רק לחשבון קבוע (לא אורח, לא כינוי אנונימי),
 * והשרת (RLS) מחזיר שורות רק לחברי קבוצה עם official_access.
 * יציאה / מעבר חשבון — החבילה נמחקת מהמכשיר. כל כישלון שקט: אין חבילה, אין הודעת שגיאה.
 * חבילה מקומית (content/private בהרצה מקומית) לא נוגעים בה.
 */
export function useOfficialPackSync() {
  const userId = useSocial((s) => s.userId);
  const username = useSocial((s) => s.username);
  useEffect(() => {
    let cancelled = false;
    const st = useOfficialPack.getState();
    const action = decideOfficialSync(st, { userId, permanent: !!username });
    if (action === 'clear' || action === 'clear-fetch') st.clear();
    if (!socialEnabled || !userId || (action !== 'fetch' && action !== 'clear-fetch')) return;
    void (async () => {
      try {
        // בדיקה מול הסשן האמיתי — לא רק מה שנשמר במכשיר
        if ((await isAnonymousSession()) || (await currentUserId()) !== userId) return;
        const rows = await fetchOfficialItems();
        if (cancelled || rows === null) return; // שגיאת רשת — משאירים את מה שיש
        const pack = packFromRows(rows);
        if (pack.questions.length || pack.essayPrompts.length) useOfficialPack.getState().setPack(pack, 'server', userId);
        else if (useOfficialPack.getState().origin === 'server') useOfficialPack.getState().clear(); // ההרשאה בוטלה
      } catch {
        /* שקט */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, username]);
}
