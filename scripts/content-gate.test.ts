import { describe, expect, it } from 'vitest';
import { applyGate, checkLedger, gateBank, isLatTOnly, isPending, LT_TACHBIR, retiredRuleRefs } from './lib/gate';
import type { Question, Rule, Source } from '../src/content/schema';

type V = { verification?: { status: 'verified' | 'needs_review' | 'rejected' | 'source_verified'; batch?: string | null } };
const item = (id: string, v: V['verification']): V & { id: string } => ({ id, verification: v });

describe('applyGate', () => {
  const items = [
    item('pending', { status: 'needs_review', batch: 'B1' }),
    item('approved', { status: 'verified', batch: 'B1' }),
    item('nobatch', { status: 'needs_review' }),
    item('noverification', undefined),
  ];

  it('holds items with a batch that are not verified', () => {
    const { kept, held } = applyGate(items, false);
    expect(held.map((i) => i.id)).toEqual(['pending']);
    expect(kept.map((i) => i.id)).toEqual(['approved', 'nobatch', 'noverification']);
  });

  it('keeps everything with includePending', () => {
    const { kept, held } = applyGate(items, true);
    expect(held).toEqual([]);
    expect(kept).toHaveLength(4);
  });

  it('always holds a rejected batch item, even with includePending', () => {
    const { held } = applyGate([item('rej', { status: 'rejected', batch: 'B1' })], true);
    expect(held.map((i) => i.id)).toEqual(['rej']);
  });

  it('isPending', () => {
    expect(isPending({ status: 'needs_review', batch: 'B2' })).toBe(true);
    expect(isPending({ status: 'verified', batch: 'B2' })).toBe(false);
    expect(isPending({ status: 'needs_review', batch: null })).toBe(false);
    expect(isPending(undefined)).toBe(false);
  });
});

const src: Source = { tier: 'reference', name: 'x' };
const rule = (id: string, v: Rule['verification'], extra: Partial<Rule> = {}): Rule => ({
  id, topic: 'shibbushim', subtopic: 's', title: 't', body: 'b', correctExamples: [], wrongExamples: [], source: src, verification: v, ...extra,
});
const q = (id: string, ruleId: string | null, v: Question['verification'] = { status: 'source_verified' }, extra: Partial<Question> = {}): Question =>
  ({
    id, topic: 'shibbushim', subtopic: 's', ruleId, difficulty: 2, prompt: 'p', origin: 'original', source: src, verification: v,
    type: 'choose_correct', options: [{ id: 'a', text: 'א' }, { id: 'b', text: 'ב' }], correct: 'a', ...extra,
  }) as Question;

describe('gateBank', () => {
  it('holds questions whose rule is held', () => {
    const res = gateBank(
      [rule('r.held', { status: 'needs_review', batch: 'B1' }), rule('r.ok', { status: 'source_verified' })],
      [q('q1', 'r.held'), q('q2', 'r.ok'), q('q3', null, { status: 'needs_review', batch: 'B1' })],
      false,
    );
    expect(res.rules.map((r) => r.id)).toEqual(['r.ok']);
    expect(res.questions.map((x) => x.id)).toEqual(['q2']);
    expect(res.held.sort()).toEqual(['q1', 'q3', 'r.held']);
  });

  it('includePending keeps the rule and its questions', () => {
    const res = gateBank([rule('r.held', { status: 'needs_review', batch: 'B1' })], [q('q1', 'r.held')], true);
    expect(res.questions).toHaveLength(1);
    expect(res.held).toEqual([]);
  });
});

describe('checkLedger', () => {
  const ledger = { questions: ['q1', 'q2', 'q3'], rules: ['r1'], idioms: [], essay: { connectives: ['c1'] } };
  it('error for a vanished id, warning for a held id, nothing for a present id', () => {
    const { errors, warnings } = checkLedger(ledger, new Set(['q1', 'r1', 'c1']), new Set(['q2']));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('q3');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('q2');
  });
});

describe('isLatTOnly', () => {
  const lt: Source = { tier: 'reference', name: LT_TACHBIR, locator: "עמ' 240" };
  const sh: Source = { tier: 'reference', name: 'ליפקין ובדיחי־קלפוס, שלב ב (מט"ח 2007)' };
  it('true only when every source is the syntax book', () => {
    expect(isLatTOnly([lt])).toBe(true);
    expect(isLatTOnly([lt, lt])).toBe(true);
    expect(isLatTOnly([lt, sh])).toBe(false);
    expect(isLatTOnly([sh])).toBe(false);
    expect(isLatTOnly([])).toBe(false);
  });
});

describe('retiredRuleRefs', () => {
  it('flags an active question pointing to a retired rule', () => {
    const rules = [rule('r.old', { status: 'source_verified' }, { retired: true }), rule('r.new', { status: 'source_verified' })];
    const refs = retiredRuleRefs(rules, [q('q1', 'r.old'), q('q2', 'r.new'), q('q3', 'r.old', undefined, { retired: true })]);
    expect(refs).toEqual(['q1']);
  });
});
