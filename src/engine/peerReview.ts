/** ביקורת עמיתים על חיבורים — לוגיקה טהורה (אימות, סיכום, תווית נושא) */

export type CheckMark = 'yes' | 'no' | 'unsure';
export const CHECK_MARKS: CheckMark[] = ['yes', 'no', 'unsure'];
export const REVIEW_MAX = 600;

/** null כשהביקורת תקינה; אחרת — הסבר בעברית (תואם לבדיקות בשרת) */
export function validateReview(r: { good: string; improve: string }): string | null {
  const good = r.good.trim();
  const improve = r.improve.trim();
  if (!good && !improve) return 'צריך לכתוב לפחות הערה אחת — דבר טוב או דבר לשפר.';
  if (good.length > REVIEW_MAX || improve.length > REVIEW_MAX) return `כל הערה עד ${REVIEW_MAX} תווים.`;
  return null;
}

/** כמה סימנו כן / לא / לא בטוח לכל סעיף ברשימת הבדיקה (רק סעיפים מוכרים וערכים חוקיים) */
export function summarizeChecks(
  reviews: { checks: Record<string, CheckMark> }[],
  ids: string[],
): Record<string, Record<CheckMark, number>> {
  const out: Record<string, Record<CheckMark, number>> = {};
  for (const id of ids) out[id] = { yes: 0, no: 0, unsure: 0 };
  for (const r of reviews) {
    for (const [id, mark] of Object.entries(r.checks ?? {})) {
      // רק סעיפים מוכרים שהם מפתחות של out עצמו — לא __proto__ / constructor (הגנה מזיהום אב־טיפוס)
      if (!Object.hasOwn(out, id) || !CHECK_MARKS.includes(mark)) continue;
      out[id]![mark]++;
    }
  }
  return out;
}

/** טקסט הנושא מהתוכן המקומי. נושא רשמי שאינו במכשיר — רק המספר (הטקסט הרשמי לא נשמר בשרת). */
export function promptLabel(promptId: string, known: { id: string; text: string }[]): string {
  const p = known.find((x) => x.id === promptId);
  if (p) return p.text;
  const m = /^essay\.official\.\d{4}\.p(\d+)$/.exec(promptId);
  if (m) return `נושא רשמי ${m[1]} מתוך החוברת`;
  return 'נושא שאינו זמין במכשיר הזה';
}

export function countWords(text: string): number {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

/** ארבעת תחומי הבדיקה (דף העריכה): תוכן, מבנה, מבע, תקינות */
export type CheckDomain = 'content' | 'structure' | 'expression' | 'correctness';
export const DOMAIN_ORDER: readonly CheckDomain[] = ['content', 'structure', 'expression', 'correctness'];

const CATEGORY_DOMAIN: Record<'structure' | 'content' | 'language', CheckDomain> = {
  structure: 'structure',
  content: 'content',
  language: 'correctness',
};

/** התחום של סעיף בדיקה; סעיף ישן בלי domain — לפי הקטגוריה הישנה */
export function checkDomain(c: { domain?: CheckDomain; category: 'structure' | 'content' | 'language' }): CheckDomain {
  return c.domain ?? CATEGORY_DOMAIN[c.category];
}

/** קיבוץ סעיפים לפי תחום, בסדר הקבוע; תחום ריק לא מוחזר. המזהים לא משתנים */
export function groupByDomain<T extends { domain?: CheckDomain; category: 'structure' | 'content' | 'language' }>(
  items: readonly T[],
): { domain: CheckDomain; items: T[] }[] {
  return DOMAIN_ORDER.map((domain) => ({ domain, items: items.filter((i) => checkDomain(i) === domain) })).filter((g) => g.items.length > 0);
}
