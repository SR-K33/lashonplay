import clsx from 'clsx';
import { motion } from 'motion/react';
import { Link } from 'react-router';
import { BookOpenCheck, CalendarCheck, Flame, Hand, NotebookPen, Swords, Target, Trophy, UserPlus } from 'lucide-react';
import { REACTIONS, react, type FeedEvent } from '@/social/api';

/** ניסוח אירוע בעברית (פועל בנוסח נייטרלי — לא יודעים מגדר של אחרים) */
function describe(e: FeedEvent): { icon: React.ReactNode; text: React.ReactNode; color: string } {
  const p = e.payload;
  const who = <b>{e.nickname}</b>;
  switch (e.kind) {
    case 'joined':
      return { icon: <UserPlus size={18} />, text: <>הצטרפות חדשה לקבוצה: {who} 👋</>, color: 'var(--primary)' };
    case 'idioms':
      return { icon: <BookOpenCheck size={18} />, text: <>{who}: כבר {String(p.count)} ניבים בשליטה</>, color: 'var(--t-idiom)' };
    case 'streak':
      return { icon: <Flame size={18} />, text: <>{who} ברצף של {String(p.days)} ימי תרגול</>, color: '#ff7a1a' };
    case 'readiness':
      return { icon: <Target size={18} />, text: <>{who}: <bdi>{String(p.pct)}%</bdi> מוכנות למבחן</>, color: 'var(--correct)' };
    case 'daily':
      return { icon: <CalendarCheck size={18} />, text: <>{who}: האתגר היומי הושלם — <bdi>{String(p.correct)}/{String(p.total)}</bdi></>, color: 'var(--t-spell)' };
    case 'duel':
      return { icon: <Swords size={18} />, text: <>{who}: ניצחון בדו-קרב מול {String(p.loser)} (<bdi>{String(p.score)}</bdi>)</>, color: 'var(--t-shib)' };
    case 'room_win':
      return { icon: <Trophy size={18} />, text: <>{who}: ניצחון במשחק החי{p.mode === 'survival' ? ' (הישרדות)' : ''} עם {String(p.score)} נק׳</>, color: 'var(--t-punct)' };
    case 'nudge':
      return { icon: <Hand size={18} />, text: <>{who} ל{String(p.to_nickname)}: יאללה, נתרגל! 💪</>, color: 'var(--t-essay)' };
    case 'essay':
      return {
        icon: <NotebookPen size={18} />,
        text: (
          <>
            {who}: חיבור חדש לביקורת (<bdi>{String(p.words)}</bdi> מילים) ·{' '}
            <Link to={`/essay-review/${String(p.share_id)}`} className="inline-flex min-h-11 items-center font-semibold text-primary underline-offset-2 hover:underline">
              לקריאה
            </Link>
          </>
        ),
        color: 'var(--t-essay)',
      };
    default:
      return { icon: null, text: who, color: 'var(--ink-muted)' };
  }
}

function ago(iso: string): string {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'עכשיו';
  if (m < 60) return `לפני ${m} דק׳`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'לפני שעה' : `לפני ${h} שעות`;
  const d = Math.round(h / 24);
  return d === 1 ? 'אתמול' : `לפני ${d} ימים`;
}

export function GroupFeed({ events, onChange }: { events: FeedEvent[]; onChange: () => void }) {
  if (!events.length) return <p className="card p-5 text-center text-muted">עוד אין פעילות. תרגלו — וההישגים יופיעו כאן.</p>;
  return (
    <ul className="space-y-2">
      {events.filter((e) => !(e.kind === 'room_win' && !(Number(e.payload.score) > 0))).map((e) => {
        const d = describe(e);
        return (
          <motion.li layout key={e.id} className="card p-3">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${d.color} 15%, transparent)`, color: d.color }}>
                {d.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="leading-snug">{d.text}</p>
                <p className="text-[0.8rem] text-muted">{ago(e.created_at)}</p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 ps-12">
              {REACTIONS.map((r) => {
                const n = e.reactions[r] ?? 0;
                const mine = e.mine.includes(r);
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={async () => {
                      await react(e.id, r).catch(() => undefined);
                      onChange();
                    }}
                    aria-pressed={mine}
                    aria-label={`תגובה ${r}`}
                    className={clsx(
                      'inline-flex min-h-8 items-center gap-1 rounded-full border px-2 text-[0.9rem] transition-colors',
                      mine ? 'border-primary bg-[color-mix(in_srgb,var(--primary)_12%,transparent)]' : 'border-line bg-surface hover:bg-surface-2',
                      !n && !mine && 'opacity-60',
                    )}
                  >
                    {r}
                    {n > 0 && <span className="text-[0.8rem] font-semibold tabular">{n}</span>}
                  </button>
                );
              })}
            </div>
          </motion.li>
        );
      })}
    </ul>
  );
}
