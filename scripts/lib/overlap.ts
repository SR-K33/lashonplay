/**
 * overlap — זיהוי חפיפה מילולית בין התוכן שלנו לטקסט הספרים (חלונות של 6 מילים רצופות).
 * נרמול: מקף עברי/רגיל → רווח; הסרת ניקוד וטעמים (U+0591–U+05C7); הסרת גרש/גרשיים ומירכאות (מט"ח → מטח);
 * אותיות סופיות → רגילות (שכבת הטקסט בספרים מזיזה לפעמים אותיות סופיות); כל השאר שאינו אות/ספרה → רווח.
 */

export const WINDOW = 6;
const FINALS: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };

/** מילים להשוואה: כמו displayWords + אותיות סופיות → רגילות */
export function normalizeWords(text: string): string[] {
  return displayWords(text).map(unfinal);
}
const unfinal = (w: string) => w.replace(/[ךםןףץ]/g, (c) => FINALS[c]!);

/** מילים לתצוגה: בלי ניקוד ופיסוק, אותיות סופיות נשמרות */
export function displayWords(text: string): string[] {
  return text
    .replace(/[־\-–—]/g, ' ')
    .replace(/[֑-ׇ]/g, '')
    .replace(/["'׳״“”‘’`]/g, '')
    .toLowerCase()
    .replace(/[^א-תa-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

export interface BookHit {
  file: string;
  page: string;
}
export type BookIndex = Map<string, BookHit>;

/** אינדקס של כל חלונות 6 המילים בספרים. עמוד מתחיל בשורה `=== pN ===`; חלון לא חוצה עמוד */
export function buildBookIndex(books: { file: string; text: string }[]): BookIndex {
  const idx: BookIndex = new Map();
  for (const { file, text } of books) {
    // split עם קבוצה: [לפני העמוד הראשון (למשל תוכן עניינים), מספר, תוכן, מספר, תוכן...]
    const parts = text.split(/^=== p(\S+?) ===.*$/m);
    for (let k = 0; k < parts.length; k += 2) {
      const page = k === 0 ? 'מבוא/תוכן' : parts[k - 1]!;
      const words = normalizeWords(parts[k]!);
      for (let i = 0; i + WINDOW <= words.length; i++) {
        const key = words.slice(i, i + WINDOW).join(' ');
        if (!idx.has(key)) idx.set(key, { file, page });
      }
    }
  }
  return idx;
}

export interface Overlap extends BookHit {
  /** הרצף החופף (בלי ניקוד ופיסוק), חלונות רצופים מאוחדים */
  text: string;
}

export function findOverlaps(text: string, idx: BookIndex): Overlap[] {
  const shown = displayWords(text);
  const words = shown.map(unfinal);
  const out: Overlap[] = [];
  let i = 0;
  while (i + WINDOW <= words.length) {
    const hit = idx.get(words.slice(i, i + WINDOW).join(' '));
    if (!hit) {
      i++;
      continue;
    }
    let end = i + WINDOW;
    while (end < words.length && idx.has(words.slice(end - WINDOW + 1, end + 1).join(' '))) end++;
    out.push({ ...hit, text: shown.slice(i, end).join(' ') });
    i = end;
  }
  return out;
}
