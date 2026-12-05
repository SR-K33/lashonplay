import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { essayBank } from '@/content';
import { checkDomain } from '@/engine/peerReview';
import { he } from '@/copy/he';
import type { EssayReview } from '@/social/essays';
import { ReviewsSummary } from './ReviewsSummary';

describe('ReviewsSummary', () => {
  afterEach(cleanup);

  it('groups the marked checklist items under their domain, by the same ids', () => {
    const a = essayBank.selfCheck.find((c) => checkDomain(c) === 'content');
    const b = essayBank.selfCheck.find((c) => checkDomain(c) === 'correctness');
    if (!a || !b) throw new Error('fixture: need content + correctness items');
    const reviews: EssayReview[] = [
      { nickname: 'חבר', is_me: false, checks: { [a.id]: 'yes', [b.id]: 'no' }, good: 'טוב', improve: null, updated_at: '2026-12-05' },
    ];
    render(<ReviewsSummary reviews={reviews} />);
    expect(screen.getByText(he.essayLearn.domains.content)).toBeTruthy();
    expect(screen.getByText(he.essayLearn.domains.correctness)).toBeTruthy();
    expect(screen.queryByText(he.essayLearn.domains.expression)).toBeNull();
    expect(screen.getByText(a.text)).toBeTruthy();
    expect(screen.getByText(b.text)).toBeTruthy();
  });
});
