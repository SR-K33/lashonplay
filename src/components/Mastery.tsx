import clsx from 'clsx';
import type { Mastery } from '@/engine/srs';

/** רמזור שליטה: אפור חדש · אדום עוד לא · צהוב בדרך · ירוק שולט (תמיד עם טקסט, לא רק צבע) */
export const MASTERY_LABEL: Record<Mastery, string> = { new: 'חדש', learning: 'עוד לא', review: 'בדרך', mastered: 'שולט' };

export const MASTERY_CLASS: Record<Mastery, string> = {
  new: 'bg-surface-2 text-muted',
  learning: 'bg-wrong-soft text-wrong',
  review: 'bg-warning-soft text-warning',
  mastered: 'bg-correct-soft text-correct',
};

const BAR_COLOR: Record<Mastery, string> = {
  mastered: 'var(--correct)',
  review: 'var(--warning)',
  learning: 'var(--wrong)',
  new: 'var(--border)',
};

/** מהטוב לחלש — כך הפס "מתמלא" בירוק מימין */
const ORDER: Mastery[] = ['mastered', 'review', 'learning', 'new'];

export function MasteryLegend({ counts, className }: { counts?: Record<Mastery, number>; className?: string }) {
  return (
    <ul className={clsx('flex flex-wrap gap-1.5 text-[0.8rem]', className)}>
      {ORDER.map((m) => (
        <li key={m} className={clsx('rounded-full px-2.5 py-0.5 font-semibold', MASTERY_CLASS[m])}>
          {MASTERY_LABEL[m]}
          {counts && (
            <>
              {' '}
              <bdi className="tabular">{counts[m]}</bdi>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** פס מחולק לפי רמות + מקרא עם ספירות */
export function MasteryBar({ counts, label, compact = false, className }: { counts: Record<Mastery, number>; label: string; compact?: boolean; className?: string }) {
  const total = ORDER.reduce((s, m) => s + counts[m], 0);
  const summary = ORDER.map((m) => `${MASTERY_LABEL[m]} ${counts[m]}`).join(', ');
  return (
    <div className={className}>
      <div className={clsx('flex w-full overflow-hidden rounded-full bg-surface-2', compact ? 'h-2' : 'h-3')} role="img" aria-label={`${label}: ${summary}`}>
        {total > 0 &&
          ORDER.map((m) =>
            counts[m] > 0 ? <span key={m} className="h-full" style={{ width: `${(counts[m] / total) * 100}%`, background: BAR_COLOR[m] }} /> : null,
          )}
      </div>
      {!compact && <MasteryLegend counts={counts} className="mt-2" />}
    </div>
  );
}
