import { useMemo } from 'react';
import clsx from 'clsx';
import { motion } from 'motion/react';
import { Check, X } from 'lucide-react';
import type { PracticeItem } from '@/engine/types';

const HAS_NIQQUD = /[ְ-ׇ]/;
/** סימון האפשרויות כמו בטופס הבחינה */
const HEB_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו'];

export type Phase = 'answering' | 'feedback';

export function Stem({ text }: { text: string }) {
  const niqqud = HAS_NIQQUD.test(text);
  return (
    <div className={clsx('mt-4 border-y border-line py-4', niqqud ? 'niqqud' : 'font-display text-[1.4rem] font-medium leading-snug')}>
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
  return (
    <div>
      {item.stem && <Stem text={item.stem} />}
      <ul className="mt-4 border-b border-line" role="radiogroup" aria-label="אפשרויות">
        {item.options.map((o, idx) => {
          const isSel = selected === o.id;
          const isCorrect = o.id === item.correctId;
          const show = phase === 'feedback' && !hideResult;
          const state = !show ? (isSel ? 'selected' : 'idle') : isCorrect ? 'correct' : isSel ? 'wrong' : 'dim';
          return (
            <li key={o.id} className="border-t border-line">
              <motion.button
                type="button"
                role="radio"
                aria-checked={isSel}
                disabled={phase === 'feedback'}
                onClick={() => onSelect(o.id)}
                animate={state === 'wrong' ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }}
                transition={{ duration: 0.35 }}
                className={clsx(
                  'flex min-h-14 w-full items-start gap-3 px-1 py-3.5 text-start transition-colors',
                  state === 'idle' && 'hover:bg-surface-2',
                  state === 'selected' && 'bg-surface-2',
                  state === 'dim' && 'text-muted',
                )}
              >
                <span
                  className={clsx(
                    'mt-0.5 grid size-7 shrink-0 place-items-center rounded-full font-display text-[1rem]',
                    state === 'selected' ? 'bg-ink text-bg' : state === 'correct' ? 'bg-marker text-marker-ink' : 'text-muted',
                  )}
                  aria-hidden
                >
                  {HEB_LETTERS[idx] ?? idx + 1}
                </span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="font-display text-[1.2rem] leading-[1.65]">
                    <span
                      className={clsx(
                        state === 'correct' && 'marker marker-sweep',
                        state === 'wrong' && 'underline decoration-wrong decoration-wavy decoration-[1.5px] underline-offset-[6px]',
                      )}
                    >
                      {o.text}
                    </span>
                  </span>
                  {state === 'correct' && (
                    <span className="inline-flex items-center gap-1.5 text-[0.8rem] font-semibold text-ink">
                      <Check size={14} strokeWidth={2.6} aria-hidden /> התשובה הנכונה
                    </span>
                  )}
                  {state === 'wrong' && (
                    <span className="inline-flex items-center gap-1.5 text-[0.8rem] font-semibold text-wrong">
                      <X size={14} strokeWidth={2.6} aria-hidden /> הבחירה שלך
                    </span>
                  )}
                </span>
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
    <div className="mt-5 border-y border-line py-5">
      <p className="flex flex-wrap gap-x-1.5 gap-y-2 font-display text-[1.35rem] leading-relaxed">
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
                !show && (isSel ? 'bg-surface-2 ring-2 ring-ink' : 'hover:bg-surface-2'),
                show && isTarget && 'bg-marker text-marker-ink',
                show && isSel && !isTarget && 'text-wrong underline decoration-wrong decoration-wavy decoration-[1.5px] underline-offset-[6px]',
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
