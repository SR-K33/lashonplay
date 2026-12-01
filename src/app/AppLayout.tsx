import { Link, NavLink, Outlet, useLocation } from 'react-router';
import clsx from 'clsx';
import { ChartNoAxesColumn, Dumbbell, Flame, House, NotebookPen, Quote, Users } from 'lucide-react';
import { he } from '@/copy/he';
import { streakAlive, useProgress } from '@/store/useProgress';
import { levelFromXp } from '@/engine/scoring';

const NAV = [
  { to: '/', label: he.nav.home, icon: House, end: true },
  { to: '/practice', label: he.nav.practice, icon: Dumbbell },
  { to: '/idioms', label: he.nav.idioms, icon: Quote },
  { to: '/essay', label: he.nav.essay, icon: NotebookPen },
  { to: '/friends', label: he.nav.friends, icon: Users },
  { to: '/progress', label: he.nav.progress, icon: ChartNoAxesColumn },
];

export function StatsBar() {
  const xp = useProgress((s) => s.xp);
  const streak = useProgress((s) => s.streak);
  const alive = streakAlive(streak.lastDay);
  const { level } = levelFromXp(xp);
  return (
    <div className="flex items-center gap-2 text-[0.95rem] font-display font-semibold">
      <span className={clsx('inline-flex items-center gap-1 rounded-full px-2.5 py-1', alive ? 'bg-[color-mix(in_srgb,#ff7a1a_14%,transparent)] text-[#e0610a] dark:text-[#ff9a4d]' : 'bg-surface-2 text-muted')} title="רצף ימים">
        <Flame size={17} fill={alive ? 'currentColor' : 'none'} />
        <bdi className="tabular">{alive ? streak.current : 0}</bdi>
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2.5 py-1" title="רמה">
        רמה <bdi className="tabular">{level}</bdi>
      </span>
      <span className="inline-flex items-center gap-1 rounded-full bg-marker px-2.5 py-1 text-marker-ink" title="נקודות XP" dir="ltr">
        <span className="tabular">{xp.toLocaleString('he-IL')}</span> XP
      </span>
    </div>
  );
}

export function AppLayout() {
  const loc = useLocation();
  return (
    <div className="min-h-dvh lg:flex">
      {/* סרגל צד — מחשב */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-line bg-surface px-4 py-6 lg:flex">
        <Logo />
        <nav className="mt-8 flex flex-col gap-1" aria-label="ניווט ראשי">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                clsx(
                  'flex min-h-12 items-center gap-3 rounded-[12px] px-3 font-display font-semibold transition-colors',
                  isActive ? 'bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-primary' : 'text-muted hover:bg-surface-2 hover:text-ink',
                )
              }
            >
              <Icon size={21} />
              {label}
            </NavLink>
          ))}
        </nav>
        <Link to="/about" className="mt-auto inline-flex min-h-11 items-center text-[0.85rem] text-muted hover:text-ink">
          אודות
        </Link>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 border-b border-line bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 pt-1.5 lg:pt-0">
            <span className="lg:invisible">
              <Logo compact />
            </span>
            <StatsBar />
          </div>
        </header>
        <main key={loc.pathname} className="mx-auto max-w-3xl px-4 pb-28 pt-4 lg:pb-12">
          <Outlet />
        </main>
      </div>

      {/* סרגל תחתון — נייד */}
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface lg:hidden" aria-label="ניווט ראשי">
        <ul className="mx-auto grid max-w-xl grid-cols-6">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  clsx('flex min-h-16 flex-col items-center justify-center gap-0.5 text-[0.75rem] font-semibold', isActive ? 'text-primary' : 'text-muted')
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={clsx('grid h-8 w-11 place-items-center rounded-full transition-colors', isActive && 'bg-[color-mix(in_srgb,var(--primary)_14%,transparent)]')}>
                      <Icon size={21} strokeWidth={isActive ? 2.4 : 2} />
                    </span>
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2 font-display text-[1.2rem] font-bold" dir="ltr">
      <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-ink text-bg">
        <span className="relative">
          <span className="absolute inset-x-[-4px] bottom-0.5 h-2 -rotate-6 rounded-sm bg-marker" />
          <span className="relative font-display text-[1rem]">ל</span>
        </span>
      </span>
      {!compact && (
        <span>
          Lashon<span className="marker">Play</span>
        </span>
      )}
    </span>
  );
}
