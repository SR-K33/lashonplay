import { Link } from 'react-router';
import clsx from 'clsx';
import { ArrowLeft, Gauge, NotebookPen, Play } from 'lucide-react';
import { blueprint } from '@/content';
import { useG } from '@/lib/gender';
import { useProgress, type SimRecord } from '@/store/useProgress';
import { essayNeeded } from '@/engine/sim';
import { loadDraft } from '@/features/sim/simDraft';
import { ProgressBar } from '@/components/ui';

/** יעד: 4 חיבורים מלאים על זמן עד המבחן (יום חיבור כל יומיים — ESSAY_EVERY_DAYS) */
export const ESSAY_GOAL = 4;
const NO_SIMS: SimRecord[] = []; // הפניה יציבה לסלקטור

export function EssayCounter({ className }: { className?: string }) {
  const written = useProgress((s) => s.essayStats.written);
  const done = Math.min(written, ESSAY_GOAL);
  return (
    <Link to="/essay/write" className={clsx('card flex items-center gap-3 p-4 transition-colors hover:bg-surface-2', className)}>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[color-mix(in_srgb,var(--t-essay)_15%,transparent)] text-t-essay">
        <NotebookPen size={22} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-display font-semibold">חיבורים על זמן</span>
          <span className="font-display font-semibold tabular text-muted">
            <bdi>
              {done}/{ESSAY_GOAL}
            </bdi>
          </span>
        </span>
        <ProgressBar value={done / ESSAY_GOAL} color="var(--t-essay)" className="mt-1.5" label="חיבורים על זמן" />
        <span className="mt-1 block text-[0.8rem] text-muted">{written >= ESSAY_GOAL ? 'היעד הושג — כל חיבור נוסף הוא בונוס' : 'יעד: 4 חיבורים מלאים עד המבחן'}</span>
      </span>
    </Link>
  );
}

export function StandingCard() {
  const g = useG();
  const sims = useProgress((s) => s.sims) ?? NO_SIMS;
  const last = sims.at(-1);
  const prev = sims.at(-2);
  const draft = loadDraft();

  return (
    <section className="card mt-4 p-4 sm:p-5" aria-labelledby="standing">
      <div className="flex items-center gap-2">
        <Gauge size={20} className="text-primary" aria-hidden />
        <h2 id="standing" className="font-display text-[1.15rem] font-bold">
          {g(['איפה אני עומד', 'איפה אני עומדת', 'איפה אנחנו עומדים'])}
        </h2>
      </div>

      {draft && (
        <Link
          to={`/sim?kind=${draft.kind}`}
          className="mt-3 flex min-h-12 items-center gap-2 rounded-[12px] bg-warning-soft px-3 font-semibold text-warning"
        >
          <Play size={17} aria-hidden /> יש סימולציה באמצע — {g(['להמשיך', 'להמשיך', 'להמשיך'])}
        </Link>
      )}

      {last ? (
        <div className="mt-3">
          <p className="leading-relaxed">
            בסימולציה האחרונה ({new Date(last.at).toLocaleDateString('he-IL')}): <b className="font-display text-[1.3rem]">
              <bdi>{last.partA}/50</bdi>
            </b>{' '}
            בחלק א'
            {prev && (
              <span className="text-muted">
                {' '}
                (<bdi dir="ltr">{last.partA - prev.partA > 0 ? `+${last.partA - prev.partA}` : last.partA - prev.partA}</bdi> מהקודמת)
              </span>
            )}
            .
          </p>
          <p className="mt-1 text-[0.95rem]">
            {essayNeeded(last.partA) > 50 ? (
              <>לפי זה, גם חיבור מושלם לא יספיק ל-{blueprint.passScore} — כדאי לחזק את חלק א'.</>
            ) : (
              <>
                כדי לעבור, החיבור צריך לפחות <b><bdi>{essayNeeded(last.partA)}</bdi>/50</b>.
              </>
            )}
          </p>
          <p className="mt-1 text-[0.8rem] text-muted">
            <bdi>{sims.length}</bdi> סימולציות עד היום · הציון מבוסס על ביצועים בפועל, לא על XP
          </p>
        </div>
      ) : (
        <p className="mt-2 text-[0.95rem] text-muted">
          עוד אין סימולציה. 32 שאלות בפורמט המבחן, בלי לחץ זמן —{' '}
          {g(['ואז תדע בדיוק איפה אתה עומד מול 66.', 'ואז תדעי בדיוק איפה את עומדת מול 66.', 'ואז תדעו בדיוק איפה אתם עומדים מול 66.'])}
        </p>
      )}

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <SimLink to="/sim?kind=a" title="סימולציה — חלק א'" sub="32 שאלות · טיימר לבחירה" />
        <SimLink to="/sim?kind=full" title="סימולציה מלאה" sub="שעתיים: חלק א' + חיבור" />
      </div>

      <EssayCounter className="mt-3 shadow-none" />
    </section>
  );
}

function SimLink({ to, title, sub }: { to: string; title: string; sub: string }) {
  return (
    <Link to={to} className="flex min-h-14 items-center gap-3 rounded-[14px] border border-line px-3 py-2 transition-colors hover:bg-surface-2">
      <span className="min-w-0 flex-1">
        <span className="block font-display font-semibold leading-tight">{title}</span>
        <span className="text-[0.85rem] text-muted">{sub}</span>
      </span>
      <ArrowLeft size={18} className="text-muted" aria-hidden />
    </Link>
  );
}
