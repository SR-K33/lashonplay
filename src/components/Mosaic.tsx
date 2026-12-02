import clsx from 'clsx';
import type { Mastery } from '@/engine/srs';
import { MASTERY_LABEL, MASTERY_ORDER } from './Mastery';

const CELL: Record<Mastery, string> = {
  mastered: 'bg-m-mastered',
  review: 'bg-m-review',
  learning: 'bg-m-learning',
  new: 'bg-m-new',
};

/** פסיפס שליטה: ריבוע לכל פריט, צבוע לפי רמת השליטה. הספירות נקראות בקול דרך aria-label. */
export function Mosaic({ cells, label, size = 'md', className }: { cells: Mastery[]; label: string; size?: 'sm' | 'md'; className?: string }) {
  const counts: Record<Mastery, number> = { mastered: 0, review: 0, learning: 0, new: 0 };
  for (const c of cells) counts[c]++;
  const summary = MASTERY_ORDER.map((m) => `${MASTERY_LABEL[m]} ${counts[m]}`).join(', ');
  return (
    <div role="img" aria-label={`${label}: ${summary}`} className={clsx('flex flex-wrap', size === 'sm' ? 'gap-[2px]' : 'gap-[3px]', className)}>
      {cells.map((m, i) => (
        <span key={i} className={clsx('block', size === 'sm' ? 'size-1.5 rounded-[1.5px]' : 'size-[9px] rounded-[2px]', CELL[m])} />
      ))}
    </div>
  );
}
