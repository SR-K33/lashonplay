import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { ArrowRight, CalendarCheck, Crown } from 'lucide-react';
import { useProgress } from '@/store/useProgress';
import { sfx } from '@/lib/sound';
import { dailyBoard, ensureDaily, friendlyError, submitDaily, type DailyState } from '@/social/api';
import { buildShared } from '@/social/questions';
import { useSocial } from '@/social/useSocial';
import { Ring } from '@/components/ui';
import { QuizRunner, ReviewList } from './QuizRunner';

const DAILY_COUNT = 5;

/** האתגר היומי של הקבוצה — אותן 5 שאלות לכולם, ניסיון אחד ביום */
export function DailyPage() {
  const { groupId = '' } = useParams();
  const nav = useNavigate();
  const userId = useSocial((s) => s.userId);
  const addXp = useProgress((s) => s.addXp);
  const [state, setState] = useState<DailyState | null>(null);
  const [board, setBoard] = useState<Awaited<ReturnType<typeof dailyBoard>>>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      nav('/friends', { replace: true });
      return;
    }
    const { questions, keys } = buildShared('mixed', DAILY_COUNT);
    ensureDaily(groupId, questions, keys)
      .then((s) => {
        setState(s);
        if (s.result) void dailyBoard(groupId).then(setBoard);
      })
      .catch((e) => setErr(friendlyError(e)));
  }, [groupId, userId, nav]);

  const submit = async (answers: (string | null)[], ms: number) => {
    setBusy(true);
    try {
      const r = await submitDaily(groupId, answers, ms);
      setState((s) => (s ? { ...s, result: { correct: r.correct, total: r.total, ms, answers }, keys: r.keys } : s));
      addXp(10 + r.correct * 6);
      if (r.correct >= Math.ceil(r.total * 0.8)) sfx.win();
      setBoard(await dailyBoard(groupId));
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-12">
      <header className="flex h-14 items-center gap-2">
        <Link to={`/group/${groupId}`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="חזרה לקבוצה">
          <ArrowRight size={22} />
        </Link>
        <span className="flex items-center gap-2 font-display font-semibold">
          <CalendarCheck size={19} /> האתגר היומי של הקבוצה
        </span>
      </header>
      {err && <p className="rounded-[12px] bg-wrong-soft p-3 text-wrong">{err}</p>}
      {!state && !err && <p className="mt-10 text-center text-muted">טוען…</p>}

      {state && !state.result && (
        <>
          <p className="mb-4 text-muted">אותן {state.questions.length} שאלות לכל הקבוצה, ניסיון אחד ביום. מהיר ומדויק — במקום הראשון.</p>
          <QuizRunner questions={state.questions} onSubmit={submit} busy={busy} />
        </>
      )}

      {state?.result && state.keys && (
        <div className="space-y-5">
          <motion.div initial={{ scale: 0.92, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card flex items-center gap-4 p-5">
            <Ring value={state.result.correct / state.result.total} size={84} stroke={9} color={state.result.correct >= 4 ? 'var(--correct)' : 'var(--primary)'}>
              <span dir="ltr" className="font-display text-[1.3rem] font-bold tabular">
                {state.result.correct}/{state.result.total}
              </span>
            </Ring>
            <div>
              <p className="font-display text-[1.3rem] font-bold">{state.result.correct === state.result.total ? 'מושלם!' : state.result.correct >= 3 ? 'יפה מאוד' : 'מחר עוד הזדמנות'}</p>
              <p className="text-muted">
                זמן: <bdi>{Math.round(state.result.ms / 1000)}</bdi> שניות
              </p>
            </div>
          </motion.div>

          <div className="card overflow-hidden">
            <p className="border-b border-line p-4 font-display font-bold">הטבלה של היום</p>
            <ol>
              {board.map((r, i) => (
                <li key={r.user_id} className={clsx('flex items-center gap-3 border-b border-line px-4 py-3 last:border-0', r.is_me && 'bg-[color-mix(in_srgb,var(--marker)_22%,transparent)]')}>
                  <span className={clsx('grid h-8 w-8 place-items-center rounded-full font-display font-bold', i === 0 ? 'bg-marker text-marker-ink' : 'bg-surface-2 text-muted')}>{i === 0 ? <Crown size={15} /> : i + 1}</span>
                  <span className="flex-1 font-semibold">{r.nickname}</span>
                  <span dir="ltr" className="font-display font-bold tabular">
                    {r.correct}/{r.total}
                  </span>
                  <span className="w-12 text-end text-[0.85rem] text-muted tabular">{Math.round(r.ms / 1000)}״</span>
                </li>
              ))}
            </ol>
          </div>

          <div>
            <p className="mb-2 font-display font-bold">התשובות</p>
            <ReviewList questions={state.questions} keys={state.keys} answers={state.result.answers} />
          </div>
        </div>
      )}
    </div>
  );
}
