/**
 * שם משתמש → כתובת מייל סינתטית (לא נשלח אליה דבר; אישור מייל כבוי בפרויקט).
 * Supabase דורש מייל לכניסה בסיסמה — כך אפשר להתחבר עם שם משתמש בלבד.
 * הקידוד הקסדצימלי מאפשר שמות בעברית; הדומיין ‎.invalid‎ שמור ואינו ניתן למשלוח.
 */
export const USERNAME_RE = /^[a-z0-9_.א-ת-]{2,15}$/;

export function normalizeUsername(u: string): string {
  return u.trim().toLowerCase();
}

export function usernameToEmail(u: string): string {
  const bytes = new TextEncoder().encode(normalizeUsername(u));
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `u${hex}@users.lashonplay.invalid`;
}

export function validateUsername(u: string): string | null {
  const n = normalizeUsername(u);
  if (n.length < 2) return 'לפחות 2 תווים';
  if (n.length > 15) return 'עד 15 תווים';
  if (!USERNAME_RE.test(n)) return 'רק אותיות (עברית או אנגלית), ספרות, נקודה, מקף וקו תחתון — בלי רווחים';
  return null;
}
