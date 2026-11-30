import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { Copy, Crown, Flame, Gamepad2, LogIn, Plus, Quote, RefreshCw, Share2, Trophy, Users } from 'lucide-react';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import {
  createGroup,
  friendlyError,
  joinGroup,
  joinRoom,
  leaderboard,
  myGroups,
  recentGroupRooms,
  signInWithNickname,
  socialEnabled,
  type Group,
  type LeaderRow,
} from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { Button, PageHeader, SectionTitle } from '@/components/ui';
import { MyRoomsSection } from './MyRooms';

export function FriendsPage() {
  const userId = useSocial((s) => s.userId);
  if (!socialEnabled) {
    return (
      <div>
        <PageHeader title="חברים" />
        <div className="card p-6 text-center text-muted">התכונות החברתיות עדיין לא מחוברות לשרת.</div>
      </div>
    );
  }
  return userId ? <SocialHome /> : <NicknameGate />;
}

/* ===== כניסה בכינוי ===== */
function NicknameGate() {
  const g = useG();
  const profileName = useProgress((s) => s.profile.name);
  const setSignedIn = useSocial((s) => s.setSignedIn);
  const [nick, setNick] = useState(profileName);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setErr(null);
    try {
      const uid = await signInWithNickname(nick.trim());
      setSignedIn(uid, nick.trim());
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <PageHeader title="חברים" subtitle="דירוג שבועי, קבוצת לימוד ומשחקים חיים" />
      <div className="card overflow-hidden">
        <div className="bg-ink p-6 text-bg">
          <Users size={32} className="text-marker" />
          <p className="mt-3 font-display text-[1.4rem] font-bold leading-tight">
            {g(['לומדים יחד — מתחרים בכיף', 'לומדות יחד — מתחרות בכיף'])}
          </p>
          <p className="mt-1 opacity-75">{g(['בחר כינוי שהחברים יראו. בלי מייל ובלי סיסמה.', 'בחרי כינוי שהחברים יראו. בלי מייל ובלי סיסמה.'])}</p>
        </div>
        <div className="p-5">
          <label htmlFor="nick" className="font-semibold">
            כינוי
          </label>
          <input
            id="nick"
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            maxLength={24}
            className="card mt-2 min-h-14 w-full px-4 text-[1.1rem] outline-none focus:border-primary"
            placeholder="הכינוי שלך"
          />
          {err && <p className="mt-2 text-wrong">{err}</p>}
          <Button className="mt-4 w-full" disabled={busy || nick.trim().length < 2} onClick={go}>
            <LogIn size={19} /> {busy ? 'מתחבר…' : 'כניסה'}
          </Button>
          <p className="mt-3 text-[0.85rem] text-muted">ההתקדמות האישית נשמרת במכשיר הזה. לדירוג נשלחים רק הכינוי, נקודות ה-XP, הרצף ומספר הניבים שנשלטו.</p>
        </div>
      </div>
    </div>
  );
}

/* ===== מסך חברתי ===== */
function SocialHome() {
  const nav = useNavigate();
  const g = useG();
  const nickname = useSocial((s) => s.nickname);
  const activeGroupId = useSocial((s) => s.activeGroupId);
  const setActiveGroup = useSocial((s) => s.setActiveGroup);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState('');
  const [joiningRoom, setJoiningRoom] = useState(false);

  const load = useCallback(async () => {
    try {
      const gs = await myGroups();
      setGroups(gs);
      if (gs.length && !gs.some((x) => x.id === activeGroupId)) setActiveGroup(gs[0]!.id);
    } catch (e) {
      setErr(friendlyError(e));
    }
  }, [activeGroupId, setActiveGroup]);
  useEffect(() => {
    void load();
  }, [load]);

  const active = groups?.find((x) => x.id === activeGroupId) ?? null;

  const enterRoom = async () => {
    setJoiningRoom(true);
    setErr(null);
    try {
      const id = await joinRoom(roomCode, nickname);
      nav(`/room/${id}`);
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setJoiningRoom(false);
    }
  };

  return (
    <div>
      <PageHeader title="חברים" subtitle={`${g(['מחובר', 'מחוברת'])} בתור ${nickname}`} />

      {/* משחק חי */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-3 bg-[color-mix(in_srgb,var(--t-punct)_14%,var(--surface))] p-4">
          <Gamepad2 size={28} style={{ color: 'var(--t-punct)' }} />
          <div>
            <p className="font-display text-[1.15rem] font-bold">משחק חי</p>
            <p className="text-[0.9rem] text-muted">כולם עונים על אותה שאלה בו-זמנית. מהיר יותר = יותר נקודות.</p>
          </div>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2">
          <Button onClick={() => nav('/play/new')}>
            <Plus size={19} /> {g(['צור חדר', 'צרי חדר'])}
          </Button>
          <div className="flex gap-2">
            <input
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder="קוד חדר"
              maxLength={6}
              dir="ltr"
              className="card min-h-14 w-full min-w-0 px-3 text-center font-display text-[1.2rem] font-bold tracking-[0.3em] outline-none placeholder:font-sans placeholder:text-[1rem] placeholder:font-normal placeholder:tracking-normal focus:border-primary"
              aria-label="קוד חדר"
            />
            <Button variant="secondary" disabled={roomCode.length < 6 || joiningRoom} onClick={enterRoom} className="shrink-0">
              הצטרפות
            </Button>
          </div>
        </div>
      </div>
      {err && <p className="mt-3 text-wrong">{err}</p>}

      <MyRoomsSection />

      {/* קבוצות */}
      <SectionTitle
        action={
          <button type="button" onClick={() => void load()} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="רענון">
            <RefreshCw size={18} />
          </button>
        }
      >
        קבוצת הלימוד
      </SectionTitle>

      {groups && groups.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {groups.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setActiveGroup(x.id)}
              className={clsx('min-h-10 rounded-full px-4 font-semibold', x.id === activeGroupId ? 'bg-ink text-bg' : 'bg-surface-2 text-muted')}
            >
              {x.name}
            </button>
          ))}
        </div>
      )}

      {active ? <GroupPanel group={active} /> : groups && <NoGroup onDone={(grp) => (setGroups((gs) => [...(gs ?? []), grp]), setActiveGroup(grp.id))} />}
      {active && (
        <details className="card mt-4 p-4">
          <summary className="cursor-pointer font-semibold">קבוצה נוספת</summary>
          <div className="mt-3">
            <NoGroup compact onDone={(grp) => (setGroups((gs) => [...(gs ?? []), grp]), setActiveGroup(grp.id))} />
          </div>
        </details>
      )}
    </div>
  );
}

function NoGroup({ onDone, compact }: { onDone: (g: Group) => void; compact?: boolean }) {
  const g = useG();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<Group>) => {
    setBusy(true);
    setErr(null);
    try {
      onDone(await fn());
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={clsx(!compact && 'card p-5')}>
      {!compact && <p className="mb-4 text-muted">{g(['עוד אין לך קבוצה. צור אחת ושלח את הקוד לחברים — או הצטרף עם קוד שקיבלת.', 'עוד אין לך קבוצה. צרי אחת ושלחי את הקוד לחברים — או הצטרפי עם קוד שקיבלת.'])}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-[0.9rem] font-semibold" htmlFor="gname">
            קבוצה חדשה
          </label>
          <div className="mt-1 flex gap-2">
            <input id="gname" value={name} onChange={(e) => setName(e.target.value)} placeholder="שם הקבוצה" maxLength={40} className="card min-h-12 w-full min-w-0 px-3 outline-none focus:border-primary" />
            <Button size="md" disabled={busy || name.trim().length < 2} onClick={() => run(() => createGroup(name.trim()))} className="shrink-0">
              יצירה
            </Button>
          </div>
        </div>
        <div>
          <label className="text-[0.9rem] font-semibold" htmlFor="gcode">
            הצטרפות בקוד
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="gcode"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABC123"
              maxLength={6}
              dir="ltr"
              className="card min-h-12 w-full min-w-0 px-3 text-center font-display font-bold tracking-[0.25em] outline-none placeholder:font-sans placeholder:font-normal placeholder:tracking-normal focus:border-primary"
            />
            <Button size="md" variant="secondary" disabled={busy || code.length < 6} onClick={() => run(() => joinGroup(code))} className="shrink-0">
              הצטרפות
            </Button>
          </div>
        </div>
      </div>
      {err && <p className="mt-3 text-wrong">{err}</p>}
    </div>
  );
}

const TOPIC_HE: Record<string, string> = { mixed: 'מעורב', idioms: 'ניבים', shibbushim: 'שיבושים', spelling: 'כתיב', punctuation: 'פיסוק' };

function daysLabel(n: number): string {
  return n === 0 ? 'אין רצף' : n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`;
}

function GroupPanel({ group }: { group: Group }) {
  const g = useG();
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [games, setGames] = useState<Awaited<ReturnType<typeof recentGroupRooms>>>([]);
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState<'week' | 'all'>('week');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const [lb, rg] = await Promise.all([leaderboard(group.id), recentGroupRooms(group.id)]);
        if (alive) {
          setRows(lb);
          setGames(rg);
        }
      } catch {
        /* מוצג כריק */
      }
    };
    void load();
    const t = setInterval(load, 20_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [group.id]);

  const sorted = rows ? [...rows].sort((a, b) => (view === 'week' ? b.week_xp - a.week_xp : b.total_xp - a.total_xp)) : null;
  const shareText = `הצטרפו לקבוצת הלימוד "${group.name}" ב-LashonPlay! קוד: ${group.invite_code}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(group.invite_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* אין הרשאת לוח */
    }
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-display text-[1.15rem] font-bold">{group.name}</p>
          <p className="text-[0.9rem] text-muted">קוד הזמנה לחברים:</p>
        </div>
        <div className="flex items-center gap-2">
          <span dir="ltr" className="rounded-[10px] bg-marker px-3 py-1.5 font-display text-[1.3rem] font-bold tracking-[0.2em] text-marker-ink">
            {group.invite_code}
          </span>
          <button type="button" onClick={copy} className="grid h-11 w-11 place-items-center rounded-full bg-surface-2" aria-label="העתקת הקוד">
            <Copy size={18} />
          </button>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noreferrer"
            className="grid h-11 w-11 place-items-center rounded-full bg-surface-2"
            aria-label="שיתוף בוואטסאפ"
          >
            <Share2 size={18} />
          </a>
        </div>
        {copied && <p className="w-full text-[0.85rem] text-correct">הקוד הועתק</p>}
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-line p-4">
          <p className="flex items-center gap-2 font-display text-[1.1rem] font-bold">
            <Trophy size={20} className="text-warning" /> טבלת הדירוג
          </p>
          <div className="inline-flex rounded-[10px] bg-surface-2 p-1 text-[0.85rem]" role="radiogroup">
            {(
              [
                ['week', 'השבוע'],
                ['all', 'מתחילת הדרך'],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} onClick={() => setView(v)} className={clsx('min-h-8 rounded-[8px] px-3 font-semibold', view === v ? 'bg-surface shadow-sm' : 'text-muted')}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {!sorted ? (
          <p className="p-6 text-center text-muted">טוען…</p>
        ) : (
          <ol>
            {sorted.map((r, i) => (
              <motion.li
                key={r.user_id}
                layout
                className={clsx('flex items-center gap-3 border-b border-line px-4 py-3 last:border-0', r.is_me && 'bg-[color-mix(in_srgb,var(--marker)_22%,transparent)]')}
              >
                <span className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-full font-display font-bold', i === 0 ? 'bg-marker text-marker-ink' : 'bg-surface-2 text-muted')}>
                  {i === 0 ? <Crown size={17} /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {r.nickname} {r.is_me && <span className="text-[0.8rem] text-muted">({g(['אתה', 'את'])})</span>}
                  </p>
                  <p className="flex flex-wrap gap-x-3 text-[0.8rem] text-muted">
                    <span className="inline-flex items-center gap-0.5">
                      <Flame size={12} /> {daysLabel(r.streak)}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <Quote size={12} /> {r.idioms_mastered}/149 ניבים
                    </span>
                    {r.accuracy != null && <span>דיוק {Math.round(r.accuracy * 100)}%</span>}
                  </p>
                </div>
                <span dir="ltr" className="font-display font-bold tabular">
                  {(view === 'week' ? r.week_xp : r.total_xp).toLocaleString('he-IL')} XP
                </span>
              </motion.li>
            ))}
          </ol>
        )}
        <p className="border-t border-line p-3 text-center text-[0.8rem] text-muted">הדירוג השבועי מתאפס ביום ראשון</p>
      </div>

      {games.length > 0 && (
        <div className="card p-4">
          <p className="font-display font-bold">משחקים אחרונים בקבוצה</p>
          <ul className="mt-2 space-y-2">
            {games.map((gm) => {
              const top = [...gm.room_players].sort((a, b) => b.score - a.score);
              return (
                <li key={gm.id} className="flex items-center justify-between gap-2 rounded-[12px] bg-surface-2 px-3 py-2 text-[0.95rem]">
                  <span>
                    {TOPIC_HE[gm.topic] ?? gm.topic} · {new Date(gm.created_at).toLocaleDateString('he-IL')}
                  </span>
                  <span className="font-semibold">
                    🏆 {top[0]?.nickname ?? '—'} <span className="text-muted">({top.length} שחקנים)</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
