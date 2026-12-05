import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { EssayLesson, ModelPair } from '@/content/schema';

// פריטי בדיקה מקומיים (לא תוכן): שיעור אחד וזוג אחד
const src = { tier: 'draft' as const, name: 'בדיקה' };
const lesson: EssayLesson = {
  id: 'lesson.test',
  title: 'שיעור בדיקה',
  sections: [{ heading: 'כותרת סעיף', body: 'גוף הסעיף' }],
  examples: [{ good: 'דוגמה טובה', bad: 'דוגמה חלשה', note: 'הערה לדוגמה' }],
  recall: {
    prompt: 'שאלת בדיקה?',
    options: [
      { id: 'a', text: 'תשובה א' },
      { id: 'b', text: 'תשובה ב' },
    ],
    correct: 'b',
    explanation: 'הסבר שנחשף רק אחרי תשובה',
  },
  sources: [src],
  verification: { status: 'verified' },
};
const pair: ModelPair = {
  id: 'pair.test',
  promptText: 'נושא הבדיקה',
  taskType: 'argument',
  strongText: 'פתיחה חזקה. גוף חזק.',
  weakText: 'פתיחה חלשה. גוף חלש.',
  flawOptions: [
    { id: 'f1', label: 'פגם אמיתי' },
    { id: 'f2', label: 'פגם שאינו קיים' },
  ],
  weakFlaws: ['f1'],
  annotations: [
    { id: 'n1', target: 'weak', excerpt: 'גוף חלש', comment: 'הערה על החלש', flawId: 'f1' },
    { id: 'n2', target: 'strong', excerpt: 'גוף חזק', comment: 'הערה על החזק' },
  ],
  sources: [src],
  verification: { status: 'verified' },
};

vi.mock('@/content', async (orig) => {
  const real = await orig<typeof import('@/content')>();
  return { ...real, essayBank: { ...real.essayBank, lessons: [lesson], modelPairs: [pair] } };
});

const { EssayLessonPage, recallOptionsOrder } = await import('./EssayLessons');
const { ModelPairPage } = await import('./ModelPairPage');

function at(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/essay/learn/:id" element={<EssayLessonPage />} />
        <Route path="/essay/model/:id" element={<ModelPairPage />} />
        <Route path="/essay" element={<p>עמוד החיבור</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('EssayLessonPage', () => {
  afterEach(cleanup);

  it('shows the lesson, and the recall explanation only after an answer', () => {
    at('/essay/learn/lesson.test');
    expect(screen.getByText('שיעור בדיקה')).toBeTruthy();
    expect(screen.getByText('גוף הסעיף')).toBeTruthy();
    expect(screen.queryByText('הסבר שנחשף רק אחרי תשובה')).toBeNull();
    fireEvent.click(screen.getByText('תשובה א'));
    expect(screen.getByText('הסבר שנחשף רק אחרי תשובה')).toBeTruthy();
    expect(screen.getByText('לא בדיוק')).toBeTruthy();
  });

  it('keyboard digits follow the displayed (shuffled) order', () => {
    at('/essay/learn/lesson.test');
    const shown = screen.getAllByRole('button').map((b) => b.textContent ?? '').filter((x) => x.includes('תשובה'));
    const n = shown.findIndex((x) => x.includes('תשובה ב')) + 1;
    expect(n).toBeGreaterThan(0);
    fireEvent.keyDown(window, { key: String(n) });
    expect(screen.getByText('נכון')).toBeTruthy();
  });

  it('recall options: same set, stable per lesson, correct answer not always first', () => {
    const opts = ['a', 'b', 'c'].map((id) => ({ id, text: id }));
    const mk = (id: string) => ({ id, recall: { prompt: '', options: opts, correct: 'a', explanation: '' } });
    const once = recallOptionsOrder(mk('lesson.01')).map((o) => o.id);
    expect([...once].sort()).toEqual(['a', 'b', 'c']);
    expect(recallOptionsOrder(mk('lesson.01')).map((o) => o.id)).toEqual(once);
    const firsts = Array.from({ length: 12 }, (_, i) => recallOptionsOrder(mk(`lesson.${i}`))[0]?.id);
    expect(firsts.some((f) => f !== 'a')).toBe(true);
    expect(firsts.some((f) => f === 'a')).toBe(true);
  });

  it('unknown lesson → a message, not a crash', () => {
    at('/essay/learn/nope');
    expect(screen.getByText('השיעור לא נמצא.')).toBeTruthy();
  });
});

describe('ModelPairPage', () => {
  afterEach(cleanup);

  it('hides the strong essay and the notes until the learner checks', () => {
    at('/essay/model/pair.test');
    expect(screen.getByText('פתיחה חלשה. גוף חלש.')).toBeTruthy();
    expect(screen.queryByText('פתיחה חזקה. גוף חזק.')).toBeNull();
    expect(screen.queryByText('הערה על החלש')).toBeNull();

    fireEvent.click(screen.getByLabelText('פגם שאינו קיים'));
    fireEvent.click(screen.getByText('לבדוק'));

    expect(screen.getByText('הערה על החלש')).toBeTruthy();
    expect(screen.getByText('הערה על החזק')).toBeTruthy();
    expect(screen.getByText('פספסת', { exact: false })).toBeTruthy();
    expect(screen.getByText('לא בחיבור הזה', { exact: false })).toBeTruthy();
    // הקטע המוער מסומן בטקסט
    expect(screen.getByText('גוף חלש').tagName).toBe('MARK');
  });
});
