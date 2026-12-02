import { Link } from 'react-router';
import type { ReactNode } from 'react';
import { Layers, Puzzle, Undo2, Zap } from 'lucide-react';
import { useProgress } from '@/store/useProgress';
import { mistakeIds } from '@/engine/progress';
import { useG } from '@/lib/gender';

/** "מה בא לך היום?" — רשת 2×2 עם קווים דקים */
export function QuickActions() {
  const g = useG();
  const items = useProgress((s) => s.items);
  const mistakes = mistakeIds(items).length;
  return (
    <section aria-labelledby="quick">
      <h2 id="quick" className="mb-2 font-display text-[1.25rem] font-medium">
        מה בא לך היום?
      </h2>
      <div className="grid grid-cols-2 border-t border-line sm:grid-cols-4">
        <QuickAction to="/idioms/cards" icon={<Layers size={22} strokeWidth={1.75} />} title="כרטיסיות" sub="ניבים" />
        <QuickAction to="/session?mode=sprint" icon={<Zap size={22} strokeWidth={1.75} />} title="אתגר 60 שניות" sub={g(['כמה תספיק?', 'כמה תספיקי?'])} />
        <QuickAction to="/idioms/match" icon={<Puzzle size={22} strokeWidth={1.75} />} title="התאמת זוגות" sub="ניב ופירוש" />
        <QuickAction to="/mistakes" icon={<Undo2 size={22} strokeWidth={1.75} />} title="מחברת טעויות" sub={mistakes ? `${mistakes} פריטים` : 'אין טעויות פתוחות'} />
      </div>
    </section>
  );
}

function QuickAction({ to, icon, title, sub }: { to: string; icon: ReactNode; title: string; sub: string }) {
  return (
    <Link
      to={to}
      className="flex min-h-24 flex-col justify-between gap-3 border-b border-line p-3.5 transition-colors odd:border-e hover:bg-surface-2 sm:border-e sm:last:border-e-0"
    >
      <span aria-hidden>{icon}</span>
      <span className="min-w-0">
        <span className="block font-semibold leading-tight">{title}</span>
        <span className="block line-clamp-2 text-[0.8rem] text-muted">{sub}</span>
      </span>
    </Link>
  );
}
