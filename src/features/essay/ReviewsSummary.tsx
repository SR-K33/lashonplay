import { essayBank } from '@/content';
import { groupByDomain, summarizeChecks } from '@/engine/peerReview';
import { he } from '@/copy/he';
import type { EssayReview } from '@/social/essays';

/** סיכום הביקורות על חיבור: כמה סימנו כן/לא/לא בטוח לכל סעיף, וההערות. משמש את הכותב ואת חברי הקבוצה. */
export function ReviewsSummary({ reviews }: { reviews: EssayReview[] }) {
  if (!reviews.length) return <p className="text-[0.9rem] text-muted">עוד אין ביקורות.</p>;
  const sum = summarizeChecks(reviews, essayBank.selfCheck.map((c) => c.id));
  const marked = essayBank.selfCheck.filter((c) => {
    const s = sum[c.id]!;
    return s.yes + s.no + s.unsure > 0;
  });
  return (
    <div className="space-y-4">
      {marked.length > 0 && (
        <div>
          <p className="font-semibold">רשימת הבדיקה</p>
          {groupByDomain(marked).map((grp) => (
            <div key={grp.domain} className="mt-3">
              <p className="font-display text-[0.9rem] font-bold text-muted">{he.essayLearn.domains[grp.domain]}</p>
              <ul className="mt-1 space-y-2">
                {grp.items.map((c) => {
                  const s = sum[c.id]!;
                  return (
                    <li key={c.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line pb-2 text-[0.95rem] last:border-0">
                      <span className="min-w-0 flex-1">{c.text}</span>
                      <span className="flex shrink-0 gap-2 text-[0.85rem] font-semibold">
                        <Count n={s.yes} label="כן" sign="✓" cls="text-correct" />
                        <Count n={s.no} label="לא" sign="✗" cls="text-wrong" />
                        <Count n={s.unsure} label="לא בטוח/ה" sign="?" cls="text-muted" />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      <ul className="space-y-3">
        {reviews.map((r, i) => (
          <li key={i} className="rounded-[12px] bg-surface-2 p-3">
            <p className="text-[0.85rem] font-semibold text-muted">{r.is_me ? 'הביקורת שלך' : r.nickname}</p>
            {r.good && (
              <p className="mt-1 whitespace-pre-wrap">
                <span className="font-semibold text-correct">טוב: </span>
                {r.good}
              </p>
            )}
            {r.improve && (
              <p className="mt-1 whitespace-pre-wrap">
                <span className="font-semibold text-warning">לשפר: </span>
                {r.improve}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Count({ n, label, sign, cls }: { n: number; label: string; sign: string; cls: string }) {
  return (
    <span className={n ? cls : 'text-muted opacity-60'} aria-label={`${label}: ${n}`}>
      {sign} <bdi>{n}</bdi>
    </span>
  );
}
