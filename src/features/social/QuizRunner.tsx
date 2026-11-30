import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { ArrowLeft, Check, X } from 'lucide-react';
import type { RoomKey, RoomQuestion } from '@/social/api';
import { TOPICS } from '@/content/topics';
import type { Topic } from '@/content/schema';
import { Button, ProgressBar } from '@/components/ui';

const HAS_NIQQUD = /[ְ-ׇ]/;

/**
 * מריץ סט שאלות משותף (אתגר יומי / דו-קרב). התשובות נבדקות בשרת בסוף —
 * לכן כאן רק בוחרים ומתקדמים; הסקירה המלאה מוצגת אחרי ההגשה.
 */
export function QuizRunner({ questions, onSubmit, busy }: { questions: RoomQuestion[]; onSubmit: (answers: (string | null)[], ms: number) => void; busy?: boolean }) {
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(string | null)[]>(() => questions.map(() => null));
  const start = useRef(Date.now());
  const q = questions[idx]!;
  const chosen = answers[idx];
  const last = idx + 1 >= questions.length;

  useEffect(() => {
    start.current = Date.now();
  }, []);

  const choose = (id: string) => setAnswers((a) => a.map((x, i) => (i === idx ? id : x)));
  const next = () => (last ? onSubmit(answers, Date.now() - start.current) : setIdx((i) => i + 1));
  const meta = TOPICS[q.topic as Topic];

  // מקלדת: 1–4 לבחירה, Enter להמשך
  const keyRef = useRef({ choose, next, q, chosen, busy });
  keyRef.current = { choose, next, q, chosen, busy };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest('input,textarea')) return;
      const k = keyRef.current;
      const n = Number(e.key);
      if (n >= 1 && n <= k.q.options.length) {
        e.preventDefault();
        k.choose(k.q.options[n - 1]!.id);
      } else if (e.key === 'Enter' && k.chosen && !k.busy) {
        e.preventDefault();
        k.next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div>
      <div className="flex items-center gap-3">
        <ProgressBar value={idx / questions.length} color={meta?.colorVar} className="flex-1" />
        <span className="font-display text-[0.9rem] font-semibold text-muted tabular">
          <bdi dir="ltr">
            {idx + 1}/{questions.length}
          </bdi>
        </span>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={idx} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} transition={{ duration: 0.18 }}>
          {meta && (
            <span className="mt-4 inline-block rounded-full px-2.5 py-0.5 text-[0.85rem] font-semibold" style={{ background: `color-mix(in srgb, ${meta.colorVar} 15%, transparent)`, color: meta.colorVar }}>
              {meta.short}
            </span>
          )}
          <h2 className="mt-2 font-display text-[1.25rem] font-bold leading-snug">{q.prompt}</h2>
          {q.stem && <div className={clsx('card mt-3 px-5 py-4 text-center', HAS_NIQQUD.test(q.stem) ? 'niqqud' : 'font-display text-[1.3rem] font-semibold')}>{q.stem}</div>}
          <ul className="mt-4 space-y-3" role="radiogroup">
            {q.options.map((o, i) => (
              <li key={o.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={chosen === o.id}
                  onClick={() => choose(o.id)}
                  className={clsx(
                    'flex min-h-14 w-full items-center gap-3 rounded-[14px] border-2 px-4 py-3 text-start text-[1.05rem] transition-colors',
                    chosen === o.id ? 'border-primary bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]' : 'border-line bg-surface',
                  )}
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border border-line font-display text-[0.85rem] font-bold text-muted">{i + 1}</span>
                  {o.text}
                </button>
              </li>
            ))}
          </ul>
        </motion.div>
      </AnimatePresence>
      <Button className="mt-6 w-full" disabled={!chosen || busy} onClick={next}>
        {last ? (busy ? 'בודק…' : 'הגשה ותוצאות') : 'הבא'} <ArrowLeft size={19} />
      </Button>
      <p className="mt-2 text-center text-[0.8rem] text-muted">התשובות נבדקות בסוף — ואז רואים מה נכון ולמה.</p>
    </div>
  );
}

/** סקירת תשובות אחרי הגשה */
export function ReviewList({ questions, keys, answers }: { questions: RoomQuestion[]; keys: RoomKey[]; answers: (string | null)[] }) {
  return (
    <ol className="space-y-3">
      {questions.map((q, i) => {
        const k = keys[i];
        const mine = answers[i];
        const ok = !!k && mine === k.correct;
        const correctText = q.options.find((o) => o.id === k?.correct)?.text;
        const mineText = q.options.find((o) => o.id === mine)?.text;
        return (
          <li key={i} className={clsx('card border-s-4 p-4', ok ? 'border-s-correct' : 'border-s-wrong')}>
            <p className="flex items-start gap-2 font-semibold">
              <span className={clsx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-white', ok ? 'bg-correct' : 'bg-wrong')}>
                {ok ? <Check size={15} strokeWidth={3} /> : <X size={15} strokeWidth={3} />}
              </span>
              <span>
                {q.prompt}
                {q.stem && <span className="block font-display text-[1.05rem]">{q.stem}</span>}
              </span>
            </p>
            {!ok && mineText && <p className="mt-2 text-[0.95rem] text-wrong line-through decoration-1">{mineText}</p>}
            <p className="mt-1 text-[0.95rem]">
              <span className="marker font-semibold">{correctText}</span>
            </p>
            {k?.explanation?.text && (
              <p className="mt-2 text-[0.9rem] text-muted">
                {k.explanation.idiom && <b>{k.explanation.idiom}: </b>}
                {k.explanation.text}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
