import { describe, expect, it } from 'vitest';
import { officialIdioms } from '@/content';
import type { ItemState } from './srs';
import { topicCells, topicProgress } from './progress';

const item = (over: Partial<ItemState>): ItemState => ({ seen: 1, correctStreak: 0, lapses: 0, intervalH: 0, dueAt: 0, lastConfidence: 1, lastCorrect: false, misconception: false, updatedAt: 0, ...over });
const noEssay = { taskWords: 0, outlines: 0, written: 0 };

describe('topicCells', () => {
  it('new user: every idiom is new and the length equals the topic total', () => {
    const cells = topicCells('idioms', {});
    expect(cells.length).toBe(topicProgress('idioms', {}, [], noEssay).total);
    expect(cells.every((c) => c === 'new')).toBe(true);
  });
  it('counts per level match topicProgress counts', () => {
    const [a, b, c] = officialIdioms;
    const items: Record<string, ItemState> = {
      [a!.id]: item({ correctStreak: 3, lastConfidence: 3, lastCorrect: true }),
      [b!.id]: item({ correctStreak: 1, lastCorrect: true }),
      [c!.id]: item({}),
    };
    const cells = topicCells('idioms', items);
    const { counts } = topicProgress('idioms', items, [], noEssay);
    for (const m of ['new', 'learning', 'review', 'mastered'] as const) expect(cells.filter((x) => x === m).length).toBe(counts[m]);
    expect(cells[0]).toBe('mastered');
  });
  it('essay has no cells', () => {
    expect(topicCells('essay', {})).toEqual([]);
  });
});
