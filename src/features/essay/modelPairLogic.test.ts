import { describe, expect, it } from 'vitest';
import { gradeFlaws, markExcerpts } from './modelPairLogic';

describe('gradeFlaws', () => {
  it('splits the choice into caught, missed and not-in-the-essay', () => {
    expect(gradeFlaws(['f1', 'f3', 'f5'], ['f1', 'f2', 'f3'])).toEqual({ caught: ['f1', 'f3'], missed: ['f2'], wrong: ['f5'] });
  });
  it('nothing selected → everything missed', () => {
    expect(gradeFlaws([], ['f1'])).toEqual({ caught: [], missed: ['f1'], wrong: [] });
  });
});

describe('markExcerpts', () => {
  it('cuts the text into plain and highlighted segments, in order', () => {
    const r = markExcerpts('אחת שתיים שלוש ארבע', [{ id: 'a', excerpt: 'שתיים' }, { id: 'b', excerpt: 'ארבע' }]);
    expect(r.segments).toEqual([
      { text: 'אחת ', ids: [] },
      { text: 'שתיים', ids: ['a'] },
      { text: ' שלוש ', ids: [] },
      { text: 'ארבע', ids: ['b'] },
    ]);
    expect(r.unmatched).toEqual([]);
    expect(r.segments.map((s) => s.text).join('')).toBe('אחת שתיים שלוש ארבע');
  });

  it('overlapping excerpts share the overlap', () => {
    const r = markExcerpts('אבגדה', [{ id: 'a', excerpt: 'אבג' }, { id: 'b', excerpt: 'גד' }]);
    expect(r.segments).toEqual([
      { text: 'אב', ids: ['a'] },
      { text: 'ג', ids: ['a', 'b'] },
      { text: 'ד', ids: ['b'] },
      { text: 'ה', ids: [] },
    ]);
  });

  it('an excerpt that is not in the text is reported, the text stays whole', () => {
    const r = markExcerpts('שלום עולם', [{ id: 'x', excerpt: 'לא קיים' }, { id: 'e', excerpt: '' }]);
    expect(r.segments).toEqual([{ text: 'שלום עולם', ids: [] }]);
    expect(r.unmatched).toEqual(['x', 'e']);
  });
});
