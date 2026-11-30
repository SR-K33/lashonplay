import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, Swords } from 'lucide-react';
import { useProgress } from '@/store/useProgress';
import { sfx } from '@/lib/sound';
import { friendlyError, getDuel, myDuels, submitDuel, type DuelRow } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { useG } from '@/lib/gender';
import { QuizRunner, ReviewList } from './QuizRunner';

type Duel = Awaited<ReturnType<typeof getDuel>>;

/** דו-קרב: משחקים מתי שנוח; התוצאות נחשפות כשגם השני שיחק */
export function DuelPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const g = useG();
  const userId = useSocial((s) => s.userId);
  const addXp = useProgress((s) => s.addXp);
  const [duel, setDuel] = useState<Duel | null>(null);
  const [row, setRow] = useState<DuelRow | null>(null);
  const [answers, setAnswers] = useState<(string | null)[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [d, rows] = await Promise.all([getDuel(id), myDuels()]);
      setDuel(d);
      if (d.my_answers) setAnswers(d.my_answers);
      setRow(rows.find((r) => r.id === id) ?? null);
    } catch (e) {
      setErr(friendlyError(e));
    }
  }, [id]);

  useEffect(() => {
    if (!userId) {
      nav('/friends', { replace: true });
      return;
    }
    void load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [userId, nav, load]);

  const submit = async (ans: (string | null)[], ms: number) => {
    setBusy(true);
    try {
      const r = await submitDuel(id, ans, ms);
      setAnswers(ans);
      addXp(10 + r.correct * 6);
      await load();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const bothPlayed = row?.my_correct != null && row?.other_correct != null;
  const iWon = bothPlayed && (row!.my_correct! > row!.other_correct! || (row!.my_correct === row!.other_correct && row!.my_ms! < row!.other_ms!));
  useEffect(() => {
    if (bothPlayed && iWon) sfx.win();
  }, [bothPlayed, iWon]);

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-12">
      <header className="flex h-14 items-center gap-2">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="חזרה">
          <ArrowRight size={22} />
        </button>
        <span className="flex items-center gap-2 font-display font-semibold">
          <Swords size={19} /> דו-קרב {row ? `מול ${row.other_nickname}` : ''}
        </span>
      </header>
      {err && <p className="rounded-[12px] bg-wrong-soft p-3 text-wrong">{err}</p>}
      {!duel && !err && <p className="mt-10 text-center text-muted">טוען…</p>}

      {duel && !duel.played && (
        <>
          <p className="mb-4 text-muted">
            {row?.i_am_challenger ? g(['אתה פותח את הדו-קרב', 'את פותחת את הדו-קרב']) : `דו-קרב מ־${row?.other_nickname ?? 'חבר מהקבוצה'}`} — אותן {duel.questions.length} שאלות בדיוק לשניכם.
          </p>
          <QuizRunner questions={duel.questions} onSubmit={submit} busy={busy} />
        </>
      )}

      {duel?.played && duel.keys && answers && row && (
        <div className="space-y-5">
          <motion.div initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card p-5 text-center">
            {bothPlayed ? (
              <>
                <p className="font-display text-[1.6rem] font-bold">{iWon ? g(['🏆 ניצחת!', '🏆 ניצחת!']) : row.my_correct === row.other_correct && row.my_ms === row.other_ms ? 'תיקו' : `הפעם הניצחון של ${row.other_nickname}`}</p>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Side name={g(['אתה', 'את'])} correct={row.my_correct!} total={row.total} ms={row.my_ms!} win={!!iWon} />
                  <Side name={row.other_nickname} correct={row.other_correct!} total={row.total} ms={row.other_ms!} win={!iWon} />
                </div>
                <p className="mt-3 text-[0.8rem] text-muted">שוויון בתשובות נכונות — מכריע הזמן.</p>
              </>
            ) : (
              <>
                <p className="font-display text-[1.4rem] font-bold">
                  <bdi dir="ltr">
                    {row.my_correct}/{row.total}
                  </bdi>{' '}
                  נכונות
                </p>
                <p className="mt-1 text-muted">מחכים ש{row.other_nickname} ישחק/תשחק — התוצאה תופיע כאן ובפיד הקבוצה.</p>
              </>
            )}
          </motion.div>
          <div>
            <p className="mb-2 font-display font-bold">התשובות שלך</p>
            <ReviewList questions={duel.questions} keys={duel.keys} answers={answers} />
          </div>
          {row.group_id && (
            <Link to={`/group/${row.group_id}`} className="block text-center font-semibold text-primary">
              חזרה לקבוצה
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function Side({ name, correct, total, ms, win }: { name: string; correct: number; total: number; ms: number; win: boolean }) {
  return (
    <div className={win ? 'rounded-[16px] bg-marker p-3 text-marker-ink' : 'rounded-[16px] bg-surface-2 p-3'}>
      <p className="truncate font-semibold">{name}</p>
      <p dir="ltr" className="font-display text-[1.5rem] font-bold tabular">
        {correct}/{total}
      </p>
      <p className="text-[0.8rem] opacity-75">{Math.round(ms / 1000)} שניות</p>
    </div>
  );
}
