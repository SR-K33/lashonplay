/**
 * בדיקת סדר פסקאות בבונה השלד.
 * בדיקה לפי מקום מדויק מענישה פעמיים: פסקה אחת במקום הלא נכון "מזיזה" את כל השאר.
 * לכן מחפשים את הקבוצה הגדולה ביותר של פסקאות שכבר נמצאות בסדר הנכון זו ביחס לזו
 * (תת-סדרה עולה ארוכה ביותר), ומסמנים רק את השאר כ"צריך להזיז".
 */
export interface OutlineGrade {
  /** כמה פסקאות במקום המדויק */
  exact: number;
  /** פסקאות שבסדר הנכון ביחס זו לזו */
  inOrder: Set<string>;
  /** פסקאות שצריך להזיז (בסדר שבו המשתמש הניח אותן) */
  toMove: string[];
  /** המקום הנכון של כל פסקה (1 ואילך) */
  correctPos: Map<string, number>;
  perfect: boolean;
}

export function gradeOutline(order: string[], correctOrder: string[]): OutlineGrade {
  const correctPos = new Map(correctOrder.map((id, i) => [id, i + 1]));
  const seq = order.map((id) => correctPos.get(id) ?? Number.POSITIVE_INFINITY);

  // תת-סדרה עולה ארוכה ביותר (O(n²) — לכל היותר כמה עשרות פסקאות)
  const len = seq.map(() => 1);
  const prev = seq.map(() => -1);
  for (let i = 0; i < seq.length; i++) {
    for (let j = 0; j < i; j++) {
      if (seq[j]! < seq[i]! && len[j]! + 1 > len[i]!) {
        len[i] = len[j]! + 1;
        prev[i] = j;
      }
    }
  }
  let end = -1;
  for (let i = 0; i < seq.length; i++) if (end === -1 || len[i]! > len[end]!) end = i;
  const inOrder = new Set<string>();
  for (let i = end; i !== -1; i = prev[i]!) if (Number.isFinite(seq[i])) inOrder.add(order[i]!);

  const exact = order.filter((id, i) => correctOrder[i] === id).length;
  return {
    exact,
    inOrder,
    toMove: order.filter((id) => !inOrder.has(id)),
    correctPos,
    perfect: exact === correctOrder.length && order.length === correctOrder.length,
  };
}
