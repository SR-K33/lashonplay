import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { ArrowRight, Copy, Crown, DoorOpen, Flame, Gamepad2, Plus, Quote, Share2, Trophy } from 'lucide-react';
import type { Topic } from '@/content/schema';
import { TOPICS, TOPIC_ORDER } from '@/content/topics';
import { useG } from '@/lib/gender';
import {
  friendlyError,
  groupActiveRooms,
  joinRoom,
  leaderboard,
  myGroups,
  recentGroupRooms,
  type Group,
  type LeaderRow,
  type Room,
} from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { ROOM_TOPIC_HE, roomStatusLabel } from '@/social/useMyRooms';
import { Button, ProgressBar, Ring } from '@/components/ui';

type Tab = 'progress' | 'board' | 'games';

function daysLabel(n: number): string {
  return n === 0 ? 'אין רצף' : n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`;
}
function lastActive(iso: string | null): string {
  if (!iso) return 'עוד לא תרגל/ה';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  const today = new Date().toDateString() === new Date(iso).toDateString();
  if (today) return 'תרגל/ה היום';
  if (d <= 1) return 'אתמול';
  return `לפני ${d} ימים`;
}

export function GroupPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const g = useG();
  const userId = useSocial((s) => s.userId);
  const nickname = useSocial((s) => s.nickname);
  const setActiveGroup = useSocial((s) => s.setActiveGroup);
  const [group, setGroup] = useState<Group | null>(null);
  const [rows, setRows] = useState<LeaderRow[] | null>(null);
  const [rooms, setRooms] = useState<(Room & { players: number })[]>([]);
  const [past, setPast] = useState<Awaited<ReturnType<typeof recentGroupRooms>>>([]);
  const [tab, setTab] = useState<Tab>('progress');
  const [view, setView] = useState<'week' | 'all'>('week');
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [gs, lb, ar, rg] = await Promise.all([myGroups(), leaderboard(id), groupActiveRooms(id), recentGroupRooms(id)]);
      setGroup(gs.find((x) => x.id === id) ?? null);
      setRows(lb);
      setRooms(ar);
      setPast(rg);
    } catch (e) {
      setErr(friendlyError(e));
    }
  }, [id]);

  useEffect(() => {
    if (!userId) {
      nav('/friends', { replace: true });
      return;
    }
    setActiveGroup(id);
    void load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [userId, id, load, nav, setActiveGroup]);

  const join = async (code: string) => {
    try {
      const rid = await joinRoom(code, nickname);
      nav(`/room/${rid}`);
    } catch (e) {
      setErr(friendlyError(e));
    }
  };

  if (!group) {
    return <div className="grid min-h-dvh place-items-center text-muted">{err ?? 'טוען קבוצה…'}</div>;
  }

  const share = `הצטרפו לקבוצת הלימוד "${group.name}" ב-LashonPlay (https://lashonplay.vercel.app) — חברים ← הצטרפות לקבוצה בקוד: ${group.invite_code}`;
  const sorted = rows ? [...rows].sort((a, b) => (view === 'week' ? b.week_xp - a.week_xp : b.total_xp - a.total_xp)) : null;
  const byReadiness = rows ? [...rows].sort((a, b) => (b.readiness ?? -1) - (a.readiness ?? -1)) : null;

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-12">
      <header className="flex h-14 items-center gap-2">
        <Link to="/friends" className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="חזרה לחברים">
          <ArrowRight size={22} />
        </Link>
        <span className="font-display font-semibold">קבוצת לימוד</span>
      </header>

      {/* כותרת הקבוצה */}
      <div className="card p-5">
        <h1 className="font-display text-[1.7rem] font-bold leading-tight">{group.name}</h1>
        <p className="text-muted">{rows ? `${rows.length} חברים` : ''}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-[0.9rem] text-muted">קוד הזמנה:</span>
          <span dir="ltr" className="rounded-[10px] bg-marker px-3 py-1 font-display text-[1.2rem] font-bold tracking-[0.2em] text-marker-ink">
            {group.invite_code}
          </span>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(group.invite_code);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch {
                /* */
              }
            }}
            className="grid h-10 w-10 place-items-center rounded-full bg-surface-2"
            aria-label="העתקת הקוד"
          >
            <Copy size={17} />
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-full bg-surface-2" aria-label="שיתוף בוואטסאפ">
            <Share2 size={17} />
          </a>
          {copied && <span className="text-[0.85rem] text-correct">הועתק</span>}
        </div>
      </div>

      {/* משחק פעיל בקבוצה */}
      {rooms.length > 0 && (
        <button type="button" onClick={() => (rooms[0]!.host_id === userId ? nav(`/room/${rooms[0]!.id}`) : join(rooms[0]!.code))} className="mt-3 flex w-full items-center gap-3 rounded-[18px] border-2 border-[var(--t-punct)] bg-[color-mix(in_srgb,var(--t-punct)_12%,var(--surface))] p-4 text-start">
          <Gamepad2 size={26} style={{ color: 'var(--t-punct)' }} />
          <span className="flex-1">
            <span className="block font-display font-bold">יש משחק פתוח בקבוצה!</span>
            <span className="text-[0.85rem] text-muted">
              {ROOM_TOPIC_HE[rooms[0]!.topic] ?? rooms[0]!.topic} · {roomStatusLabel(rooms[0]!)} · {rooms[0]!.players} שחקנים
            </span>
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-primary">
            <DoorOpen size={17} /> {rooms[0]!.host_id === userId ? 'לחדר שלך' : g(['הצטרף', 'הצטרפי'])}
          </span>
        </button>
      )}

      {/* לשוניות */}
      <div className="mt-4 grid grid-cols-3 gap-1 rounded-[14px] bg-surface-2 p-1" role="tablist">
        {(
          [
            ['progress', 'התקדמות'],
            ['board', 'דירוג'],
            ['games', 'משחקים'],
          ] as const
        ).map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={clsx('min-h-11 rounded-[10px] font-semibold', tab === t ? 'bg-surface shadow-sm' : 'text-muted')}>
            {l}
          </button>
        ))}
      </div>
      {err && <p className="mt-3 text-wrong">{err}</p>}

      {/* התקדמות כל חבר */}
      {tab === 'progress' && (
        <ul className="mt-4 space-y-3">
          {!byReadiness && <p className="text-center text-muted">טוען…</p>}
          {byReadiness?.map((r) => (
            <motion.li layout key={r.user_id} className={clsx('card p-4', r.is_me && 'ring-2 ring-marker')}>
              <div className="flex items-center gap-3">
                <Ring value={r.readiness ?? 0} size={54} stroke={6}>
                  <span className="font-display text-[0.85rem] font-bold tabular">{r.readiness != null ? `${Math.round(r.readiness * 100)}%` : '—'}</span>
                </Ring>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate font-display text-[1.05rem] font-bold">
                    {r.is_owner && <Crown size={15} className="text-warning" aria-label="פתח/ה את הקבוצה" />}
                    {r.nickname} {r.is_me && <span className="text-[0.8rem] font-normal text-muted">({g(['אתה', 'את'])})</span>}
                  </p>
                  <p className="flex flex-wrap gap-x-3 text-[0.8rem] text-muted">
                    <span>{lastActive(r.last_active_at)}</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Flame size={12} /> {daysLabel(r.streak)}
                    </span>
                    <span className="inline-flex items-center gap-0.5">
                      <Quote size={12} /> {r.idioms_mastered}/149
                    </span>
                    {r.accuracy != null && <span>דיוק {Math.round(r.accuracy * 100)}%</span>}
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {TOPIC_ORDER.map((t: Topic) => {
                  const v = r.topic_progress?.[t] ?? 0;
                  return (
                    <div key={t} title={`${TOPICS[t].label}: ${Math.round(v * 100)}%`}>
                      <ProgressBar value={v} color={TOPICS[t].colorVar} className="h-2" label={TOPICS[t].label} />
                      <p className="mt-1 truncate text-center text-[0.7rem] text-muted">{TOPICS[t].short}</p>
                    </div>
                  );
                })}
              </div>
            </motion.li>
          ))}
          <p className="text-center text-[0.8rem] text-muted">האחוז בעיגול — מוכנות משוקללת לפי משקלי המבחן. מתעדכן אוטומטית אחרי תרגול.</p>
        </ul>
      )}

      {/* דירוג */}
      {tab === 'board' && (
        <div className="card mt-4 overflow-hidden">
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
          <ol>
            {sorted?.map((r, i) => (
              <motion.li layout key={r.user_id} className={clsx('flex items-center gap-3 border-b border-line px-4 py-3 last:border-0', r.is_me && 'bg-[color-mix(in_srgb,var(--marker)_22%,transparent)]')}>
                <span className={clsx('grid h-9 w-9 shrink-0 place-items-center rounded-full font-display font-bold', i === 0 ? 'bg-marker text-marker-ink' : 'bg-surface-2 text-muted')}>{i === 0 ? <Crown size={17} /> : i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {r.nickname} {r.is_me && <span className="text-[0.8rem] text-muted">({g(['אתה', 'את'])})</span>}
                </span>
                <span dir="ltr" className="font-display font-bold tabular">
                  {(view === 'week' ? r.week_xp : r.total_xp).toLocaleString('he-IL')} XP
                </span>
              </motion.li>
            ))}
          </ol>
          <p className="border-t border-line p-3 text-center text-[0.8rem] text-muted">הדירוג השבועי מתאפס ביום ראשון</p>
        </div>
      )}

      {/* משחקים בקבוצה */}
      {tab === 'games' && (
        <div className="mt-4 space-y-4">
          <Button className="w-full" onClick={() => nav(`/play/new?group=${group.id}`)}>
            <Plus size={19} /> משחק חדש לקבוצה
          </Button>
          <p className="text-center text-[0.85rem] text-muted">משחק שנפתח כאן מופיע לכל חברי הקבוצה — מצטרפים בלחיצה, בלי קוד.</p>
          {rooms.length > 0 && (
            <ul className="space-y-2">
              {rooms.map((r) => (
                <li key={r.id} className="card flex items-center gap-3 p-3">
                  <span dir="ltr" className="rounded-[10px] bg-marker px-2.5 py-1 font-display font-bold tracking-[0.15em] text-marker-ink">
                    {r.code}
                  </span>
                  <span className="flex-1 text-[0.9rem]">
                    <span className="block font-semibold">{ROOM_TOPIC_HE[r.topic] ?? r.topic}</span>
                    <span className="text-muted">
                      {roomStatusLabel(r)} · {r.players} שחקנים
                    </span>
                  </span>
                  <Button size="md" onClick={() => (r.host_id === userId ? nav(`/room/${r.id}`) : join(r.code))}>
                    {r.host_id === userId ? 'לחדר שלך' : 'הצטרפות'}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {past.length > 0 && (
            <div className="card p-4">
              <p className="font-display font-bold">תוצאות אחרונות</p>
              <ul className="mt-2 space-y-2">
                {past.map((gm) => {
                  const top = [...gm.room_players].sort((a, b) => b.score - a.score);
                  return (
                    <li key={gm.id} className="rounded-[12px] bg-surface-2 px-3 py-2 text-[0.9rem]">
                      <div className="flex justify-between">
                        <span>
                          {ROOM_TOPIC_HE[gm.topic] ?? gm.topic} · {new Date(gm.created_at).toLocaleDateString('he-IL')}
                        </span>
                        <span className="font-semibold">🏆 {top[0]?.nickname ?? '—'}</span>
                      </div>
                      <p className="mt-0.5 text-muted">{top.map((p) => `${p.nickname} ${p.score}`).join(' · ')}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {rooms.length === 0 && past.length === 0 && <p className="text-center text-muted">עוד לא שיחקתם יחד בקבוצה הזו.</p>}
        </div>
      )}
    </div>
  );
}
