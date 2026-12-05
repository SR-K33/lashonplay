import { useSearchParams } from 'react-router';
import { useToday } from '@/lib/useToday';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * "היום" של דף הבית. בפיתוח בלבד: `/?today=YYYY-MM-DD` מדמה תאריך אחר
 * (לבדיקת השבוע האחרון ויום המבחן). בבנייה לפרודקשן הענף נמחק.
 */
export function useHomeToday(): string {
  const real = useToday();
  const [params] = useSearchParams();
  if (import.meta.env.DEV) {
    const fake = params.get('today');
    if (fake && DATE_RE.test(fake)) return fake;
  }
  return real;
}
