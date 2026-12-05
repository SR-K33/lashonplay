import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { Rule } from '@/content/schema';
import { RuleCard, textWithLinks } from './RuleCard';

const URL_A = 'https://hebrew-academy.org.il/2019/01/10/%D7%91%D7%9E%D7%99%D7%93%D7%94-%D7%A9%D6%BE/';

const rule: Rule = {
  id: 'rule.test',
  topic: 'shibbushim',
  subtopic: 'test',
  title: 'כלל לבדיקה',
  body: 'גוף הכלל',
  correctExamples: ['דוגמה נכונה'],
  wrongExamples: ['דוגמה שגויה'],
  source: { tier: 'academy', name: 'האקדמיה ללשון העברית', url: URL_A, locator: `החלטה (2019): ראו ${URL_A}` },
  verification: { status: 'source_verified', note: null },
};

describe('textWithLinks', () => {
  it('splits raw URLs out of a locator', () => {
    expect(textWithLinks(`ראו ${URL_A} וגם עמ' 3`)).toEqual([{ text: 'ראו ' }, { url: URL_A }, { text: " וגם עמ' 3" }]);
  });
  it('leaves text without URLs as one part', () => {
    expect(textWithLinks("עמ' 212")).toEqual([{ text: "עמ' 212" }]);
  });
});

describe('RuleCard source line', () => {
  afterEach(cleanup);
  it('never shows a raw URL as text — it becomes a short link', () => {
    const { container } = render(<RuleCard rule={rule} />);
    const sourceLine = container.querySelector('[data-rule-source]');
    expect(sourceLine).toBeTruthy();
    expect(sourceLine?.textContent ?? '').not.toContain('https://');
    const links = screen.getAllByRole('link', { name: /לקישור/ });
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]?.getAttribute('href')).toBe(URL_A);
  });
  it('lets long text wrap anywhere (no horizontal overflow on a phone)', () => {
    const { container } = render(<RuleCard rule={rule} />);
    expect(container.querySelector('article')?.className).toContain('[overflow-wrap:anywhere]');
  });
});
