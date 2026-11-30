import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { RotateCcw, Undo2, X } from 'lucide-react';
import { essayBank } from '@/content';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { shuffle } from '@/engine/random';
import { Button } from '@/components/ui';

const ROLE: Record<string, string> = { opening: 'פתיחה', body: 'גוף', conclusion: 'סיום' };

export function OutlineBuilder() {
  const nav = useNavigate();
  const g = useG();
  const bump = useProgress((s) => s.bumpEssayStat);
  const addXp = useProgress((s) => s.addXp);
  const exercises = essayBank.outlineExercises;
  const [ex, setEx] = useState(0);
  const exercise = exercises[ex % Math.max(exercises.length, 1)];
  const cards = useMemo(() => (exercise ? shuffle(exercise.cards) : []), [exercise]);
  const [order, setOrder] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);

  if (!exercise) return <p className="p-10 text-center">אין תרגילים זמינים.</p>;
  const prompt = essayBank.prompts.find((p) => p.id === exercise.promptId);
  const byId = new Map(exercise.cards.map((c) => [c.id, c]));
  const correctCount = order.filter((id, i) => exercise.correctOrder[i] === id).length;

  const check = () => {
    setChecked(true);
    bump('outlines');
    addXp(correctCount === exercise.correctOrder.length ? 25 : 10);
  };
  const reset = (next = false) => {
    if (next) setEx((x) => x + 1);
    setOrder([]);
    setChecked(false);
  };

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-12">
      <header className="flex h-14 items-center gap-3">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
        <span className="flex-1 font-display font-semibold">בונה שלד</span>
      </header>
      {prompt && (
        <div className="card p-4">
          <p className="text-[0.85rem] font-semibold text-t-essay">הנושא</p>
          <p className="mt-1">{prompt.text}</p>
        </div>
      )}
      <p className="mt-4 text-muted">
        {g([
          'הקש על הפסקאות לפי הסדר הנכון בחיבור. שים לב למילות הקישור — הן רמז.',
          'הקישי על הפסקאות לפי הסדר הנכון בחיבור. שימי לב למילות הקישור — הן רמז.',
          'הקישו על הפסקאות לפי הסדר הנכון בחיבור. שימו לב למילות הקישור — הן רמז.',
        ])}
      </p>

      {/* הסדר שנבנה */}
      <ol className="mt-3 space-y-2">
        {order.map((id, i) => {
          const c = byId.get(id)!;
          const ok = exercise.correctOrder[i] === id;
          return (
            <motion.li
              layout
              key={id}
              className={clsx(
                'flex items-start gap-3 rounded-[14px] border-2 p-3',
                !checked && 'border-primary bg-[color-mix(in_srgb,var(--primary)_6%,var(--surface))]',
                checked && ok && 'border-correct bg-correct-soft',
                checked && !ok && 'border-wrong bg-wrong-soft',
              )}
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink font-display text-[0.85rem] font-bold text-bg">{i + 1}</span>
              <div className="flex-1">
                <p>{c.text}</p>
                {checked && (
                  <p className="mt-1 text-[0.85rem] text-muted">
                    <b>{ROLE[c.role]}</b>
                    {c.reason ? ` — ${c.reason}` : ''}
                  </p>
                )}
              </div>
              {!checked && (
                <button type="button" aria-label="הסרה" onClick={() => setOrder((o) => o.filter((x) => x !== id))} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-surface-2">
                  <Undo2 size={16} />
                </button>
              )}
            </motion.li>
          );
        })}
      </ol>

      {/* קלפים זמינים */}
      {!checked && (
        <div className="mt-4 space-y-2">
          {cards
            .filter((c) => !order.includes(c.id))
            .map((c) => (
              <motion.button layout key={c.id} type="button" onClick={() => setOrder((o) => [...o, c.id])} className="card w-full p-3 text-start transition-colors hover:bg-surface-2">
                {c.text}
              </motion.button>
            ))}
        </div>
      )}

      {!checked ? (
        <Button className="mt-5 w-full" disabled={order.length !== exercise.cards.length} onClick={check}>
          בדיקה
        </Button>
      ) : (
        <div className="mt-5 space-y-3">
          <p className="card p-4 font-display text-[1.1rem] font-bold">
            {correctCount === exercise.correctOrder.length ? 'שלד מושלם! ' : `${correctCount} מתוך ${exercise.correctOrder.length} במקום הנכון.`}
          </p>
          <p className="text-[0.85rem] text-muted">תרגיל מקורי שנכתב לאפליקציה (טרם אומת מול מקור).</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button onClick={() => reset(true)}>תרגיל הבא</Button>
            <Button variant="secondary" onClick={() => reset(false)}>
              <RotateCcw size={18} /> לנסות שוב
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
