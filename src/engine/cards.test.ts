import { describe, expect, it } from 'vitest';
import { gradeToAnswer, type CardGrade } from './cards';
import { masteryOf, updateItem, type ItemState } from './srs';

function run(grades: CardGrade[]): ItemState {
  let s: ItemState | undefined;
  for (const g of grades) {
    const a = gradeToAnswer(g);
    s = updateItem(s, a.correct, a.confidence, 0, 1000);
  }
  return s!;
}

describe('flashcard self-grades', () => {
  it('maps the three grades to answer + confidence', () => {
    expect(gradeToAnswer('knew')).toEqual({ correct: true, confidence: 3 });
    expect(gradeToAnswer('partial')).toEqual({ correct: true, confidence: 1 });
    expect(gradeToAnswer('no')).toEqual({ correct: false, confidence: 1 });
  });
  it('three "knew" in a row reach mastered (the old 2-button cards never could)', () => {
    expect(masteryOf(run(['knew', 'knew', 'knew']))).toBe('mastered');
  });
  it('"partial" never builds toward mastered', () => {
    expect(masteryOf(run(['partial', 'partial', 'partial']))).not.toBe('mastered');
  });
  it('"no" is not a confident misconception', () => {
    expect(run(['no']).misconception).toBe(false);
  });
});
