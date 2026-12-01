import { he } from '@/copy/he';

/** בס״ד — בפינה הימנית העליונה של כל מסך (start ב-RTL). לא חוסם לחיצות. */
export function Besd() {
  return (
    <span
      className="pointer-events-none fixed start-1.5 z-40 select-none text-[0.68rem] leading-none text-muted print:text-ink"
      style={{ fontFamily: 'var(--font-niqqud)', top: 'calc(env(safe-area-inset-top) + 1px)' }}
      aria-label={he.brand.besdFull}
      role="note"
    >
      {he.brand.besd}
    </span>
  );
}
