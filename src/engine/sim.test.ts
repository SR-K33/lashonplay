import { describe, expect, it } from 'vitest';
import { getOfficialQuestions } from '@/content';
import { seeded } from './random';
import { answersToRecord, buildSimulation, essayNeeded, scoreSimulation, SIM_SECTIONS, suggestedTimer } from './sim';
import type { PracticeItem } from './types';

const build = (seen = new Set<string>(), seed = 1) => buildSimulation({ items: {}, seenInSims: seen, rng: seeded(seed) });
const allCorrect = (items: PracticeItem[]) => Object.fromEntries(items.map((i) => [i.key, i.kind === 'choice' ? i.correctId : '']));

describe('buildSimulation', () => {
  it('follows the sample exam: 16 / 5 / 6 / 5 in section order', () => {
    expect(SIM_SECTIONS).toEqual([
      { topic: 'shibbushim', count: 16 },
      { topic: 'idioms', count: 5 },
      { topic: 'spelling', count: 6 },
      { topic: 'punctuation', count: 5 },
    ]);
    const items = build();
    expect(items).toHaveLength(32);
    expect(items.map((i) => i.topic)).toEqual([
      ...Array(16).fill('shibbushim'),
      ...Array(5).fill('idioms'),
      ...Array(6).fill('spelling'),
      ...Array(5).fill('punctuation'),
    ]);
  });
  it('uses only verified original multiple-choice questions', () => {
    const official = new Set(getOfficialQuestions().map((q) => q.id));
    for (const i of build()) {
      expect(i.kind).toBe('choice');
      expect(['verified', 'source_verified']).toContain(i.verification.status);
      expect(official.has(i.conceptId)).toBe(false);
      expect(i.official).toBeFalsy();
    }
  });
  it('prefers questions that were not in an earlier simulation', () => {
    const first = build(new Set(), 1);
    const second = build(new Set(first.map((i) => i.conceptId)), 2);
    const firstShib = new Set(first.filter((i) => i.topic === 'shibbushim').map((i) => i.conceptId));
    expect(second.filter((i) => i.topic === 'shibbushim' && firstShib.has(i.conceptId))).toHaveLength(0);
  });
  it('has unique keys', () => {
    const items = build();
    expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
  });
});

describe('scoreSimulation', () => {
  it('all correct is 50/50 and empty is 0 (unanswered counts as wrong)', () => {
    const items = build();
    const full = scoreSimulation(items, allCorrect(items));
    expect(full.partA).toBe(50);
    expect(full.answered).toBe(32);
    const empty = scoreSimulation(items, {});
    expect(empty.partA).toBe(0);
    expect(empty.answered).toBe(0);
    expect(Object.values(empty.correct).every((c) => !c)).toBe(true);
  });
  it('weights sections by the official weights', () => {
    const items = build();
    const onlyIdioms = Object.fromEntries(items.filter((i) => i.topic === 'idioms').map((i) => [i.key, i.kind === 'choice' ? i.correctId : '']));
    const r = scoreSimulation(items, onlyIdioms);
    expect(r.scores.idioms).toBe(1);
    expect(r.partA).toBe(15);
  });
});

describe('answersToRecord', () => {
  it('records only questions that were answered (unseen ones stay out of the mistakes notebook)', () => {
    const items = build();
    const first = items[0]!;
    const second = items[1]!;
    const answers = { [first.key]: first.kind === 'choice' ? first.correctId : '', [second.key]: 'zzz' };
    const score = scoreSimulation(items, answers);
    const recs = answersToRecord(items, answers, score.correct);
    expect(recs).toEqual([
      { conceptId: first.conceptId, topic: first.topic, correct: true },
      { conceptId: second.conceptId, topic: second.topic, correct: false },
    ]);
  });
});

describe('essayNeeded / suggestedTimer', () => {
  it('says what the essay must score to reach 66, never negative', () => {
    expect(essayNeeded(50)).toBe(16);
    expect(essayNeeded(0)).toBe(66);
    expect(essayNeeded(80)).toBe(0);
  });
  it('raises the time pressure gradually', () => {
    expect(suggestedTimer(0)).toBe('off');
    expect(suggestedTimer(1)).toBe('double');
    expect(suggestedTimer(2)).toBe('exam');
    expect(suggestedTimer(9)).toBe('exam');
  });
});
