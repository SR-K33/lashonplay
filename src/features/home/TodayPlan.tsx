import { useMemo } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { blueprint, officialIdioms } from '@/content';
import { TOPICS } from '@/content/topics';
import { daysBetween } from '@/lib/date';
import { useToday } from '@/lib/useToday';
import { useProgress } from '@/store/useProgress';
import { buildDailyPlan, PLAN_MINUTES, type DailyPlan, type PlanMinutes, type PlanStep } from '@/engine/dailyPlan';
import { hasUsableMeaning } from '@/engine/idioms';
import { masteryOf } from '@/engine/srs';
import type { TopicProgress } from '@/engine/progress';
import { Row, Rows } from '@/components/Row';

/** התוכנית של היום — לפי הזמן הפנוי, בלי אשמה על ימים שפוספסו */
export function useDailyPlan(progress: TopicProgress[]): DailyPlan {
  const items = useProgress((s) => s.items);
  const day = useProgress((s) => s.day);
  const essayLastDay = useProgress((s) => s.essayLastDay);
  const showUnverified = useProgress((s) => s.settings.showUnverified);
  const minutes = useProgress((s) => s.settings.planMinutes ?? 20);
  const today = useToday();
  const daysLeft = daysBetween(today, blueprint.examDate);
  return useMemo(() => {
    const newLeft = officialIdioms.filter((i) => hasUsableMeaning(i, showUnverified) && masteryOf(items[i.id]) === 'new').length;
    return buildDailyPlan({
      minutes,
      newLeft,
      daysLeft,
      progress,
      lastEssayDay: essayLastDay,
      today,
      doneToday: day.key === today ? (day.done ?? []) : [],
    });
  }, [items, showUnverified, minutes, daysLeft, progress, essayLastDay, today, day]);
}

export function TodayPlan({ plan }: { plan: DailyPlan }) {
  const minutes = useProgress((s) => s.settings.planMinutes ?? 20);
  const setSettings = useProgress((s) => s.setSettings);

  return (
    <section aria-labelledby="today-plan">
      <div className="flex items-center justify-between gap-3">
        <h2 id="today-plan" className="font-display text-[1.25rem] font-medium">
          התוכנית של היום
        </h2>
        <label className="flex min-h-11 items-center">
          <span className="sr-only">זמן לימוד היום</span>
          <select
            value={minutes}
            onChange={(e) => setSettings({ planMinutes: Number(e.target.value) as PlanMinutes })}
            className="min-h-11 cursor-pointer rounded-[10px] border border-line bg-bg px-2 font-semibold text-ink"
          >
            {PLAN_MINUTES.map((m) => (
              <option key={m} value={m}>
                {m} דק׳
              </option>
            ))}
          </select>
        </label>
      </div>
      <Rows className="mt-1">
        {plan.steps.map((s, n) => (
          <StepRow key={s.id} step={s} n={n + 1} extended={n >= 2} />
        ))}
      </Rows>
    </section>
  );
}

function stepText(s: PlanStep): { title: string; sub: string } {
  switch (s.id) {
    case 'idioms':
      return { title: 'ניבים', sub: s.newIdioms ? `${s.newIdioms} חדשים וחזרות` : 'חזרה על מה שהגיע זמנו' };
    case 'mixed':
      return { title: 'תרגול מעורב', sub: '10 שאלות מכל הנושאים, כמו במבחן' };
    case 'weak':
      return { title: `הנושא החלש: ${s.topic ? TOPICS[s.topic].short : ''}`, sub: '10 שאלות ממוקדות' };
    case 'essay':
      return s.essayKind === 'write' ? { title: 'חיבור על זמן', sub: 'יום חיבור, כתיבה מלאה' } : { title: 'בונה שלד לחיבור', sub: 'החיבור הבא בעוד כמה ימים' };
  }
}

function StepRow({ step, n, extended }: { step: PlanStep; n: number; extended: boolean }) {
  const t = stepText(step);
  return (
    <Row
      to={step.to}
      done={step.done}
      title={t.title}
      sub={step.done ? 'בוצע' : extended ? `מורחב. ${t.sub}` : t.sub}
      lead={
        <span
          className={clsx(
            'grid size-7 shrink-0 place-items-center rounded-full border-[1.5px] text-[0.8rem] font-semibold',
            step.done ? 'border-marker bg-marker text-marker-ink' : extended ? 'border-dashed border-muted text-muted' : 'border-ink text-ink',
          )}
          aria-hidden
        >
          {step.done ? <Check size={15} strokeWidth={2.8} /> : <bdi>{n}</bdi>}
        </span>
      }
    />
  );
}
