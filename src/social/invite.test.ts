import { describe, expect, it } from 'vitest';
import { inviteLink, normalizeInviteCode } from './invite';

describe('normalizeInviteCode', () => {
  it('אותיות קטנות ורווחים — מתוקנים', () => {
    expect(normalizeInviteCode(' ab12cd ')).toBe('AB12CD');
  });
  it('קוד לא תקין — null', () => {
    expect(normalizeInviteCode('ABC')).toBeNull();
    expect(normalizeInviteCode('ABC-12')).toBeNull();
    expect(normalizeInviteCode(undefined)).toBeNull();
  });
});

describe('inviteLink', () => {
  it('קישור ישיר להצטרפות', () => {
    expect(inviteLink('AB12CD', 'https://lashonplay.vercel.app')).toBe('https://lashonplay.vercel.app/join/AB12CD');
  });
});
