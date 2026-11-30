import { describe, expect, it } from 'vitest';
import { idioms, officialIdioms } from '@/content';
import { updateItem, masteryOf } from './srs';
import { levelFromXp, xpForAnswer, weightedPartA } from './scoring';
import { clozeQuestion, meaningQuestion, hasUsableMeaning } from './idioms';
import { seeded } from './random';
import { buildSession } from './session';
import { spotTokens } from '@/features/session/QuestionViews';

const HOUR = 3_600_000;

describe('content', () => {
  it('has exactly 149 official idioms numbered 1..149', () => {
    expect(officialIdioms).toHaveLength(149);
    expect(new Set(officialIdioms.map((i) => i.officialNo)).size).toBe(149);
  });
});

describe('srs', () => {
  it('correct + sure grows the interval and counts toward mastery', () => {
    let s = updateItem(undefined, true, 3, 0, 1000);
    s = updateItem(s, true, 3, 0, 1000);
    s = updateItem(s, true, 3, 0, 1000);
    expect(masteryOf(s)).toBe('mastered');
    expect(s.intervalH).toBeGreaterThan(6);
  });
  it('wrong + sure is flagged as misconception and due soon', () => {
    const s = updateItem(undefined, false, 3, 0, 1000);
    expect(s.misconception).toBe(true);
    expect(s.dueAt).toBeLessThan(HOUR);
    expect(masteryOf(s)).toBe('learning');
  });
  it('lucky guess does not advance mastery streak', () => {
    const s = updateItem(undefined, true, 1, 0, 1000);
    expect(s.correctStreak).toBe(0);
  });
  it('respects the exam-compressed max interval', () => {
    let s = updateItem(undefined, true, 3, 0, 24);
    for (let i = 0; i < 8; i++) s = updateItem(s, true, 3, 0, 24);
    expect(s.intervalH).toBeLessThanOrEqual(24);
  });
});

describe('scoring', () => {
  it('xp rules', () => {
    expect(xpForAnswer(true, 3, 1)).toBe(12);
    expect(xpForAnswer(true, 2, 1)).toBe(10);
    expect(xpForAnswer(false, 3, 0)).toBe(2);
    expect(xpForAnswer(true, 2, 5)).toBe(15);
  });
  it('levels', () => {
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(299).level).toBe(2);
    expect(levelFromXp(300).level).toBe(3);
  });
  it('weighted part A uses official weights (max 50)', () => {
    expect(weightedPartA({ idioms: 1, shibbushim: 1, spelling: 1, punctuation: 1 })).toBe(50);
    expect(weightedPartA({ idioms: 1 })).toBe(15);
  });
});

describe('idiom generators', () => {
  it('cloze: correct answer restores the official text and no distractor forms another listed idiom', () => {
    const rng = seeded(7);
    const norm = (s: string) => s.replace(/[֑-ׇ?,]/g, '').trim();
    const texts = new Set(idioms.map((i) => norm(i.text)));
    let made = 0;
    for (const target of officialIdioms) {
      const q = clozeQuestion(target, idioms, rng);
      if (!q || q.kind !== 'choice') continue;
      made++;
      const correct = q.options.find((o) => o.id === q.correctId)!;
      expect(norm(q.stem!.replace('_____', correct.text))).toBe(norm(target.text));
      for (const o of q.options.filter((o) => o.id !== q.correctId)) {
        expect(texts.has(norm(q.stem!.replace('_____', o.text)))).toBe(false);
      }
    }
    expect(made).toBeGreaterThan(120);
  });
  it('meaning question has 4 distinct options with the target correct', () => {
    const usable = officialIdioms.filter((i) => hasUsableMeaning(i, false));
    const q = meaningQuestion(usable[0]!, usable, seeded(1));
    expect(q && q.kind === 'choice' && q.options.length).toBe(4);
    if (q && q.kind === 'choice') expect(q.options.some((o) => o.id === q.correctId)).toBe(true);
  });
});

describe('sessions', () => {
  const ctx = { items: {}, showUnverified: true, includeOfficial: false, now: Date.now(), rng: seeded(3) };
  it.each(['continue', 'diagnostic', 'sprint', 'connectives'] as const)('builds a non-empty %s session', (mode) => {
    expect(buildSession({ mode }, ctx).length).toBeGreaterThan(0);
  });
  it.each(['idioms', 'shibbushim', 'spelling', 'punctuation'] as const)('builds a topic session for %s', (topic) => {
    expect(buildSession({ mode: 'topic', topic }, ctx).length).toBeGreaterThan(0);
  });
  it('diagnostic has 12 items across topics', () => {
    const s = buildSession({ mode: 'diagnostic' }, ctx);
    expect(s).toHaveLength(12);
    expect(new Set(s.map((i) => i.topic)).size).toBe(4);
  });
});

describe('spot error tokens', () => {
  it('maps a multi-word error to its tokens', () => {
    const { tokens, targets } = spotTokens('במידה ותגיע נדבר', 'במידה ו');
    expect(tokens).toEqual(['במידה', 'ותגיע', 'נדבר']);
    expect([...targets]).toEqual([0, 1]);
  });
});
