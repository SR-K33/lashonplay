import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, CircleCheck, CircleX, Lightbulb } from 'lucide-react';
import clsx from 'clsx';
import { ruleById } from '@/content';
import { he } from '@/copy/he';
import { useG } from '@/lib/gender';
import type { PracticeItem } from '@/engine/types';
import { SourceBadge } from '@/components/SourceBadge';
import { Button } from '@/components/ui';

export function FeedbackPanel({
  item,
  correct,
  xp,
  misconception,
  onNext,
  isLast,
}: {
  item: PracticeItem;
  correct: boolean;
  xp: number;
  misconception: boolean;
  onNext: () => void;
  isLast: boolean;
}) {
  const g = useG();
  const [showRule, setShowRule] = useState(false);
  const rule = item.ruleId ? ruleById.get(item.ruleId) : undefined;
  const [line] = useState(() => {
    const arr = correct ? he.feedback.correct : he.feedback.wrong;
    return arr[Math.floor(Math.random() * arr.length)];
  });
  const correctText = item.kind === 'choice' ? item.options.find((o) => o.id === item.correctId)?.text : item.fixText;
  const idiom = item.idiom;

  return (
    <motion.div
      initial={{ y: '100%' }}
      animate={{ y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 34 }}
      className={clsx(
        'safe-bottom fixed inset-x-0 bottom-0 z-40 max-h-[78dvh] overflow-y-auto rounded-t-[24px] border-t-4 bg-surface shadow-[0_-10px_40px_rgb(0_0_0/0.15)]',
        correct ? 'border-correct' : 'border-wrong',
      )}
      role="status"
      aria-live="polite"
    >
      <div className="mx-auto max-w-2xl px-5 pb-5 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className={clsx('flex items-center gap-2 whitespace-nowrap font-display text-[1.35rem] font-bold', correct ? 'text-correct' : 'text-wrong')}>
              {correct ? <CircleCheck size={26} /> : <CircleX size={26} />}
              {correct ? 'נכון!' : 'לא נכון'}
            </p>
            <p className="mt-0.5 text-[0.98rem] text-muted">{line}</p>
          </div>
          <motion.span
            initial={{ y: 10, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ delay: 0.1, type: 'spring', stiffness: 400 }}
            className="shrink-0 whitespace-nowrap rounded-full bg-marker px-3 py-1 font-display text-[0.95rem] font-bold text-marker-ink"
            dir="ltr"
          >
            +{xp} XP
          </motion.span>
        </div>

        {!correct && correctText && (
          <p className="mt-3 text-[1.02rem]">
            <span className="text-muted">{he.feedback.correctAnswer}: </span>
            <span className="marker font-semibold">{correctText}</span>
          </p>
        )}
        {misconception && <p className="mt-2 text-[0.95rem] font-semibold text-wrong">{g(he.feedback.misconception)}</p>}

        {/* הסבר */}
        {idiom ? (
          <div className="mt-4 space-y-2 rounded-[14px] bg-surface-2 p-4">
            <p className="font-display text-[1.15rem] font-bold">{idiom.text}</p>
            {idiom.meaning && <p>{idiom.meaning}</p>}
            {idiom.literal && <p className="text-[0.95rem] text-muted">מילולית: {idiom.literal}</p>}
            {idiom.example && (
              <p className="text-[0.95rem]">
                <span className="font-semibold">דוגמה: </span>
                {idiom.example}
              </p>
            )}
            {idiom.mnemonic && (
              <p className="flex gap-2 text-[0.95rem]">
                <Lightbulb size={18} className="mt-0.5 shrink-0 text-warning" />
                <span>{idiom.mnemonic}</span>
              </p>
            )}
            {idiom.origin && <p className="text-[0.85rem] text-muted">מקור הביטוי: {idiom.origin}</p>}
          </div>
        ) : (
          <div className="mt-4 rounded-[14px] bg-surface-2 p-4">
            <p>{item.explanation || he.feedback.explanationPending}</p>
            {rule && (
              <button type="button" onClick={() => setShowRule((v) => !v)} className="mt-2 text-[0.95rem] font-semibold text-primary underline-offset-4 hover:underline">
                {showRule ? 'הסתר את הכלל' : `הכלל: ${rule.title}`}
              </button>
            )}
            {rule && showRule && (
              <div className="mt-2 space-y-1 text-[0.95rem]">
                <p>{rule.body}</p>
                {rule.correctExamples.length > 0 && <p className="text-correct">✓ {rule.correctExamples.join(' · ')}</p>}
                {rule.wrongExamples.length > 0 && <p className="text-wrong">✗ {rule.wrongExamples.join(' · ')}</p>}
              </div>
            )}
          </div>
        )}

        <div className="mt-3">
          <SourceBadge source={item.source} verification={item.verification} sources={idiom?.sources} />
        </div>

        <Button className="mt-4 w-full" onClick={onNext} autoFocus>
          {isLast ? he.feedback.finish : he.feedback.continue}
          <ArrowLeft size={20} />
        </Button>
      </div>
    </motion.div>
  );
}
