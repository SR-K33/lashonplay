import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, CalendarCheck, Copy, Crown, DoorOpen, Flame, Gamepad2, Hand, Plus, Quote, Share2, Swords, Target, Trophy, X } from 'lucide-react';
import type { Topic } from '@/content/schema';
import { TOPICS, TOPIC_ORDER } from '@/content/topics';
import { useG } from '@/lib/gender';
import {
  createDuel,
  dailyBoard,
  friendlyError,
  groupActiveRooms,
  groupFeed,
  groupStatus,
  joinRoom,
  leaderboard,
  myDuels,
  myGroups,
  nudge,
  recentGroupRooms,
  subscribeGroup,
  unsubscribe,
  type DuelRow,
  type FeedEvent,
  type Group,
  type GroupStatus,
  type LeaderRow,
  type Room,
} from '@/social/api';
import { buildShared, SHARED_TOPICS, type SharedTopic } from '@/social/questions';
import { useSocial } from '@/social/useSocial';
import { inviteLink } from '@/social/invite';
import { ROOM_TOPIC_HE, roomStatusLabel } from '@/social/useMyRooms';
import { Button, ProgressBar, Ring } from '@/components/ui';
import { GroupFeed } from './GroupFeed';
import { groupEssays, type GroupEssayRow } from '@/social/essays';
import { essayBank, getOfficialEssayPrompts } from '@/content';
import { promptLabel } from '@/engine/peerReview';

type Tab = 'today' | 'progress' | 'board' | 'games';

function daysLabel(n: number): string {
  return n === 0 ? 'אין רצף' : n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`;
}
function lastActive(iso: string | null): string {
  if (!iso) return 'עוד בלי תרגול';
  if (new Date().toDateString() === new Date(iso).toDateString()) return 'תרגול היום ✓';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 1 ? 'אתמול' : `לפני ${d} ימים`;
}
const TOPIC_CHAMPION: Record<Topic, string> = {
  idioms: 'מקום ראשון בניבים',
  shibbushim: 'מקום ראשון בשיבושים',
  spelling: 'מקום ראשון בכתיב',
  punctuation: 'מקום ראשון בפיסוק',
  essay: 'מקום ראשון בחיבור',
};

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
  const [feed, setFeed] = useState<FeedEvent[]>([]);
  const [status, setStatus] = useState<GroupStatus | null>(null);
  const [daily, setDaily] = useState<Awaited<ReturnType<typeof dailyBoard>>>([]);
  const [duels, setDuels] = useState<DuelRow[]>([]);
  const [tab, setTab] = useState<Tab>('today');
  const [view, setView] = useState<'week' | 'all'>('week');
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [duelWith, setDuelWith] = useState<LeaderRow | null>(null);
  const [essays, setEssays] = useState<GroupEssayRow[] | null>(null);
  const currentGroup = useRef(id);
  if (currentGroup.current !== id) {
    currentGroup.current = id;
    setEssays(null);
  }

  const load = useCallback(async () => {
    // בנפרד: כשל כאן (למשל לפני שהמיגרציה הוחלה) לא מפיל את שאר העמוד, ולא מעלים רשימה שכבר נטענה.
    // התשובה נבדקת מול הקבוצה הנוכחית — תשובה מאוחרת של קבוצה קודמת לא דורסת.
    groupEssays(id)
      .then((rows) => {
        if (currentGroup.current === id) setEssays(rows);
      })
      .catch(() => undefined);
    try {
      const [gs, lb, ar, rg, fd, st, db, du] = await Promise.all([
        myGroups(),
        leaderboard(id),
        groupActiveRooms(id),
        recentGroupRooms(id),
        groupFeed(id),
        groupStatus(id),
        dailyBoard(id),
        myDuels(),
      ]);
      setGroup(gs.find((x) => x.id === id) ?? null);
      setRows(lb);
      setRooms(ar);
      setPast(rg);
      setFeed(fd);
      setStatus(st);
      setDaily(db);
      setDuels(du.filter((d) => d.group_id === id));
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
    const t = setInterval(load, 20_000);
    let deb: ReturnType<typeof setTimeout> | undefined;
    const ch = subscribeGroup(id, () => {
      clearTimeout(deb);
      deb = setTimeout(() => void load(), 300);
    });
    return () => {
      clearInterval(t);
      clearTimeout(deb);
      unsubscribe(ch);
    };
  }, [userId, id, load, nav, setActiveGroup]);

  const flash = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 2200);
  };
  const join = async (code: string) => {
    try {
      nav(`/room/${await joinRoom(code, nickname)}`);
    } catch (e) {
      setErr(friendlyError(e));
    }
  };
  const sendNudge = async (r: LeaderRow) => {
    try {
      await nudge(id, r.user_id);
      flash(`נשלחה תזכורת ל${r.nickname} 💪`);
      void load();
    } catch (e) {
      flash(friendlyError(e));
    }
  };

  if (!group) return <div className="grid min-h-dvh place-items-center text-muted">{err ?? 'טוען קבוצה…'}</div>;

  const link = inviteLink(group.invite_code);
  const share = `הצטרפו לקבוצת הלימוד "${group.name}" ב-LashonPlay — לחיצה על הקישור והצטרפות: ${link}`;
  const sorted = rows ? [...rows].sort((a, b) => (view === 'week' ? b.week_xp - a.week_xp : b.total_xp - a.total_xp)) : null;
  const byReadiness = rows ? [...rows].sort((a, b) => (b.readiness ?? -1) - (a.readiness ?? -1)) : null;
  const playedToday = new Set(daily.map((d) => d.user_id));
  const iPlayedToday = daily.some((d) => d.is_me);
  const notYet = (rows ?? []).filter((r) => !playedToday.has(r.user_id) && !r.is_me);
  const leaders = TOPIC_ORDER.map((t) => {
    const best = (rows ?? []).filter((r) => (r.topic_progress?.[t] ?? 0) > 0).sort((a, b) => (b.topic_progress?.[t] ?? 0) - (a.topic_progress?.[t] ?? 0))[0];
    return best ? { t, best } : null;
  }).filter((x): x is { t: Topic; best: LeaderRow } => !!x);
  const myTurnDuels = duels.filter((d) => d.my_correct == null && new Date(d.expires_at) > new Date());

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
                await navigator.clipboard.writeText(link);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              } catch {
                /* */
              }
            }}
            className="grid h-10 w-10 place-items-center rounded-full bg-surface-2"
            aria-label="העתקת קישור ההזמנה"
          >
            <Copy size={17} />
          </button>
          <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-full bg-surface-2" aria-label="שיתוף בוואטסאפ">
            <Share2 size={17} />
          </a>
          {copied && <span className="text-[0.85rem] text-correct">הקישור הועתק</span>}
        </div>
      </div>

      {/* באנרים: משחק פתוח / דו-קרב שמחכה */}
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
      {myTurnDuels.length > 0 && (
        <Link to={`/duel/${myTurnDuels[0]!.id}`} className="mt-3 flex items-center gap-3 rounded-[18px] border-2 border-[var(--t-shib)] bg-[color-mix(in_srgb,var(--t-shib)_10%,var(--surface))] p-4">
          <Swords size={24} style={{ color: 'var(--t-shib)' }} />
          <span className="flex-1">
            <span className="block font-display font-bold">{myTurnDuels[0]!.i_am_challenger ? 'הדו-קרב שלך מחכה לך' : `דו-קרב חדש מ־${myTurnDuels[0]!.other_nickname}!`}</span>
            <span className="text-[0.85rem] text-muted">{myTurnDuels.length > 1 ? `ועוד ${myTurnDuels.length - 1}` : `${myTurnDuels[0]!.total} שאלות`}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-primary">
            {g(['שחק', 'שחקי'])} <ArrowLeft size={16} />
          </span>
        </Link>
      )}

      {/* לשוניות */}
      <div className="mt-4 grid grid-cols-4 gap-1 rounded-[14px] bg-surface-2 p-1" role="tablist">
        {(
          [
            ['today', 'היום'],
            ['progress', 'התקדמות'],
            ['board', 'דירוג'],
            ['games', 'משחקים'],
          ] as const
        ).map(([t, l]) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={clsx('min-h-11 rounded-[10px] text-[0.95rem] font-semibold', tab === t ? 'bg-surface shadow-sm' : 'text-muted')}>
            {l}
          </button>
        ))}
      </div>
      {err && <p className="mt-3 text-wrong">{err}</p>}

      {/* ===== היום ===== */}
      {tab === 'today' && (
        <div className="mt-4 space-y-4">
          {status && (
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="card p-3">
                <Flame size={20} className="mx-auto text-[#ff7a1a]" />
                <p className="font-display text-[1.4rem] font-bold tabular">{status.group_streak}</p>
                <p className="text-[0.75rem] text-muted">רצף קבוצתי</p>
              </div>
              <div className="card p-3">
                <CalendarCheck size={20} className="mx-auto text-t-spell" />
                <p dir="ltr" className="font-display text-[1.4rem] font-bold tabular">
                  {status.today_done}/{status.members}
                </p>
                <p className="text-[0.75rem] text-muted">עשו את האתגר היום</p>
              </div>
              <div className="card p-3">
                <Target size={20} className="mx-auto text-primary" />
                <p className="font-display text-[1.4rem] font-bold tabular">{Math.min(100, Math.round((status.week_xp / status.weekly_goal) * 100))}%</p>
                <p className="text-[0.75rem] text-muted">מהיעד השבועי</p>
              </div>
            </div>
          )}
          {status && (
            <div className="card p-4">
              <div className="flex items-baseline justify-between">
                <p className="font-display font-bold">היעד המשותף השבוע</p>
                <p dir="ltr" className="font-display text-[0.95rem] font-semibold tabular text-muted">
                  {status.week_xp.toLocaleString('he-IL')} / {status.weekly_goal.toLocaleString('he-IL')} XP
                </p>
              </div>
              <ProgressBar value={status.week_xp / status.weekly_goal} color="var(--primary)" className="mt-2 h-3" label="יעד שבועי" />
              <p className="mt-2 text-[0.85rem] text-muted">כל XP של כל חבר נספר. הרצף הקבוצתי גדל בכל יום שכולם עושים את האתגר.</p>
            </div>
          )}

          {/* אתגר יומי */}
          <div className="card overflow-hidden">
            <div className="flex items-center gap-3 bg-[color-mix(in_srgb,var(--t-spell)_12%,var(--surface))] p-4">
              <CalendarCheck size={26} className="text-t-spell" />
              <div className="flex-1">
                <p className="font-display text-[1.1rem] font-bold">האתגר היומי</p>
                <p className="text-[0.85rem] text-muted">5 שאלות זהות לכולם · ניסיון אחד ביום</p>
              </div>
              {!iPlayedToday ? (
                <Button size="md" onClick={() => nav(`/daily/${id}`)}>
                  {g(['שחק', 'שחקי'])}
                </Button>
              ) : (
                <Link to={`/daily/${id}`} className="font-semibold text-primary">
                  תוצאות
                </Link>
              )}
            </div>
            {daily.length > 0 && (
              <ol className="divide-y divide-line">
                {daily.map((d, i) => (
                  <li key={d.user_id} className={clsx('flex items-center gap-3 px-4 py-2.5', d.is_me && 'bg-[color-mix(in_srgb,var(--marker)_20%,transparent)]')}>
                    <span className="w-5 font-display font-bold text-muted">{i === 0 ? <Crown size={15} className="text-warning" /> : i + 1}</span>
                    <span className="flex-1 font-semibold">{d.nickname}</span>
                    <span dir="ltr" className="font-display font-bold tabular">
                      {d.correct}/{d.total}
                    </span>
                    <span className="w-10 text-end text-[0.8rem] text-muted">{Math.round(d.ms / 1000)}״</span>
                  </li>
                ))}
              </ol>
            )}
            {notYet.length > 0 && (
              <div className="border-t border-line p-4">
                <p className="text-[0.85rem] text-muted">עוד לא שיחקו היום:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {notYet.map((r) => (
                    <button key={r.user_id} type="button" onClick={() => sendNudge(r)} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-surface-2 px-3 text-[0.9rem] font-semibold">
                      {r.nickname} <Hand size={14} className="text-primary" />
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[0.75rem] text-muted">לחיצה על שם — שולחת "יאללה, נתרגל" בפיד</p>
              </div>
            )}
          </div>

          {/* אלופי הקבוצה */}
          {leaders.length > 0 && (
            <div className="card p-4">
              <p className="mb-2 font-display font-bold">אלופי הקבוצה</p>
              <div className="flex flex-wrap gap-2">
                {leaders.map(({ t, best }) => (
                  <span key={t} className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.85rem]" style={{ background: `color-mix(in srgb, ${TOPICS[t].colorVar} 14%, transparent)` }}>
                    <Crown size={13} style={{ color: TOPICS[t].colorVar }} />
                    <span className="text-muted">{TOPIC_CHAMPION[t]}:</span>
                    <b>{best.nickname}</b>
                  </span>
                ))}
              </div>
            </div>
          )}

          {essays && <GroupEssays essays={essays} />}

          <div>
            <p className="mb-2 font-display font-bold">מה קורה בקבוצה</p>
            <GroupFeed events={feed} onChange={() => void load()} />
          </div>
        </div>
      )}

      {/* ===== התקדמות ===== */}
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
                    {r.is_owner && <Crown size={15} className="text-warning" aria-label="בעלי הקבוצה" />}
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
              {!r.is_me && (
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => setDuelWith(r)} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[color-mix(in_srgb,var(--t-shib)_12%,transparent)] font-semibold">
                    <Swords size={16} /> דו-קרב
                  </button>
                  <button type="button" onClick={() => sendNudge(r)} className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-surface-2 font-semibold">
                    <Hand size={16} /> יאללה, נתרגל
                  </button>
                </div>
              )}
            </motion.li>
          ))}
          <p className="text-center text-[0.8rem] text-muted">האחוז בעיגול — כיסוי חלק א' (משוקלל לפי משקלי המבחן). מתעדכן אוטומטית אחרי תרגול.</p>
        </ul>
      )}

      {/* ===== דירוג ===== */}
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

      {/* ===== משחקים ===== */}
      {tab === 'games' && (
        <div className="mt-4 space-y-4">
          <Button className="w-full" onClick={() => nav(`/play/new?group=${group.id}`)}>
            <Plus size={19} /> משחק חי חדש לקבוצה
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
                    <span className="block font-semibold">
                      {ROOM_TOPIC_HE[r.topic] ?? r.topic}
                      {r.mode === 'survival' ? ' · הישרדות' : ''}
                    </span>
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

          {/* דו-קרבות */}
          <div className="card p-4">
            <p className="flex items-center gap-2 font-display font-bold">
              <Swords size={18} /> הדו-קרבות שלי בקבוצה
            </p>
            <p className="text-[0.85rem] text-muted">כל אחד משחק מתי שנוח לו — אותן שאלות בדיוק. פותחים דו-קרב מכרטיס של חבר בלשונית "התקדמות".</p>
            {duels.length === 0 ? (
              <p className="mt-3 text-center text-muted">עוד אין דו-קרבות.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {duels.map((d) => {
                  const done = d.my_correct != null && d.other_correct != null;
                  const win = done && (d.my_correct! > d.other_correct! || (d.my_correct === d.other_correct && d.my_ms! < d.other_ms!));
                  return (
                    <li key={d.id}>
                      <Link to={`/duel/${d.id}`} className="flex items-center gap-3 rounded-[12px] bg-surface-2 px-3 py-2.5">
                        <span className="flex-1">
                          <span className="block font-semibold">מול {d.other_nickname}</span>
                          <span className="text-[0.8rem] text-muted">
                            {d.my_correct == null ? (new Date(d.expires_at) < new Date() ? 'פג תוקף' : 'תורך לשחק') : d.other_correct == null ? 'מחכים ליריב' : win ? '🏆 ניצחת' : 'הפסד הפעם'}
                          </span>
                        </span>
                        {done && (
                          <span dir="ltr" className="font-display font-bold tabular">
                            {d.my_correct}:{d.other_correct}
                          </span>
                        )}
                        <ArrowLeft size={16} className="text-muted" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {past.length > 0 && (
            <div className="card p-4">
              <p className="font-display font-bold">תוצאות משחקים חיים</p>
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
        </div>
      )}

      {/* בחירת נושא לדו-קרב */}
      <AnimatePresence>{duelWith && <DuelDialog groupId={id} opponent={duelWith} onClose={() => setDuelWith(null)} onError={flash} />}</AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md rounded-[14px] bg-ink p-3 text-center text-bg shadow-xl" role="status">
            {toast}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

const knownPrompts = () => [...getOfficialEssayPrompts(), ...essayBank.prompts];

/** חיבורים שחברים שיתפו לביקורת (בלי הגוף — נפתח בעמוד הביקורת) */
function GroupEssays({ essays }: { essays: GroupEssayRow[] }) {
  return (
    <div>
      <p className="mb-2 font-display font-bold">חיבורים לביקורת</p>
      {essays.length === 0 ? (
        <p className="card p-4 text-[0.95rem] text-muted">
          עוד אין חיבורים לביקורת. אפשר לשתף חיבור אחרי כתיבה על זמן, או מהטיוטות{' '}
          <Link to="/essay" className="inline-flex min-h-11 items-center font-semibold text-primary">
            בעמוד החיבור
          </Link>
          .
        </p>
      ) : (
        <ul className="card divide-y divide-line">
          {essays.map((e) => (
            <li key={e.id}>
              <Link to={`/essay-review/${e.id}`} className="flex min-h-14 items-center gap-3 p-3 hover:bg-surface-2">
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-1 font-semibold">{promptLabel(e.prompt_id, knownPrompts())}</span>
                  <span className="text-[0.85rem] text-muted">
                    {e.is_mine ? 'שלך' : e.nickname} · <bdi>{e.words}</bdi> מילים ·{' '}
                    {e.reviews === 0 ? 'אין ביקורות' : e.reviews === 1 ? 'ביקורת אחת' : <><bdi>{e.reviews}</bdi> ביקורות</>}
                  </span>
                </span>
                {e.reviewed_by_me ? (
                  <span className="shrink-0 rounded-full bg-[color-mix(in_srgb,var(--correct)_14%,transparent)] px-2 py-0.5 text-[0.8rem] font-semibold text-correct">✓ ביקרת</span>
                ) : (
                  !e.is_mine && <span className="shrink-0 rounded-full bg-marker px-2 py-0.5 text-[0.8rem] font-semibold text-marker-ink">לביקורת</span>
                )}
                <ArrowLeft size={18} className="shrink-0 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DuelDialog({ groupId, opponent, onClose, onError }: { groupId: string; opponent: LeaderRow; onClose: () => void; onError: (m: string) => void }) {
  const nav = useNavigate();
  const g = useG();
  const [topic, setTopic] = useState<SharedTopic>('mixed');
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      const { questions, keys } = buildShared(topic, 10);
      const id = await createDuel(opponent.user_id, groupId, topic, questions, keys);
      nav(`/duel/${id}`);
    } catch (e) {
      onError(friendlyError(e));
      setBusy(false);
    }
  };
  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="דו-קרב חדש"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        className="safe-bottom fixed inset-x-0 bottom-0 z-50 rounded-t-[22px] bg-surface p-5 lg:inset-x-auto lg:start-1/2 lg:w-[480px] lg:-translate-x-1/2 lg:rtl:translate-x-1/2"
      >
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 font-display text-[1.2rem] font-bold">
            <Swords size={20} /> דו-קרב מול {opponent.nickname}
          </p>
          <button type="button" onClick={onClose} className="grid h-10 w-10 place-items-center rounded-full hover:bg-surface-2" aria-label="סגירה">
            <X size={20} />
          </button>
        </div>
        <p className="mt-1 text-[0.9rem] text-muted">10 שאלות בפורמט המבחן — אותן שאלות בדיוק גם ל{opponent.nickname}, עם 3 ימים לשחק.</p>
        <p className="mt-4 font-semibold">נושא</p>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup">
          {SHARED_TOPICS.map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={topic === v} onClick={() => setTopic(v)} className={clsx('min-h-11 rounded-full border-2 px-4 font-semibold', topic === v ? 'border-primary text-primary' : 'border-line')}>
              {l}
            </button>
          ))}
        </div>
        <Button className="mt-5 w-full" disabled={busy} onClick={start}>
          <Swords size={18} /> {busy ? 'מכין…' : g(['להתחיל — אני משחק ראשון', 'להתחיל — אני משחקת ראשונה'])}
        </Button>
      </motion.div>
    </>
  );
}
