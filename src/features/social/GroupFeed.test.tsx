import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type { FeedEvent } from '@/social/api';
import { GroupFeed } from './GroupFeed';

const react = vi.fn(async (_id: number, _r: string) => undefined);
vi.mock('@/social/api', () => ({
  REACTIONS: ['👏', '🔥', '💪', '😮'] as const,
  react: (id: number, r: string) => react(id, r),
}));

afterEach(() => {
  cleanup();
  react.mockClear();
});

const now = new Date().toISOString();
const yesterday = new Date(Date.now() - 26 * 3600_000).toISOString();

function ev(over: Partial<FeedEvent>): FeedEvent {
  return { id: 1, kind: 'idioms', payload: { count: 40 }, created_at: now, user_id: 'u2', nickname: 'נועה', reactions: {}, mine: [], ...over };
}

function renderFeed(events: FeedEvent[], onChange = () => undefined) {
  return render(
    <MemoryRouter>
      <GroupFeed events={events} onChange={onChange} />
    </MemoryRouter>,
  );
}

test('my reaction is pressed and highlighted', () => {
  renderFeed([ev({ reactions: { '🔥': 2 }, mine: ['🔥'] })]);
  const pill = screen.getByRole('button', { name: /תגובה 🔥/ });
  expect(pill.getAttribute('aria-pressed')).toBe('true');
  expect(pill.className).toContain('bg-marker-soft');
});

test('only reactions with a count are shown as pills', () => {
  renderFeed([ev({ reactions: { '👏': 3 } })]);
  expect(screen.getByRole('button', { name: /תגובה 👏/ })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /תגובה 🔥/ })).toBeNull();
});

test('add-reaction button opens a tray with all REACTIONS', () => {
  renderFeed([ev({})]);
  fireEvent.click(screen.getByRole('button', { name: 'הוספת תגובה' }));
  const tray = screen.getByRole('group', { name: 'בחירת תגובה' });
  for (const r of ['👏', '🔥', '💪', '😮']) expect(tray.textContent).toContain(r);
});

test('tapping a tray reaction calls react and closes the tray', async () => {
  const onChange = vi.fn();
  renderFeed([ev({ id: 7 })], onChange);
  fireEvent.click(screen.getByRole('button', { name: 'הוספת תגובה' }));
  fireEvent.click(screen.getByRole('button', { name: 'להגיב 💪' }));
  expect(react).toHaveBeenCalledWith(7, '💪');
  expect(screen.getByRole('button', { name: 'הוספת תגובה' }).getAttribute('aria-expanded')).toBe('false');
  await waitFor(() => expect(screen.queryByRole('group', { name: 'בחירת תגובה' })).toBeNull());
  await waitFor(() => expect(onChange).toHaveBeenCalled());
});

test('events are grouped under day headings', () => {
  renderFeed([ev({ id: 1 }), ev({ id: 2, created_at: yesterday, nickname: 'דני' })]);
  expect(screen.getByRole('heading', { name: 'היום' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'אתמול' })).toBeTruthy();
});
