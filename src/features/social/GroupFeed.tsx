import clsx from 'clsx';
import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Link } from 'react-router';
import { SmilePlus } from 'lucide-react';
import { REACTIONS, react, type FeedEvent } from '@/social/api';
import { useSocial } from '@/social/useSocial';

/** מספר מודגש בטוש בתוך שורת אירוע */
function Num({ children }: { children: ReactNode }) {
  return (
    <span className="marker font-semibold">
      <bdi>{children}</bdi>
    </span>
  );
}

/**
 * ניסוח אירוע (פועל בנוסח נייטרלי — לא יודעים מגדר של אחרים).
 * `moment` — הישג גדול (רצף, מוכנות) שמוצג באות גדולה.
 */
function describe(e: FeedEvent): { text: ReactNode; moment?: ReactNode } {
  const p = e.payload;
  const who = <b className="font-semibold">{e.nickname}</b>;
  switch (e.kind) {
    case 'joined':
      return { text: <>הצטרפות חדשה לקבוצה: {who} 👋</> };
    case 'idioms':
      return { text: <>{who}: כבר <Num>{String(p.count)}</Num> ניבים בשליטה</> };
    case 'streak':
      return { text: <>{who} ברצף תרגול</>, moment: <>{String(p.days)} ימים ברצף</> };
    case 'readiness':
      return { text: <>{who}: מוכנות למבחן</>, moment: <bdi>{String(p.pct)}%</bdi> };
    case 'daily':
      return { text: <>{who}: האתגר היומי הושלם, <Num>{`${String(p.correct)}/${String(p.total)}`}</Num></> };
    case 'duel':
      return { text: <>{who}: ניצחון בדו-קרב מול {String(p.loser)} (<bdi>{String(p.score)}</bdi>)</> };
    case 'room_win':
      return { text: <>{who}: ניצחון במשחק החי{p.mode === 'survival' ? ' (הישרדות)' : ''} עם <Num>{`${String(p.score)} נק׳`}</Num></> };
    case 'nudge':
      return { text: <>{who} ל{String(p.to_nickname)}: יאללה, נתרגל! 💪</> };
    case 'essay':
      return {
        text: (
          <>
            {who}: חיבור חדש לביקורת (<bdi>{String(p.words)}</bdi> מילים).{' '}
            <Link to={`/essay-review/${String(p.share_id)}`} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
              לקריאה
            </Link>
          </>
        ),
      };
    default:
      return { text: who };
  }
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function dayLabel(iso: string): string {
  const k = dayKey(new Date(iso));
  if (k === dayKey(new Date())) return 'היום';
  if (k === dayKey(new Date(Date.now() - 86_400_000))) return 'אתמול';
  return new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'long' });
}

function time(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'עכשיו';
  if (m < 60) return `לפני ${m} דק׳`;
  return new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
}

export function GroupFeed({ events, onChange }: { events: FeedEvent[]; onChange: () => void }) {
  const me = useSocial((s) => s.userId);
  const shown = events.filter((e) => !(e.kind === 'room_win' && !(Number(e.payload.score) > 0)));
  if (!shown.length) return <p className="border-y border-line py-6 text-center text-muted">עוד אין פעילות. ההישגים של הקבוצה יופיעו כאן.</p>;

  const days: { label: string; items: FeedEvent[] }[] = [];
  for (const e of shown) {
    const label = dayLabel(e.created_at);
    const last = days.at(-1);
    if (last && last.label === label) last.items.push(e);
    else days.push({ label, items: [e] });
  }

  return (
    <div className="space-y-5">
      {days.map((d) => (
        <section key={d.label}>
          <h3 className="mb-1 text-[0.8rem] font-semibold text-muted">{d.label}</h3>
          <ul className="border-b border-line">
            {d.items.map((e) => (
              <FeedItem key={e.id} e={e} mine={e.user_id === me} onChange={onChange} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function FeedItem({ e, mine, onChange }: { e: FeedEvent; mine: boolean; onChange: () => void }) {
  const [tray, setTray] = useState(false);
  const [burst, setBurst] = useState<{ r: string; n: number } | null>(null);
  const d = describe(e);
  const counted = REACTIONS.filter((r) => (e.reactions[r] ?? 0) > 0);

  async function tap(r: string) {
    setTray(false);
    setBurst((b) => ({ r, n: (b?.n ?? 0) + 1 }));
    await react(e.id, r).catch(() => undefined);
    onChange();
  }

  return (
    <li className="flex gap-3 border-t border-line py-3">
      <span
        aria-hidden
        className={clsx(
          'grid size-9 shrink-0 place-items-center rounded-full font-display text-[1.05rem]',
          mine ? 'bg-ink text-bg' : 'border-[1.5px] border-ink text-ink',
        )}
      >
        {e.nickname.trim().charAt(0) || '?'}
      </span>
      <div className="min-w-0 flex-1">
        <p className="leading-relaxed">{d.text}</p>
        {d.moment && <p className="font-display text-[28px] font-medium leading-tight">{d.moment}</p>}
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="me-1 text-[0.78rem] text-muted">{time(e.created_at)}</span>
          {counted.map((r) => (
            <ReactionPill key={r} r={r} n={e.reactions[r] ?? 0} mine={e.mine.includes(r)} burst={burst?.r === r ? burst.n : 0} onTap={() => void tap(r)} />
          ))}
          <button
            type="button"
            onClick={() => setTray((t) => !t)}
            aria-expanded={tray}
            aria-label="הוספת תגובה"
            className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <SmilePlus size={18} aria-hidden />
          </button>
        </div>
        <AnimatePresence>
          {tray && (
            <motion.div
              role="group"
              aria-label="בחירת תגובה"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="mt-1 inline-flex gap-1 rounded-full border border-line bg-surface p-1"
            >
              {REACTIONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void tap(r)}
                  aria-label={`להגיב ${r}`}
                  className={clsx('grid size-11 place-items-center rounded-full text-[1.3rem] transition-transform hover:scale-110', e.mine.includes(r) && 'bg-marker-soft')}
                >
                  {r}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </li>
  );
}

/** גלולת תגובה: קופצת בלחיצה, והאימוג'י עף למעלה ונעלם (בלי תנועה כש-reduced motion) */
function ReactionPill({ r, n, mine, burst, onTap }: { r: string; n: number; mine: boolean; burst: number; onTap: () => void }) {
  const still = useReducedMotion();
  const pop = !still && burst > 0;
  return (
    <motion.button
      type="button"
      onClick={onTap}
      aria-pressed={mine}
      aria-label={`תגובה ${r}${n ? `, ${n}` : ''}`}
      animate={pop ? { scale: [1, 1.28, 1] } : { scale: 1 }}
      transition={{ duration: 0.35, times: [0, 0.35, 1], ease: 'easeOut' }}
      className={clsx(
        'relative inline-flex min-h-11 items-center gap-1 rounded-full border px-2.5 text-[0.95rem]',
        mine ? 'border-ink bg-marker-soft text-marker-ink' : 'border-line hover:bg-surface-2',
      )}
    >
      {r}
      {n > 0 && <span className="text-[0.8rem] font-semibold tabular">{n}</span>}
      <AnimatePresence>
        {pop && (
          <motion.span
            key={burst}
            aria-hidden
            className="pointer-events-none absolute start-2 top-0 text-[1.1rem]"
            initial={{ y: 0, opacity: 1 }}
            animate={{ y: -40, opacity: 0 }}
            transition={{ duration: 0.75, ease: 'easeOut' }}
          >
            {r}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
