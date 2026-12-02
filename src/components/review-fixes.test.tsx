import { afterEach, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useProgress } from '@/store/useProgress';
import { Row } from './Row';
import { ProgressBar } from './ui';
import { masterySummary } from './Mastery';
import { QuickActions } from '@/features/practice/QuickActions';
import { StandingCard } from '@/features/home/StandingCard';

afterEach(() => {
  cleanup();
  useProgress.setState((s) => ({ profile: { ...s.profile, addressForm: 'm' } }));
});

test('Row sub wraps up to two lines instead of being cut to one', () => {
  render(<Row title="דף חזרה" sub="9 טעויות פתוחות, מקובצות לפי כלל. אפשר להדפיס." />);
  const sub = screen.getByText(/טעויות פתוחות/);
  expect(sub.className).not.toContain('truncate');
  expect(sub.className).toContain('line-clamp-2');
});

test('QuickActions titles wrap and copy follows the address form', () => {
  useProgress.setState((s) => ({ profile: { ...s.profile, addressForm: 'f' } }));
  render(
    <MemoryRouter>
      <QuickActions />
    </MemoryRouter>,
  );
  expect(screen.getByText('אתגר 60 שניות').className).not.toContain('truncate');
  expect(screen.getByText('כמה תספיקי?')).toBeTruthy();
});

test('StandingCard heading follows the address form', () => {
  useProgress.setState((s) => ({ profile: { ...s.profile, addressForm: 'f' } }));
  render(
    <MemoryRouter>
      <StandingCard />
    </MemoryRouter>,
  );
  expect(screen.getByRole('heading', { name: 'איפה אני עומדת' })).toBeTruthy();
});

test('masterySummary names every level with its count (shown as text, not only colour)', () => {
  expect(masterySummary({ mastered: 3, review: 2, learning: 1, new: 4 })).toBe('שולט 3, בדרך 2, עוד לא 1, חדש 4');
});

test('ProgressBar defaults to ink, not the low-contrast marker yellow', () => {
  render(<ProgressBar value={0.5} label="התקדמות" />);
  const fill = screen.getByRole('progressbar').firstElementChild as HTMLElement;
  expect(fill.style.background).toBe('var(--ink)');
});
