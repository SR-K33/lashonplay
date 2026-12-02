import type { Source, Topic, Verification } from './schema';

/**
 * מצב האימות כפי שהלומד רואה אותו — ארבעה מצבים ברורים במקום חמישה סטטוסים טכניים:
 * - official  — לקוח מהחוברת הרשמית (דפי ההדרכה / התשובון)
 * - checked   — נבדק מול מקור מתועד (האקדמיה, מילון, מרכז כתיבה)
 * - pending   — טרם אומת סופית (סתירה בין מקורות, אין מקור, או ממתין להכרעה)
 * - original  — נכתב במיוחד לאפליקציה לתרגול; אין בו עובדה שצריך לאמת
 */
export type VerificationKind = 'official' | 'checked' | 'pending' | 'original';

export function verificationKind(source: Pick<Source, 'tier'>, verification: Pick<Verification, 'status'>): VerificationKind {
  if (source.tier === 'draft') return 'original';
  const { status } = verification;
  if (status === 'verified' || status === 'source_verified') return source.tier === 'official' ? 'official' : 'checked';
  return 'pending';
}

export interface PendingEntry {
  id: string;
  topic: Topic;
  title: string;
  reason: string | null;
}

export interface VerificationTally {
  official: number;
  checked: number;
  pending: number;
  original: number;
}

export interface VerificationSummary {
  total: VerificationTally;
  byTopic: Record<Topic, VerificationTally>;
  pending: PendingEntry[];
}

export interface SummaryInput {
  idioms: { id: string; text: string; sources: Source[]; verification: Verification }[];
  banks: { topic: Topic; rules: { id: string; title: string; source: Source; verification: Verification }[]; questions: { id: string; prompt: string; source: Source; verification: Verification }[] }[];
  essay: {
    connectives: { id: string; word: string; source: Source; verification: Verification }[];
    prompts: { id: string; text: string; source: Source; verification: Verification }[];
    paragraphTemplates: { id: string; title: string; source: Source; verification: Verification }[];
  };
}

const empty = (): VerificationTally => ({ official: 0, checked: 0, pending: 0, original: 0 });

/** סיכום מצב האימות של כל התוכן — לעמוד "על התוכן". פריטים שנפסלו לא נספרים (הם לא מוצגים). */
export function summarizeVerification(input: SummaryInput): VerificationSummary {
  const total = empty();
  const byTopic: Record<Topic, VerificationTally> = {
    idioms: empty(),
    shibbushim: empty(),
    spelling: empty(),
    punctuation: empty(),
    essay: empty(),
  };
  const pending: PendingEntry[] = [];

  const add = (topic: Topic, id: string, title: string, source: Source | undefined, v: Verification) => {
    if (v.status === 'rejected' || !source) return;
    const kind = verificationKind(source, v);
    total[kind]++;
    byTopic[topic][kind]++;
    if (kind === 'pending') pending.push({ id, topic, title, reason: v.reason ?? null });
  };

  // בניב — הטקסט רשמי, הפירוש מהמקור האחרון ברשימה (כמו בתג המקור)
  for (const i of input.idioms) add('idioms', i.id, i.text, i.sources[i.sources.length - 1] ?? i.sources[0], i.verification);
  for (const b of input.banks) {
    for (const r of b.rules) add(b.topic, r.id, r.title, r.source, r.verification);
    for (const q of b.questions) add(b.topic, q.id, q.prompt, q.source, q.verification);
  }
  for (const c of input.essay.connectives) add('essay', c.id, `מילת הקישור "${c.word}"`, c.source, c.verification);
  for (const p of input.essay.prompts) add('essay', p.id, p.text, p.source, p.verification);
  for (const t of input.essay.paragraphTemplates) add('essay', t.id, t.title, t.source, t.verification);

  return { total, byTopic, pending };
}
