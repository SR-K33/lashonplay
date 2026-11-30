import type { Confidence } from './types';

/** דירוג עצמי בכרטיסיות — אחרי שניסו להיזכר והפכו את הכרטיס */
export type CardGrade = 'knew' | 'partial' | 'no';

/**
 * ידעתי ⇒ נכון בביטחון מלא (נספר לשליטה) · בערך ⇒ נכון בניחוש (לא מקדם רצף)
 * לא ידעתי ⇒ שגוי בלי ביטחון (לא "טעות בביטחון")
 */
export function gradeToAnswer(g: CardGrade): { correct: boolean; confidence: Confidence } {
  if (g === 'knew') return { correct: true, confidence: 3 };
  if (g === 'partial') return { correct: true, confidence: 1 };
  return { correct: false, confidence: 1 };
}
