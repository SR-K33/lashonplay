import { describe, expect, it } from 'vitest';
import type { Topic } from '@/content/schema';
import { essayActivity, readiness, weakestSimSection, type TopicProgress } from './progress';

const tp = (topic: Topic, ratio: number): TopicProgress => ({
  topic,
  total: 10,
  seen: 0,
  mastered: 0,
  accuracy: null,
  ratio,
  counts: { new: 0, learning: 0, review: 0, mastered: 0 },
});

describe('readiness (part A only)', () => {
  it('ignores the essay entirely', () => {
    expect(readiness([tp('idioms', 0), tp('shibbushim', 0), tp('spelling', 0), tp('punctuation', 0), tp('essay', 1)])).toBe(0);
    expect(readiness([tp('idioms', 1), tp('shibbushim', 1), tp('spelling', 1), tp('punctuation', 1), tp('essay', 0)])).toBe(1);
  });
  it('weighs part A topics by their exam weight (15/15/10/10)', () => {
    // (15 × 1 + 15 × 0 + 10 × 1 + 10 × 0) / 50 = 0.5
    expect(readiness([tp('idioms', 1), tp('shibbushim', 0), tp('spelling', 1), tp('punctuation', 0)])).toBeCloseTo(0.5);
  });
});

describe('essayActivity', () => {
  it('reports counts, not a percentage', () => {
    const a = essayActivity({ taskWords: 3, outlines: 2, written: 1 }, {});
    expect(a).toMatchObject({ written: 1, outlines: 2, taskWords: 3, connectivesKnown: 0 });
    expect(a.connectivesTotal).toBeGreaterThan(0);
  });
});

describe('weakestSimSection', () => {
  it('picks the lowest relative score, not the lowest raw count', () => {
    expect(
      weakestSimSection([
        { topic: 'shibbushim', ok: 8, n: 16 }, // 50%
        { topic: 'idioms', ok: 4, n: 5 }, // 80%
        { topic: 'spelling', ok: 2, n: 6 }, // 33%
        { topic: 'punctuation', ok: 4, n: 5 }, // 80%
      ]),
    ).toBe('spelling');
  });
  it('breaks ties by the higher exam weight', () => {
    expect(
      weakestSimSection([
        { topic: 'spelling', ok: 3, n: 6 },
        { topic: 'shibbushim', ok: 8, n: 16 },
      ]),
    ).toBe('shibbushim');
  });
  it('returns null when everything is right, and never the essay', () => {
    expect(weakestSimSection([{ topic: 'idioms', ok: 5, n: 5 }])).toBeNull();
    expect(weakestSimSection([{ topic: 'essay', ok: 0, n: 1 }, { topic: 'idioms', ok: 5, n: 5 }])).toBeNull();
    expect(weakestSimSection([{ topic: 'punctuation', ok: 0, n: 0 }])).toBeNull();
  });
});
