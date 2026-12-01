import clsx from 'clsx';
import { he } from '@/copy/he';

/** חתימת היוצר: מונוגרמה SR + משפט. */
export function Signature({ className }: { className?: string }) {
  return (
    <footer className={clsx('flex flex-col items-center gap-1.5 text-center', className)}>
      <div className="flex items-center gap-2.5" aria-hidden="true">
        <span className="h-px w-8 bg-line" />
        <Monogram />
        <span className="h-px w-8 bg-line" />
      </div>
      <p className="text-[0.85rem] text-muted" style={{ fontFamily: 'var(--font-niqqud)' }}>
        <span className="sr-only">
          <bdi dir="ltr">SR</bdi> ·{' '}
        </span>
        {he.brand.signature}
      </p>
    </footer>
  );
}

function Monogram() {
  return (
    <span className="marker inline-block -rotate-2 font-display text-[0.95rem] font-bold tracking-[0.12em]" dir="ltr">
      SR
    </span>
  );
}
