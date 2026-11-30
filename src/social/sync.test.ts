import { beforeEach, describe, expect, it, vi } from 'vitest';

// שרת מדומה
const server: { data: Record<string, unknown> | null; pushes: number } = { data: null, pushes: 0 };
vi.mock('./api', () => ({
  socialEnabled: true,
  pullProgress: vi.fn(async () => (server.data ? { data: server.data, xp: (server.data as { xp: number }).xp, updated_at: '' } : null)),
  pushProgress: vi.fn(async (_uid: string, data: Record<string, unknown>) => {
    server.data = JSON.parse(JSON.stringify(data));
    server.pushes++;
  }),
  reportProgress: vi.fn(async () => undefined),
  signOutAccount: vi.fn(async () => undefined),
}));

const { useProgress } = await import('@/store/useProgress');
const { useSocial, syncAfterLogin, signOutAndClear, syncNow } = await import('./useSocial');

describe('progress sync', () => {
  beforeEach(() => {
    server.data = null;
    server.pushes = 0;
    useProgress.getState().resetAll();
    useProgress.getState().setProfile({ name: 'מקומי', onboarded: true });
  });

  it('new account: local progress is pushed to the server', async () => {
    useProgress.getState().addXp(40);
    await syncAfterLogin('u1', { mode: 'create', prev: { userId: null } });
    expect(server.pushes).toBe(1);
    expect((server.data as { xp: number }).xp).toBe(40);
  });

  it('login on another device: server progress replaces the empty local state', async () => {
    server.data = { v: 1, xp: 250, items: { 'idiom.001': { seen: 3 } }, profile: { name: 'מהשרת', addressForm: 'f', onboarded: true } };
    await syncAfterLogin('u1', { mode: 'login', prev: { userId: null } });
    const s = useProgress.getState();
    expect(s.xp).toBe(250);
    expect(s.items['idiom.001']).toBeTruthy();
    expect(s.profile.name).toBe('מהשרת');
    expect(s.profile.addressForm).toBe('f');
    expect(s.profile.onboarded).toBe(true);
    expect((server.data as { xp: number }).xp).toBe(250); // התוצאה הממוזגת מועלית — בלי לאבד את מה שבשרת
  });

  it('another account was signed in on this device: its progress is NOT carried into the new account', async () => {
    useProgress.getState().addXp(500); // ההתקדמות של חשבון קודם (other-uid)
    await syncAfterLogin('u2', { mode: 'create', prev: { userId: 'other-uid' } });
    expect((server.data as { xp: number }).xp).toBe(0);
    expect(useProgress.getState().xp).toBe(0);
  });

  it('nickname user converting to an account keeps their progress (same uid)', async () => {
    useProgress.getState().addXp(70);
    await syncAfterLogin('anon-1', { mode: 'create', prev: { userId: 'anon-1' } });
    expect((server.data as { xp: number }).xp).toBe(70);
  });

  it('sign out: progress saved to server, device cleared', async () => {
    useSocial.getState().setSignedIn('u1', 'כינוי', 'user1');
    useProgress.getState().addXp(90);
    await signOutAndClear();
    expect((server.data as { xp: number }).xp).toBe(90);
    expect(useProgress.getState().xp).toBe(0);
    expect(useProgress.getState().profile.onboarded).toBe(false);
    expect(useSocial.getState().userId).toBeNull();
  });
});

describe('two devices, same account', () => {
  beforeEach(() => {
    server.data = null;
    server.pushes = 0;
    useProgress.getState().resetAll();
    useProgress.getState().setProfile({ name: 'מקומי', onboarded: true });
    useSocial.getState().clear();
  });

  it('a stale device does not overwrite progress made on the other device', async () => {
    // הטלפון תרגל והעלה לשרת
    server.data = {
      v: 1,
      xp: 300,
      items: { 'idiom.phone': { seen: 4, updatedAt: 500 } },
      attempts: [{ conceptId: 'idiom.phone', topic: 'idioms', correct: true, confidence: 3, at: 500 }],
    };
    // המחשב (לא מעודכן) עונה על שאלה ומסנכרן
    useProgress.getState().recordAnswer({ conceptId: 'idiom.pc', topic: 'idioms', correct: true, confidence: 3, combo: 0 });
    await syncNow('u1');
    const s = useProgress.getState();
    expect(s.items['idiom.phone']).toBeTruthy();
    expect(s.items['idiom.pc']).toBeTruthy();
    expect(s.attempts.map((a) => a.conceptId).sort()).toEqual(['idiom.pc', 'idiom.phone']);
    const srv = server.data as { items: Record<string, unknown>; xp: number };
    expect(Object.keys(srv.items).sort()).toEqual(['idiom.pc', 'idiom.phone']);
    expect(srv.xp).toBe(300);
  });

  it('XP that came from the other device is not reported to the leaderboard again', async () => {
    useSocial.getState().setLastReported(0);
    useProgress.getState().addXp(10); // עוד לא דווח
    server.data = { v: 1, xp: 300 };
    await syncNow('u1');
    expect(useProgress.getState().xp).toBe(300);
    // דווחו 0; מקומית נצברו 10; ממכשיר אחר הגיעו 290 → נשאר לדווח רק 10
    expect(300 - (useSocial.getState().lastReportedXp ?? 0)).toBe(10);
  });

  it('login merges local practice with the server instead of discarding it', async () => {
    useProgress.getState().recordAnswer({ conceptId: 'idiom.local', topic: 'idioms', correct: true, confidence: 3, combo: 0 });
    server.data = { v: 1, xp: 50, items: { 'idiom.srv': { seen: 1, updatedAt: 1 } } };
    await syncAfterLogin('u1', { mode: 'login', prev: { userId: null } });
    const s = useProgress.getState();
    expect(s.items['idiom.local']).toBeTruthy();
    expect(s.items['idiom.srv']).toBeTruthy();
    expect(Object.keys((server.data as { items: object }).items).sort()).toEqual(['idiom.local', 'idiom.srv']);
  });
});
