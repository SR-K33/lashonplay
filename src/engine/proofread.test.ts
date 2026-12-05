import { describe, expect, it } from 'vitest';
import type { Question, Rule } from '@/content/schema';
import { topProofreadRules } from './proofread';

const src = { tier: 'reference' as const, name: 'מקור' };
const rule = (id: string, extra: Partial<Rule> = {}): Rule => ({
  id,
  topic: 'shibbushim',
  subtopic: 's',
  title: id,
  body: 'גוף',
  correctExamples: [],
  wrongExamples: [],
  source: src,
  verification: { status: 'needs_review' },
  ...extra,
});
const q = (id: string, ruleId: string | null, topic: Question['topic'] = 'shibbushim'): Question => ({
  id,
  topic,
  subtopic: 's',
  ruleId,
  difficulty: 2,
  prompt: 'p',
  origin: 'original',
  source: src,
  verification: { status: 'needs_review' },
  type: 'choose_correct',
  options: [
    { id: 'a', text: 'א' },
    { id: 'b', text: 'ב' },
  ],
  correct: 'a',
});

const rules = new Map<string, Rule>([
  ['r1', rule('r1')],
  ['r2', rule('r2', { topic: 'punctuation' })],
  ['r3', rule('r3', { topic: 'spelling' })],
  ['r4', rule('r4')],
  ['rRetired', rule('rRetired', { retired: true })],
  ['rRejected', rule('rRejected', { verification: { status: 'rejected' } })],
  ['rDraft', rule('rDraft', { verification: { status: 'draft' } })],
]);
const questions = new Map<string, Question>(
  [
    q('q1', 'r1'),
    q('q1b', 'r1'),
    q('q2', 'r2', 'punctuation'),
    q('q3', 'r3', 'spelling'),
    q('q4', 'r4'),
    q('qNoRule', null),
    q('qRetired', 'rRetired'),
    q('qRejected', 'rRejected'),
    q('qDraft', 'rDraft'),
    q('qIdiom', 'r1', 'idioms'),
  ].map((x) => [x.id, x]),
);
const wrong = (conceptId: string, at: number) => ({ conceptId, correct: false, at });
const right = (conceptId: string, at: number) => ({ conceptId, correct: true, at });

describe('topProofreadRules', () => {
  it('no attempts → no rules', () => {
    expect(topProofreadRules([], questions, 5, rules)).toEqual([]);
  });

  it('orders rules by number of mistakes, then by the most recent mistake', () => {
    const attempts = [wrong('q2', 1), wrong('q1', 2), wrong('q1b', 3), wrong('q3', 4), right('q4', 5), wrong('q4', 6)];
    // r1: 2 mistakes · r4: 1 (at 6) · r3: 1 (at 4) · r2: 1 (at 1)
    expect(topProofreadRules(attempts, questions, 5, rules).map((r) => r.id)).toEqual(['r1', 'r4', 'r3', 'r2']);
  });

  it('returns at most n rules', () => {
    const attempts = [wrong('q1', 1), wrong('q2', 2), wrong('q3', 3), wrong('q4', 4)];
    expect(topProofreadRules(attempts, questions, 2, rules)).toHaveLength(2);
  });

  it('ignores correct answers, idioms, unknown ids and questions without a rule', () => {
    const attempts = [right('q1', 1), wrong('qIdiom', 2), wrong('idiom.001', 3), wrong('qNoRule', 4), wrong('missing', 5)];
    expect(topProofreadRules(attempts, questions, 5, rules)).toEqual([]);
  });

  it('skips retired, rejected and draft rules', () => {
    const attempts = [wrong('qRetired', 1), wrong('qRejected', 2), wrong('qDraft', 3), wrong('q2', 4)];
    expect(topProofreadRules(attempts, questions, 5, rules).map((r) => r.id)).toEqual(['r2']);
  });

  it('counts only the recent attempts window', () => {
    const old = Array.from({ length: 600 }, (_, i) => wrong('q1', i));
    const recent = Array.from({ length: 500 }, (_, i) => (i === 499 ? wrong('q2', 1000 + i) : right('q4', 1000 + i)));
    expect(topProofreadRules([...old, ...recent], questions, 5, rules).map((r) => r.id)).toEqual(['r2']);
  });
});
