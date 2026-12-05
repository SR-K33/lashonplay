import { describe, expect, it } from 'vitest';
import { applyDecisions, DECISION_LINE, ITEM_MARK, parseApprovals, stringifyLike } from './lib/approvals';
import { buildBookIndex, findOverlaps, normalizeWords } from './lib/overlap';

const sheet = [
  '# גיליון אימות B1',
  '## שיבושים',
  ITEM_MARK('x.1'),
  '### x.1 — כלל ראשון',
  'גוף',
  '- [x] אושר   - [ ] נדחה   הערה: ___',
  '',
  ITEM_MARK('x.2'),
  '### x.2 — כלל שני',
  DECISION_LINE,
].join('\n');

describe('parseApprovals', () => {
  it('approved / untouched', () => {
    expect(parseApprovals(sheet)).toEqual({ approved: ['x.1'], rejected: [], untouched: ['x.2'], conflicts: [], comments: {} });
  });

  it('rejected with a comment, conflicts, CRLF and capital X', () => {
    const md = [
      ITEM_MARK('a'),
      '- [ ] אושר   - [X] נדחה   הערה: הדוגמה דו־משמעית',
      ITEM_MARK('b'),
      '- [x] אושר   - [x] נדחה   הערה: ___',
    ].join('\r\n');
    const r = parseApprovals(md);
    expect(r.rejected).toEqual(['a']);
    expect(r.comments).toEqual({ a: 'הדוגמה דו־משמעית' });
    expect(r.conflicts).toEqual(['b']);
  });
});

describe('applyDecisions', () => {
  it('stamps verification, keeps batch, ignores untouched; private explanationBatch → explanationVerification', () => {
    const tree = {
      rules: [
        { id: 'x.1', verification: { status: 'needs_review', batch: 'B1' } },
        { id: 'x.2', verification: { status: 'needs_review', batch: 'B1' } },
      ],
      questions: [{ id: 'off.1', explanation: 'הסבר', explanationBatch: 'B2' }],
    };
    const touched = applyDecisions(
      tree,
      new Map([
        ['x.1', { status: 'verified' as const, at: '2026-12-05' }],
        ['off.1', { status: 'rejected' as const, at: '2026-12-05', comment: 'לא מדויק' }],
      ]),
    );
    expect(touched.sort()).toEqual(['off.1', 'x.1']);
    expect(tree.rules[0]!.verification).toEqual({ status: 'verified', batch: 'B1', by: 'user', at: '2026-12-05' });
    expect(tree.rules[1]!.verification.status).toBe('needs_review');
    expect((tree.questions[0] as Record<string, unknown>).explanationVerification).toEqual({
      status: 'rejected', by: 'user', at: '2026-12-05', userComment: 'לא מדויק', batch: 'B2',
    });
  });

  it('stringifyLike keeps CRLF and indentation', () => {
    const orig = '{\r\n  "a": 1\r\n}\r\n';
    expect(stringifyLike(orig, { a: 2 })).toBe('{\r\n  "a": 2\r\n}\r\n');
    expect(stringifyLike('{\n "a": 1\n}', { a: 2 })).toBe('{\n "a": 2\n}');
  });
});

describe('book overlap', () => {
  it('normalizes niqqud, punctuation, maqaf and final letters', () => {
    expect(normalizeWords('שָׁלוֹם, עוֹלָם! כל־אחד "מט"ח"')).toEqual(['שלומ', 'עולמ', 'כל', 'אחד', 'מטח']);
  });

  it('finds a 6-word window from a book page and reports file + page', () => {
    const idx = buildBookIndex([
      { file: 'book.txt', text: '=== p11 ===\nאחת שתיים | שלוש ארבע חמש שש שבע\n=== p12 ===\nמשהו אחר לגמרי כאן' },
    ]);
    const hits = findOverlaps('והנה: אחת, שתיים שלוש ארבע חמש שש — סוף', idx);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ file: 'book.txt', page: '11', text: 'אחת שתיים שלוש ארבע חמש שש' });
    expect(findOverlaps('אחת שתיים שלוש ארבע חמש', idx)).toEqual([]);
  });

  it('merges consecutive windows into one span', () => {
    const idx = buildBookIndex([{ file: 'b.txt', text: '=== p3 ===\nא ב ג ד ה ו ז ח' }]);
    const hits = findOverlaps('א ב ג ד ה ו ז ח', idx);
    expect(hits).toHaveLength(1);
    expect(hits[0]!.text).toBe('א ב ג ד ה ו ז ח');
  });
});
