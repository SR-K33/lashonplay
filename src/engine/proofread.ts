import type { Question, Rule, Topic } from '@/content/schema';

/**
 * מעבר הגהה אישי אחרי כתיבת חיבור: הכללים מחלק א' (שיבושים, פיסוק, כתיב — לא ניבים)
 * שבהם הלומד טעה הכי הרבה לאחרונה. לוגיקה טהורה; מקבלת את מפות השאלות והכללים מבחוץ.
 */

/** כמה ניסיונות אחרונים נספרים — כך כלל שכבר תוקן מזמן לא נשאר בראש הרשימה לתמיד */
export const RECENT_ATTEMPTS = 500;

const PART_A: ReadonlySet<Topic> = new Set<Topic>(['shibbushim', 'punctuation', 'spelling']);

export function topProofreadRules(
  attempts: readonly { conceptId: string; correct: boolean; at: number }[],
  questionsById: ReadonlyMap<string, Question>,
  n: number,
  rulesById: ReadonlyMap<string, Rule>,
): Rule[] {
  const tally = new Map<string, { rule: Rule; count: number; last: number }>();
  for (const a of attempts.slice(-RECENT_ATTEMPTS)) {
    if (a.correct) continue;
    const q = questionsById.get(a.conceptId);
    if (!q || !PART_A.has(q.topic) || !q.ruleId) continue;
    const rule = rulesById.get(q.ruleId);
    if (!rule || rule.retired) continue;
    if (rule.verification.status === 'rejected' || rule.verification.status === 'draft') continue;
    const t = tally.get(rule.id) ?? { rule, count: 0, last: 0 };
    t.count++;
    t.last = Math.max(t.last, a.at);
    tally.set(rule.id, t);
  }
  return [...tally.values()]
    .sort((x, y) => y.count - x.count || y.last - x.last)
    .slice(0, Math.max(0, n))
    .map((t) => t.rule);
}
