import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';
import { contrastRatio } from '@/lib/contrast';

/** טוקני הצבע מתוך index.css — בהיר (:root) וכהה ([data-theme='dark']) */
const css = readFileSync(resolve(__dirname, 'index.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no block ${selector}`);
  const body = css.slice(start, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]!] = m[2]!;
  return out;
}

const light = block(':root');
const dark = { ...light, ...block("[data-theme='dark']") };
const AA = 4.5;

describe.each([
  ['light', light],
  ['dark', dark],
] as const)('%s tokens', (_name, t) => {
  test('ink and muted on bg and surface-2 ≥ 4.5', () => {
    for (const fg of ['ink', 'ink-muted'])
      for (const bg of ['bg', 'surface', 'surface-2']) expect(contrastRatio(t[fg]!, t[bg]!), `${fg} on ${bg}`).toBeGreaterThanOrEqual(AA);
  });
  test('marker-ink on marker ≥ 4.5', () => {
    expect(contrastRatio(t['marker-ink']!, t['marker']!)).toBeGreaterThanOrEqual(AA);
  });
  test('correct, wrong and warning on bg ≥ 4.5', () => {
    for (const fg of ['correct', 'wrong', 'warning']) expect(contrastRatio(t[fg]!, t['bg']!), fg).toBeGreaterThanOrEqual(AA);
  });
  test('primary-ink on primary ≥ 4.5', () => {
    expect(contrastRatio(t['primary-ink']!, t['primary']!)).toBeGreaterThanOrEqual(AA);
  });
  test('mastery colors are defined', () => {
    for (const m of ['m-mastered', 'm-review', 'm-learning', 'm-new']) expect(t[m], m).toMatch(/^#/);
  });
});

test('contrastRatio of black on white is 21', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
});
