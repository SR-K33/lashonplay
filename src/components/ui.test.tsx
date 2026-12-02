import { afterEach, expect, test } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { Mosaic } from './Mosaic';
import { Row } from './Row';

afterEach(cleanup);

test('Mosaic renders one cell per item and an aria-label with counts', () => {
  render(<Mosaic cells={['mastered', 'mastered', 'review', 'new']} label="ניבים" />);
  const img = screen.getByRole('img');
  expect(img.children).toHaveLength(4);
  const label = img.getAttribute('aria-label') ?? '';
  expect(label).toContain('ניבים');
  expect(label).toContain('שולט 2');
  expect(label).toContain('בדרך 1');
  expect(label).toContain('חדש 1');
  expect(label).toContain('עוד לא 0');
});

test('Row truncates long titles and keeps the trail', () => {
  render(<Row title={'קבוצה עם שם ארוך מאוד '.repeat(6)} trail={<span data-testid="trail">אתגר</span>} />);
  const title = screen.getByText(/קבוצה עם שם ארוך/);
  expect(title.className).toContain('truncate');
  expect(screen.getByTestId('trail')).toBeTruthy();
});

test('Row renders a link when to is given', () => {
  render(
    <MemoryRouter>
      <Row to="/review" title="דף חזרה" sub="9 טעויות פתוחות" />
    </MemoryRouter>,
  );
  const link = screen.getByRole('link');
  expect(link.getAttribute('href')).toBe('/review');
  expect(link.textContent).toContain('9 טעויות פתוחות');
});

test('Row renders a button when onClick is given', () => {
  let clicked = 0;
  render(<Row onClick={() => clicked++} title="הוספה" />);
  screen.getByRole('button').click();
  expect(clicked).toBe(1);
});
