import type { Idiom, Source } from '@/content/schema';
import type { PracticeItem } from './types';
import { sample, shuffle, type Rng } from './random';

/**
 * שאלות ניבים — בדיוק בשני הסוגים של השאלון הרשמי לדוגמה (2026):
 *  א. "<ביטוי> – מה פירוש הביטוי?"  (2–4 אפשרויות)
 *  ב. "מהי הצורה הנכונה של הביטוי?" (הנוסח הרשמי מול צורות משובשות)
 * המסיחים נכתבו בסגנון המבחן (content/research/idiom-distractors.json).
 */

const LIST_SOURCE: Source = {
  tier: 'official',
  name: 'דפי ההדרכה בר-אילן נובמבר 2026 — רשימת הניבים',
  url: null,
  locator: "עמ' 7–8",
};

/** האם לפירוש יש סטטוס שמותר להציג */
export function hasUsableMeaning(i: Idiom, showUnverified: boolean): boolean {
  if (!i.meaning || !i.meaningShort) return false;
  const s = i.verification.status;
  if (s === 'verified' || s === 'source_verified') return true;
  return showUnverified && s === 'needs_review';
}

function meaningSource(i: Idiom): Source {
  return i.sources.find((s) => s.url) ?? i.sources[i.sources.length - 1] ?? LIST_SOURCE;
}

/** א. "מה פירוש הביטוי?" — נכון + 2 פירושי-מלכודת + (אם יש) פירוש של ניב אחר */
export function meaningQuestion(target: Idiom, pool: Idiom[], rng: Rng): PracticeItem | null {
  if (!target.meaningShort) return null;
  const traps = (target.trapMeanings ?? []).filter((t) => t && t !== target.meaningShort);
  const others = pool.filter((p) => p.id !== target.id && p.meaningShort && p.meaningShort !== target.meaningShort);
  const needOthers = Math.max(0, 3 - traps.length);
  if (others.length < needOthers) return null;
  const extra = sample(others, traps.length >= 2 ? 1 : needOthers, rng);
  const options = shuffle(
    [
      { id: target.id, text: target.meaningShort },
      ...traps.slice(0, 2).map((t, i) => ({ id: `trap${i}`, text: t })),
      ...extra.map((d) => ({ id: d.id, text: d.meaningShort as string })),
    ],
    rng,
  );
  return {
    key: `idiom-meaning:${target.id}`,
    conceptId: target.id,
    topic: 'idioms',
    subtopic: 'meaning',
    kind: 'choice',
    prompt: 'מה פירוש הביטוי?',
    stem: target.text,
    options,
    correctId: target.id,
    explanation: target.meaning,
    source: meaningSource(target),
    verification: target.verification,
    idiom: target,
  };
}

/** ב. "מהי הצורה הנכונה של הביטוי?" — הנוסח הרשמי מול 2 צורות משובשות */
export function formQuestion(target: Idiom, rng: Rng): PracticeItem | null {
  const wrong = (target.wrongForms ?? []).filter((w) => w && w.trim() !== target.text.trim());
  if (wrong.length < 2) return null;
  const options = shuffle(
    [{ id: 'ok', text: target.text }, ...wrong.slice(0, 2).map((w, i) => ({ id: `w${i}`, text: w }))],
    rng,
  );
  return {
    key: `idiom-form:${target.id}`,
    conceptId: target.id,
    topic: 'idioms',
    subtopic: 'form',
    kind: 'choice',
    prompt: 'מהי הצורה הנכונה של הביטוי?',
    stem: null,
    options,
    correctId: 'ok',
    // פירוש בהסבר רק אם אומת — כאן ה"אימות" של השאלה הוא של הנוסח, לא של הפירוש
    explanation: target.meaning && ['verified', 'source_verified'].includes(target.verification.status) ? `הנוסח הנכון: ${target.text} — ${target.meaning}` : `הנוסח הנכון לפי הרשימה הרשמית: ${target.text}`,
    source: LIST_SOURCE,
    verification: { status: 'verified', note: 'התשובה הנכונה היא הנוסח ברשימה הרשמית; הצורות השגויות נבנו לתרגול' },
    idiom: target,
  };
}

/** פריט ניב בפורמט המבחן */
export function idiomItem(target: Idiom, all: Idiom[], showUnverified: boolean, rng: Rng): PracticeItem | null {
  const usable = all.filter((i) => hasUsableMeaning(i, showUnverified));
  const canMeaning = hasUsableMeaning(target, showUnverified);
  // במבחן לדוגמה: 4 שאלות פירוש, שאלה אחת של צורה נכונה
  if (canMeaning && rng() < 0.7) return meaningQuestion(target, usable, rng) ?? formQuestion(target, rng);
  return formQuestion(target, rng) ?? (canMeaning ? meaningQuestion(target, usable, rng) : null);
}
