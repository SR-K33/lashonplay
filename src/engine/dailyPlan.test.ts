import { describe, expect, it } from 'vitest';
import type { Topic } from '@/content/schema';
import type { TopicProgress } from './progress';
import { buildDailyPlan, homeHeadline, isEssayDay, newIdiomQuota, weakestTopic } from './dailyPlan';

const tp = (topic: Topic, ratio: number): TopicProgress => ({
  topic,
  total: 10,
  seen: 0,
  mastered: 0,
  accuracy: null,
  ratio,
  counts: { new: 0, learning: 0, review: 0, mastered: 0 },
});

const progress = [tp('idioms', 0), tp('shibbushim', 0.2), tp('spelling', 0), tp('punctuation', 0.9), tp('essay', 0)];

const base = {
  minutes: 20 as const,
  newLeft: 149,
  daysLeft: 13,
  progress,
  lastEssayDay: null,
  today: '2026-12-01',
  doneToday: [] as string[],
};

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

describe('weakestTopic', () => {
  it('picks the highest weight × (1 − ratio), never idioms or essay', () => {
    expect(weakestTopic(progress)).toBe('shibbushim');
  });
  it('falls back to a part-A topic even when everything is mastered', () => {
    const all = progress.map((p) => ({ ...p, ratio: 1 }));
    expect(['shibbushim', 'spelling', 'punctuation']).toContain(weakestTopic(all));
  });
});

describe('isEssayDay', () => {
  it('is an essay day when no essay was written in the last 3 days', () => {
    expect(isEssayDay(null, '2026-12-01')).toBe(true);
    expect(isEssayDay('2026-11-29', '2026-12-01')).toBe(false);
    expect(isEssayDay('2026-11-28', '2026-12-01')).toBe(true);
  });
});

describe('buildDailyPlan', () => {
  it('shows more steps the more time there is', () => {
    expect(buildDailyPlan({ ...base, minutes: 10 }).steps.map((s) => s.id)).toEqual(['idioms', 'mixed']);
    expect(buildDailyPlan({ ...base, minutes: 20 }).steps.map((s) => s.id)).toEqual(['idioms', 'mixed', 'weak']);
    expect(buildDailyPlan({ ...base, minutes: 40 }).steps.map((s) => s.id)).toEqual(['idioms', 'mixed', 'weak', 'essay']);
  });
  it('links each step to an existing screen', () => {
    const [idioms, mixed, weak] = buildDailyPlan(base).steps;
    expect(idioms).toMatchObject({ to: '/idioms/cards?new=13', newIdioms: 13 });
    expect(mixed?.to).toBe('/session?mode=continue');
    expect(weak).toMatchObject({ topic: 'shibbushim', to: '/session?mode=topic&topic=shibbushim' });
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
  it('keeps the essay step done after writing today (it must not turn into an outline step)', () => {
    const after = buildDailyPlan({ ...base, minutes: 40, lastEssayDay: '2026-12-01', doneToday: ['essay:written'] }).steps[3];
    expect(after).toMatchObject({ essayKind: 'write', done: true });
  });
  it('asks for a timed essay on essay days and an outline otherwise', () => {
    const write = buildDailyPlan({ ...base, minutes: 40 }).steps[3];
    expect(write).toMatchObject({ essayKind: 'write', to: '/essay/write', done: false });
    expect(buildDailyPlan({ ...base, minutes: 40, doneToday: ['essay:written'] }).steps[3]?.done).toBe(true);
    const outline = buildDailyPlan({ ...base, minutes: 40, lastEssayDay: '2026-11-30' }).steps[3];
    expect(outline).toMatchObject({ essayKind: 'outline', to: '/essay/outline' });
    expect(buildDailyPlan({ ...base, minutes: 40, lastEssayDay: '2026-11-30', doneToday: ['essay:outlines'] }).steps[3]?.done).toBe(true);
  });
});

describe('homeHeadline', () => {
  it('nothing done → todo with both minimum steps left', () => {
    expect(homeHeadline(buildDailyPlan(base))).toEqual({ state: 'todo', stepsLeft: 2 });
  });
  it('one minimum step done → todo with one step left', () => {
    expect(homeHeadline(buildDailyPlan({ ...base, doneToday: ['cards'] }))).toEqual({ state: 'todo', stepsLeft: 1 });
  });
  it('both minimum steps done, extended left → minimumDone', () => {
    expect(homeHeadline(buildDailyPlan({ ...base, doneToday: ['cards', 'session:continue'] }))).toEqual({ state: 'minimumDone', stepsLeft: 0 });
  });
  it('all done → allDone', () => {
    expect(homeHeadline(buildDailyPlan({ ...base, minutes: 10, doneToday: ['cards', 'session:continue'] }))).toEqual({ state: 'allDone', stepsLeft: 0 });
  });
});
