import type { Topic } from '@/content/schema';
import { buildSession } from '@/engine/session';
import { defaultRng, shuffle } from '@/engine/random';
import type { RoomKey, RoomQuestion } from './api';

export type SharedTopic = 'mixed' | Exclude<Topic, 'essay'>;
export const SHARED_TOPICS: [SharedTopic, string][] = [
  ['mixed', 'מעורב'],
  ['idioms', 'ניבים'],
  ['shibbushim', 'שיבושים'],
  ['spelling', 'כתיב'],
  ['punctuation', 'פיסוק'],
];

/**
 * שאלות למשחק משותף (חדר, אתגר יומי, דו-קרב).
 * מדיניות תוכן: רק פריטים מאומתים, ובלי השאלון הרשמי (פרטי) — בפורמט המבחן בלבד.
 * מחזיר שאלות בלי תשובות + מפתחות נפרדים (נשמרים בשרת בלבד).
 */
export function buildShared(topic: SharedTopic, count: number): { questions: RoomQuestion[]; keys: RoomKey[] } {
  const ctx = { items: {}, showUnverified: false, includeOfficial: false, now: Date.now(), rng: defaultRng };
  const raw =
    topic === 'mixed' ? buildSession({ mode: 'sprint' }, ctx) : buildSession({ mode: 'topic', topic, size: count * 2 }, ctx);
  const items = shuffle(raw.filter((i) => i.kind === 'choice')).slice(0, count);
  const questions: RoomQuestion[] = [];
  const keys: RoomKey[] = [];
  for (const it of items) {
    if (it.kind !== 'choice') continue;
    questions.push({ topic: it.topic, prompt: it.prompt, stem: it.stem ?? null, options: it.options });
    keys.push({ correct: it.correctId, explanation: { text: it.idiom?.meaning ?? it.explanation ?? null, idiom: it.idiom?.text ?? null } });
  }
  return { questions, keys };
}
