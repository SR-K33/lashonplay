import { Fragment } from 'react';
import clsx from 'clsx';
import { he } from '@/copy/he';
import type { EssayActivity } from '@/engine/progress';

/** פעילות החיבור במספרים — לא אחוז מוכנות (he.plan2.essayNoPercent). תווית קודם, מספר אחר כך (בלי התאם מספר) */
export function EssayActivityLine({ a, className }: { a: EssayActivity; className?: string }) {
  const parts: [string, string][] = [
    [he.plan2.essayWritten, String(a.written)],
    [he.plan2.essayOutlines, String(a.outlines)],
    [he.plan2.essayTaskWords, String(a.taskWords)],
    [he.plan2.essayConnectives, `${a.connectivesKnown}/${a.connectivesTotal}`],
  ];
  return (
    <p className={clsx('text-[0.85rem] text-muted', className)}>
      {parts.map(([label, n], i) => (
        <Fragment key={label}>
          {i > 0 && ' · '}
          <span className="whitespace-nowrap">
            {label}: <bdi className="tabular">{n}</bdi>
          </span>
        </Fragment>
      ))}
    </p>
  );
}
