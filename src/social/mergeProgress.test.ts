import { describe, expect, it } from 'vitest';
import { mergeProgress, type ProgressSnapshot } from './mergeProgress';

const item = (updatedAt: number, seen: number) => ({
  seen,
  correctStreak: 0,
  lapses: 0,
  intervalH: 1,
  dueAt: 0,
  lastCorrect: true,
  lastConfidence: 3 as const,
  misconception: false,
  updatedAt,
});

function base(): ProgressSnapshot {
  return {
    v: 1,
    profile: { name: 'מקומי', addressForm: 'm', onboarded: true },
    settings: { theme: 'system', textSize: 'md', showUnverified: true, confidenceRequired: true, includeOfficial: true, sound: true, planMinutes: 20 },
    xp: 0,
    bestCombo: 0,
    day: { key: '2026-11-30', xp: 0, answers: 0, sessions: 0, done: [] },
    streak: { current: 0, best: 0, lastDay: null },
    items: {},
    attempts: [],
    diagnostic: null,
    essays: {},
    essayStats: { taskWords: 0, outlines: 0, written: 0 },
    essayLastDay: null,
    sims: [],
    sprintBest: 0,
    matchBest: null,
    seenRules: {},
    diagnostics: [],
  };
}

describe('mergeProgress (two devices)', () => {
  it('items: the more recently updated state wins, per item', () => {
    const local = { ...base(), items: { a: item(100, 1), b: item(300, 5) } };
    const remote = { ...base(), items: { a: item(200, 2), c: item(50, 1) } };
    const m = mergeProgress(local, remote);
    expect(m.items.a?.seen).toBe(2);
    expect(m.items.b?.seen).toBe(5);
    expect(m.items.c?.seen).toBe(1);
  });

  it('attempts: union without duplicates, ordered by time', () => {
    const a1 = { conceptId: 'a', topic: 'idioms' as const, correct: true, confidence: 3 as const, at: 1 };
    const a2 = { ...a1, at: 2 };
    const a3 = { ...a1, conceptId: 'b', at: 3 };
    const m = mergeProgress({ ...base(), attempts: [a1, a3] }, { ...base(), attempts: [a1, a2] });
    expect(m.attempts.map((x) => x.at)).toEqual([1, 2, 3]);
  });

  it('counters and records: the higher value; matchBest: the faster time', () => {
    const m = mergeProgress(
      { ...base(), xp: 120, bestCombo: 4, sprintBest: 9, matchBest: 40, essayStats: { taskWords: 3, outlines: 0, written: 2 } },
      { ...base(), xp: 300, bestCombo: 7, sprintBest: 5, matchBest: 55, essayStats: { taskWords: 1, outlines: 2, written: 1 } },
    );
    expect(m.xp).toBe(300);
    expect(m.bestCombo).toBe(7);
    expect(m.sprintBest).toBe(9);
    expect(m.matchBest).toBe(40);
    expect(m.essayStats).toEqual({ taskWords: 3, outlines: 2, written: 2 });
  });

  it('streak: taken from the device that practiced most recently; best is the max', () => {
    const m = mergeProgress(
      { ...base(), streak: { current: 2, best: 9, lastDay: '2026-11-28' } },
      { ...base(), streak: { current: 5, best: 5, lastDay: '2026-11-30' } },
    );
    expect(m.streak).toEqual({ current: 5, best: 9, lastDay: '2026-11-30' });
  });

  it('day: same day — activities from both devices are combined', () => {
    const m = mergeProgress(
      { ...base(), day: { key: '2026-11-30', xp: 30, answers: 10, sessions: 1, done: ['cards'] } },
      { ...base(), day: { key: '2026-11-30', xp: 50, answers: 4, sessions: 2, done: ['essay:written'] } },
    );
    expect(m.day.xp).toBe(50);
    expect(m.day.answers).toBe(10);
    expect(m.day.done.sort()).toEqual(['cards', 'essay:written']);
  });

  it('day: different days — the later day wins', () => {
    const m = mergeProgress(
      { ...base(), day: { key: '2026-11-30', xp: 5, answers: 1, sessions: 0, done: [] } },
      { ...base(), day: { key: '2026-11-29', xp: 90, answers: 30, sessions: 3, done: ['cards'] } },
    );
    expect(m.day.key).toBe('2026-11-30');
    expect(m.day.xp).toBe(5);
  });

  it('sims: union by id; essays: the more recently edited draft wins', () => {
    const sim = (id: string, at: number) => ({ id, at, kind: 'a' as const, timer: 'off' as const, scores: {}, partA: 30, answered: 10, seconds: 60, itemIds: [] });
    const m = mergeProgress(
      { ...base(), sims: [sim('s1', 1), sim('s2', 3)], essays: { p1: { promptId: 'p1', text: 'ישן', seconds: 0, checks: [], updatedAt: 1 } } },
      { ...base(), sims: [sim('s1', 1), sim('s3', 2)], essays: { p1: { promptId: 'p1', text: 'חדש', seconds: 0, checks: [], updatedAt: 2 } } },
    );
    expect(m.sims.map((s) => s.id)).toEqual(['s1', 's3', 's2']);
    expect(m.essays.p1?.text).toBe('חדש');
  });

  it('device preferences (profile, settings) stay local', () => {
    const remote = { ...base(), profile: { name: 'אחר', addressForm: 'f' as const, onboarded: true }, settings: { ...base().settings, theme: 'dark' as const } };
    const m = mergeProgress(base(), remote);
    expect(m.profile.name).toBe('מקומי');
    expect(m.settings.theme).toBe('system');
  });

  it('a partial / older server snapshot does not wipe local data', () => {
    const local = { ...base(), xp: 80, items: { a: item(1, 1) } };
    const m = mergeProgress(local, { v: 1, xp: 10 });
    expect(m.xp).toBe(80);
    expect(m.items.a).toBeTruthy();
    expect(m.attempts).toEqual([]);
  });

  it('seenRules: union, keeping the earliest time per rule', () => {
    const m = mergeProgress({ ...base(), seenRules: { a: 5, b: 9 } }, { ...base(), seenRules: { a: 3, c: 7 } });
    expect(m.seenRules).toEqual({ a: 3, b: 9, c: 7 });
  });

  it('seenRules / diagnostics: an older server snapshot without them keeps the local ones', () => {
    const d = { at: 4, scores: { idioms: 0.5 } };
    const local = { ...base(), seenRules: { a: 1 }, diagnostics: [d], diagnostic: d };
    const m = mergeProgress(local, { v: 1, xp: 0, diagnostic: null });
    expect(m.seenRules).toEqual({ a: 1 });
    expect(m.diagnostics).toEqual([d]);
  });

  it('diagnostics: union by time, ordered', () => {
    const d = (at: number) => ({ at, scores: { idioms: at / 10 } });
    const m = mergeProgress({ ...base(), diagnostics: [d(1), d(3)] }, { ...base(), diagnostics: [d(1), d(2)] });
    expect(m.diagnostics.map((x) => x.at)).toEqual([1, 2, 3]);
  });

  it('diagnostics: a remote that has only the legacy single diagnostic still contributes it', () => {
    const d = { at: 8, scores: { idioms: 0.7 } };
    const m = mergeProgress(base(), { v: 1, diagnostic: d });
    expect(m.diagnostics).toEqual([d]);
    expect(m.diagnostic).toEqual(d);
  });
});
