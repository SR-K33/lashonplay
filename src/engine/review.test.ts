import { describe, expect, it } from 'vitest';
import { officialIdioms, questionsFor, ruleById } from '@/content';
import { buildReviewSheet, reviewCount } from './review';
import { updateItem, type ItemState } from './srs';

const wrong = (confident = false): ItemState => updateItem(undefined, false, confident ? 3 : 1, 0, 1000);
const shib = questionsFor('shibbushim');
const withRule = shib.filter((q) => q.ruleId && ruleById.has(q.ruleId));
const sameRule = withRule.filter((q) => q.ruleId === withRule[0]!.ruleId);

describe('buildReviewSheet', () => {
  it('is empty when there are no mistakes', () => {
    const r = buildReviewSheet({}, {});
    expect(r.confident).toEqual([]);
    expect(r.rules).toEqual([]);
    expect(r.idioms).toEqual([]);
  });

  it('groups wrong questions by rule, most mistakes first', () => {
    const items: Record<string, ItemState> = {};
    for (const q of sameRule.slice(0, 2)) items[q.id] = wrong();
    const other = withRule.find((q) => q.ruleId !== withRule[0]!.ruleId)!;
    items[other.id] = wrong();
    const r = buildReviewSheet(items, {});
    expect(r.rules[0]!.rule.id).toBe(withRule[0]!.ruleId);
    expect(r.rules[0]!.entries).toHaveLength(Math.min(2, sameRule.length));
    expect(r.rules.map((g) => g.rule.id)).toContain(other.ruleId);
  });

  it('puts confident mistakes in their own section first', () => {
    const q = withRule[0]!;
    const r = buildReviewSheet({ [q.id]: wrong(true) }, {});
    expect(r.confident.map((e) => e.id)).toEqual([q.id]);
    expect(r.confident[0]!.correct.length).toBeGreaterThan(0);
  });

  it('lists idioms with their short meaning', () => {
    const i = officialIdioms[0]!;
    const r = buildReviewSheet({ [i.id]: wrong() }, {});
    expect(r.idioms).toHaveLength(1);
    expect(r.idioms[0]!.text).toBe(i.text);
  });

  it('never uses a draft meaning as an explanation, and skips rejected questions', () => {
    const draftIdiom = officialIdioms.find((i) => i.verification.status === 'draft' || i.verification.status === 'needs_review');
    if (draftIdiom && draftIdiom.verification.status === 'draft') {
      const r = buildReviewSheet({ [draftIdiom.id]: wrong() }, {});
      expect(r.idioms[0]!.meaning).toBeNull();
    }
    const rejected = shib.find((q) => q.verification.status === 'rejected');
    if (rejected) expect(buildReviewSheet({ [rejected.id]: wrong() }, {}).noRule).toHaveLength(0);
    expect(reviewCount({})).toBe(0);
  });

  it('counts only what the sheet actually shows', () => {
    const q = withRule[0]!;
    expect(reviewCount({ 'conn.unknown': wrong(), [q.id]: wrong() })).toBe(1);
  });

  it('skips unknown ids and counts the "why" reasons', () => {
    const q = withRule[0]!;
    const r = buildReviewSheet({ 'conn.unknown': wrong(), [q.id]: wrong() }, { [q.id]: 'misread', 'conn.unknown': 'rule' });
    expect(r.rules.flatMap((g) => g.entries).map((e) => e.id)).toEqual([q.id]);
    expect(r.whyCounts).toEqual({ rule: 0, misread: 1, confused: 0 });
  });
});
