import { describe, expect, it } from 'vitest';
import { connectiveLabel, findConnectives } from './connectives';

const list = [
  { word: 'משום ש' },
  { word: 'לכן' },
  { word: 'כמו כן' },
  { word: 'לא זו בלבד ש... אלא...' },
  { word: 'אולם' },
];
const words = (t: string) => findConnectives(t, list).map((c) => c.word);

describe('connectives', () => {
  it('תווית למילה שנצמדת', () => {
    expect(connectiveLabel('משום ש')).toBe('משום ש...');
    expect(connectiveLabel('לכן')).toBe('לכן');
  });

  it('מזהה מילה שנצמדת למילה הבאה', () => {
    expect(words('הטקסט נדחה משום שהאולם היה תפוס.')).toEqual(['משום ש']);
  });

  it('מזהה עם ו׳ החיבור ופיסוק', () => {
    expect(words('היא עייפה, ולכן הלכה לישון.')).toEqual(['לכן']);
    expect(words('זה יקר. כמו כן, זה איטי.')).toEqual(['כמו כן']);
  });

  it('לא מזהה בתוך מילה אחרת', () => {
    expect(words('הלכנו לאולמות הגדולים')).toEqual([]);
    expect(words('לכנס היו רבים')).toEqual([]);
  });

  it('מזהה ביטוי בן חלקים לפי החלק הראשון', () => {
    expect(words('לא זו בלבד שהמחקר הצליח, אלא שהוא גם חדשני.')).toEqual(['לא זו בלבד ש... אלא...']);
  });
});
