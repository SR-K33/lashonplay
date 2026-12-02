import { useState } from 'react';
import { ExternalLink, ShieldCheck, TriangleAlert, BookOpen, PenLine, Landmark } from 'lucide-react';
import clsx from 'clsx';
import type { Source, Verification } from '@/content/schema';
import { verificationKind, type VerificationKind } from '@/content/verification';
import { he } from '@/copy/he';

const TIER_LABEL: Record<Source['tier'], string> = {
  official: 'רשמי',
  official_derived: 'נגזר מהחומר הרשמי',
  academy: 'האקדמיה ללשון העברית',
  reference: 'מקור מקצועי',
  draft: 'תוכן מקורי',
};

const KIND_ICON: Record<VerificationKind, typeof ShieldCheck> = {
  official: Landmark,
  checked: ShieldCheck,
  pending: TriangleAlert,
  original: PenLine,
};

/** 2026-11-30 → 30.11.2026 */
function fmtDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${Number(m[3])}.${Number(m[2])}.${m[1]}` : iso;
}

/** תג מקור + מצב אימות — לחיצה פותחת פרטים: מה המצב אומר, המקורות, ויומן הבדיקה */
export function SourceBadge({ source, verification, sources }: { source: Source; verification: Verification; sources?: Source[] }) {
  const [open, setOpen] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const kind = verificationKind(source, verification);
  const Icon = KIND_ICON[kind];
  const copy = he.verification.kind[kind];
  const all = (sources && sources.length ? sources : [source]).filter((s) => s.tier !== 'draft');
  const showTier = kind === 'checked' || kind === 'pending';
  const explain = kind === 'pending' && verification.reason ? verification.reason : copy.explain;
  return (
    <div className="text-[0.85rem]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={clsx(
          'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 font-semibold',
          kind === 'pending' ? 'border-warning/60 text-warning' : 'border-line text-ink',
        )}
      >
        <Icon size={15} strokeWidth={1.75} aria-hidden />
        {copy.label}
        {showTier && <span className="font-normal opacity-75">· {TIER_LABEL[source.tier]}</span>}
      </button>
      {open && (
        <div className="mt-2 space-y-1.5 border-s-2 border-line ps-3 text-muted">
          <p className={clsx(kind === 'pending' && 'text-warning')}>{explain}</p>
          {all.map((s, i) => (
            <p key={i} className="flex items-start gap-1.5">
              <BookOpen size={14} className="mt-1 shrink-0" aria-hidden />
              <span>
                {s.name}
                {s.locator ? ` — ${s.locator}` : ''}
                {s.url && (
                  <a href={s.url} target="_blank" rel="noreferrer" className="ms-1 inline-flex items-center gap-0.5 text-primary underline">
                    קישור <ExternalLink size={12} aria-hidden />
                  </a>
                )}
              </span>
            </p>
          ))}
          {verification.at && (
            <p className="text-[0.8rem]">
              {he.verification.checkedOn}
              <bdi>{fmtDate(verification.at)}</bdi>
            </p>
          )}
          {verification.note && (
            <div>
              <button
                type="button"
                onClick={() => setShowLog((v) => !v)}
                aria-expanded={showLog}
                className="inline-flex min-h-11 items-center text-[0.8rem] font-semibold text-primary underline"
              >
                {he.verification.checkLog}
              </button>
              {showLog && <p className="text-[0.8rem]">{verification.note}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
