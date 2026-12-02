import { useState } from 'react';
import { Link } from 'react-router';
import clsx from 'clsx';
import { Crown } from 'lucide-react';
import { useG } from '@/lib/gender';
import { friendlyError, hostControl, type MyRoom } from '@/social/api';
import { ROOM_TOPIC_HE, roomStatusLabel, useMyRooms } from '@/social/useMyRooms';
import { Row, Rows } from '@/components/Row';

/** רשימת "החדרים שלי" — בלשונית חברים */
export function MyRoomsSection() {
  const g = useG();
  const { rooms, active, finished, reload } = useMyRooms();
  const [err, setErr] = useState<string | null>(null);
  if (!rooms || rooms.length === 0) return null;

  const close = async (r: MyRoom) => {
    try {
      await hostControl(r.id, 'finish');
      await reload();
    } catch (e) {
      setErr(friendlyError(e));
    }
  };

  return (
    <section aria-labelledby="my-rooms">
      <h2 id="my-rooms" className="mb-2 font-display text-[1.25rem] font-medium">
        החדרים שלי
      </h2>
      {err && <p className="mb-2 text-wrong">{err}</p>}
      <Rows>
        {active.map((r) => (
          <div key={r.id} className="flex min-h-12 items-center gap-3 border-t border-line py-2">
            <bdi dir="ltr" className="shrink-0 font-display text-[1.1rem] tracking-[0.15em]">
              {r.code}
            </bdi>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 truncate text-[0.95rem] font-semibold">
                {r.isHost && <Crown size={14} aria-label={g(['אתה המארח', 'את המארחת'])} />}
                {ROOM_TOPIC_HE[r.topic] ?? r.topic} · {r.question_count} שאלות
              </p>
              <p className="flex items-center gap-2 text-[0.8rem] text-muted">
                <span aria-hidden className={clsx('inline-block size-2 rounded-full', r.status === 'lobby' ? 'bg-warning' : 'bg-correct')} />
                {roomStatusLabel(r)} · {r.players} שחקנים
              </p>
            </div>
            {r.isHost && (
              <button type="button" onClick={() => close(r)} className="min-h-11 rounded-md px-3 text-[0.85rem] font-semibold text-muted hover:bg-surface-2">
                {g(['סגור', 'סגרי'])}
              </button>
            )}
            <Link to={`/room/${r.id}`} className="inline-flex min-h-11 items-center rounded-md bg-ink px-4 text-[0.9rem] font-semibold text-bg">
              כניסה
            </Link>
          </div>
        ))}
        {finished.slice(0, 3).map((r) => (
          <Row
            key={r.id}
            to={`/room/${r.id}`}
            title={
              <>
                <bdi dir="ltr">{r.code}</bdi> · {ROOM_TOPIC_HE[r.topic] ?? r.topic}
              </>
            }
            sub={`הסתיים · ${r.players} שחקנים`}
            trail={<span className="text-[0.9rem] font-semibold">לתוצאות</span>}
          />
        ))}
      </Rows>
    </section>
  );
}
