/** מפתח יום מקומי (YYYY-MM-DD) */
export function dayKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function daysBetween(fromKey: string, toKey: string): number {
  const a = new Date(fromKey + 'T00:00:00');
  const b = new Date(toKey + 'T00:00:00');
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** ימים עד המבחן (כולל היום עצמו כ-0) */
export function daysUntil(dateKey: string, now = new Date()): number {
  return daysBetween(dayKey(now), dateKey);
}

/** כמה מילישניות עד חצות המקומית הבאה */
export function msUntilNextDay(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
