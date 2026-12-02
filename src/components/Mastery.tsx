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
  mastered: 'var(--m-mastered)',
  review: 'var(--m-review)',
  learning: 'var(--m-learning)',
  new: 'var(--m-new)',
};

/** מהטוב לחלש — כך הפס "מתמלא" בירוק מימין */
export const MASTERY_ORDER: Mastery[] = ['mastered', 'review', 'learning', 'new'];

/** סיכום טקסטואלי של כל הרמות — כדי שהמידע לא יעבור רק בצבע */
export function masterySummary(counts: Record<Mastery, number>): string {
  return MASTERY_ORDER.map((m) => `${MASTERY_LABEL[m]} ${counts[m]}`).join(', ');
}

export function MasteryLegend({ counts, className }: { counts?: Record<Mastery, number>; className?: string }) {
  return (
    <ul className={clsx('flex flex-wrap gap-x-3.5 gap-y-1 text-[0.8rem] text-muted', className)}>
      {MASTERY_ORDER.map((m) => (
        <li key={m} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px]" style={{ background: BAR_COLOR[m] }} aria-hidden />
          {MASTERY_LABEL[m]}
          {counts && <bdi className="tabular font-semibold text-ink">{counts[m]}</bdi>}
        </li>
      ))}
    </ul>
  );
}

/** פס מחולק לפי רמות + מקרא עם ספירות */
export function MasteryBar({ counts, label, compact = false, className }: { counts: Record<Mastery, number>; label: string; compact?: boolean; className?: string }) {
  const total = MASTERY_ORDER.reduce((s, m) => s + counts[m], 0);
  const summary = masterySummary(counts);
  return (
    <div className={className}>
      <div className={clsx('flex w-full gap-[2px] overflow-hidden rounded-[2px] bg-surface-2', compact ? 'h-2' : 'h-3')} role="img" aria-label={`${label}: ${summary}`}>
        {total > 0 &&
          MASTERY_ORDER.map((m) =>
            counts[m] > 0 ? <span key={m} className="h-full" style={{ flex: counts[m], background: BAR_COLOR[m] }} /> : null,
          )}
      </div>
      {!compact && <MasteryLegend counts={counts} className="mt-2" />}
    </div>
  );
}
