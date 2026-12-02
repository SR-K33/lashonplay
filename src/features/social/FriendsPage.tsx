import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus, RefreshCw } from 'lucide-react';
import { useG } from '@/lib/gender';
import { createGroup, friendlyError, joinGroup, joinRoom, myGroups, socialEnabled, type Group } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { Button, PageHeader } from '@/components/ui';
import { Row, Rows } from '@/components/Row';
import { MyRoomsSection } from './MyRooms';
import { AccountForm } from './AccountForm';

const INPUT = 'min-h-12 w-full min-w-0 rounded-md border border-line bg-surface px-3 outline-none focus:border-ink';
const CODE_INPUT = `${INPUT} text-center font-display text-[1.15rem] tracking-[0.25em] placeholder:font-sans placeholder:text-[0.95rem] placeholder:tracking-normal`;

/** כותרת מקטע במסך החברים */
function H({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-3">
      <h2 className="font-display text-[1.25rem] font-medium">{children}</h2>
      {action}
    </div>
  );
}

export function FriendsPage() {
  const userId = useSocial((s) => s.userId);
  if (!socialEnabled) {
    return (
      <div>
        <PageHeader title="חברים" />
        <p className="border-y border-line py-6 text-center text-muted">התכונות החברתיות עדיין לא מחוברות לשרת.</p>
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
      <p className="font-display text-[1.5rem] leading-snug">
        {g(['לומדים יחד,', 'לומדות יחד,'])} <span className="marker">{g(['מתחרים בכיף', 'מתחרות בכיף'])}</span>.
      </p>
      <p className="mt-1 text-muted">חשבון עם שם משתמש וסיסמה, בלי מייל. ההתקדמות נשמרת ותחזור בכל מכשיר.</p>
      <div className="mt-5 border-t border-line pt-5">
        <AccountForm />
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
    <div className="space-y-8">
      <PageHeader
        title="חברים"
        subtitle={username ? `${g(['מחובר', 'מחוברת'])} בתור ${nickname} · @${username}` : `${g(['מחובר', 'מחוברת'])} בתור ${nickname} (בלי חשבון)`}
      />

      {/* כניסה בכינוי בלבד — הצעה לשמור חשבון */}
      {!username && (
        <section className="border-s-2 border-warning ps-4">
          <p className="font-semibold">{g(['שמור את החשבון שלך', 'שמרי את החשבון שלך'])}</p>
          <p className="mt-1 text-[0.95rem] text-muted">כרגע ההתקדמות קשורה לדפדפן הזה בלבד. עם שם משתמש וסיסמה אפשר לחזור מכל מכשיר, וכל מה שצברת נשמר.</p>
          {saving ? (
            <div className="mt-4">
              <AccountForm convert onDone={() => setSaving(false)} />
            </div>
          ) : (
            <Button size="md" variant="secondary" className="mt-3" onClick={() => setSaving(true)}>
              יצירת שם משתמש וסיסמה
            </Button>
          )}
        </section>
      )}

      {/* קבוצות */}
      <section>
        <H
          action={
            <button type="button" onClick={() => void load()} className="grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="רענון">
              <RefreshCw size={18} />
            </button>
          }
        >
          קבוצות הלימוד שלי
        </H>
        {groups && groups.length > 0 && (
          <Rows className="mb-4">
            {groups.map((grp) => (
              <Row
                key={grp.id}
                to={`/group/${grp.id}`}
                lead={
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border-[1.5px] border-ink font-display text-[1.05rem]">
                    {grp.name.trim().charAt(0) || '?'}
                  </span>
                }
                title={grp.name}
                sub={
                  <>
                    קוד <bdi dir="ltr">{grp.invite_code}</bdi> · היום, התקדמות, דירוג ומשחקים
                  </>
                }
              />
            ))}
          </Rows>
        )}
        <NewGroup
          empty={!!groups && groups.length === 0}
          onDone={(grp) => {
            setGroups((gs) => [...(gs ?? []), grp]);
            nav(`/group/${grp.id}`);
          }}
        />
      </section>

      {/* משחק חי */}
      <section>
        <H>משחק חי</H>
        <p className="text-[0.9rem] text-muted">כולם עונים על אותה שאלה בו-זמנית. מהיר יותר, יותר נקודות.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Button onClick={() => nav('/play/new')}>
            <Plus size={19} /> {g(['צור חדר', 'צרי חדר'])}
          </Button>
          <div className="flex gap-2">
            <input value={roomCode} onChange={(e) => setRoomCode(e.target.value.toUpperCase())} placeholder="קוד חדר" maxLength={6} dir="ltr" className={`${CODE_INPUT} min-h-14`} aria-label="קוד חדר" />
            <Button variant="secondary" disabled={roomCode.length < 6 || joiningRoom} onClick={enterRoom} className="shrink-0">
              הצטרפות
            </Button>
          </div>
        </div>
        {err && <p className="mt-3 text-wrong">{err}</p>}
      </section>

      <MyRoomsSection />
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
    <div>
      {empty && (
        <p className="mb-4 text-muted">
          {g([
            'עוד אין לך קבוצה. צור קבוצה קבועה ושלח את הקוד לחברים, או הצטרף עם קוד שקיבלת.',
            'עוד אין לך קבוצה. צרי קבוצה קבועה ושלחי את הקוד לחברים, או הצטרפי עם קוד שקיבלת.',
          ])}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="text-[0.9rem] font-semibold" htmlFor="gname">
            קבוצה חדשה
          </label>
          <div className="mt-1 flex gap-2">
            <input id="gname" value={name} onChange={(e) => setName(e.target.value)} placeholder="שם הקבוצה" maxLength={40} className={INPUT} />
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
            <input id="gcode" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="קוד קבוצה" maxLength={6} dir="ltr" className={CODE_INPUT} />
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
