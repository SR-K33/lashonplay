import { beforeEach, describe, expect, it } from 'vitest';
import { clearDraft, loadDraft, saveDraft, type SimDraft } from './simDraft';

const HOUR = 3_600_000;
const draft = (startedAt: number): SimDraft => ({
  v: 1,
  kind: 'a',
  timer: 'off',
  startedAt,
  deadline: null,
  items: [],
  answers: { k: 'o1' },
  idx: 3,
  stage: 'partA',
  essay: { promptId: '', text: '' },
});

describe('simulation draft', () => {
  beforeEach(() => clearDraft());
  it('restores an unfinished simulation after a refresh', () => {
    saveDraft(draft(1000));
    expect(loadDraft(1000 + HOUR)).toMatchObject({ idx: 3, answers: { k: 'o1' } });
  });
  it('drops a draft older than 3 hours', () => {
    saveDraft(draft(1000));
    expect(loadDraft(1000 + 3 * HOUR + 1)).toBeNull();
  });
  it('ignores a corrupted draft', () => {
    localStorage.setItem('lashonplay-sim-draft', '{not json');
    expect(loadDraft(0)).toBeNull();
  });
});
