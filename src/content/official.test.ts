import { beforeEach, describe, expect, it } from 'vitest';
import {
  decideOfficialSync,
  getOfficialEssayPrompts,
  getOfficialQuestions,
  hasOfficialPack,
  packFromRows,
  useOfficialPack,
} from './official';

// שאלה מדומה (לא מהחוברת) — רק המבנה
const q = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  topic: 'shibbushim',
  subtopic: 'test',
  type: 'choose_correct',
  prompt: 'איזה משפט תקין?',
  options: [
    { id: 'a', text: 'משפט א' },
    { id: 'b', text: 'משפט ב' },
  ],
  correct: 'a',
  ...extra,
});
const prompt = { id: 'p1', taskType: 'argument', text: 'נושא מדומה', taskWords: ['הביעו'] };

describe('official pack store', () => {
  beforeEach(() => useOfficialPack.getState().clear());

  it('skips an invalid question and keeps the valid ones', () => {
    useOfficialPack.getState().setPack({ questions: [q('ok'), { id: 'bad', topic: 'shibbushim' }], essayPrompts: [prompt] }, 'local');
    expect(getOfficialQuestions().map((x) => x.id)).toEqual(['ok']);
    expect(getOfficialEssayPrompts().map((x) => x.id)).toEqual(['p1']);
    expect(useOfficialPack.getState().origin).toBe('local');
  });

  it('marks questions as official, verified by the answer key, with the official source', () => {
    useOfficialPack.getState().setPack({ questions: [q('ok')], essayPrompts: [prompt] }, 'server');
    const [x] = getOfficialQuestions();
    expect(x?.origin).toBe('official');
    expect(x?.verification.status).toBe('verified');
    expect(x?.source.tier).toBe('official');
    expect(getOfficialEssayPrompts()[0]?.source.tier).toBe('official');
  });

  it('hides an explanation whose verification batch was not approved yet', () => {
    useOfficialPack.getState().setPack(
      {
        questions: [
          q('pending', { explanation: 'הסבר ממתין', explanationBatch: 'B2' }),
          q('approved', { explanation: 'הסבר מאושר', explanationBatch: 'B2', explanationVerification: { status: 'verified', by: 'user', at: '2026-12-06' } }),
          q('plain', { explanation: 'הסבר רגיל' }),
        ],
        essayPrompts: [],
      },
      'local',
    );
    const byId = new Map(getOfficialQuestions().map((x) => [x.id, x]));
    expect(byId.get('pending')?.explanation ?? null).toBeNull();
    expect(byId.get('approved')?.explanation).toBe('הסבר מאושר');
    expect(byId.get('plain')?.explanation).toBe('הסבר רגיל');
  });

  it('clear() empties the pack', () => {
    useOfficialPack.getState().setPack({ questions: [q('ok')], essayPrompts: [prompt] }, 'server', 'u1');
    expect(hasOfficialPack()).toBe(true);
    useOfficialPack.getState().clear();
    expect(getOfficialQuestions()).toEqual([]);
    expect(getOfficialEssayPrompts()).toEqual([]);
    expect(useOfficialPack.getState().origin).toBeNull();
    expect(hasOfficialPack()).toBe(false);
  });

  it('has no pack when empty', () => {
    expect(hasOfficialPack()).toBe(false);
  });
});

describe('packFromRows (server rows → raw pack)', () => {
  it('splits rows by kind and ignores unknown kinds', () => {
    const p = packFromRows([
      { id: 'q1', kind: 'question', payload: q('q1') },
      { id: 'p1', kind: 'essay_prompt', payload: prompt },
      { id: 'x', kind: 'other', payload: {} },
    ]);
    expect(p.questions).toHaveLength(1);
    expect(p.essayPrompts).toHaveLength(1);
  });
});

describe('decideOfficialSync', () => {
  const empty = { origin: null, owner: null } as const;
  it('never touches a local pack', () => {
    expect(decideOfficialSync({ origin: 'local', owner: null }, { userId: null, permanent: false })).toBe('none');
    expect(decideOfficialSync({ origin: 'local', owner: null }, { userId: 'u1', permanent: true })).toBe('none');
  });
  it('a guest / anonymous user never fetches, and a server pack left on the device is cleared', () => {
    expect(decideOfficialSync(empty, { userId: null, permanent: false })).toBe('none');
    expect(decideOfficialSync(empty, { userId: 'anon', permanent: false })).toBe('none');
    expect(decideOfficialSync({ origin: 'server', owner: 'u1' }, { userId: null, permanent: false })).toBe('clear');
    expect(decideOfficialSync({ origin: 'server', owner: 'u1' }, { userId: 'anon', permanent: false })).toBe('clear');
  });
  it('a signed-in account fetches; another account’s pack is cleared first', () => {
    expect(decideOfficialSync(empty, { userId: 'u1', permanent: true })).toBe('fetch');
    expect(decideOfficialSync({ origin: 'server', owner: 'u1' }, { userId: 'u1', permanent: true })).toBe('fetch');
    expect(decideOfficialSync({ origin: 'server', owner: 'u1' }, { userId: 'u2', permanent: true })).toBe('clear-fetch');
  });
});
