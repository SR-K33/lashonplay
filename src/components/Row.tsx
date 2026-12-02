import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';

/**
 * שורת רשימה של "דף בחינה": קו עליון, גובה ≥ 44px, כותרת שנחתכת ב-…, חץ בסוף.
 * עם `to` — קישור; עם `onClick` — כפתור; בלי שניהם — שורה סטטית.
 */
export function Row({
  to,
  onClick,
  lead,
  title,
  sub,
  trail,
  done = false,
  chevron,
  className,
}: {
  to?: string;
  onClick?: () => void;
  lead?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  trail?: ReactNode;
  done?: boolean;
  /** ברירת מחדל: חץ בשורה לחיצה */
  chevron?: boolean;
  className?: string;
}) {
  const interactive = Boolean(to || onClick);
  const showChevron = chevron ?? (interactive && !done);
  const body = (
    <>
      {lead}
      <span className="min-w-0 flex-1">
        <span className={clsx('block truncate text-[0.95rem] font-semibold leading-snug', done && 'text-muted line-through decoration-1')}>{title}</span>
        {sub && <span className="block line-clamp-2 text-[0.8rem] text-muted">{sub}</span>}
      </span>
      {trail && <span className="shrink-0">{trail}</span>}
      {showChevron && <ChevronLeft size={18} className="shrink-0 text-muted" aria-hidden />}
    </>
  );
  const cls = clsx(
    'flex min-h-12 w-full items-center gap-3 border-t border-line py-2 text-start text-ink',
    interactive && 'transition-colors hover:bg-surface-2/60',
    className,
  );
  if (to)
    return (
      <Link to={to} className={cls}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}

/** רשימת שורות — סוגרת את הקו התחתון */
export function Rows({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('border-b border-line', className)}>{children}</div>;
}
