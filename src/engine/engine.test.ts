import { describe, expect, it } from 'vitest';
import { idioms, officialIdioms, questionsFor } from '@/content';
import { updateItem, masteryOf } from './srs';
import { levelFromXp, xpForAnswer, weightedPartA } from './scoring';
import { formQuestion, idiomItem, meaningQuestion, hasUsableMeaning } from './idioms';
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
  it('form question (exam type B): correct = official text; wrong forms are not the official text or another idiom', () => {
    const texts = new Set(idioms.map((i) => i.text.trim()));
    let made = 0;
    for (const target of officialIdioms) {
      const q = formQuestion(target, seeded(7));
      if (!q || q.kind !== 'choice') continue;
      made++;
      expect(q.prompt).toBe('מהי הצורה הנכונה של הביטוי?');
      expect(q.options.find((o) => o.id === q.correctId)!.text).toBe(target.text);
      for (const o of q.options.filter((o) => o.id !== q.correctId)) expect(texts.has(o.text.trim())).toBe(false);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
    }
    // כשקובץ המסיחים קיים — כמעט לכל הניבים יש שאלת צורה
    if (officialIdioms.some((i) => i.wrongForms?.length)) expect(made).toBeGreaterThan(140);
  });
  it('idiom quiz uses only the two exam formats', () => {
    const rng = seeded(11);
    for (const target of officialIdioms.slice(0, 60)) {
      const q = idiomItem(target, idioms, true, rng);
      if (q) expect(['מה פירוש הביטוי?', 'מהי הצורה הנכונה של הביטוי?']).toContain(q.prompt);
    }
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

describe('exam format only', () => {
  const ctx = { items: {}, showUnverified: true, includeOfficial: false, now: Date.now(), rng: seeded(5) };
  it.each(['shibbushim', 'spelling', 'punctuation'] as const)('%s: every question is "choose the correct answer"', (topic) => {
    for (const q of questionsFor(topic)) expect(q.type).toBe('choose_correct');
    for (const it of buildSession({ mode: 'topic', topic, size: 30 }, ctx)) expect(it.kind).toBe('choice');
  });
});

describe('spot error tokens', () => {
  it('maps a multi-word error to its tokens', () => {
    const { tokens, targets } = spotTokens('במידה ותגיע נדבר', 'במידה ו');
    expect(tokens).toEqual(['במידה', 'ותגיע', 'נדבר']);
    expect([...targets]).toEqual([0, 1]);
  });
});

describe('mastery counts per topic', () => {
  it('counts every official idiom by traffic-light level', async () => {
    const { topicProgress } = await import('./progress');
    let s = updateItem(undefined, true, 3, 0, 1000);
    s = updateItem(s, true, 3, 0, 1000);
    s = updateItem(s, true, 3, 0, 1000);
    const p = topicProgress('idioms', { [officialIdioms[0]!.id]: s }, [], { taskWords: 0, outlines: 0, written: 0 });
    expect(p.counts.mastered).toBe(1);
    expect(p.counts.new).toBe(officialIdioms.length - 1);
    expect(p.counts.learning + p.counts.review).toBe(0);
  });
});

describe('deferItem ("I\'ll come back to this")', () => {
  it('moves the current question to the end of the queue, once', async () => {
    const { deferItem } = await import('./session');
    const q = [{ key: 'a' }, { key: 'b' }, { key: 'c' }] as Parameters<typeof deferItem>[0];
    const d = deferItem(q, 0);
    expect(d.map((x) => x.key)).toEqual(['b', 'c', 'a:later']);
    expect(deferItem(d, 2)).toBe(d); // כבר נדחתה — לא דוחים שוב
  });
  it('keeps the last question last and does not shorten the session', async () => {
    const { deferItem } = await import('./session');
    const q = [{ key: 'a' }, { key: 'b' }] as Parameters<typeof deferItem>[0];
    expect(deferItem(q, 1).map((x) => x.key)).toEqual(['a', 'b:later']);
    expect(deferItem(q, 1)).toHaveLength(2);
  });
});
