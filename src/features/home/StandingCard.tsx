import { Link } from 'react-router';
import { ChevronLeft } from 'lucide-react';
import { blueprint } from '@/content';
import { MCQ_TOPICS, TOPICS } from '@/content/topics';
import { useProgress, type SimRecord } from '@/store/useProgress';
import { essayNeeded } from '@/engine/sim';
import { topicCells } from '@/engine/progress';
import { loadDraft } from '@/features/sim/simDraft';
import { Mosaic } from '@/components/Mosaic';
import { Row, Rows } from '@/components/Row';
import { useG } from '@/lib/gender';

/** יעד: 4 חיבורים מלאים על זמן עד המבחן (אחד בכל ~3 ימים) */
export const ESSAY_GOAL = 4;
const NO_SIMS: SimRecord[] = []; // הפניה יציבה לסלקטור

/** מונה חיבורים על זמן — ארבעה ריבועים */
export function EssayCounter({ className }: { className?: string }) {
  const written = useProgress((s) => s.essayStats.written);
  const done = Math.min(written, ESSAY_GOAL);
  return (
    <Rows className={className}>
      <Row
        to="/essay/write"
        title="חיבורים על זמן"
        sub={written >= ESSAY_GOAL ? 'היעד הושג. כל חיבור נוסף הוא בונוס' : 'יעד: 4 חיבורים מלאים עד המבחן'}
        trail={
          <span className="flex gap-1" role="img" aria-label={`${done} מתוך ${ESSAY_GOAL}`}>
            {Array.from({ length: ESSAY_GOAL }, (_, i) => (
              <span key={i} className={i < done ? 'size-3.5 rounded-[3px] bg-m-mastered' : 'size-3.5 rounded-[3px] bg-m-new'} />
            ))}
          </span>
        }
      />
    </Rows>
  );
}

/** שני כפתורי הסימולציה — בהתקדמות */
export function SimLinks() {
  return (
    <Rows>
      <Row to="/sim?kind=a" title="סימולציה, חלק א׳" sub="32 שאלות, טיימר לבחירה" />
      <Row to="/sim?kind=full" title="סימולציה מלאה" sub="שעתיים: חלק א׳ וחיבור" />
    </Rows>
  );
}

/** "איפה אני עומד" בבית: שורה מהסימולציה האחרונה + פסיפס קטן */
export function StandingCard() {
  const g = useG();
  const sims = useProgress((s) => s.sims) ?? NO_SIMS;
  const items = useProgress((s) => s.items);
  const last = sims.at(-1);
  const prev = sims.at(-2);
  const draft = loadDraft();
  const groups = MCQ_TOPICS.map((t) => ({ topic: t, cells: topicCells(t, items) }));
  const total = groups.reduce((s, g) => s + g.cells.length, 0);
  const green = groups.reduce((s, g) => s + g.cells.filter((c) => c === 'mastered').length, 0);
  const need = last ? essayNeeded(last.partA) : null;

  return (
    <section aria-labelledby="standing" className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="standing" className="font-display text-[1.25rem] font-medium">
          {g(['איפה אני עומד', 'איפה אני עומדת'])}
        </h2>
        <Link to="/progress" className="inline-flex min-h-11 items-center gap-1 text-[0.85rem] font-semibold">
          <span className="text-correct">
            <bdi className="tabular">
              {green}/{total}
            </bdi>{' '}
            ירוקים
          </span>
          <ChevronLeft size={15} aria-hidden />
        </Link>
      </div>

      {draft && (
        <Rows>
          <Row to={`/sim?kind=${draft.kind}`} title="יש סימולציה באמצע" sub="להמשיך מאיפה שעצרת" />
        </Rows>
      )}

      {last && need != null ? (
        <p className="text-[0.95rem] leading-relaxed">
          סימולציה אחרונה:{' '}
          <b className="font-display text-[1.2rem] font-medium tabular">
            <bdi>{last.partA}/50</bdi>
          </b>{' '}
          בחלק א׳
          {prev && (
            <span className="text-muted">
              {' '}
              (<bdi dir="ltr">{last.partA - prev.partA > 0 ? `+${last.partA - prev.partA}` : last.partA - prev.partA}</bdi>)
            </span>
          )}
          .{' '}
          {need > 50 ? (
            <>גם חיבור מושלם לא יספיק ל-{blueprint.passScore}, כדאי לחזק את חלק א׳.</>
          ) : (
            <>
              החיבור צריך{' '}
              <span className="marker font-semibold">
                <bdi>{need}/50</bdi>
              </span>
              .
            </>
          )}
        </p>
      ) : (
        <p className="text-[0.95rem] text-muted">
          עוד אין סימולציה.{' '}
          <Link to="/sim?kind=a" className="font-semibold text-ink underline underline-offset-4">
            32 שאלות בפורמט המבחן
          </Link>
          , בלי לחץ זמן, ואז רואים בדיוק איפה עומדים מול {blueprint.passScore}.
        </p>
      )}

      <div className="space-y-1.5">
        {groups.map((g) => (
          <div key={g.topic} className="flex items-start gap-2.5">
            <span className="w-14 shrink-0 text-[0.75rem] leading-tight text-muted">{TOPICS[g.topic].short}</span>
            <Mosaic cells={g.cells} label={TOPICS[g.topic].label} size="sm" className="min-w-0 flex-1" />
          </div>
        ))}
      </div>
    </section>
  );
}
