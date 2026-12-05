import { Link } from 'react-router';
import clsx from 'clsx';
import { ArrowLeft, Crown, DoorOpen, Gamepad2, Trophy, Users } from 'lucide-react';
import { useState } from 'react';
import { useG } from '@/lib/gender';
import { friendlyError, hostControl, type MyRoom } from '@/social/api';
import { ROOM_TOPIC_HE, roomStatusLabel, useMyRooms } from '@/social/useMyRooms';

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
    <section className="mt-4" aria-label="החדרים שלי">
      <h2 className="mb-2 font-display text-[1.05rem] font-bold">החדרים שלי</h2>
      {err && <p className="mb-2 text-wrong">{err}</p>}
      <ul className="space-y-2">
        {active.map((r) => (
          <li key={r.id} className="card flex flex-wrap items-center gap-3 p-3">
            <span dir="ltr" className="rounded-[10px] bg-marker px-2.5 py-1 font-display text-[1.1rem] font-bold tracking-[0.15em] text-marker-ink">
              {r.code}
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 font-semibold">
                {r.isHost && <Crown size={14} className="text-warning" aria-label={g(['אתה המארח', 'את המארחת'])} />}
                {ROOM_TOPIC_HE[r.topic] ?? r.topic} · {r.question_count} שאלות
              </p>
              <p className="flex items-center gap-2 text-[0.85rem] text-muted">
                <span className={clsx('inline-block h-2 w-2 rounded-full', r.status === 'lobby' ? 'bg-warning' : 'bg-correct')} />
                {roomStatusLabel(r)}
                <span className="inline-flex items-center gap-0.5">
                  <Users size={12} /> {r.players}
                </span>
              </p>
            </div>
            <div className="flex gap-2">
              {r.isHost && (
                <button type="button" onClick={() => close(r)} className="min-h-10 rounded-full px-3 text-[0.85rem] font-semibold text-muted hover:bg-surface-2">
                  {g(['סגור', 'סגרי'])}
                </button>
              )}
              <Link to={`/room/${r.id}`} className="inline-flex min-h-10 items-center gap-1 rounded-full bg-primary px-4 text-[0.9rem] font-semibold text-primary-ink">
                <DoorOpen size={16} /> כניסה
              </Link>
            </div>
          </li>
        ))}
        {finished.slice(0, 3).map((r) => (
          <li key={r.id}>
            <Link to={`/room/${r.id}`} className="flex items-center gap-3 rounded-[14px] bg-surface-2 px-3 py-2.5 text-[0.9rem]">
              <Trophy size={16} className="text-muted" />
              <span className="flex-1">
                <bdi dir="ltr" className="font-semibold">
                  {r.code}
                </bdi>{' '}
                · {ROOM_TOPIC_HE[r.topic] ?? r.topic} · הסתיים · {r.players} שחקנים
              </span>
              <span className="font-semibold text-primary">לתוצאות</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** באנר בדף הבית כשיש חדר פעיל */
export function ActiveRoomBanner() {
  const g = useG();
  const { active } = useMyRooms(20_000);
  const r = active[0];
  if (!r) return null;
  return (
    <Link
      to={`/room/${r.id}`}
      className="mb-4 flex items-center gap-3 rounded-[18px] border-2 border-[var(--t-punct)] bg-[color-mix(in_srgb,var(--t-punct)_12%,var(--surface))] p-4"
    >
      <Gamepad2 size={26} style={{ color: 'var(--t-punct)' }} />
      <span className="flex-1">
        <span className="block font-display font-bold">
          {r.isHost ? 'פתחת חדר' : g(['אתה בחדר', 'את בחדר'])} <bdi dir="ltr">{r.code}</bdi>
        </span>
        <span className="text-[0.85rem] text-muted">
          {roomStatusLabel(r)} · {r.players} שחקנים
        </span>
      </span>
      <span className="inline-flex items-center gap-1 font-semibold text-primary">
        חזרה לחדר <ArrowLeft size={16} />
      </span>
    </Link>
  );
}
