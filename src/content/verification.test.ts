import { describe, expect, it } from 'vitest';
import { summarizeVerification, verificationKind } from './verification';
import bundle from '@content/exams/biu-hebrew-l1/generated/bundle.json';
import type { SummaryInput } from './verification';

const src = (tier: 'official' | 'official_derived' | 'academy' | 'reference' | 'draft') => ({ tier, name: 'x' });

describe('verificationKind', () => {
  it('מקור רשמי שאומת — רשמי', () => {
    expect(verificationKind(src('official'), { status: 'source_verified' })).toBe('official');
    expect(verificationKind(src('official'), { status: 'verified' })).toBe('official');
  });
  it('מקור חיצוני שנבדק — נבדק מול מקור', () => {
    expect(verificationKind(src('academy'), { status: 'source_verified' })).toBe('checked');
    expect(verificationKind(src('official_derived'), { status: 'source_verified' })).toBe('checked');
  });
  it('תוכן מקורי אינו "טרם אומת" — הוא מקורי לתרגול', () => {
    expect(verificationKind(src('draft'), { status: 'needs_review' })).toBe('original');
  });
  it('דורש בדיקה או טיוטה — טרם אומת', () => {
    expect(verificationKind(src('reference'), { status: 'needs_review' })).toBe('pending');
    expect(verificationKind(src('official'), { status: 'draft' })).toBe('pending');
  });
});

describe('summarizeVerification', () => {
  const s = summarizeVerification(bundle as unknown as SummaryInput);

  it('סופר כל פריט פעם אחת', () => {
    const t = s.total;
    const sumTopics = Object.values(s.byTopic).reduce((a, x) => a + x.official + x.checked + x.pending + x.original, 0);
    expect(t.official + t.checked + t.pending + t.original).toBe(sumTopics);
    expect(s.pending).toHaveLength(t.pending);
  });

  it('נושאי החיבור המקוריים לא נספרים כ"טרם אומת"', () => {
    expect(s.byTopic.essay.original).toBeGreaterThan(0);
    expect(s.pending.some((p) => p.id.startsWith('essay.orig.'))).toBe(false);
  });

  it('לכל פריט שטרם אומת יש הסבר קצר ללומד', () => {
    expect(s.pending.filter((p) => !p.reason).map((p) => p.id)).toEqual([]);
  });
});
