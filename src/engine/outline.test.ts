import { describe, expect, it } from 'vitest';
import { gradeOutline } from './outline';

const correct = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];

describe('gradeOutline', () => {
  it('סדר מושלם', () => {
    const r = gradeOutline(correct, correct);
    expect(r.perfect).toBe(true);
    expect(r.toMove).toEqual([]);
    expect(r.exact).toBe(7);
  });

  it('פסקה אחת מוקדמת מדי — רק היא מסומנת להזזה', () => {
    // המקרה מהטלפון: פסקת "מהן הסיבות" הונחה שנייה במקום רביעית
    const r = gradeOutline(['a', 'd', 'b', 'c', 'e', 'f', 'g'], correct);
    expect(r.exact).toBe(4);
    expect(r.toMove).toEqual(['d']);
    expect(r.inOrder.size).toBe(6);
  });

  it('שתי פסקאות מוחלפות — אחת מהן צריכה לזוז', () => {
    const r = gradeOutline(['a', 'c', 'b', 'd', 'e', 'f', 'g'], correct);
    expect(r.toMove).toHaveLength(1);
    expect(r.inOrder.size).toBe(6);
  });

  it('המקום הנכון של כל פסקה', () => {
    const r = gradeOutline(['g', 'a'], correct);
    expect(r.correctPos.get('g')).toBe(7);
    expect(r.correctPos.get('a')).toBe(1);
    expect(r.perfect).toBe(false);
  });

  it('סדר הפוך — רק פסקה אחת נשארת "בסדר"', () => {
    const r = gradeOutline([...correct].reverse(), correct);
    expect(r.inOrder.size).toBe(1);
    expect(r.toMove).toHaveLength(6);
  });
});
