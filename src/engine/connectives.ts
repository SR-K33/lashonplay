/**
 * עזרי מילות קישור: תצוגה וזיהוי בטקסט חופשי.
 * מילים שמסתיימות ב-ש (משום ש, כדי ש) נצמדות למילה הבאה — לכן בתצוגה: "משום ש..."
 * ובזיהוי: "משום שהאולם" נחשב שימוש ב"משום ש".
 */
const BOUNDARY = `[\\s"'(),.?!:;״׳–—-]`;

/** תווית לתצוגה: "משום ש" ← "משום ש..." */
export function connectiveLabel(word: string): string {
  return /(^|\s)ש$/.test(word) ? `${word}...` : word;
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** ביטוי רגולרי שמזהה את מילת הקישור בטקסט */
export function connectiveRegex(word: string): RegExp {
  // "לא זו בלבד ש... אלא..." — מספיק החלק הראשון
  const head = word.split('...')[0]!.trim();
  const glued = /(^|\s)ש$/.test(head);
  const core = glued ? head.slice(0, -1) : head;
  const body = core
    .trim()
    .split(/\s+/)
    .map(escape)
    .join('\\s+');
  const tail = glued ? '\\s*ש' : `(?=${BOUNDARY}|$)`;
  // לפני: תחילת טקסט, רווח/פיסוק, או ו' החיבור ("ולכן", "וכמו כן")
  return new RegExp(`(?:^|${BOUNDARY})ו?${body}${tail}`, 'u');
}

/** אילו מילות קישור מהרשימה מופיעות בטקסט */
export function findConnectives<T extends { word: string }>(text: string, list: T[]): T[] {
  return list.filter((c) => connectiveRegex(c.word).test(text));
}
