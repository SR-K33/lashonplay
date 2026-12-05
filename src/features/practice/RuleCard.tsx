import clsx from 'clsx';
import { BookOpen, Check, ExternalLink, Info, X } from 'lucide-react';
import type { Rule, Source } from '@/content/schema';
import { he } from '@/copy/he';
import { SourceBadge } from '@/components/SourceBadge';

const URL_RE = /https?:\/\/[^\s)'"\]]+/g;

/** פירוק טקסט (למשל locator) לטקסט ולכתובות — כדי להציג כתובת כקישור קצר ולא כמחרוזת ארוכה */
export function textWithLinks(text: string): ({ text: string } | { url: string })[] {
  const out: ({ text: string } | { url: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(URL_RE)) {
    const url = m[0].replace(/[.,;:]+$/, '');
    const at = m.index ?? 0;
    if (at > last) out.push({ text: text.slice(last, at) });
    out.push({ url });
    last = at + url.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

function SourceLink({ url }: { url: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-primary underline">
      {he.learn.link} <ExternalLink size={12} aria-hidden />
    </a>
  );
}

function SourceText({ s }: { s: Source }) {
  const parts = s.locator ? textWithLinks(s.locator) : [];
  const urlInLocator = parts.some((x) => 'url' in x && x.url === s.url);
  return (
    <>
      {s.name}
      {parts.length > 0 && ', '}
      {parts.map((x, i) => ('url' in x ? <SourceLink key={i} url={x.url} /> : <span key={i}>{x.text}</span>))}
      {s.url && !urlInLocator && (
        <>
          {' '}
          <SourceLink url={s.url} />
        </>
      )}
    </>
  );
}

/**
 * כרטיס כלל: כותרת, הסבר, דוגמאות נכון/שגוי, הערה ללומד, מקור + עמוד ותג אימות.
 * compact — בתוך רשימה או משוב (בלי מסגרת וכותרת גדולה).
 */
export function RuleCard({ rule, compact = false, className }: { rule: Rule; compact?: boolean; className?: string }) {
  const sources = [rule.source, ...(rule.alsoSources ?? [])];
  const cited = sources.filter((s) => s.tier !== 'draft');
  return (
    <article className={clsx('[overflow-wrap:anywhere]', compact ? 'space-y-2' : 'card space-y-3 p-5', className)} aria-labelledby={`rule-${rule.id}`}>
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
        <p className="text-[0.85rem] text-muted" data-rule-source>
          {he.learn.source}:{' '}
          {cited.map((s, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              <SourceText s={s} />
            </span>
          ))}
        </p>
      )}
      <SourceBadge source={rule.source} verification={rule.verification} sources={sources} />
    </article>
  );
}
