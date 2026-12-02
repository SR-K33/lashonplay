import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { useG } from '@/lib/gender';
import { dailyBoard, myDuels, socialEnabled, type DuelRow } from '@/social/api';
import { roomStatusLabel, useMyRooms } from '@/social/useMyRooms';
import { useSocial } from '@/social/useSocial';

/**
 * שורה אחת בבית — רק כשמשהו חברתי מחכה, ורק הדחוף ביותר:
 * חדר פעיל → דו־קרב בתורי → אתגר יומי שעוד לא שיחקתי.
 */
export function HomeSocialLine() {
  const g = useG();
  const userId = useSocial((s) => s.userId);
  const groupId = useSocial((s) => s.activeGroupId);
  const { active } = useMyRooms(20_000);
  const [dailyPending, setDailyPending] = useState(false);
  const [duel, setDuel] = useState<DuelRow | null>(null);

  useEffect(() => {
    if (!socialEnabled || !userId) return;
    let alive = true;
    const load = async () => {
      try {
        const [duels, board] = await Promise.all([myDuels(), groupId ? dailyBoard(groupId) : Promise.resolve([])]);
        if (!alive) return;
        setDuel(duels.find((d) => d.my_correct == null && new Date(d.expires_at) > new Date()) ?? null);
        setDailyPending(!!groupId && !board.some((b) => b.is_me));
      } catch {
        /* שקט — השורה פשוט לא מופיעה */
      }
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [userId, groupId]);

  const room = active[0];
  let line: { to: string; title: string; sub: string } | null = null;
  if (room)
    line = {
      to: `/room/${room.id}`,
      title: room.isHost ? `פתחת חדר ${room.code}` : `${g(['אתה בחדר', 'את בחדר'])} ${room.code}`,
      sub: `${roomStatusLabel(room)}, ${room.players} שחקנים`,
    };
  else if (duel)
    line = {
      to: `/duel/${duel.id}`,
      title: duel.i_am_challenger ? 'הדו־קרב שלך מחכה לך' : `דו־קרב חדש מ־${duel.other_nickname}`,
      sub: `${duel.total} שאלות`,
    };
  else if (dailyPending && groupId) line = { to: `/daily/${groupId}`, title: 'האתגר היומי של הקבוצה מחכה', sub: '5 שאלות' };

  if (!line) return null;
  return (
    <Link to={line.to} className="flex min-h-11 items-center gap-2.5 text-ink">
      <span className="size-2 shrink-0 rounded-full bg-marker ring-1 ring-[#d9b91f]" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-[0.9rem] font-semibold">
        {line.title}
        <span className="ms-1.5 text-[0.8rem] font-normal text-muted">{line.sub}</span>
      </span>
      <ChevronLeft size={16} className="shrink-0 text-muted" aria-hidden />
    </Link>
  );
}
