import { useState } from 'react';
import { ExternalLink, ShieldCheck, TriangleAlert, BookOpen } from 'lucide-react';
import clsx from 'clsx';
import type { Source, Verification } from '@/content/schema';
import { he } from '@/copy/he';

const TIER_LABEL: Record<Source['tier'], string> = {
  official: 'רשמי',
  official_derived: 'נגזר מהחומר הרשמי',
  academy: 'האקדמיה ללשון העברית',
  reference: 'מקור מקצועי',
  draft: 'תוכן מקורי',
};

/** תג מקור + סטטוס אימות — לחיצה פותחת פרטים */
export function SourceBadge({ source, verification, sources }: { source: Source; verification: Verification; sources?: Source[] }) {
  const [open, setOpen] = useState(false);
  const ok = verification.status === 'verified' || verification.status === 'source_verified';
  const all = sources && sources.length ? sources : [source];
  return (
    <div className="text-[0.85rem]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={clsx(
          'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 font-semibold',
          ok ? 'border-line text-ink' : 'border-warning/60 text-warning',
        )}
      >
        {ok ? <ShieldCheck size={15} strokeWidth={1.75} aria-hidden /> : <TriangleAlert size={15} strokeWidth={1.75} aria-hidden />}
        {ok ? (source.tier === 'official' ? 'מקור רשמי' : he.verification[verification.status]) : he.verification.needs_review}
        {source.tier !== 'official' && <span className="font-normal opacity-75">· {TIER_LABEL[source.tier]}</span>}
      </button>
      {open && (
        <div className="mt-2 space-y-1.5 border-s-2 border-line ps-3 text-muted">
          {!ok && <p className="text-warning">{he.verification.unverifiedNote}</p>}
          {all.map((s, i) => (
            <p key={i} className="flex items-start gap-1.5">
              <BookOpen size={14} className="mt-1 shrink-0" />
              <span>
                {s.name}
                {s.locator ? ` — ${s.locator}` : ''}
                {s.url && (
                  <a href={s.url} target="_blank" rel="noreferrer" className="ms-1 inline-flex items-center gap-0.5 text-primary underline">
                    קישור <ExternalLink size={12} />
                  </a>
                )}
              </span>
            </p>
          ))}
          {verification.note && <p className="text-[0.8rem]">הערה: {verification.note}</p>}
        </div>
      )}
    </div>
  );
}
