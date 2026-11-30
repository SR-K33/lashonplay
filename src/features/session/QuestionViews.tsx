import { useMemo } from 'react';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import type { PracticeItem } from '@/engine/types';

const HAS_NIQQUD = /[ְ-ׇ]/;

export type Phase = 'answering' | 'feedback';

export function Stem({ text }: { text: string }) {
  const niqqud = HAS_NIQQUD.test(text);
  return (
    <div className={clsx('card mt-4 px-5 py-4 text-center', niqqud ? 'niqqud' : 'font-display text-[1.35rem] font-semibold leading-snug')}>
      {text}
    </div>
  );
}

/** שאלת בחירה */
export function ChoiceView({
  item,
  selected,
  phase,
  onSelect,
  hideResult,
}: {
  item: Extract<PracticeItem, { kind: 'choice' }>;
  selected: string | null;
  phase: Phase;
  onSelect: (id: string) => void;
  hideResult?: boolean;
}) {
  const long = item.options.some((o) => o.text.length > 28);
  return (
    <div>
      {item.stem && <Stem text={item.stem} />}
      <ul className={clsx('mt-5 grid gap-3', !long && item.options.length === 4 && 'sm:grid-cols-2')} role="radiogroup" aria-label="אפשרויות">
        {item.options.map((o, idx) => {
          const isSel = selected === o.id;
          const isCorrect = o.id === item.correctId;
          const show = phase === 'feedback' && !hideResult;
          const state = !show ? (isSel ? 'selected' : 'idle') : isCorrect ? 'correct' : isSel ? 'wrong' : 'dim';
          return (
            <li key={o.id}>
              <motion.button
                type="button"
                role="radio"
                aria-checked={isSel}
                disabled={phase === 'feedback'}
                onClick={() => onSelect(o.id)}
                animate={state === 'wrong' ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
                transition={{ duration: 0.35 }}
                className={clsx(
                  'relative flex min-h-14 w-full items-center gap-3 rounded-[14px] border-2 px-4 py-3 text-start text-[1.05rem] leading-snug transition-colors',
                  state === 'idle' && 'border-line bg-surface hover:border-[color-mix(in_srgb,var(--primary)_40%,var(--border))]',
                  state === 'selected' && 'border-primary bg-[color-mix(in_srgb,var(--primary)_8%,var(--surface))]',
                  state === 'correct' && 'border-correct bg-correct-soft',
                  state === 'wrong' && 'border-wrong bg-wrong-soft',
                  state === 'dim' && 'border-line bg-surface opacity-55',
                )}
              >
                <span
                  className={clsx(
                    'grid h-7 w-7 shrink-0 place-items-center rounded-[8px] border text-[0.85rem] font-bold font-display',
                    state === 'correct' ? 'border-correct bg-correct text-white dark:text-bg' : state === 'wrong' ? 'border-wrong bg-wrong text-white dark:text-bg' : 'border-line text-muted',
                  )}
                  aria-hidden
                >
                  {state === 'correct' ? <Check size={16} strokeWidth={3} /> : state === 'wrong' ? <X size={16} strokeWidth={3} /> : idx + 1}
                </span>
                <span className="relative">
                  {state === 'correct' && (
                    <motion.span
                      className="absolute inset-y-[8%] -inset-x-1 -z-0 rounded-[4px] bg-marker"
                      style={{ originX: 1 }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                      aria-hidden
                    />
                  )}
                  <span className={clsx('relative', state === 'correct' && 'text-marker-ink', state === 'wrong' && 'underline decoration-wrong decoration-2 underline-offset-4')}>
                    {o.text}
                  </span>
                </span>
                {state === 'correct' && <span className="sr-only">— תשובה נכונה</span>}
                {state === 'wrong' && <span className="sr-only">— התשובה שבחרת שגויה</span>}
              </motion.button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** "צייד השיבושים" — הקשה על המילה השגויה */
export function SpotView({
  item,
  selected,
  phase,
  onSelect,
}: {
  item: Extract<PracticeItem, { kind: 'spot' }>;
  selected: string | null;
  phase: Phase;
  onSelect: (tokenIdx: string) => void;
}) {
  const { tokens, targets } = useMemo(() => spotTokens(item.sentence, item.errorText), [item]);
  return (
    <div className="card mt-5 p-5">
      <p className="flex flex-wrap gap-x-1.5 gap-y-2 text-[1.3rem] leading-relaxed">
        {tokens.map((t, i) => {
          const id = String(i);
          const isTarget = targets.has(i);
          const isSel = selected === id;
          const show = phase === 'feedback';
          return (
            <button
              key={i}
              type="button"
              disabled={show}
              onClick={() => onSelect(id)}
              className={clsx(
                'rounded-[8px] px-1.5 py-0.5 transition-colors',
                !show && (isSel ? 'bg-[color-mix(in_srgb,var(--primary)_16%,transparent)] ring-2 ring-primary' : 'hover:bg-surface-2'),
                show && isTarget && 'bg-marker text-marker-ink',
                show && isSel && !isTarget && 'text-wrong underline decoration-wrong decoration-2 underline-offset-4',
              )}
            >
              {t}
            </button>
          );
        })}
      </p>
      {phase === 'feedback' && (
        <p className="mt-4 text-[1.05rem]">
          תיקון: <s className="text-wrong decoration-2">{item.errorText}</s> ← <span className="marker font-semibold">{item.fixText}</span>
        </p>
      )}
    </div>
  );
}

export function spotTokens(sentence: string, errorText: string): { tokens: string[]; targets: Set<number> } {
  const tokens: string[] = [];
  const ranges: [number, number][] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) {
    tokens.push(m[0]);
    ranges.push([m.index, m.index + m[0].length]);
  }
  const start = sentence.indexOf(errorText);
  const targets = new Set<number>();
  if (start >= 0) {
    const end = start + errorText.length;
    ranges.forEach(([a, b], i) => {
      if (a < end && b > start) targets.add(i);
    });
  }
  return { tokens, targets };
}
