import { describe, expect, it } from 'vitest';
import { dayKey, daysBetween, msUntilNextDay } from './date';

describe('msUntilNextDay', () => {
  it('ערב — עד חצות', () => {
    expect(msUntilNextDay(new Date(2026, 11, 1, 23, 30, 0))).toBe(30 * 60_000);
  });
  it('אחרי הזמן הזה כבר יום חדש', () => {
    const now = new Date(2026, 11, 1, 18, 5, 0);
    expect(dayKey(new Date(now.getTime() + msUntilNextDay(now)))).toBe('2026-12-02');
  });
  it('סוף חודש', () => {
    const now = new Date(2026, 10, 30, 12, 0, 0);
    expect(dayKey(new Date(now.getTime() + msUntilNextDay(now)))).toBe('2026-12-01');
  });
});

describe('daysBetween', () => {
  it('אתמול → היום = 1', () => {
    expect(daysBetween('2026-12-01', '2026-12-02')).toBe(1);
  });
});
