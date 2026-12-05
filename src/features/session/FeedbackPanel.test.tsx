import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { questionsFor, ruleById } from '@/content';
import { questionToItem } from '@/engine/session';
import { seeded } from '@/engine/random';
import { FeedbackPanel } from './FeedbackPanel';

function sample() {
  const q = questionsFor('shibbushim').find((x) => x.ruleId && x.explanation && ruleById.get(x.ruleId));
  if (!q || !q.ruleId) throw new Error('fixture: no question with rule + explanation');
  const rule = ruleById.get(q.ruleId);
  if (!rule) throw new Error('fixture: rule');
  return { item: questionToItem(q, seeded(1)), rule, explanation: q.explanation ?? '' };
}

describe('FeedbackPanel', () => {
  afterEach(cleanup);

  it('after a wrong answer, the explanation and the rule body are open even on a short phone screen', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 640 });
    const { item, rule, explanation } = sample();
    render(<FeedbackPanel item={item} correct={false} xp={2} misconception={false} onNext={() => undefined} isLast={false} />);
    expect(screen.getByText(explanation)).toBeTruthy();
    expect(screen.getByText(rule.body)).toBeTruthy();
  });

  it('after a right answer on a short screen, the explanation stays folded', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 640 });
    const { item, explanation } = sample();
    render(<FeedbackPanel item={item} correct xp={10} misconception={false} onNext={() => undefined} isLast={false} />);
    expect(screen.queryByText(explanation)).toBeNull();
  });
});
