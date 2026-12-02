import { useEffect, useState } from 'react';
import { dayKey, msUntilNextDay } from './date';

/**
 * היום הנוכחי (YYYY-MM-DD) — מתעדכן גם כשהמסך לא מתרנדר מחדש:
 * בחזרה ללשונית/לאפליקציה (טלפון שהשאיר את הדף פתוח מאתמול) ובחצות.
 * בלי זה, דף שנשאר פתוח מציג את "התוכנית של היום" של אתמול כבוצעה.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => dayKey());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      setToday(dayKey());
      clearTimeout(timer);
      // +1 שנייה — כדי לא להתעורר רגע לפני חצות בגלל עיגול של הטיימר
      timer = setTimeout(refresh, msUntilNextDay() + 1000);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, []);

  return today;
}
