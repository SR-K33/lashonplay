import { describe, expect, it } from 'vitest';
import { checkDomain, countWords, DOMAIN_ORDER, groupByDomain, promptLabel, REVIEW_MAX, summarizeChecks, validateReview, type CheckMark } from './peerReview';

describe('validateReview', () => {
  it('דורש לפחות הערה אחת שאינה ריקה', () => {
    expect(validateReview({ good: '', improve: '  \n' })).not.toBeNull();
    expect(validateReview({ good: 'x', improve: '' })).toBeNull();
    expect(validateReview({ good: '', improve: 'y' })).toBeNull();
  });
  it('עד 600 תווים בכל הערה', () => {
    expect(REVIEW_MAX).toBe(600);
    expect(validateReview({ good: 'א'.repeat(601), improve: '' })).not.toBeNull();
    expect(validateReview({ good: 'א'.repeat(600), improve: 'ב'.repeat(600) })).toBeNull();
    expect(validateReview({ good: 'x', improve: 'ב'.repeat(601) })).not.toBeNull();
  });
});

describe('summarizeChecks', () => {
  it('סופר לכל סעיף ומתעלם ממזהים וערכים לא מוכרים', () => {
    const reviews = [
      { checks: { a: 'yes', b: 'no' } as Record<string, CheckMark> },
      { checks: { a: 'yes', z: 'yes', b: 'maybe' } as unknown as Record<string, CheckMark> },
    ];
    expect(summarizeChecks(reviews, ['a', 'b', 'c'])).toEqual({
      a: { yes: 2, no: 0, unsure: 0 },
      b: { yes: 0, no: 1, unsure: 0 },
      c: { yes: 0, no: 0, unsure: 0 },
    });
  });
  it('מפתח זדוני (__proto__ / constructor) לא נוגע באובייקטים של האפליקציה', () => {
    const evil = JSON.parse('{"checks":{"__proto__":"yes","constructor":"no","toString":"unsure","a":"yes"}}') as { checks: Record<string, CheckMark> };
    const out = summarizeChecks([evil], ['a']);
    expect(out).toEqual({ a: { yes: 1, no: 0, unsure: 0 } });
    expect(({} as Record<string, unknown>).yes).toBeUndefined();
    expect((Object as unknown as Record<string, unknown>).no).toBeUndefined();
  });
  it('בלי ביקורות — אפסים', () => {
    expect(summarizeChecks([], ['a'])).toEqual({ a: { yes: 0, no: 0, unsure: 0 } });
  });
});

describe('promptLabel', () => {
  it('נושא מוכר — הטקסט שלו', () => {
    expect(promptLabel('essay.p1', [{ id: 'essay.p1', text: 'נושא מקורי' }])).toBe('נושא מקורי');
  });
  it('נושא רשמי שאינו במכשיר — בלי טקסט, רק מספר', () => {
    expect(promptLabel('essay.official.2026.p3', [])).toBe('נושא רשמי 3 מתוך החוברת');
  });
  it('נושא לא מוכר', () => {
    expect(promptLabel('essay.x', [])).toBe('נושא שאינו זמין במכשיר הזה');
  });
});

describe('countWords', () => {
  it('סופר מילים מופרדות ברווחים ושורות', () => {
    expect(countWords('  שלום  עולם\n\nטוב ')).toBe(3);
    expect(countWords('   ')).toBe(0);
    expect(countWords('')).toBe(0);
  });
});

describe('checkDomain / groupByDomain', () => {
  const item = (id: string, category: 'structure' | 'content' | 'language', domain?: 'content' | 'structure' | 'expression' | 'correctness') => ({ id, category, domain });

  it('uses domain when present, otherwise maps the old category', () => {
    expect(checkDomain(item('a', 'language', 'expression'))).toBe('expression');
    expect(checkDomain(item('b', 'structure'))).toBe('structure');
    expect(checkDomain(item('c', 'content'))).toBe('content');
    expect(checkDomain(item('d', 'language'))).toBe('correctness');
  });

  it('groups in the fixed order תוכן, מבנה, מבע, תקינות, skips empty domains and keeps item order and ids', () => {
    const items = [item('x1', 'language'), item('x2', 'structure'), item('x3', 'content', 'structure'), item('x4', 'content')];
    const groups = groupByDomain(items);
    expect(groups.map((g) => g.domain)).toEqual(['content', 'structure', 'correctness']);
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([['x4'], ['x2', 'x3'], ['x1']]);
    expect(DOMAIN_ORDER).toEqual(['content', 'structure', 'expression', 'correctness']);
  });

  it('empty list → no groups', () => {
    expect(groupByDomain([])).toEqual([]);
  });
});
