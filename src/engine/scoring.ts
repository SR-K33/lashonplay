import { blueprint } from '@/content';
import type { Topic } from '@/content/schema';
import type { Confidence } from './types';

/** XP לתשובה (PRD §7.10): נכון 10, נכון בביטחון 12, שגוי 2, בונוס רצף כל 5 */
export function xpForAnswer(correct: boolean, confidence: Confidence, combo: number): number {
  if (!correct) return 2;
  let xp = confidence === 3 ? 12 : 10;
  if (confidence === 1) xp = 6; // ניחוש נכון — פחות
  if (combo > 0 && combo % 5 === 0) xp += 5;
  return xp;
}

/** רמה: סף מצטבר 100, 250, 450, 700... (50·n·(n+1)) */
export function levelFromXp(xp: number): { level: number; current: number; next: number; progress: number } {
  let level = 1;
  while (50 * level * (level + 1) <= xp) level++;
  const current = 50 * (level - 1) * level;
  const next = 50 * level * (level + 1);
  return { level, current, next, progress: (xp - current) / (next - current) };
}

/** ציון משוקלל לחלק א' (0–50) לפי משקלות הרשמיים */
export function weightedPartA(scores: Partial<Record<Topic, number>>): number {
  let total = 0;
  for (const s of blueprint.sections) {
    if (s.topic === 'essay') continue;
    total += s.weight * (scores[s.topic] ?? 0);
  }
  return Math.round(total);
}
