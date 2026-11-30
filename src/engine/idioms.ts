import type { Idiom, Source } from '@/content/schema';
import type { PracticeItem } from './types';
import { sample, shuffle, type Rng } from './random';

const stripNiqqud = (s: string) => s.replace(/[֑-ׇ]/g, '');
const norm = (s: string) => stripNiqqud(s).replace(/[?,."'״׳]/g, '').replace(/\s+/g, ' ').trim();

const FUNCTION_WORDS = new Set(['את', 'של', 'על', 'לא', 'בו', 'לו', 'לה', 'מן', 'כל', 'אל', 'עד', 'זה', 'מה', 'אצל', 'ולא', 'ואחד', 'אחד']);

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

/** "מה פירוש הביטוי?" */
export function meaningQuestion(target: Idiom, pool: Idiom[], rng: Rng): PracticeItem | null {
  if (!target.meaningShort) return null;
  const others = pool.filter((p) => p.id !== target.id && p.meaningShort && p.meaningShort !== target.meaningShort);
  if (others.length < 3) return null;
  const distract = sample(others, 3, rng);
  const options = shuffle(
    [
      { id: target.id, text: target.meaningShort },
      ...distract.map((d) => ({ id: d.id, text: d.meaningShort as string })),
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

/** "איזה ביטוי מתאים לפירוש?" */
export function reverseQuestion(target: Idiom, pool: Idiom[], rng: Rng): PracticeItem | null {
  if (!target.meaningShort) return null;
  const others = pool.filter((p) => p.id !== target.id);
  if (others.length < 3) return null;
  const options = shuffle(
    [{ id: target.id, text: target.text }, ...sample(others, 3, rng).map((d) => ({ id: d.id, text: d.text }))],
    rng,
  );
  return {
    key: `idiom-reverse:${target.id}`,
    conceptId: target.id,
    topic: 'idioms',
    subtopic: 'meaning',
    kind: 'choice',
    prompt: 'איזה ביטוי מתאים לפירוש?',
    stem: target.meaningShort,
    options,
    correctId: target.id,
    explanation: target.meaning,
    source: meaningSource(target),
    verification: target.verification,
    idiom: target,
  };
}

/**
 * "השלימו את הביטוי" — התשובה הנכונה היא הנוסח הרשמי, ולכן מאומתת תמיד.
 * מסיחים: מילים מניבים אחרים; נפסלת השלמה שיוצרת ניב קיים מהרשימה.
 */
export function clozeQuestion(target: Idiom, all: Idiom[], rng: Rng): PracticeItem | null {
  const words = target.text.split(' ');
  const candidates = words
    .map((w, idx) => ({ w: w.replace(/[?,]/g, ''), idx }))
    .filter(({ w }) => stripNiqqud(w).length >= 3 && !FUNCTION_WORDS.has(stripNiqqud(w)));
  if (candidates.length === 0) return null;
  const chosen = candidates.sort((a, b) => b.w.length - a.w.length)[Math.floor(rng() * Math.min(2, candidates.length))];
  if (!chosen) return null;
  const answer = chosen.w;
  const allTexts = new Set(all.map((i) => norm(i.text)));
  const wordPool = [
    ...new Set(
      all
        .filter((i) => i.id !== target.id)
        .flatMap((i) => i.text.split(' ').map((w) => w.replace(/[?,]/g, '')))
        .filter((w) => stripNiqqud(w).length >= 3 && !FUNCTION_WORDS.has(stripNiqqud(w))),
    ),
  ].filter((w) => {
    if (norm(w) === norm(answer)) return false;
    if (Math.abs(stripNiqqud(w).length - stripNiqqud(answer).length) > 2) return false;
    const completed = words.map((x, i) => (i === chosen.idx ? x.replace(answer, w) : x)).join(' ');
    return !allTexts.has(norm(completed));
  });
  if (wordPool.length < 3) return null;
  const options = shuffle(
    [{ id: 'ok', text: answer }, ...sample(wordPool, 3, rng).map((w, i) => ({ id: `d${i}`, text: w }))],
    rng,
  );
  const stem = words.map((x, i) => (i === chosen.idx ? x.replace(answer, '_____') : x)).join(' ');
  return {
    key: `idiom-cloze:${target.id}`,
    conceptId: target.id,
    topic: 'idioms',
    subtopic: 'form',
    kind: 'choice',
    prompt: 'השלימו את הביטוי',
    stem,
    options,
    correctId: 'ok',
    explanation: target.meaning ? `${target.text} — ${target.meaning}` : `הנוסח הרשמי: ${target.text}`,
    source: LIST_SOURCE,
    verification: { status: 'verified', note: 'הנוסח לפי הרשימה הרשמית' },
    idiom: target,
  };
}

/** פריט ניב אקראי מסוג מתאים */
export function idiomItem(target: Idiom, all: Idiom[], showUnverified: boolean, rng: Rng): PracticeItem | null {
  const usable = all.filter((i) => hasUsableMeaning(i, showUnverified));
  const canMeaning = hasUsableMeaning(target, showUnverified);
  const r = rng();
  if (canMeaning && r < 0.45) return meaningQuestion(target, usable, rng) ?? clozeQuestion(target, all, rng);
  if (canMeaning && r < 0.7) return reverseQuestion(target, usable, rng) ?? clozeQuestion(target, all, rng);
  return clozeQuestion(target, all, rng) ?? (canMeaning ? meaningQuestion(target, usable, rng) : null);
}
