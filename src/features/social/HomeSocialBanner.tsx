import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, CalendarCheck, Swords } from 'lucide-react';
import { useG } from '@/lib/gender';
import { dailyBoard, myDuels, socialEnabled, type DuelRow } from '@/social/api';
import { useSocial } from '@/social/useSocial';

/** בדף הבית: תזכורת לאתגר היומי של הקבוצה ולדו-קרב שמחכה */
export function HomeSocialBanner() {
  const g = useG();
  const userId = useSocial((s) => s.userId);
  const groupId = useSocial((s) => s.activeGroupId);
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
        /* שקט */
      }
    };
    void load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [userId, groupId]);

  if (!dailyPending && !duel) return null;
  return (
    <div className="mb-3 space-y-2">
      {dailyPending && groupId && (
        <Link to={`/daily/${groupId}`} className="flex items-center gap-3 rounded-[16px] border-2 border-[var(--t-spell)] bg-[color-mix(in_srgb,var(--t-spell)_10%,var(--surface))] px-3.5 py-2.5">
          <CalendarCheck size={22} className="text-t-spell" />
          <span className="flex-1">
            <span className="block font-display font-bold leading-tight">אתגר יומי בקבוצה מחכה</span>
            <span className="text-[0.8rem] text-muted">5 שאלות · דקה-שתיים</span>
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-primary">
            {g(['שחק', 'שחקי'])} <ArrowLeft size={16} />
          </span>
        </Link>
      )}
      {duel && (
        <Link to={`/duel/${duel.id}`} className="flex items-center gap-3 rounded-[16px] border-2 border-[var(--t-shib)] bg-[color-mix(in_srgb,var(--t-shib)_10%,var(--surface))] px-3.5 py-2.5">
          <Swords size={22} style={{ color: 'var(--t-shib)' }} />
          <span className="flex-1">
            <span className="block font-display font-bold leading-tight">{duel.i_am_challenger ? 'הדו-קרב שלך מחכה לך' : `דו-קרב חדש מ־${duel.other_nickname}!`}</span>
            <span className="text-[0.8rem] text-muted">{duel.total} שאלות · תוקף עד {new Date(duel.expires_at).toLocaleDateString('he-IL')}</span>
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-primary">
            {g(['שחק', 'שחקי'])} <ArrowLeft size={16} />
          </span>
        </Link>
      )}
    </div>
  );
}
