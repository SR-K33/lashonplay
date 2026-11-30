import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { Check, Copy, Crown, Share2, Users, X } from 'lucide-react';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import {
  fetchPlayers,
  fetchQuestion,
  fetchRoom,
  friendlyError,
  getKey,
  hostControl,
  serverSkewMs,
  submitAnswer,
  subscribeRoom,
  unsubscribe,
  type Room,
  type RoomPlayer,
  type RoomQuestion,
} from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { Button, Ring } from '@/components/ui';

const OPTION_COLORS = ['var(--t-shib)', 'var(--t-essay)', 'var(--t-spell)', 'var(--t-punct)'];

export function RoomPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const g = useG();
  const me = useSocial((s) => s.userId);
  const addXp = useProgress((s) => s.addXp);

  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [question, setQuestion] = useState<{ idx: number; q: RoomQuestion } | null>(null);
  const [mine, setMine] = useState<{ idx: number; choice: string; result?: { is_correct: boolean; points: number } } | null>(null);
  const [key, setKey] = useState<{ idx: number; correct: string; text?: string | null; idiom?: string | null } | null>(null);
  const [skew, setSkew] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const revealedFor = useRef(-1);
  const xpAwarded = useRef(false);

  const isHost = !!room && room.host_id === me;

  const refresh = useCallback(async () => {
    try {
      const [r, ps] = await Promise.all([fetchRoom(id), fetchPlayers(id)]);
      setRoom(r);
      setPlayers(ps);
    } catch (e) {
      setErr(friendlyError(e));
    }
  }, [id]);

  // טעינה, האזנה בזמן אמת + רענון גיבוי
  useEffect(() => {
    if (!me) {
      nav('/friends', { replace: true });
      return;
    }
    void refresh();
    void serverSkewMs().then(setSkew);
    let t: ReturnType<typeof setTimeout> | undefined;
    const ch = subscribeRoom(id, () => {
      clearTimeout(t);
      t = setTimeout(() => void refresh(), 120);
    });
    const poll = setInterval(() => void refresh(), 3000);
    return () => {
      unsubscribe(ch);
      clearInterval(poll);
      clearTimeout(t);
    };
  }, [id, me, nav, refresh]);

  // שאלה נוכחית
  useEffect(() => {
    if (!room || room.current_index < 0 || room.status === 'lobby') return;
    const idx = room.current_index;
    if (question?.idx === idx) return;
    fetchQuestion(room.id, idx)
      .then((q) => setQuestion({ idx, q }))
      .catch((e) => setErr(friendlyError(e)));
  }, [room, question?.idx]);

  // חשיפת תשובה
  useEffect(() => {
    if (!room || !(room.status === 'reveal' || room.status === 'finished') || room.current_index < 0) return;
    const idx = room.current_index;
    if (key?.idx === idx) return;
    getKey(room.id, idx)
      .then((k) => setKey({ idx, correct: k.correct_id, text: k.explanation?.text, idiom: k.explanation?.idiom }))
      .catch(() => undefined);
  }, [room, key?.idx]);

  // שעון
  useEffect(() => {
    if (room?.status !== 'question') return;
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, [room?.status]);

  const timeLeft =
    room?.status === 'question' && room.question_started_at
      ? Math.max(0, room.question_seconds - (now + skew - new Date(room.question_started_at).getTime()) / 1000)
      : 0;
  const answeredCount = room ? players.filter((p) => p.last_answered_idx === room.current_index).length : 0;

  // המארח חושף כשנגמר הזמן או כשכולם ענו
  useEffect(() => {
    if (!isHost || !room || room.status !== 'question') return;
    if (revealedFor.current === room.current_index) return;
    if (timeLeft <= 0 || (players.length > 0 && answeredCount >= players.length)) {
      revealedFor.current = room.current_index;
      void hostControl(room.id, 'reveal').then(refresh);
    }
  }, [isHost, room, timeLeft, answeredCount, players.length, refresh]);

  // XP מקומי בסיום
  useEffect(() => {
    if (room?.status !== 'finished' || xpAwarded.current) return;
    const mePlayer = players.find((p) => p.user_id === me);
    if (!mePlayer) return;
    xpAwarded.current = true;
    addXp(10 + mePlayer.correct_count * 8);
  }, [room?.status, players, me, addXp]);

  const answer = async (choice: string) => {
    if (!room || mine?.idx === room.current_index) return;
    const idx = room.current_index;
    setMine({ idx, choice });
    try {
      const result = await submitAnswer(room.id, idx, choice);
      setMine({ idx, choice, result });
    } catch (e) {
      setErr(friendlyError(e));
    }
  };

  const control = async (action: 'start' | 'reveal' | 'finish', idx?: number) => {
    try {
      await hostControl(id, action, idx);
      await refresh();
    } catch (e) {
      setErr(friendlyError(e));
    }
  };

  if (!room) {
    return <div className="grid min-h-dvh place-items-center text-muted">{err ?? 'טוען חדר…'}</div>;
  }

  const ranked = [...players].sort((a, b) => b.score - a.score);
  const myResult = mine && mine.idx === room.current_index ? mine : null;

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-10">
      <header className="flex h-14 items-center justify-between">
        <button type="button" onClick={() => nav('/friends')} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה מהחדר">
          <X size={22} />
        </button>
        <span className="text-center font-display font-semibold leading-tight">
          {room.status === 'lobby' ? 'לובי' : room.status === 'finished' ? 'תוצאות' : `שאלה ${room.current_index + 1}/${room.question_count}`}
          <span className="block text-[0.75rem] font-normal text-muted">
            {isHost ? 'החדר שלך' : 'חדר'} <bdi dir="ltr">{room.code}</bdi>
          </span>
        </span>
        <span className="inline-flex items-center gap-1 text-muted">
          <Users size={17} /> {players.length}
        </span>
      </header>
      {err && <p className="mb-2 rounded-[10px] bg-wrong-soft p-2 text-center text-wrong">{err}</p>}

      {/* ===== לובי ===== */}
      {room.status === 'lobby' && (
        <div>
          <div className="card mt-2 p-6 text-center">
            <p className="text-muted">קוד החדר</p>
            <p dir="ltr" className="mt-1 font-display text-[3rem] font-bold tracking-[0.25em]">
              <span className="marker">{room.code}</span>
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(room.code);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  } catch {
                    /* */
                  }
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface-2 px-4 font-semibold"
              >
                <Copy size={16} /> {copied ? 'הועתק' : 'העתקה'}
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`בואו לשחק ב-LashonPlay! קוד החדר: ${room.code}`)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface-2 px-4 font-semibold"
              >
                <Share2 size={16} /> וואטסאפ
              </a>
            </div>
            <p className="mt-3 text-[0.9rem] text-muted">
              החברים נכנסים ל"חברים" ← "קוד חדר" · {room.question_count} שאלות · {room.question_seconds} שניות לשאלה
            </p>
          </div>
          <p className="mt-5 font-display font-semibold">מי כבר כאן</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            <AnimatePresence>
              {players.map((p) => (
                <motion.li key={p.user_id} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={clsx('rounded-full px-4 py-2 font-semibold', p.user_id === me ? 'bg-marker text-marker-ink' : 'bg-surface-2')}>
                  {p.user_id === room.host_id && <Crown size={14} className="me-1 inline" />}
                  {p.nickname}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {isHost ? (
            <Button className="mt-8 w-full" onClick={() => control('start', 0)}>
              {g(['התחל משחק', 'התחילי משחק'])}
            </Button>
          ) : (
            <p className="mt-8 text-center text-muted">מחכים שהמארח יתחיל…</p>
          )}
        </div>
      )}

      {/* ===== שאלה / חשיפה ===== */}
      {(room.status === 'question' || room.status === 'reveal') && question && question.idx === room.current_index && (
        <div>
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[0.9rem] text-muted">
              ענו:{' '}
              <bdi dir="ltr">
                {answeredCount}/{players.length}
              </bdi>
            </span>
            {room.status === 'question' && (
              <Ring value={timeLeft / room.question_seconds} size={52} stroke={6} color={timeLeft < 5 ? 'var(--wrong)' : 'var(--primary)'}>
                <span className="font-display font-bold tabular">{Math.ceil(timeLeft)}</span>
              </Ring>
            )}
          </div>
          <h1 className="mt-2 font-display text-[1.3rem] font-bold">{question.q.prompt}</h1>
          {question.q.stem && <div className="card mt-3 px-5 py-4 text-center font-display text-[1.35rem] font-semibold">{question.q.stem}</div>}
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {question.q.options.map((o, i) => {
              const revealed = room.status === 'reveal' && key?.idx === room.current_index;
              const isCorrect = revealed && o.id === key!.correct;
              const isMine = myResult?.choice === o.id;
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    disabled={room.status !== 'question' || !!myResult}
                    onClick={() => answer(o.id)}
                    className={clsx(
                      'relative flex min-h-16 w-full items-center gap-3 rounded-[14px] border-2 px-4 py-3 text-start text-[1.05rem] font-semibold transition-all',
                      !revealed && !isMine && 'border-transparent text-white dark:text-bg',
                      !revealed && isMine && 'border-ink ring-4 ring-[color-mix(in_srgb,var(--ink)_25%,transparent)]',
                      !revealed && myResult && !isMine && 'opacity-50',
                      revealed && isCorrect && 'border-correct bg-correct-soft',
                      revealed && !isCorrect && 'border-line bg-surface opacity-55',
                    )}
                    style={!revealed ? { background: OPTION_COLORS[i % 4], color: isMine ? undefined : undefined } : undefined}
                  >
                    {revealed && isCorrect && <Check size={20} className="text-correct" />}
                    <span className={clsx(!revealed && 'text-white drop-shadow-sm', revealed && isCorrect && 'marker')}>{o.text}</span>
                    {revealed && isMine && <span className="ms-auto text-[0.85rem] text-muted">התשובה שלך</span>}
                  </button>
                </li>
              );
            })}
          </ul>

          {room.status === 'question' && myResult && (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-5 text-center font-display text-[1.1rem] font-semibold text-muted">
              התשובה נשלחה — מחכים לשאר…
            </motion.p>
          )}

          {room.status === 'reveal' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-5 space-y-3">
              <p className={clsx('text-center font-display text-[1.6rem] font-bold', myResult?.result?.is_correct ? 'text-correct' : 'text-wrong')}>
                {!myResult ? 'לא הספקת לענות' : myResult.result?.is_correct ? <span dir="ltr">+{myResult.result.points}</span> : 'לא הפעם'}
              </p>
              {key?.text && (
                <p className="card p-4 text-[0.98rem]">
                  {key.idiom && <b>{key.idiom}: </b>}
                  {key.text}
                </p>
              )}
              <MiniBoard players={ranked} me={me} />
              {isHost && (
                <Button className="w-full" onClick={() => (room.current_index + 1 >= room.question_count ? control('finish') : control('start', room.current_index + 1))}>
                  {room.current_index + 1 >= room.question_count ? 'לתוצאות' : 'השאלה הבאה'}
                </Button>
              )}
              {!isHost && <p className="text-center text-muted">המארח יעביר לשאלה הבאה…</p>}
            </motion.div>
          )}
        </div>
      )}

      {/* ===== סיום ===== */}
      {room.status === 'finished' && <Podium players={ranked} me={me} questionCount={room.question_count} onBack={() => nav('/friends')} />}
    </div>
  );
}

function MiniBoard({ players, me }: { players: RoomPlayer[]; me: string | null }) {
  return (
    <ol className="card divide-y divide-line">
      {players.slice(0, 5).map((p, i) => (
        <motion.li layout key={p.user_id} className={clsx('flex items-center gap-3 px-4 py-2.5', p.user_id === me && 'bg-[color-mix(in_srgb,var(--marker)_22%,transparent)]')}>
          <span className="w-6 font-display font-bold text-muted">{i + 1}</span>
          <span className="flex-1 font-semibold">{p.nickname}</span>
          <span dir="ltr" className="font-display font-bold tabular">
            {p.score}
          </span>
        </motion.li>
      ))}
    </ol>
  );
}

function Podium({ players, me, questionCount, onBack }: { players: RoomPlayer[]; me: string | null; questionCount: number; onBack: () => void }) {
  const order = [players[1], players[0], players[2]];
  const heights = ['h-24', 'h-32', 'h-16'];
  const medals = ['🥈', '🥇', '🥉'];
  return (
    <div className="mt-4">
      <h1 className="text-center font-display text-[1.8rem] font-bold">התוצאות</h1>
      <div className="mt-8 grid grid-cols-3 items-end gap-2" dir="ltr">
        {order.map((p, i) =>
          p ? (
            <motion.div key={p.user_id} initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: [0.3, 0.6, 0][i], type: 'spring', stiffness: 200, damping: 20 }} className="text-center">
              <p className="text-[1.8rem]">{medals[i]}</p>
              <p className="truncate font-display font-bold" dir="rtl">
                {p.nickname}
              </p>
              <p className="font-display text-[0.9rem] text-muted tabular">{p.score}</p>
              <div className={clsx('mt-2 rounded-t-[14px]', heights[i], i === 1 ? 'bg-marker' : 'bg-surface-2')} />
            </motion.div>
          ) : (
            <div key={i} />
          ),
        )}
      </div>
      <ol className="card mt-6 divide-y divide-line">
        {players.map((p, i) => (
          <li key={p.user_id} className={clsx('flex items-center gap-3 px-4 py-3', p.user_id === me && 'bg-[color-mix(in_srgb,var(--marker)_22%,transparent)]')}>
            <span className="w-6 font-display font-bold text-muted">{i + 1}</span>
            <span className="flex-1 font-semibold">{p.nickname}</span>
            <span className="text-[0.85rem] text-muted">
              <bdi>
                {p.correct_count}/{questionCount}
              </bdi>{' '}
              נכונות
            </span>
            <span dir="ltr" className="w-14 text-end font-display font-bold tabular">
              {p.score}
            </span>
          </li>
        ))}
      </ol>
      <Button className="mt-6 w-full" onClick={onBack}>
        חזרה לחברים
      </Button>
    </div>
  );
}
