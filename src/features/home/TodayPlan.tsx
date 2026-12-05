import { useMemo } from 'react';
import { Link } from 'react-router';
import clsx from 'clsx';
import { ArrowLeft, Check, Clock } from 'lucide-react';
import { blueprint, officialIdioms } from '@/content';
import { SUBTOPIC_LABELS, TOPICS } from '@/content/topics';
import { he } from '@/copy/he';
import { daysBetween } from '@/lib/date';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { buildDailyPlan, PLAN_MINUTES, SHORT_SIM_TIMER, weakestSubtopic, type FinalWeekSpecial, type PlanMinutes, type PlanStep } from '@/engine/dailyPlan';
import { FULL_MINUTES, SIM_TIMER_MINUTES } from '@/engine/sim';
import { useHomeToday } from './useHomeToday';
import { hasUsableMeaning } from '@/engine/idioms';
import { masteryOf } from '@/engine/srs';

/** התוכנית של היום — לפי הזמן הפנוי, בלי אשמה על ימים שפוספסו */
export function TodayPlan() {
  const g = useG();
  const items = useProgress((s) => s.items);
  const day = useProgress((s) => s.day);
  const essayLastDay = useProgress((s) => s.essayLastDay);
  const showUnverified = useProgress((s) => s.settings.showUnverified);
  const minutes = useProgress((s) => s.settings.planMinutes ?? 20);
  const setSettings = useProgress((s) => s.setSettings);
  const diagnostics = useProgress((s) => s.diagnostics);
  const markDone = useProgress((s) => s.markDone);

  const today = useHomeToday();
  const daysLeft = daysBetween(today, blueprint.examDate);
  const plan = useMemo(() => {
    const newLeft = officialIdioms.filter((i) => hasUsableMeaning(i, showUnverified) && masteryOf(items[i.id]) === 'new').length;
    return buildDailyPlan({
      minutes,
      newLeft,
      daysLeft,
      weak: weakestSubtopic(items, diagnostics ?? [], showUnverified),
      lastEssayDay: essayLastDay,
      today,
      examDate: blueprint.examDate,
      doneToday: day.key === today ? (day.done ?? []) : [],
    });
  }, [items, showUnverified, minutes, daysLeft, diagnostics, essayLastDay, today, day]);

  if (daysLeft < 0) return null;
  const reviewDay = plan.special === 'reviewOnly' || plan.special === 'examDay';

  return (
    <section className="card mt-4 p-4 sm:p-5" aria-labelledby="today-plan">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="today-plan" className="flex items-center gap-2 font-display text-[1.15rem] font-bold">
          התוכנית של היום
          {plan.essayDay && (
            <span className="rounded-full bg-[color-mix(in_srgb,var(--t-essay)_15%,transparent)] px-2.5 py-0.5 text-[0.8rem] font-semibold text-t-essay">{he.plan2.essayDay}</span>
          )}
        </h2>
        {!reviewDay && (
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-muted" aria-hidden />
            <span className="text-[0.85rem] text-muted" id="plan-minutes">
              {g(['כמה זמן יש לך היום?', 'כמה זמן יש לך היום?', 'כמה זמן יש לכם היום?'])}
            </span>
          </div>
        )}
      </div>
      {reviewDay ? (
        <p className="mt-2 text-[0.9rem] text-muted">{he.plan2.reviewOnlyNote}</p>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="plan-minutes">
          {PLAN_MINUTES.map((m: PlanMinutes) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={minutes === m}
              aria-label={`${m} דקות`}
              onClick={() => setSettings({ planMinutes: m })}
              className={clsx(
                'min-h-11 rounded-[12px] border-2 font-display font-semibold transition-colors',
                minutes === m ? 'border-primary bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))]' : 'border-line bg-surface hover:bg-surface-2',
              )}
            >
              <bdi>{m}</bdi> דק'
            </button>
          ))}
        </div>
      )}

      <ol className="mt-4 space-y-2">
        {plan.steps.map((s, n) => (
          <li key={s.id}>
            {n === plan.minimumSteps && <p className="mb-2 mt-3 text-[0.8rem] font-semibold text-muted">יעד מורחב</p>}
            <StepRow step={s} n={n + 1} essayDay={plan.essayDay} special={plan.special} onOpen={s.id === 'review' ? () => markDone('review') : undefined} />
          </li>
        ))}
      </ol>

      {plan.allDone ? (
        <p className="mt-3 rounded-[12px] bg-correct-soft p-3 text-center font-semibold text-correct">כל התוכנית של היום הושלמה ✓</p>
      ) : plan.minimumDone ? (
        <p className="mt-3 rounded-[12px] bg-correct-soft p-3 text-center font-semibold text-correct">
          המינימום הושלם ✓{plan.steps.length > plan.minimumSteps ? ' — מה שנשאר הוא בונוס' : ''}
        </p>
      ) : null}
    </section>
  );
}

function simSub(special: FinalWeekSpecial | null): string {
  if (special === 'simFull') return `${FULL_MINUTES} דקות — ${he.plan2.stepSimFullSub}`;
  if (special === 'simShort') return `${SIM_TIMER_MINUTES[SHORT_SIM_TIMER] ?? ''} ${he.plan2.stepSimShortSub}`;
  return he.plan2.stepSimASub;
}

function stepText(s: PlanStep, essayDay: boolean, special: FinalWeekSpecial | null): { title: string; sub: string } {
  switch (s.id) {
    case 'sim':
      return { title: special ? he.plan2.special[special].title : '', sub: simSub(special) };
    case 'review':
      return he.plan2.stepReview;
    case 'mistakes':
      return he.plan2.stepMistakes;
    case 'idioms':
      return { title: 'ניבים', sub: s.newIdioms ? `${s.newIdioms} חדשים + חזרות` : 'חזרה על מה שהגיע זמנו' };
    case 'mixed':
      return { title: 'תרגול מעורב', sub: '10 שאלות מכל הנושאים, כמו במבחן' };
    case 'weak':
      return {
        title: `${he.plan2.stepWeak}: ${s.topic ? TOPICS[s.topic].short : ''}${s.subtopic ? ` · ${SUBTOPIC_LABELS[s.subtopic] ?? s.subtopic}` : ''}`,
        sub: he.plan2.stepWeakSub,
      };
    case 'essay':
      if (s.essayKind === 'write') return he.plan2.stepWrite;
      return essayDay ? he.plan2.stepOutlineEssayDay : he.plan2.stepOutline;
  }
}

function StepRow({ step, n, essayDay, special, onOpen }: { step: PlanStep; n: number; essayDay: boolean; special: FinalWeekSpecial | null; onOpen?: () => void }) {
  const t = stepText(step, essayDay, special);
  return (
    <Link
      to={step.to}
      onClick={onOpen}
      className={clsx(
        'flex min-h-14 items-center gap-3 rounded-[14px] border px-3 py-2 transition-colors',
        step.done ? 'border-transparent bg-surface-2' : 'border-line hover:bg-surface-2',
      )}
    >
      <span
        className={clsx(
          'grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-[0.9rem] font-bold',
          step.done ? 'bg-correct text-bg' : 'bg-surface-2 text-muted',
        )}
        aria-hidden
      >
        {step.done ? <Check size={17} strokeWidth={3} /> : <bdi>{n}</bdi>}
      </span>
      <span className="min-w-0 flex-1">
        <span className={clsx('block font-display font-semibold leading-tight', step.done && 'text-muted line-through decoration-1')}>{t.title}</span>
        <span className="text-[0.85rem] text-muted">{step.done ? 'בוצע' : t.sub}</span>
      </span>
      {!step.done && <ArrowLeft size={18} className="text-muted" aria-hidden />}
    </Link>
  );
}
