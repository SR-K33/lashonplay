/** זוג דגם — לוגיקה טהורה: בדיקת הפגמים שסימן הלומד וסימון קטעים מוערים בטקסט */

export function gradeFlaws(selected: readonly string[], weakFlaws: readonly string[]): { caught: string[]; missed: string[]; wrong: string[] } {
  const sel = new Set(selected);
  const real = new Set(weakFlaws);
  return {
    caught: weakFlaws.filter((f) => sel.has(f)),
    missed: weakFlaws.filter((f) => !sel.has(f)),
    wrong: selected.filter((f) => !real.has(f)),
  };
}

export interface Segment {
  text: string;
  /** מזהי ההערות שהקטע הזה מסומן בהן (ריק = טקסט רגיל) */
  ids: string[];
}

/** מופע ראשון של כל קטע מוער. קטע שלא נמצא — ב-unmatched (ההערה מוצגת בלי סימון) */
export function markExcerpts(text: string, notes: readonly { id: string; excerpt: string }[]): { segments: Segment[]; unmatched: string[] } {
  const ranges: { id: string; a: number; b: number }[] = [];
  const unmatched: string[] = [];
  for (const n of notes) {
    const a = n.excerpt ? text.indexOf(n.excerpt) : -1;
    if (a < 0) unmatched.push(n.id);
    else ranges.push({ id: n.id, a, b: a + n.excerpt.length });
  }
  const cuts = [...new Set([0, text.length, ...ranges.flatMap((r) => [r.a, r.b])])].sort((x, y) => x - y);
  const segments: Segment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i]!;
    const b = cuts[i + 1]!;
    if (a === b) continue;
    segments.push({ text: text.slice(a, b), ids: ranges.filter((r) => r.a <= a && r.b >= b).map((r) => r.id) });
  }
  return { segments, unmatched };
}
