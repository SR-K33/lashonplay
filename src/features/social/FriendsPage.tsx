import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import clsx from 'clsx';
import { ArrowLeft, Crown, Gamepad2, Plus, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { useG } from '@/lib/gender';
import { createGroup, friendlyError, joinGroup, joinRoom, myGroups, socialEnabled, type Group } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { Button, PageHeader, SectionTitle } from '@/components/ui';
import { MyRoomsSection } from './MyRooms';
import { AccountForm } from './AccountForm';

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
  return userId ? <SocialHome /> : <AccountGate />;
}

/* ===== כניסה: חשבון חדש / התחברות ===== */
function AccountGate() {
  const g = useG();
  return (
    <div>
      <PageHeader title="חברים" subtitle="קבוצת לימוד קבועה, התקדמות משותפת ומשחקים חיים" />
      <div className="card overflow-hidden">
        <div className="bg-ink p-6 text-bg">
          <Users size={32} className="text-marker" />
          <p className="mt-3 font-display text-[1.4rem] font-bold leading-tight">{g(['לומדים יחד — מתחרים בכיף', 'לומדות יחד — מתחרות בכיף'])}</p>
          <p className="mt-1 opacity-75">חשבון עם שם משתמש וסיסמה — בלי מייל. ההתקדמות נשמרת ותחזור בכל מכשיר.</p>
        </div>
        <div className="p-5">
          <AccountForm />
        </div>
      </div>
    </div>
  );
}

/* ===== המסך החברתי ===== */
function SocialHome() {
  const nav = useNavigate();
  const g = useG();
  const nickname = useSocial((s) => s.nickname);
  const username = useSocial((s) => s.username);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState('');
  const [joiningRoom, setJoiningRoom] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setGroups(await myGroups());
    } catch (e) {
      setErr(friendlyError(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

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
      <PageHeader
        title="חברים"
        subtitle={username ? `${g(['מחובר', 'מחוברת'])} בתור ${nickname} · @${username}` : `${g(['מחובר', 'מחוברת'])} בתור ${nickname} (בלי חשבון)`}
      />

      {/* כניסה בכינוי בלבד — הצעה לשמור חשבון */}
      {!username && (
        <div className="card mb-4 border-2 border-warning p-4">
          <p className="flex items-center gap-2 font-display font-bold">
            <ShieldCheck size={20} className="text-warning" /> {g(['שמור את החשבון שלך', 'שמרי את החשבון שלך'])}
          </p>
          <p className="mt-1 text-[0.95rem] text-muted">
            כרגע ההתקדמות קשורה לדפדפן הזה בלבד. עם שם משתמש וסיסמה אפשר לחזור מכל מכשיר — וכל מה שצברת נשמר.
          </p>
          {saving ? (
            <div className="mt-4">
              <AccountForm convert onDone={() => setSaving(false)} />
            </div>
          ) : (
            <Button size="md" className="mt-3" onClick={() => setSaving(true)}>
              יצירת שם משתמש וסיסמה
            </Button>
          )}
        </div>
      )}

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
        קבוצות הלימוד שלי
      </SectionTitle>

      {groups && groups.length > 0 && (
        <ul className="mb-4 space-y-2">
          {groups.map((grp) => (
            <li key={grp.id}>
              <Link to={`/group/${grp.id}`} className="card flex items-center gap-3 p-4 transition-colors hover:bg-surface-2">
                <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] text-primary">
                  <Users size={22} />
                </span>
                <span className="flex-1">
                  <span className="block font-display text-[1.1rem] font-bold">{grp.name}</span>
                  <span className="text-[0.85rem] text-muted">
                    קוד <bdi dir="ltr">{grp.invite_code}</bdi> · התקדמות, דירוג ומשחקים
                  </span>
                </span>
                <ArrowLeft size={20} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <NewGroup
        empty={!!groups && groups.length === 0}
        onDone={(grp) => {
          setGroups((gs) => [...(gs ?? []), grp]);
          nav(`/group/${grp.id}`);
        }}
      />
    </div>
  );
}

function NewGroup({ onDone, empty }: { onDone: (g: Group) => void; empty: boolean }) {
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
    <div className={clsx('card p-5', !empty && 'bg-surface-2/40')}>
      {empty && (
        <p className="mb-4 text-muted">
          {g([
            'עוד אין לך קבוצה. צור קבוצה קבועה ושלח את הקוד לחברים — או הצטרף עם קוד שקיבלת.',
            'עוד אין לך קבוצה. צרי קבוצה קבועה ושלחי את הקוד לחברים — או הצטרפי עם קוד שקיבלת.',
          ])}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="flex items-center gap-1 text-[0.9rem] font-semibold" htmlFor="gname">
            <Crown size={14} /> קבוצה חדשה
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
            הצטרפות לקבוצה בקוד
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="gcode"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="קוד קבוצה"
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
