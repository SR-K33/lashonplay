import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ChevronDown, CircleCheck, CircleX, Lightbulb } from 'lucide-react';
import clsx from 'clsx';
import { ruleById } from '@/content';
import { he } from '@/copy/he';
import { useG } from '@/lib/gender';
import type { PracticeItem } from '@/engine/types';
import { SourceBadge } from '@/components/SourceBadge';
import { Button } from '@/components/ui';
import { useProgress } from '@/store/useProgress';
import { WHY_LABEL, type MistakeWhy } from '@/engine/review';

/** "למה טעיתי?" — רשות; לחיצה נוספת מבטלת */
function WhyChips({ conceptId }: { conceptId: string }) {
  const g = useG();
  const why = useProgress((s) => s.mistakeWhy?.[conceptId]);
  const setWhy = useProgress((s) => s.setMistakeWhy);
  return (
    <div className="mt-2">
      <p className="text-[0.85rem] font-semibold text-muted" id={`why-${conceptId}`}>
        {g(['למה טעית? (רשות)', 'למה טעית? (רשות)', 'למה טעיתם? (רשות)'])}
      </p>
      <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-labelledby={`why-${conceptId}`}>
        {(Object.keys(WHY_LABEL) as MistakeWhy[]).map((w) => (
          <button
            key={w}
            type="button"
            aria-pressed={why === w}
            onClick={() => setWhy(conceptId, why === w ? null : w)}
            className={clsx(
              'min-h-11 rounded-full border px-3 text-[0.88rem] font-semibold transition-colors',
              why === w ? 'border-ink bg-ink text-bg' : 'border-line bg-surface text-ink hover:bg-surface-2',
            )}
          >
            {why === w ? '✓ ' : ''}
            {WHY_LABEL[w]}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * משוב אחרי תשובה — גיליון תחתון קומפקטי.
 * בטלפון ההסבר מקופל ("למה?") כדי שהאפשרויות המסומנות (✓/✗) יישארו גלויות מעל הגיליון.
 * כניסה: שקיפות + הזזה קטנה בלבד — גם אם המכשיר מבטל אנימציות, הגיליון תמיד במקומו.
 */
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
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && window.innerHeight >= 780);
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
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className={clsx(
        'safe-bottom fixed inset-x-0 bottom-0 z-40 max-h-[70dvh] overflow-y-auto border-t-2 bg-surface-2',
        correct ? 'border-correct' : 'border-wrong',
      )}
      role="status"
      aria-live="assertive"
    >
      <div className="mx-auto max-w-2xl px-4 pb-4 pt-3">
        {/* שורת התוצאה */}
        <div className="flex items-center justify-between gap-3">
          <p className={clsx('flex items-center gap-2 font-display text-[1.4rem] font-medium', correct ? 'text-correct' : 'text-wrong')}>
            {correct ? <CircleCheck size={26} strokeWidth={1.75} aria-hidden /> : <CircleX size={26} strokeWidth={1.75} aria-hidden />}
            {correct ? 'נכון!' : 'לא נכון'}
            <span className="hidden font-sans text-[0.95rem] font-normal text-muted sm:inline">{line}</span>
          </p>
          <span dir="ltr" className="shrink-0 whitespace-nowrap text-[0.9rem] font-semibold text-muted tabular">
            +{xp} XP
          </span>
        </div>

        {!correct && correctText && (
          <p className="mt-2 text-[1rem] leading-relaxed">
            <span className="text-muted">{he.feedback.correctAnswer}: </span>
            <span className="marker font-semibold">{correctText}</span>
          </p>
        )}
        {misconception && <p className="mt-1 text-[0.9rem] font-semibold text-wrong">{g(he.feedback.misconception)}</p>}
        {!correct && <WhyChips conceptId={item.conceptId} />}

        {/* הסבר — מקופל בטלפון */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-2 inline-flex min-h-10 items-center gap-1 font-semibold text-primary"
        >
          <Lightbulb size={17} strokeWidth={1.75} aria-hidden /> {open ? 'הסתרת ההסבר' : 'למה? הסבר'}
          <ChevronDown size={16} className={clsx('transition-transform', open && 'rotate-180')} />
        </button>

        {open && (
          <div className="mt-1 space-y-3">
            {idiom ? (
              <div className="space-y-2 border-t border-line pt-3">
                <p className="font-display text-[1.2rem] font-medium">{idiom.text}</p>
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
              <div className="border-t border-line pt-3">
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
            <SourceBadge source={item.source} verification={item.verification} sources={idiom?.sources} />
          </div>
        )}

        <Button className="mt-3 w-full" onClick={onNext} autoFocus data-feedback-next>
          {isLast ? he.feedback.finish : he.feedback.continue}
          <ArrowLeft size={20} />
        </Button>
      </div>
    </motion.div>
  );
}
