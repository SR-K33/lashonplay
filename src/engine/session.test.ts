import { describe, expect, it, vi } from 'vitest';
import { essayBank, questionsFor, rulesFor, ruleById } from '@/content';
import { seeded } from './random';
import { buildSession, MIXED_IDIOM_SHARE, questionToItem, ruleToTeach, siblingFor, type BuildCtx } from './session';
import type { PracticeItem } from './types';

type RawItem = { id: string; retired?: boolean; verification: { status: string } };
type RawBundle = { banks: { topic: string; rules: RawItem[]; questions: RawItem[] }[]; essay: { selfCheck: { id: string; retired?: boolean }[] } };

// באנדל אמיתי עם כמה שינויים לבדיקה: פריטים שהוצאו משימוש ופריט שטרם אומת
const fx = vi.hoisted(() => ({ retiredCheckId: '' }));
vi.mock('@content/exams/biu-hebrew-l1/generated/bundle.json', async (importOriginal) => {
  const mod = await importOriginal<{ default: RawBundle }>();
  const b = structuredClone(mod.default);
  const all = b.banks.flatMap((x) => [...x.rules, ...x.questions]);
  const find = (id: string) => {
    const it = all.find((x) => x.id === id);
    if (!it) throw new Error(`fixture id missing: ${id}`);
    return it;
  };
  find('shib.orig.connectives.003').retired = true;
  find('rule.spell.misc').retired = true;
  find('shib.orig.conditionals.005').verification.status = 'needs_review';
  // אחיות נוספות על rule.shib.ilu שאושרו ב-B2 — בפיקסצ'ר הן "טרם אומתו", כדי שבלי "להציג גם מה שטרם אומת" לא תהיה אחות
  for (const id of ['shib.orig.conditionals.006', 'shib.orig.conditionals.007']) find(id).verification.status = 'needs_review';
  const check = b.essay.selfCheck[0];
  if (!check) throw new Error('fixture: no selfCheck item');
  check.retired = true;
  fx.retiredCheckId = check.id;
  return { default: b };
});

function ctx(over: Partial<BuildCtx> = {}): BuildCtx {
  return { items: {}, showUnverified: true, includeOfficial: false, now: 0, rng: seeded(7), ...over };
}

function itemFor(id: string): PracticeItem {
  const q = [...questionsFor('shibbushim'), ...questionsFor('punctuation'), ...questionsFor('spelling')].find((x) => x.id === id);
  if (!q) throw new Error(`no question ${id}`);
  return questionToItem(q, seeded(1));
}

describe('retired items', () => {
  it('questionsFor never returns a retired question', () => {
    const ids = questionsFor('shibbushim').map((q) => q.id);
    expect(ids).toContain('shib.orig.connectives.002');
    expect(ids).not.toContain('shib.orig.connectives.003');
  });
  it('essayBank.selfCheck never includes a retired self-check item', () => {
    expect(fx.retiredCheckId).not.toBe('');
    expect(essayBank.selfCheck.length).toBeGreaterThan(0);
    expect(essayBank.selfCheck.map((c) => c.id)).not.toContain(fx.retiredCheckId);
  });
  it('rulesFor never returns a retired rule', () => {
    const ids = rulesFor('spelling').map((r) => r.id);
    expect(ids).toContain('rule.spell.u-vav');
    expect(ids).not.toContain('rule.spell.misc');
  });
});

describe('siblingFor (retry with another question on the same rule)', () => {
  it('returns a different question that teaches the same rule', () => {
    const it0 = itemFor('shib.orig.conditionals.001');
    const s = siblingFor(it0, [it0], ctx());
    expect(s).not.toBeNull();
    expect(s?.ruleId).toBe('rule.shib.im_condition');
    expect(s?.conceptId).not.toBe('shib.orig.conditionals.001');
  });
  it('skips questions already in the queue', () => {
    const a = itemFor('shib.orig.conditionals.001');
    const b = itemFor('shib.orig.conditionals.002');
    expect(siblingFor(a, [a, b], ctx())?.conceptId).toBe('shib.orig.conditionals.003');
  });
  it('returns null when the only other question is retired', () => {
    const a = itemFor('shib.orig.connectives.001');
    const b = itemFor('shib.orig.connectives.002');
    expect(siblingFor(a, [a, b], ctx())).toBeNull();
  });
  it('respects the "show unverified" setting', () => {
    const a = itemFor('shib.orig.conditionals.004');
    expect(siblingFor(a, [a], ctx({ showUnverified: false }))).toBeNull();
    // עם "להציג גם מה שטרם אומת" — שאלה אחות שטרם אומתה (005 בפיקסצ'ר; בבאנדל עם pending יש עוד כאלה)
    const s = siblingFor(a, [a], ctx({ showUnverified: true }));
    expect(s?.ruleId).toBe('rule.shib.ilu');
    expect(s?.verification.status).toBe('needs_review');
  });
  it('returns null for an item without a rule', () => {
    const a = { ...itemFor('shib.orig.conditionals.001'), ruleId: null };
    expect(siblingFor(a, [a], ctx())).toBeNull();
  });
});

describe('ruleToTeach (learn first)', () => {
  const item = () => itemFor('shib.orig.conditionals.001');
  it('shows the rule card before the first question on an unseen rule in a learning session', () => {
    expect(ruleToTeach(item(), 'topic', {}, true)?.id).toBe('rule.shib.im_condition');
    expect(ruleToTeach(item(), 'continue', {}, true)?.id).toBe('rule.shib.im_condition');
    expect(ruleToTeach(item(), 'mistakes', {}, true)?.id).toBe('rule.shib.im_condition');
  });
  it('does not show it again once seen', () => {
    expect(ruleToTeach(item(), 'topic', { 'rule.shib.im_condition': 1 }, true)).toBeNull();
  });
  it('never interrupts the official questionnaire, the sprint or the diagnostic', () => {
    for (const mode of ['official', 'sprint', 'diagnostic'] as const) expect(ruleToTeach(item(), mode, {}, true)).toBeNull();
  });
  it('does not teach before an official question, or a hidden / missing rule', () => {
    expect(ruleToTeach({ ...item(), official: true }, 'topic', {}, true)).toBeNull();
    expect(ruleToTeach({ ...item(), ruleId: 'rule.nope' }, 'topic', {}, true)).toBeNull();
    expect(ruleToTeach({ ...item(), ruleId: 'rule.spell.misc' }, 'topic', {}, true)).toBeNull();
    const r = ruleById.get('rule.shib.im_condition');
    expect(r).toBeTruthy();
  });
});

describe('mixed session', () => {
  it('idioms are a quarter of the adaptive mix', () => {
    expect(MIXED_IDIOM_SHARE).toBe(0.25);
    const s = buildSession({ mode: 'continue', size: 8 }, ctx());
    expect(s.filter((i) => i.topic === 'idioms')).toHaveLength(2);
  });
});

describe('distractorRelations — a defensible relation is never offered as a wrong option', () => {
  it('excludes the item relation and its notDistractors', async () => {
    const { distractorRelations } = await import('./session');
    const rel = ['ניגוד', 'ויתור', 'סיבה', 'תוצאה'];
    expect(distractorRelations({ relation: 'ניגוד', notDistractors: ['ויתור'] }, rel)).toEqual(['סיבה', 'תוצאה']);
    expect(distractorRelations({ relation: 'סיבה' }, rel)).toEqual(['ניגוד', 'ויתור', 'תוצאה']);
  });

  it('regression (B1 review): "עם זאת" (conn.017) is never offered "ויתור" or "הכללה וצמצום" in the real game', () => {
    const c = essayBank.connectives.find((x) => x.id === 'conn.017');
    expect(c?.relation).toBe('ניגוד');
    let seen = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const items = buildSession({ mode: 'connectives', size: 100 }, { items: {}, showUnverified: true, includeOfficial: false, now: 0, rng: seeded(seed) });
      const it = items.find((x) => x.key === 'conn:conn.017');
      if (!it || it.kind !== 'choice') continue;
      seen++;
      const texts = it.options.map((o) => o.text);
      expect(texts).toContain('ניגוד');
      expect(texts).not.toContain('ויתור');
      expect(texts).not.toContain('הכללה וצמצום');
    }
    expect(seen).toBeGreaterThan(0);
  });
});
