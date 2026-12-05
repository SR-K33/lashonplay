import { describe, expect, it } from 'vitest';
import type { Topic, Verification } from '@/content/schema';
import type { ItemState } from './srs';
import { buildDailyPlan, ESSAY_EVERY_DAYS, finalWeekDay, finalWeekDays, isEssayDay, newIdiomQuota, weakestSubtopic, type SubtopicQuestion } from './dailyPlan';
import { SIM_TIMER_MINUTES } from './sim';

const ok: Verification = { status: 'source_verified' };
const pending: Verification = { status: 'needs_review' };

const q = (id: string, topic: Topic, subtopic: string, verification: Verification = ok): SubtopicQuestion => ({ id, topic, subtopic, verification });

const st = (seen: number, lapses: number): ItemState => ({
  seen,
  correctStreak: 0,
  lapses,
  intervalH: 1,
  dueAt: 0,
  lastCorrect: lapses === 0,
  lastConfidence: 2,
  misconception: false,
  updatedAt: 0,
});

const weak = { topic: 'shibbushim' as Topic, subtopic: 'agreement' };

// 2026-11-30 → 2026-12-01: יום אחד — לא יום חיבור
const base = {
  minutes: 20 as const,
  newLeft: 149,
  daysLeft: 13,
  weak,
  lastEssayDay: '2026-11-30' as string | null,
  today: '2026-12-01',
  examDate: '2026-12-13',
  doneToday: [] as string[],
};
const essayDay = { ...base, lastEssayDay: '2026-11-29' };

describe('newIdiomQuota', () => {
  it('spreads the remaining new idioms over the days left, keeping the last day for review', () => {
    expect(newIdiomQuota(149, 13)).toBe(13);
    expect(newIdiomQuota(300, 3)).toBe(15);
  });
  it('is zero on the last day, on exam day, after it, and when nothing is left', () => {
    expect(newIdiomQuota(10, 1)).toBe(0);
    expect(newIdiomQuota(10, 0)).toBe(0);
    expect(newIdiomQuota(10, -3)).toBe(0);
    expect(newIdiomQuota(0, 10)).toBe(0);
  });
  it('catches up automatically after a missed day', () => {
    expect(newIdiomQuota(140, 12)).toBe(13);
    expect(newIdiomQuota(140, 11)).toBe(14);
  });
});

describe('weakestSubtopic', () => {
  const bank = [
    q('a1', 'shibbushim', 'agreement'),
    q('a2', 'shibbushim', 'agreement'),
    q('n1', 'shibbushim', 'numbers'),
    q('c1', 'punctuation', 'comma'),
    q('s1', 'spelling', 'vowel_u'),
  ];
  const allSeenRight = { a1: st(2, 0), a2: st(2, 0), n1: st(2, 0), c1: st(2, 0), s1: st(2, 0) };

  it('picks a subtopic with accuracy 0 over one with accuracy 1', () => {
    expect(weakestSubtopic({ ...allSeenRight, n1: st(2, 2) }, [], true, bank)).toEqual({ topic: 'shibbushim', subtopic: 'numbers' });
    expect(weakestSubtopic({ ...allSeenRight, c1: st(3, 3) }, [], true, bank)).toEqual({ topic: 'punctuation', subtopic: 'comma' });
  });
  it('treats an unseen subtopic as 50% and weighs by the topic’s exam weight', () => {
    // הכול נכון חוץ מ"פסיק" שלא נראה: 10 × 0.5 = 5 > 0
    const { c1: _unseen, ...rest } = allSeenRight;
    expect(weakestSubtopic(rest, [], true, bank)).toEqual({ topic: 'punctuation', subtopic: 'comma' });
    // שיבושים (15) לא נראו, פיסוק (10) לא נראה: 15 × 0.5 > 10 × 0.5
    expect(weakestSubtopic({ s1: st(1, 0) }, [], true, bank).topic).toBe('shibbushim');
  });
  it('uses the latest diagnostic score of the topic for subtopics not practised yet', () => {
    // מבחן המיפוי האחרון: שיבושים 100%, פיסוק 0% → פיסוק (10 × 1) חלש משיבושים (15 × 0)
    const diagnostics = [
      { at: 2, scores: { shibbushim: 1, punctuation: 0 } },
      { at: 1, scores: { shibbushim: 0, punctuation: 1 } },
    ];
    expect(weakestSubtopic({ s1: st(1, 0) }, diagnostics, true, bank)).toEqual({ topic: 'punctuation', subtopic: 'comma' });
  });
  it('never picks idioms, essay or a subtopic whose questions are hidden', () => {
    const withHidden = [...bank, q('i1', 'idioms', 'meaning'), q('h1', 'spelling', 'special', pending)];
    const res = weakestSubtopic(allSeenRight, [], false, withHidden);
    expect(res.topic).not.toBe('idioms');
    expect(res.subtopic).not.toBe('special');
    expect(weakestSubtopic(allSeenRight, [], true, withHidden).subtopic).toBe('special');
  });
  it('works on the real question bank', () => {
    const res = weakestSubtopic({}, [], false);
    expect(['shibbushim', 'spelling', 'punctuation']).toContain(res.topic);
    expect(res.subtopic).toBeTruthy();
  });
});

describe('isEssayDay', () => {
  it('is an essay day every 2 days', () => {
    expect(ESSAY_EVERY_DAYS).toBe(2);
    expect(isEssayDay(null, '2026-12-01')).toBe(true);
    expect(isEssayDay('2026-11-30', '2026-12-01')).toBe(false);
    expect(isEssayDay('2026-11-29', '2026-12-01')).toBe(true);
  });
});

describe('buildDailyPlan', () => {
  const ids = (p: ReturnType<typeof buildDailyPlan>) => p.steps.map((s) => s.id);

  it('on a regular day: idioms + mixed, then weak, then an outline', () => {
    expect(ids(buildDailyPlan({ ...base, minutes: 10 }))).toEqual(['idioms', 'mixed']);
    expect(ids(buildDailyPlan({ ...base, minutes: 20 }))).toEqual(['idioms', 'mixed', 'weak']);
    expect(ids(buildDailyPlan({ ...base, minutes: 40 }))).toEqual(['idioms', 'mixed', 'weak', 'essay']);
    expect(buildDailyPlan({ ...base, minutes: 40 }).steps[3]).toMatchObject({ essayKind: 'outline', to: '/essay/outline' });
    expect(buildDailyPlan(base).essayDay).toBe(false);
  });
  it('on an essay day with 10 minutes: mixed + an outline, both in the minimum', () => {
    const plan = buildDailyPlan({ ...essayDay, minutes: 10 });
    expect(plan.essayDay).toBe(true);
    expect(ids(plan)).toEqual(['mixed', 'essay']);
    expect(plan.steps[1]).toMatchObject({ essayKind: 'outline', to: '/essay/outline' });
    expect(buildDailyPlan({ ...essayDay, minutes: 10, doneToday: ['session:continue'] }).minimumDone).toBe(false);
    expect(buildDailyPlan({ ...essayDay, minutes: 10, doneToday: ['session:continue', 'essay:outlines'] }).minimumDone).toBe(true);
  });
  it('on an essay day with 20 minutes: idioms + an outline are the minimum (a full essay does not fit)', () => {
    const p20 = buildDailyPlan({ ...essayDay, minutes: 20 });
    expect(ids(p20)).toEqual(['idioms', 'essay', 'mixed']);
    expect(p20.steps[1]).toMatchObject({ essayKind: 'outline', to: '/essay/outline' });
    expect(buildDailyPlan({ ...essayDay, doneToday: ['cards', 'session:continue'] }).minimumDone).toBe(false);
    expect(buildDailyPlan({ ...essayDay, doneToday: ['cards', 'essay:outlines'] }).minimumDone).toBe(true);
    expect(buildDailyPlan({ ...essayDay, doneToday: ['cards', 'essay:written'] }).minimumDone).toBe(true);
  });
  it('on an essay day with 40 minutes: idioms + a timed essay are the minimum', () => {
    const p40 = buildDailyPlan({ ...essayDay, minutes: 40 });
    expect(ids(p40)).toEqual(['idioms', 'essay', 'mixed', 'weak']);
    expect(p40.steps[1]).toMatchObject({ essayKind: 'write', to: '/essay/write' });
    expect(buildDailyPlan({ ...essayDay, minutes: 40, doneToday: ['cards', 'essay:outlines'] }).minimumDone).toBe(false);
    expect(buildDailyPlan({ ...essayDay, minutes: 40, doneToday: ['cards', 'essay:written'] }).minimumDone).toBe(true);
  });
  it('the minimum on a regular day does not include the essay', () => {
    expect(buildDailyPlan({ ...base, minutes: 40, doneToday: ['cards', 'session:continue'] }).minimumDone).toBe(true);
  });
  it('links each step to an existing screen; the weak step goes to the subtopic', () => {
    const [idioms, mixed, w] = buildDailyPlan(base).steps;
    expect(idioms).toMatchObject({ to: '/idioms/cards?new=13', newIdioms: 13 });
    expect(mixed?.to).toBe('/session?mode=continue');
    expect(w).toMatchObject({ topic: 'shibbushim', subtopic: 'agreement', to: '/session?mode=topic&topic=shibbushim&sub=agreement' });
  });
  it('keeps the idioms step for reviews when no new idioms are left', () => {
    const idioms = buildDailyPlan({ ...base, newLeft: 0 }).steps[0];
    expect(idioms).toMatchObject({ id: 'idioms', newIdioms: 0, to: '/idioms/cards?new=0' });
  });
  it('marks steps done from today’s activity, whatever path led there', () => {
    const plan = buildDailyPlan({ ...base, doneToday: ['cards', 'session:continue'] });
    expect(plan.minimumDone).toBe(true);
    expect(plan.allDone).toBe(false);
    const all = buildDailyPlan({ ...base, doneToday: ['cards', 'session:continue', 'session:topic:punctuation'] });
    expect(all.allDone).toBe(true);
    const idiomsTopic = buildDailyPlan({ ...base, doneToday: ['session:topic:idioms'] });
    expect(idiomsTopic.steps.find((s) => s.id === 'weak')?.done).toBe(false);
  });
  it('stays an essay day after writing today (the step must not turn into an outline)', () => {
    const after = buildDailyPlan({ ...base, minutes: 40, lastEssayDay: '2026-12-01', doneToday: ['essay:written'] });
    expect(after.essayDay).toBe(true);
    expect(after.steps.find((s) => s.id === 'essay')).toMatchObject({ essayKind: 'write', done: true });
  });
  it('a full essay also counts for the outline step', () => {
    const p = buildDailyPlan({ ...essayDay, minutes: 10, doneToday: ['essay:written'] });
    expect(p.steps.find((s) => s.id === 'essay')?.done).toBe(true);
  });
});

describe('finalWeekDay', () => {
  const exam = '2026-12-13';
  it('is null more than a week before the exam and after it', () => {
    expect(finalWeekDay('2026-12-05', exam)).toBeNull();
    expect(finalWeekDay('2026-12-14', exam)).toBeNull();
  });
  it('maps the special days by their offset from the exam date', () => {
    expect(finalWeekDay('2026-12-06', exam)).toEqual({ daysLeft: 7, special: null });
    expect(finalWeekDay('2026-12-08', exam)).toEqual({ daysLeft: 5, special: 'simA' });
    expect(finalWeekDay('2026-12-09', exam)).toEqual({ daysLeft: 4, special: null });
    expect(finalWeekDay('2026-12-10', exam)).toEqual({ daysLeft: 3, special: 'simFull' });
    expect(finalWeekDay('2026-12-11', exam)).toEqual({ daysLeft: 2, special: 'simShort' });
    expect(finalWeekDay('2026-12-12', exam)).toEqual({ daysLeft: 1, special: 'reviewOnly' });
    expect(finalWeekDay('2026-12-13', exam)).toEqual({ daysLeft: 0, special: 'examDay' });
  });
  it('follows the exam date it is given (no hard-coded dates)', () => {
    expect(finalWeekDay('2027-01-05', '2027-01-10')?.special).toBe('simA');
  });
  it('lists the 8 days of the final week, ending on the exam', () => {
    const days = finalWeekDays(exam);
    expect(days.map((d) => d.date)).toEqual(['2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(days.map((d) => d.special)).toEqual([null, null, 'simA', null, 'simFull', 'simShort', 'reviewOnly', 'examDay']);
  });
});

describe('buildDailyPlan — the final week', () => {
  const on = (today: string, extra: Partial<Parameters<typeof buildDailyPlan>[0]> = {}) => buildDailyPlan({ ...base, today, daysLeft: 0, ...extra });
  const ids = (p: ReturnType<typeof buildDailyPlan>) => p.steps.map((s) => s.id);
  const totalNew = (p: ReturnType<typeof buildDailyPlan>) => p.steps.reduce((n, s) => n + (s.newIdioms ?? 0), 0);

  it('a regular day has no special step', () => {
    const p = buildDailyPlan(base);
    expect(p.special).toBeNull();
    expect(p.minimumSteps).toBe(2);
    expect(ids(p)).not.toContain('sim');
  });
  it('8.12: a part A simulation first — it alone is the minimum', () => {
    const p = on('2026-12-08', { daysLeft: 5 });
    expect(p.special).toBe('simA');
    expect(p.steps[0]).toMatchObject({ id: 'sim', simKind: 'a', to: '/sim?kind=a', done: false });
    expect(p.minimumSteps).toBe(1);
    expect(p.steps.length).toBeGreaterThan(1);
    expect(on('2026-12-08', { daysLeft: 5, doneToday: ['sim:a'] }).minimumDone).toBe(true);
    expect(on('2026-12-08', { daysLeft: 5, doneToday: ['sim:full'] }).minimumDone).toBe(false);
  });
  it('10.12: a full simulation (it has an essay, so no other essay step)', () => {
    const p = on('2026-12-10', { daysLeft: 3, lastEssayDay: null });
    expect(p.special).toBe('simFull');
    expect(p.steps[0]).toMatchObject({ id: 'sim', simKind: 'full', to: '/sim?kind=full' });
    expect(ids(p).filter((id) => id === 'essay')).toEqual([]);
    expect(on('2026-12-10', { daysLeft: 3, doneToday: ['sim:full'] }).minimumDone).toBe(true);
  });
  it('11.12: a part A simulation with the shortest existing timer', () => {
    const p = on('2026-12-11', { daysLeft: 2 });
    expect(p.special).toBe('simShort');
    const shortest = Object.entries(SIM_TIMER_MINUTES)
      .filter(([, m]) => m != null)
      .sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0))[0]?.[0];
    expect(p.steps[0]).toMatchObject({ id: 'sim', simKind: 'a', to: `/sim?kind=a&timer=${shortest}` });
    expect(on('2026-12-11', { daysLeft: 2, doneToday: ['sim:a'] }).minimumDone).toBe(true);
  });
  it('12.12: review only — the review sheet and the mistakes, 0 new idioms', () => {
    const p = on('2026-12-12', { daysLeft: 1, newLeft: 100, minutes: 40, lastEssayDay: null });
    expect(p.special).toBe('reviewOnly');
    expect(ids(p)).toEqual(['review', 'mistakes']);
    expect(p.steps[0]?.to).toBe('/review');
    expect(p.steps[1]?.to).toBe('/mistakes');
    expect(totalNew(p)).toBe(0);
    expect(p.essayDay).toBe(false);
    expect(p.minimumSteps).toBe(1);
    expect(on('2026-12-12', { daysLeft: 1, doneToday: ['review'] }).minimumDone).toBe(true);
    expect(on('2026-12-12', { daysLeft: 1, doneToday: ['review', 'session:mistakes'] }).allDone).toBe(true);
  });
  it('13.12: exam day — one activity only', () => {
    const p = on('2026-12-13', { newLeft: 100, minutes: 40 });
    expect(p.special).toBe('examDay');
    expect(ids(p)).toEqual(['review']);
    expect(totalNew(p)).toBe(0);
  });
  it('5.12: not the final week yet — the regular plan', () => {
    const p = on('2026-12-05', { daysLeft: 8 });
    expect(p.special).toBeNull();
    expect(ids(p)[0]).toBe('idioms');
  });
});
