import { beforeEach, describe, expect, it } from 'vitest';
import { dayKey } from '@/lib/date';
import { migrateProgress, useProgress } from './useProgress';

describe('daily activity log', () => {
  beforeEach(() => useProgress.getState().resetAll());

  it('records each finished activity once per day', () => {
    useProgress.getState().completeSession('cards');
    useProgress.getState().completeSession('cards');
    useProgress.getState().completeSession('session:continue');
    expect(useProgress.getState().day.done).toEqual(['cards', 'session:continue']);
  });

  it('records essays and remembers the day of the last written essay', () => {
    useProgress.getState().bumpEssayStat('written');
    useProgress.getState().bumpEssayStat('outlines');
    const s = useProgress.getState();
    expect(s.essayLastDay).toBe(dayKey());
    expect(s.day.done).toEqual(['essay:written', 'essay:outlines']);
    expect(s.essayStats.written).toBe(1);
  });

  it('can mark an activity done without granting XP or a session', () => {
    useProgress.getState().markDone('cards');
    useProgress.getState().markDone('cards');
    const s = useProgress.getState();
    expect(s.day.done).toEqual(['cards']);
    expect(s.xp).toBe(0);
    expect(s.day.sessions).toBe(0);
  });

  it('starts a fresh log on a new day', () => {
    useProgress.setState({ day: { key: '2020-01-01', xp: 5, answers: 1, sessions: 1, done: ['cards'] } });
    useProgress.getState().completeSession('session:continue');
    expect(useProgress.getState().day).toMatchObject({ key: dayKey(), done: ['session:continue'] });
  });
});

describe('simulations', () => {
  beforeEach(() => useProgress.getState().resetAll());
  it('keeps every simulation and logs it as today’s activity', () => {
    const rec = { id: 's1', at: 1, kind: 'a' as const, timer: 'off' as const, scores: { idioms: 1 }, partA: 15, answered: 5, seconds: 60, itemIds: ['idiom.001'] };
    useProgress.getState().addSim(rec);
    useProgress.getState().addSim({ ...rec, id: 's2', kind: 'full' });
    const s = useProgress.getState();
    expect(s.sims.map((x) => x.id)).toEqual(['s1', 's2']);
    expect(s.day.done).toEqual(['sim:a', 'sim:full']);
  });
  it('never stores the same simulation twice', () => {
    const rec = { id: 'dup', at: 1, kind: 'a' as const, timer: 'off' as const, scores: {}, partA: 0, answered: 0, seconds: 1, itemIds: [] };
    useProgress.getState().addSim(rec);
    useProgress.getState().addSim({ ...rec, at: 2 });
    expect(useProgress.getState().sims).toHaveLength(1);
  });
});

describe('why did I get it wrong', () => {
  beforeEach(() => useProgress.getState().resetAll());
  it('saves, toggles off, and clears once the item is answered right with confidence', () => {
    const st = useProgress.getState();
    st.setMistakeWhy('q1', 'misread');
    expect(useProgress.getState().mistakeWhy).toEqual({ q1: 'misread' });
    st.setMistakeWhy('q1', null);
    expect(useProgress.getState().mistakeWhy).toEqual({});
    st.recordAnswer({ conceptId: 'q1', topic: 'shibbushim', correct: false, confidence: 3, combo: 0 });
    st.setMistakeWhy('q1', 'rule');
    st.recordAnswer({ conceptId: 'q1', topic: 'shibbushim', correct: true, confidence: 3, combo: 0 });
    expect(useProgress.getState().mistakeWhy.q1).toBeUndefined();
  });
  it('clears the reason whenever the item leaves the mistakes notebook, not only on a confident answer', () => {
    const st = useProgress.getState();
    st.recordAnswer({ conceptId: 'q2', topic: 'shibbushim', correct: false, confidence: 1, combo: 0 });
    st.setMistakeWhy('q2', 'confused');
    st.recordAnswer({ conceptId: 'q2', topic: 'shibbushim', correct: true, confidence: 2, combo: 0 });
    expect(useProgress.getState().mistakeWhy.q2).toBeUndefined();
  });
  it('keeps the reason while a confident mistake is still open', () => {
    const st = useProgress.getState();
    st.recordAnswer({ conceptId: 'q3', topic: 'shibbushim', correct: false, confidence: 3, combo: 0 });
    st.setMistakeWhy('q3', 'rule');
    st.recordAnswer({ conceptId: 'q3', topic: 'shibbushim', correct: true, confidence: 2, combo: 0 });
    expect(useProgress.getState().mistakeWhy.q3).toBe('rule');
  });
  it('migrates v4 → v5 with an empty map', () => {
    const s = migrateProgress({ profile: { name: '', addressForm: 'm', onboarded: true }, settings: {}, xp: 3, sims: [], day: { key: 'x', xp: 0, answers: 0, sessions: 0, done: [] } }, 4);
    expect(s.mistakeWhy).toEqual({});
    expect(s.xp).toBe(3);
  });
});

describe('resetAll (sign-out / switching accounts)', () => {
  it('also removes an unfinished simulation draft so the next user cannot see it', () => {
    localStorage.setItem('lashonplay-sim-draft', JSON.stringify({ v: 1, startedAt: Date.now(), essay: { promptId: 'p', text: 'טקסט אישי' } }));
    useProgress.getState().resetAll();
    expect(localStorage.getItem('lashonplay-sim-draft')).toBeNull();
  });
});

describe('persist migration v3 → v4', () => {
  it('adds an empty simulation list', () => {
    const s = migrateProgress({ profile: { name: '', addressForm: 'm', onboarded: true }, settings: {}, xp: 7, day: { key: 'x', xp: 0, answers: 0, sessions: 0, done: [] } }, 3);
    expect(s.sims).toEqual([]);
    expect(s.xp).toBe(7);
  });
});

describe('persist migration v2 → v3', () => {
  it('fills the new fields and keeps existing progress', () => {
    const v2 = {
      profile: { name: 'א', addressForm: 'm', onboarded: true },
      settings: { theme: 'system', textSize: 'md', showUnverified: true, confidenceRequired: true, includeOfficial: true, sound: true },
      xp: 420,
      day: { key: '2026-11-29', xp: 10, answers: 2, sessions: 1 },
    };
    const s = migrateProgress(v2, 2);
    expect(s.xp).toBe(420);
    expect(s.day.done).toEqual([]);
    expect(s.essayLastDay).toBeNull();
    expect(s.settings.planMinutes).toBe(20);
  });
  it('still moves the removed plural address form to masculine', () => {
    const s = migrateProgress({ profile: { name: '', addressForm: 'p', onboarded: true }, settings: {}, day: { key: 'x', xp: 0, answers: 0, sessions: 0 } }, 1);
    expect(s.profile.addressForm).toBe('m');
  });
});

describe('learn-first: seen rules', () => {
  beforeEach(() => useProgress.getState().resetAll());
  it('remembers the first time a rule card was seen', () => {
    useProgress.getState().markRuleSeen('rule.a');
    const first = useProgress.getState().seenRules['rule.a'];
    expect(typeof first).toBe('number');
    useProgress.getState().markRuleSeen('rule.a');
    expect(useProgress.getState().seenRules['rule.a']).toBe(first);
  });
  it('is cleared by resetAll (sign-out)', () => {
    useProgress.getState().markRuleSeen('rule.a');
    useProgress.getState().resetAll();
    expect(useProgress.getState().seenRules).toEqual({});
  });
});

describe('diagnostic history', () => {
  beforeEach(() => useProgress.getState().resetAll());
  it('appends each diagnostic instead of overwriting, and keeps the latest as diagnostic', () => {
    useProgress.getState().setDiagnostic({ idioms: 0.5 });
    useProgress.getState().setDiagnostic({ idioms: 0.9 });
    const s = useProgress.getState();
    expect(s.diagnostics).toHaveLength(2);
    expect(s.diagnostic?.scores.idioms).toBe(0.9);
    expect(s.diagnostics[1]?.scores.idioms).toBe(0.9);
  });
  it('keeps at most 20 diagnostics', () => {
    for (let i = 0; i < 25; i++) useProgress.getState().setDiagnostic({ idioms: i / 25 });
    expect(useProgress.getState().diagnostics).toHaveLength(20);
  });
});

describe('persist migration v5 → v6', () => {
  it('adds seenRules and seeds diagnostics from the existing diagnostic', () => {
    const d = { at: 5, scores: { idioms: 0.4 } };
    const s = migrateProgress({ profile: { name: '', addressForm: 'm', onboarded: true }, settings: {}, xp: 9, diagnostic: d, mistakeWhy: {} }, 5);
    expect(s.seenRules).toEqual({});
    expect(s.diagnostics).toEqual([d]);
    expect(s.xp).toBe(9);
  });
  it('starts an empty history when there was no diagnostic', () => {
    const s = migrateProgress({ profile: { name: '', addressForm: 'm', onboarded: true }, settings: {}, diagnostic: null }, 5);
    expect(s.diagnostics).toEqual([]);
  });
});

describe('essay drafts', () => {
  beforeEach(() => useProgress.getState().resetAll());

  it('keeps the optional outline and chosen goals with the draft; old drafts without them still load', () => {
    useProgress.getState().saveEssay({ promptId: 'p1', text: 'טקסט', seconds: 0, checks: [], updatedAt: 1, outline: 'פתיחה — ...', goals: ['check.05', 'check.08'] });
    useProgress.getState().saveEssay({ promptId: 'p2', text: 'ישן', seconds: 3, checks: ['check.01'], updatedAt: 2 });
    const { essays } = useProgress.getState();
    expect(essays.p1).toMatchObject({ outline: 'פתיחה — ...', goals: ['check.05', 'check.08'] });
    expect(essays.p2?.outline).toBeUndefined();
    expect(essays.p2?.goals).toBeUndefined();
  });
});
