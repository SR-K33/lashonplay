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
const { useSocial, syncAfterLogin, signOutAndClear } = await import('./useSocial');

describe('progress sync', () => {
  beforeEach(() => {
    server.data = null;
    server.pushes = 0;
    useProgress.getState().resetAll();
    useProgress.getState().setProfile({ name: 'מקומי', onboarded: true });
  });

  it('new account: local progress is pushed to the server', async () => {
    useProgress.getState().addXp(40);
    await syncAfterLogin('u1', { preferLocal: true });
    expect(server.pushes).toBe(1);
    expect((server.data as { xp: number }).xp).toBe(40);
  });

  it('login on another device: server progress replaces the empty local state', async () => {
    server.data = { v: 1, xp: 250, items: { 'idiom.001': { seen: 3 } }, profile: { name: 'מהשרת', addressForm: 'f', onboarded: true } };
    await syncAfterLogin('u1');
    const s = useProgress.getState();
    expect(s.xp).toBe(250);
    expect(s.items['idiom.001']).toBeTruthy();
    expect(s.profile.name).toBe('מהשרת');
    expect(s.profile.addressForm).toBe('f');
    expect(s.profile.onboarded).toBe(true);
    expect(server.pushes).toBe(0);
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
