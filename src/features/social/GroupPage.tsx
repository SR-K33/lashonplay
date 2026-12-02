import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { ArrowRight, Copy, Crown, Hand, Plus, Share2, Swords, X } from 'lucide-react';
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
import { Button, ProgressBar } from '@/components/ui';
import { Row, Rows } from '@/components/Row';
import { GroupFeed } from './GroupFeed';
import { groupEssays, type GroupEssayRow } from '@/social/essays';
import { essayBank, officialEssayPrompts } from '@/content';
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
  idioms: 'ניבים',
  shibbushim: 'שיבושים',
  spelling: 'כתיב',
  punctuation: 'פיסוק',
  essay: 'חיבור',
};

/** כותרת מקטע בתוך לשונית */
function H({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 font-display text-[1.15rem] font-medium">{children}</h2>;
}

/** תג "אני" בשורה */
function Me() {
  const g = useG();
  return <span className="text-[0.8rem] font-normal text-muted">({g(['אתה', 'את'])})</span>;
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
  const room = rooms[0];
  const duel = myTurnDuels[0];

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-12">
      <header className="flex h-14 items-center gap-2">
        <Link to="/friends" className="grid size-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="חזרה לחברים">
          <ArrowRight size={22} />
        </Link>
        <span className="text-[0.9rem] text-muted">קבוצת לימוד</span>
      </header>

      {/* כותרת הקבוצה */}
      <div className="border-b border-line pb-4">
        <h1 className="font-display text-[1.8rem] font-medium leading-tight">{group.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9rem] text-muted">
          {rows && (
            <span>
              <bdi>{rows.length}</bdi> חברים
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            קוד:
            <bdi dir="ltr" className="font-display text-[1.1rem] font-medium tracking-[0.18em] text-ink">
              {group.invite_code}
            </bdi>
          </span>
          <span className="inline-flex">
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
              className="grid size-11 place-items-center rounded-full text-ink hover:bg-surface-2"
              aria-label="העתקת קישור ההזמנה"
            >
              <Copy size={17} />
            </button>
            <a href={`https://wa.me/?text=${encodeURIComponent(share)}`} target="_blank" rel="noreferrer" className="grid size-11 place-items-center rounded-full text-ink hover:bg-surface-2" aria-label="שיתוף בוואטסאפ">
              <Share2 size={17} />
            </a>
          </span>
          {copied && (
            <span className="text-correct" role="status">
              הקישור הועתק
            </span>
          )}
        </div>
      </div>

      {/* משחק פתוח / דו-קרב שמחכה */}
      {(room || duel) && (
        <Rows className="mt-3">
          {room && (
            <Row
              onClick={() => (room.host_id === userId ? nav(`/room/${room.id}`) : void join(room.code))}
              lead={<span className="size-2.5 shrink-0 rounded-full bg-correct" aria-hidden />}
              title="יש משחק פתוח בקבוצה"
              sub={`${ROOM_TOPIC_HE[room.topic] ?? room.topic} · ${roomStatusLabel(room)} · ${room.players} שחקנים`}
              trail={<span className="text-[0.9rem] font-semibold">{room.host_id === userId ? 'לחדר שלך' : g(['הצטרף', 'הצטרפי'])}</span>}
            />
          )}
          {duel && (
            <Row
              to={`/duel/${duel.id}`}
              lead={<Swords size={18} className="shrink-0" aria-hidden />}
              title={duel.i_am_challenger ? 'הדו-קרב שלך מחכה לך' : `דו-קרב חדש מ־${duel.other_nickname}`}
              sub={myTurnDuels.length > 1 ? `ועוד ${myTurnDuels.length - 1}` : `${duel.total} שאלות`}
              trail={<span className="text-[0.9rem] font-semibold">{g(['שחק', 'שחקי'])}</span>}
            />
          )}
        </Rows>
      )}

      {/* לשוניות: קו תחתון, בלי שינוי גודל */}
      <div className="mt-4 grid grid-cols-4 border-b border-line" role="tablist">
        {(
          [
            ['today', 'היום'],
            ['progress', 'התקדמות'],
            ['board', 'דירוג'],
            ['games', 'משחקים'],
          ] as const
        ).map(([t, l]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={clsx('-mb-px min-h-11 border-b-2 text-[0.95rem] font-semibold transition-colors', tab === t ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink')}
          >
            {l}
          </button>
        ))}
      </div>
      {err && <p className="mt-3 text-wrong">{err}</p>}

      {/* ===== היום ===== */}
      {tab === 'today' && (
        <div className="mt-5 space-y-7">
          {status && (
            <div className="space-y-3">
              <p className="font-display text-[1.3rem] leading-snug">
                <span className="marker">
                  <bdi>{status.today_done}</bdi>
                </span>{' '}
                מתוך <bdi>{status.members}</bdi> כבר עשו היום את האתגר.{' '}
                <span className="text-muted">רצף קבוצתי: {daysLabel(status.group_streak)}.</span>
              </p>
              <div>
                <div className="flex items-baseline justify-between text-[0.85rem]">
                  <span className="font-semibold">היעד המשותף השבוע</span>
                  <bdi dir="ltr" className="tabular text-muted">
                    {status.week_xp.toLocaleString('he-IL')} / {status.weekly_goal.toLocaleString('he-IL')} XP
                  </bdi>
                </div>
                <ProgressBar value={status.week_xp / status.weekly_goal} color="var(--marker)" className="mt-1.5 h-2.5" label="יעד שבועי" />
                <p className="mt-1.5 text-[0.8rem] text-muted">כל XP של כל חבר נספר. הרצף הקבוצתי גדל בכל יום שכולם עושים את האתגר.</p>
              </div>
            </div>
          )}

          {/* אתגר יומי */}
          <section>
            <Rows>
              <Row
                to={`/daily/${id}`}
                title="האתגר היומי"
                sub="5 שאלות זהות לכולם, ניסיון אחד ביום"
                trail={<span className={clsx('text-[0.9rem] font-semibold', iPlayedToday && 'text-muted')}>{iPlayedToday ? 'תוצאות' : g(['שחק', 'שחקי'])}</span>}
              />
              {daily.map((d, i) => (
                <Row
                  key={d.user_id}
                  className={clsx(d.is_me && 'bg-marker-soft/60')}
                  lead={<span className="w-5 shrink-0 text-center font-display text-muted">{i === 0 ? <Crown size={15} className="mx-auto text-ink" aria-label="מקום ראשון" /> : i + 1}</span>}
                  title={
                    <>
                      {d.nickname} {d.is_me && <Me />}
                    </>
                  }
                  trail={
                    <span className="flex items-baseline gap-3">
                      <bdi dir="ltr" className="font-display text-[1.05rem] tabular">
                        {d.correct}/{d.total}
                      </bdi>
                      <span className="w-9 text-end text-[0.8rem] text-muted">{Math.round(d.ms / 1000)}״</span>
                    </span>
                  }
                />
              ))}
            </Rows>
            {notYet.length > 0 && (
              <div className="mt-3">
                <p className="text-[0.85rem] text-muted">עוד לא שיחקו היום:</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {notYet.map((r) => (
                    <button key={r.user_id} type="button" onClick={() => sendNudge(r)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-3.5 text-[0.9rem] font-semibold hover:bg-surface-2">
                      {r.nickname} <Hand size={14} aria-hidden />
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-[0.75rem] text-muted">לחיצה על שם שולחת "יאללה, נתרגל" בפיד</p>
              </div>
            )}
          </section>

          {leaders.length > 0 && (
            <section>
              <H>אלופי הקבוצה</H>
              <p className="text-[0.95rem] leading-relaxed">
                {leaders.map(({ t, best }, i) => (
                  <span key={t}>
                    {i > 0 && <span className="text-muted"> · </span>}
                    <span className="text-muted">{TOPIC_CHAMPION[t]}:</span> <b className="font-semibold">{best.nickname}</b>
                  </span>
                ))}
              </p>
            </section>
          )}

          {essays && <GroupEssays essays={essays} />}

          <section>
            <H>מה קורה בקבוצה</H>
            <GroupFeed events={feed} onChange={() => void load()} />
          </section>
        </div>
      )}

      {/* ===== התקדמות ===== */}
      {tab === 'progress' && (
        <div className="mt-4">
          {!byReadiness && <p className="text-center text-muted">טוען…</p>}
          <ul className="border-b border-line">
            {byReadiness?.map((r) => (
              <motion.li layout key={r.user_id} className={clsx('border-t border-line py-4', r.is_me && 'bg-marker-soft/40')}>
                <div className="flex items-start gap-3">
                  <span className="w-14 shrink-0 font-display text-[1.6rem] leading-none tabular">
                    <bdi>{r.readiness != null ? `${Math.round(r.readiness * 100)}%` : '—'}</bdi>
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-semibold">
                      {r.is_owner && <Crown size={14} aria-label="בעלי הקבוצה" />}
                      {r.nickname} {r.is_me && <Me />}
                    </p>
                    <p className="flex flex-wrap gap-x-3 text-[0.8rem] text-muted">
                      <span>{lastActive(r.last_active_at)}</span>
                      <span>רצף: {daysLabel(r.streak)}</span>
                      <span>
                        ניבים: <bdi>{r.idioms_mastered}/149</bdi>
                      </span>
                      {r.accuracy != null && (
                        <span>
                          דיוק <bdi>{Math.round(r.accuracy * 100)}%</bdi>
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-5 gap-2 ps-[4.25rem]">
                  {TOPIC_ORDER.map((t: Topic) => {
                    const v = r.topic_progress?.[t] ?? 0;
                    return (
                      <div key={t} title={`${TOPICS[t].label}: ${Math.round(v * 100)}%`}>
                        <ProgressBar value={v} className="h-1.5" label={TOPICS[t].label} />
                        <p className="mt-1 truncate text-center text-[0.7rem] text-muted">{TOPICS[t].short}</p>
                      </div>
                    );
                  })}
                </div>
                {!r.is_me && (
                  <div className="mt-3 flex gap-2 ps-[4.25rem]">
                    <button type="button" onClick={() => setDuelWith(r)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md border-[1.5px] border-ink font-semibold hover:bg-surface-2">
                      <Swords size={16} aria-hidden /> דו-קרב
                    </button>
                    <button type="button" onClick={() => sendNudge(r)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-md border border-line font-semibold hover:bg-surface-2">
                      <Hand size={16} aria-hidden /> יאללה, נתרגל
                    </button>
                  </div>
                )}
              </motion.li>
            ))}
          </ul>
          <p className="mt-3 text-center text-[0.8rem] text-muted">האחוז הוא מוכנות משוקללת לפי משקלי המבחן. מתעדכן אוטומטית אחרי תרגול.</p>
        </div>
      )}

      {/* ===== דירוג ===== */}
      {tab === 'board' && (
        <div className="mt-4">
          <div className="flex items-center justify-between gap-3">
            <H>טבלת הדירוג</H>
            <div className="inline-flex text-[0.85rem]" role="radiogroup" aria-label="תקופה">
              {(
                [
                  ['week', 'השבוע'],
                  ['all', 'מתחילת הדרך'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  onClick={() => setView(v)}
                  className={clsx('min-h-11 border-b-2 px-3 font-semibold', view === v ? 'border-ink text-ink' : 'border-transparent text-muted')}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <ol className="border-b border-line">
            {sorted?.map((r, i) => (
              <motion.li layout key={r.user_id} className={clsx('flex min-h-12 items-center gap-3 border-t border-line py-2', r.is_me && 'bg-marker-soft/60')}>
                <span className="w-7 shrink-0 text-center font-display text-[1.1rem] text-muted">{i === 0 ? <Crown size={17} className="mx-auto text-ink" aria-label="מקום ראשון" /> : i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {r.nickname} {r.is_me && <Me />}
                </span>
                <bdi dir="ltr" className="font-display text-[1.05rem] tabular">
                  {(view === 'week' ? r.week_xp : r.total_xp).toLocaleString('he-IL')} XP
                </bdi>
              </motion.li>
            ))}
          </ol>
          <p className="mt-3 text-center text-[0.8rem] text-muted">הדירוג השבועי מתאפס ביום ראשון</p>
        </div>
      )}

      {/* ===== משחקים ===== */}
      {tab === 'games' && (
        <div className="mt-4 space-y-7">
          <section>
            <Button className="w-full" onClick={() => nav(`/play/new?group=${group.id}`)}>
              <Plus size={19} /> משחק חי חדש לקבוצה
            </Button>
            <p className="mt-2 text-center text-[0.85rem] text-muted">משחק שנפתח כאן מופיע לכל חברי הקבוצה. מצטרפים בלחיצה, בלי קוד.</p>
            {rooms.length > 0 && (
              <Rows className="mt-3">
                {rooms.map((r) => (
                  <Row
                    key={r.id}
                    onClick={() => (r.host_id === userId ? nav(`/room/${r.id}`) : void join(r.code))}
                    lead={
                      <bdi dir="ltr" className="shrink-0 font-display tracking-[0.15em]">
                        {r.code}
                      </bdi>
                    }
                    title={`${ROOM_TOPIC_HE[r.topic] ?? r.topic}${r.mode === 'survival' ? ' · הישרדות' : ''}`}
                    sub={`${roomStatusLabel(r)} · ${r.players} שחקנים`}
                    trail={<span className="text-[0.9rem] font-semibold">{r.host_id === userId ? 'לחדר שלך' : 'הצטרפות'}</span>}
                  />
                ))}
              </Rows>
            )}
          </section>

          <section>
            <H>הדו-קרבות שלי בקבוצה</H>
            <p className="text-[0.85rem] text-muted">כל אחד משחק מתי שנוח לו, על אותן שאלות בדיוק. פותחים דו-קרב מהשורה של חבר בלשונית "התקדמות".</p>
            {duels.length === 0 ? (
              <p className="mt-3 border-y border-line py-4 text-center text-muted">עוד אין דו-קרבות.</p>
            ) : (
              <Rows className="mt-3">
                {duels.map((d) => {
                  const done = d.my_correct != null && d.other_correct != null;
                  const win = done && (d.my_correct! > d.other_correct! || (d.my_correct === d.other_correct && d.my_ms! < d.other_ms!));
                  return (
                    <Row
                      key={d.id}
                      to={`/duel/${d.id}`}
                      title={`מול ${d.other_nickname}`}
                      sub={d.my_correct == null ? (new Date(d.expires_at) < new Date() ? 'פג תוקף' : 'תורך לשחק') : d.other_correct == null ? 'מחכים ליריב' : win ? '🏆 ניצחון' : 'הפסד הפעם'}
                      trail={
                        done ? (
                          <bdi dir="ltr" className="font-display text-[1.05rem] tabular">
                            {d.my_correct}:{d.other_correct}
                          </bdi>
                        ) : undefined
                      }
                    />
                  );
                })}
              </Rows>
            )}
          </section>

          {past.length > 0 && (
            <section>
              <H>תוצאות משחקים חיים</H>
              <Rows>
                {past.map((gm) => {
                  const top = [...gm.room_players].sort((a, b) => b.score - a.score);
                  return (
                    <Row
                      key={gm.id}
                      title={`${ROOM_TOPIC_HE[gm.topic] ?? gm.topic} · ${new Date(gm.created_at).toLocaleDateString('he-IL')}`}
                      sub={top.map((p) => `${p.nickname} ${p.score}`).join(' · ')}
                      trail={<span className="text-[0.9rem] font-semibold">🏆 {top[0]?.nickname ?? '—'}</span>}
                    />
                  );
                })}
              </Rows>
            </section>
          )}
        </div>
      )}

      {/* בחירת נושא לדו-קרב */}
      <AnimatePresence>{duelWith && <DuelDialog groupId={id} opponent={duelWith} onClose={() => setDuelWith(null)} onError={flash} />}</AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md rounded-md bg-ink p-3 text-center text-bg" role="status">
            {toast}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

const KNOWN_PROMPTS = [...officialEssayPrompts, ...essayBank.prompts];

/** חיבורים שחברים שיתפו לביקורת (בלי הגוף — נפתח בעמוד הביקורת) */
function GroupEssays({ essays }: { essays: GroupEssayRow[] }) {
  return (
    <section>
      <H>חיבורים לביקורת</H>
      {essays.length === 0 ? (
        <p className="border-y border-line py-3 text-[0.95rem] text-muted">
          עוד אין חיבורים לביקורת. אפשר לשתף חיבור אחרי כתיבה על זמן, או מהטיוטות{' '}
          <Link to="/essay" className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4">
            בעמוד החיבור
          </Link>
          .
        </p>
      ) : (
        <Rows>
          {essays.map((e) => (
            <Row
              key={e.id}
              to={`/essay-review/${e.id}`}
              title={promptLabel(e.prompt_id, KNOWN_PROMPTS)}
              sub={
                <>
                  {e.is_mine ? 'שלך' : e.nickname} · <bdi>{e.words}</bdi> מילים ·{' '}
                  {e.reviews === 0 ? 'אין ביקורות' : e.reviews === 1 ? 'ביקורת אחת' : <><bdi>{e.reviews}</bdi> ביקורות</>}
                </>
              }
              trail={
                e.reviewed_by_me ? (
                  <span className="text-[0.8rem] font-semibold text-correct">✓ ביקרת</span>
                ) : !e.is_mine ? (
                  <span className="marker text-[0.8rem] font-semibold">לביקורת</span>
                ) : undefined
              }
            />
          ))}
        </Rows>
      )}
    </section>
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
        className="safe-bottom fixed inset-x-0 bottom-0 z-50 rounded-t-lg border-t border-line bg-surface p-5 lg:inset-x-auto lg:start-1/2 lg:w-[480px] lg:-translate-x-1/2 lg:rtl:translate-x-1/2"
      >
        <div className="flex items-center justify-between">
          <p className="font-display text-[1.3rem] font-medium">דו-קרב מול {opponent.nickname}</p>
          <button type="button" onClick={onClose} className="grid size-11 place-items-center rounded-full hover:bg-surface-2" aria-label="סגירה">
            <X size={20} />
          </button>
        </div>
        <p className="mt-1 text-[0.9rem] text-muted">10 שאלות בפורמט המבחן. אותן שאלות בדיוק גם ל{opponent.nickname}, עם 3 ימים לשחק.</p>
        <p className="mt-4 font-semibold">נושא</p>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="נושא">
          {SHARED_TOPICS.map(([v, l]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={topic === v}
              onClick={() => setTopic(v)}
              className={clsx('min-h-11 rounded-full border-[1.5px] px-4 font-semibold', topic === v ? 'border-ink bg-ink text-bg' : 'border-line hover:bg-surface-2')}
            >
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
