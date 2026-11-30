import type { SimKind, SimTimer } from '@/engine/sim';
import type { PracticeItem } from '@/engine/types';

/** סימולציה באמצע — נשמרת במכשיר כדי שרענון לא ימחק שעה של עבודה */
export interface SimDraft {
  v: 1;
  kind: SimKind;
  timer: SimTimer;
  startedAt: number;
  /** סוף הזמן (מוחלט) — כך טאב ברקע לא "מקפיא" את השעון */
  deadline: number | null;
  items: PracticeItem[];
  answers: Record<string, string>;
  idx: number;
  stage: 'partA' | 'essay';
  /** מתי עברו לחיבור — כדי שזמן החיבור לא יכלול את חלק א' */
  essayStartedAt?: number;
  essay: { promptId: string; text: string };
}

const KEY = 'lashonplay-sim-draft';
const MAX_AGE = 3 * 3_600_000;

export function loadDraft(now = Date.now()): SimDraft | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as SimDraft;
    if (d?.v !== 1 || now - d.startedAt > MAX_AGE) {
      localStorage.removeItem(KEY);
      return null;
    }
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(d: SimDraft): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* אחסון חסום — הסימולציה פשוט לא תשוחזר אחרי רענון */
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
