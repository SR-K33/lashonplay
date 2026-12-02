import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { MoveVertical, RotateCcw, Undo2, X } from 'lucide-react';
import { gradeOutline } from '@/engine/outline';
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
  const [view, setView] = useState<'mine' | 'correct'>('mine');

  if (!exercise) return <p className="p-10 text-center">אין תרגילים זמינים.</p>;
  const prompt = essayBank.prompts.find((p) => p.id === exercise.promptId);
  const byId = new Map(exercise.cards.map((c) => [c.id, c]));
  const grade = gradeOutline(order, exercise.correctOrder);
  const myPos = new Map(order.map((id, i) => [id, i + 1]));
  const total = exercise.correctOrder.length;
  const moves = grade.toMove.length;

  const check = () => {
    setChecked(true);
    setView('mine');
    bump('outlines');
    addXp(grade.perfect ? 25 : 10);
  };
  const reset = (next = false) => {
    if (next) setEx((x) => x + 1);
    setOrder([]);
    setChecked(false);
    setView('mine');
  };
  const shown = checked && view === 'correct' ? exercise.correctOrder : order;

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

      {/* אחרי בדיקה: סיכום + מעבר בין הסדר שלי לסדר הנכון */}
      {checked && (
        <div className="mt-3 space-y-3">
          <div className="card p-4" role="status">
            <p className="font-display text-[1.1rem] font-bold">
              {grade.perfect ? 'שלד מושלם! 🎉' : `${grade.inOrder.size} מתוך ${total} פסקאות בסדר הנכון`}
            </p>
            {!grade.perfect && (
              <p className="mt-1 text-[0.95rem] text-muted">
                כדי לתקן מספיק להזיז {moves === 1 ? 'פסקה אחת' : `${moves} פסקאות`} — {moves === 1 ? 'היא מסומנת' : 'הן מסומנות'} באדום, עם המקום הנכון.
              </p>
            )}
          </div>
          {!grade.perfect && (
            <div role="tablist" aria-label="תצוגת הסדר" className="grid grid-cols-2 gap-1 rounded-[14px] bg-surface-2 p-1">
              {(['mine', 'correct'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  onClick={() => setView(v)}
                  className={clsx('min-h-11 rounded-[10px] font-semibold transition-colors', view === v ? 'bg-surface shadow-sm' : 'text-muted')}
                >
                  {v === 'mine' ? 'הסדר שלי' : 'הסדר הנכון'}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* הסדר שנבנה / הסדר הנכון */}
      <ol className="mt-3 space-y-2">
        {shown.map((id, i) => {
          const c = byId.get(id)!;
          const showingCorrect = checked && view === 'correct';
          const misplaced = checked && !grade.inOrder.has(id);
          return (
            <motion.li
              layout
              key={id}
              className={clsx(
                'flex items-start gap-3 rounded-[14px] border-2 p-3',
                !checked && 'border-primary bg-[color-mix(in_srgb,var(--primary)_6%,var(--surface))]',
                checked && !showingCorrect && !misplaced && 'border-correct bg-correct-soft',
                checked && !showingCorrect && misplaced && 'border-wrong bg-wrong-soft',
                showingCorrect && 'border-line bg-surface',
              )}
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink font-display text-[0.85rem] font-bold text-bg">{i + 1}</span>
              <div className="flex-1">
                {checked && !showingCorrect && misplaced && (
                  <p className="mb-1 inline-flex items-center gap-1 rounded-full bg-wrong px-2.5 py-0.5 text-[0.8rem] font-bold text-white">
                    <MoveVertical size={14} aria-hidden /> המקום הנכון: {grade.correctPos.get(id)}
                  </p>
                )}
                {showingCorrect && misplaced && (
                  <p className="mb-1 inline-flex rounded-full bg-wrong-soft px-2.5 py-0.5 text-[0.8rem] font-semibold text-wrong">אצלך במקום {myPos.get(id)}</p>
                )}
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
          <p className="text-[0.85rem] text-muted">תרגיל מקורי לתרגול. הסדר הנכון נקבע לפי המבנה פתיחה–גוף–סיום שבדפי ההדרכה (עמ׳ 13).</p>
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
