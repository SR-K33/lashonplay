import clsx from 'clsx';
import { BookOpen, Check, Info, X } from 'lucide-react';
import type { Rule } from '@/content/schema';
import { he } from '@/copy/he';
import { SourceBadge } from '@/components/SourceBadge';

/**
 * כרטיס כלל: כותרת, הסבר, דוגמאות נכון/שגוי, הערה ללומד, מקור + עמוד ותג אימות.
 * compact — בתוך רשימה או משוב (בלי מסגרת וכותרת גדולה).
 */
export function RuleCard({ rule, compact = false, className }: { rule: Rule; compact?: boolean; className?: string }) {
  const sources = [rule.source, ...(rule.alsoSources ?? [])];
  const cited = sources.filter((s) => s.tier !== 'draft');
  return (
    <article className={clsx(compact ? 'space-y-2' : 'card space-y-3 p-5', className)} aria-labelledby={`rule-${rule.id}`}>
      <h2 id={`rule-${rule.id}`} className={clsx('flex items-start gap-2 font-display font-bold leading-snug', compact ? 'text-[1.05rem]' : 'text-[1.3rem]')}>
        <BookOpen size={compact ? 18 : 22} className="mt-1 shrink-0 text-primary" aria-hidden />
        <span>{rule.title}</span>
      </h2>
      <p className={clsx('leading-relaxed', compact ? 'text-[0.98rem]' : 'text-[1.05rem]')}>{rule.body}</p>

      {(rule.correctExamples.length > 0 || rule.wrongExamples.length > 0) && (
        <ul className="space-y-1.5 text-[0.98rem]">
          {rule.correctExamples.map((ex, i) => (
            <li key={`c${i}`} className="flex items-start gap-2 rounded-[10px] bg-correct-soft px-3 py-2">
              <Check size={18} strokeWidth={3} className="mt-0.5 shrink-0 text-correct" aria-hidden />
              <span>
                <span className="font-semibold text-correct">{he.learn.correctEx}: </span>
                {ex}
              </span>
            </li>
          ))}
          {rule.wrongExamples.map((ex, i) => (
            <li key={`w${i}`} className="flex items-start gap-2 rounded-[10px] bg-wrong-soft px-3 py-2">
              <X size={18} strokeWidth={3} className="mt-0.5 shrink-0 text-wrong" aria-hidden />
              <span>
                <span className="font-semibold text-wrong">{he.learn.wrongEx}: </span>
                {ex}
              </span>
            </li>
          ))}
        </ul>
      )}

      {rule.note && (
        <p className="flex items-start gap-2 rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-[0.95rem]">
          <Info size={17} className="mt-0.5 shrink-0 text-muted" aria-hidden />
          <span>
            <span className="font-semibold">{he.learn.note}: </span>
            {rule.note}
          </span>
        </p>
      )}

      {cited.length > 0 && (
        <p className="text-[0.85rem] text-muted">
          {he.learn.source}:{' '}
          {cited.map((s, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              {s.name}
              {s.locator ? `, ${s.locator}` : ''}
            </span>
          ))}
        </p>
      )}
      <SourceBadge source={rule.source} verification={rule.verification} sources={sources} />
    </article>
  );
}
