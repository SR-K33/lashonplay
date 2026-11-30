import { describe, expect, it } from 'vitest';
import type { Idiom } from '@/content/schema';
import { formQuestion, hasUsableMeaning } from './idioms';
import { seeded } from './random';

const base = {
  id: 'idiom.x',
  officialNo: 1,
  text: 'הרים ראש',
  meaning: 'פירוש לדוגמה',
  meaningShort: 'פירוש קצר',
  wrongForms: ['הרים את ראשו', 'הרים ראשים'],
  trapMeanings: ['א', 'ב'],
  sources: [],
} as unknown as Idiom;

const withStatus = (status: string) => ({ ...base, verification: { status } }) as unknown as Idiom;

describe('idioms — פירוש שלא אומת', () => {
  it('טיוטה לא משמשת כהסבר בשאלת "צורה נכונה"', () => {
    const q = formQuestion(withStatus('draft'), seeded(1))!;
    expect(q.explanation).not.toContain('פירוש לדוגמה');
    expect(q.explanation).toContain('הרים ראש');
  });

  it('פירוש מאומת כן מופיע בהסבר', () => {
    const q = formQuestion(withStatus('source_verified'), seeded(1))!;
    expect(q.explanation).toContain('פירוש לדוגמה');
  });

  it('טיוטה לא נחשבת פירוש שמיש — גם כשמציגים תוכן שטרם אומת', () => {
    expect(hasUsableMeaning(withStatus('draft'), true)).toBe(false);
    expect(hasUsableMeaning(withStatus('needs_review'), true)).toBe(true);
    expect(hasUsableMeaning(withStatus('needs_review'), false)).toBe(false);
  });
});
