import clsx from 'clsx';
import { motion } from 'motion/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { BookOpen, Highlighter, NotebookPen, Pilcrow, Quote, SpellCheck, type LucideIcon } from 'lucide-react';
import type { Topic } from '@/content/schema';
import { TOPICS } from '@/content/topics';

/* ===== Button ===== */
type Variant = 'primary' | 'secondary' | 'ghost' | 'marker';
export function Button({
  variant = 'primary',
  size = 'lg',
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'lg' }) {
  return (
    <button
      {...rest}
      className={clsx(
        'relative inline-flex items-center justify-center gap-2 font-display font-semibold transition-[transform,box-shadow,background] duration-100 disabled:cursor-not-allowed disabled:opacity-45',
        'active:translate-y-[2px] disabled:active:translate-y-0',
        size === 'lg' ? 'min-h-14 rounded-[14px] px-6 text-[1.05rem]' : 'min-h-11 rounded-[12px] px-4 text-[0.95rem]',
        variant === 'primary' &&
          'bg-primary text-primary-ink shadow-[0_3px_0_var(--primary-strong)] active:shadow-[0_1px_0_var(--primary-strong)] dark:shadow-[0_3px_0_#5a4fd6]',
        variant === 'secondary' && 'border border-line bg-surface text-ink shadow-[0_2px_0_var(--border)] active:shadow-none',
        variant === 'ghost' && 'text-muted hover:bg-surface-2',
        variant === 'marker' && 'bg-marker text-marker-ink shadow-[0_3px_0_#d9b91f] active:shadow-[0_1px_0_#d9b91f]',
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ===== ProgressBar — מתמלא מימין לשמאל ===== */
export function ProgressBar({ value, color = 'var(--primary)', className, label }: { value: number; color?: string; className?: string; label?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div
      className={clsx('h-2.5 w-full overflow-hidden rounded-full bg-surface-2', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={label}
    >
      <motion.div
        className="h-full rounded-full"
        style={{ background: color }}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ type: 'spring', stiffness: 120, damping: 22 }}
      />
    </div>
  );
}

/* ===== Ring ===== */
export function Ring({ value, size = 64, stroke = 7, color = 'var(--primary)', children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--surface-2)" strokeWidth={stroke} fill="none" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ type: 'spring', stiffness: 80, damping: 20 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/* ===== TopicIcon ===== */
const ICONS: Record<Topic, LucideIcon> = {
  idioms: Quote,
  shibbushim: Highlighter,
  spelling: SpellCheck,
  punctuation: Pilcrow,
  essay: NotebookPen,
};
export function TopicIcon({ topic, size = 44 }: { topic: Topic; size?: number }) {
  const Icon = ICONS[topic] ?? BookOpen;
  const color = TOPICS[topic].colorVar;
  return (
    <span
      className="inline-grid shrink-0 place-items-center rounded-[14px]"
      style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
      aria-hidden
    >
      <Icon size={size * 0.5} strokeWidth={2.1} />
    </span>
  );
}

/* ===== Pill / Chip ===== */
export function Pill({ children, className, tone = 'neutral' }: { children: ReactNode; className?: string; tone?: 'neutral' | 'warning' | 'correct' | 'primary' }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.8rem] font-semibold',
        tone === 'neutral' && 'bg-surface-2 text-muted',
        tone === 'warning' && 'bg-warning-soft text-warning',
        tone === 'correct' && 'bg-correct-soft text-correct',
        tone === 'primary' && 'bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] text-primary',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-7 flex items-end justify-between gap-3">
      <h2 className="text-[1.15rem] font-bold">{children}</h2>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, back }: { title: string; subtitle?: string; back?: ReactNode }) {
  return (
    <header className="mb-5 pt-2">
      {back}
      <h1 className="text-[1.75rem] font-bold leading-tight">{title}</h1>
      {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
    </header>
  );
}
