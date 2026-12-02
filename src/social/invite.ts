/**
 * הזמנה לקבוצה שממתינה — נשמרת כשנכנסים מקישור /join/<קוד> לפני שיש פרופיל או חשבון,
 * כדי שאחרי מסך הפתיחה יחזרו ישר להצטרפות (במקום לאבד את הקוד בדרך).
 */
const KEY = 'lashonplay-pending-invite';

export function normalizeInviteCode(raw: string | undefined): string | null {
  const code = (raw ?? '').trim().toUpperCase();
  return /^[A-Z0-9]{6}$/.test(code) ? code : null;
}

export function inviteLink(code: string, origin = typeof location !== 'undefined' ? location.origin : 'https://lashonplay.vercel.app'): string {
  return `${origin}/join/${code}`;
}

export function savePendingInvite(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* אין אחסון — ההזמנה פשוט לא תיזכר אחרי מסך הפתיחה */
  }
}

export function pendingInvite(): string | null {
  try {
    return normalizeInviteCode(localStorage.getItem(KEY) ?? undefined);
  } catch {
    return null;
  }
}

export function clearPendingInvite() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
