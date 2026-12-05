import { describe, expect, it } from 'vitest';
import { EssayBank, EssayLesson, ModelPair, OutlineExercise, Question, Rule, SelfCheckItem, Verification } from './schema';

const src = { tier: 'reference' as const, name: 'מקור', url: null, locator: "עמ' 1" };
const ver = { status: 'needs_review' as const };

describe('schema — backward compatibility of new optional fields', () => {
  it('parses an old rule without note/alsoSources/retired', () => {
    const r = Rule.parse({ id: 'r1', topic: 'shibbushim', subtopic: 's', title: 't', body: 'b', source: src, verification: ver });
    expect(r.note).toBeUndefined();
    expect(r.retired).toBeUndefined();
    expect(r.correctExamples).toEqual([]);
  });

  it('keeps the new rule fields', () => {
    const r = Rule.parse({
      id: 'r1', topic: 'shibbushim', subtopic: 's', title: 't', body: 'b', source: src, verification: ver,
      note: 'הערה', alsoSources: [src], retired: true,
    });
    expect(r.note).toBe('הערה');
    expect(r.alsoSources).toHaveLength(1);
    expect(r.retired).toBe(true);
  });

  it('keeps Verification.batch', () => {
    expect(Verification.parse({ status: 'needs_review', batch: 'B1' }).batch).toBe('B1');
    expect(Verification.parse({ status: 'verified' }).batch).toBeUndefined();
  });

  it('keeps Question.retired', () => {
    const q = Question.parse({
      id: 'q1', topic: 'shibbushim', subtopic: 's', type: 'choose_correct', prompt: 'p',
      options: [{ id: 'a', text: 'א' }, { id: 'b', text: 'ב' }], correct: 'a', source: src, verification: ver, retired: true,
    });
    expect(q.retired).toBe(true);
  });

  it('EssayBank without lessons/modelPairs defaults them to []', () => {
    const b = EssayBank.parse({ connectives: [], prompts: [], outlineExercises: [], selfCheck: [], paragraphTemplates: [] });
    expect(b.lessons).toEqual([]);
    expect(b.modelPairs).toEqual([]);
  });

  it('SelfCheckItem keeps verification/domain/retired (Zod does not strip them)', () => {
    const s = SelfCheckItem.parse({
      id: 'c1', text: 't', category: 'structure', source: src,
      verification: { status: 'needs_review', batch: 'B1' }, domain: 'expression', retired: false,
    });
    expect(s.verification?.batch).toBe('B1');
    expect(s.domain).toBe('expression');
    expect(s.retired).toBe(false);
    expect(SelfCheckItem.parse({ id: 'c2', text: 't', category: 'content', source: src }).verification).toBeUndefined();
  });

  it('OutlineExercise keeps optional source/verification', () => {
    const base = { id: 'o1', promptId: 'p1', cards: [{ id: 'k1', text: 't', role: 'opening' }], correctOrder: ['k1'] };
    expect(OutlineExercise.parse(base).source).toBeUndefined();
    const o = OutlineExercise.parse({ ...base, source: src, verification: ver });
    expect(o.source?.name).toBe('מקור');
    expect(o.verification?.status).toBe('needs_review');
  });

  it('parses an EssayLesson and rejects a recall with 1 option', () => {
    const lesson = {
      id: 'lesson.1', title: 'פענוח המשימה', sections: [{ heading: 'h', body: 'b' }],
      examples: [{ good: 'טוב', bad: 'רע', note: 'n' }],
      recall: { prompt: 'p', options: [{ id: 'a', text: 'א' }, { id: 'b', text: 'ב' }], correct: 'a', explanation: 'e' },
      sources: [src], verification: { status: 'needs_review', batch: 'B2' },
    };
    expect(EssayLesson.parse(lesson).recall.options).toHaveLength(2);
    expect(EssayLesson.safeParse({ ...lesson, recall: { ...lesson.recall, options: [{ id: 'a', text: 'א' }] } }).success).toBe(false);
  });

  it('parses a ModelPair', () => {
    const mp = ModelPair.parse({
      id: 'pair.1', promptText: 'נושא', taskType: 'argument', strongText: 's', weakText: 'w',
      flawOptions: [{ id: 'f1', label: 'אין טענה' }], weakFlaws: ['f1'],
      annotations: [{ id: 'a1', target: 'weak', excerpt: 'x', comment: 'c', flawId: 'f1' }],
      sources: [src], verification: ver,
    });
    expect(mp.annotations[0]?.target).toBe('weak');
  });
});
