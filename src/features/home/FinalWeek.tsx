import clsx from 'clsx';
import { Check, ClipboardCheck, FileText, Flag, Timer } from 'lucide-react';
import { he } from '@/copy/he';
import { finalWeekDays, type FinalWeekSpecial } from '@/engine/dailyPlan';

const ICON: Record<FinalWeekSpecial, typeof Flag> = {
  simA: ClipboardCheck,
  simFull: ClipboardCheck,
  simShort: Timer,
  reviewOnly: FileText,
  examDay: Flag,
};

/** מה ב-day.done מסמן שהיום המיוחד בוצע */
const DONE_KEY: Partial<Record<FinalWeekSpecial, string>> = { simA: 'sim:a', simShort: 'sim:a', simFull: 'sim:full', reviewOnly: 'review' };

function dateParts(key: string): { weekday: number; dayOfMonth: number; label: string } {
  const d = new Date(key + 'T00:00:00');
  return { weekday: d.getDay(), dayOfMonth: d.getDate(), label: `${d.getDate()}.${d.getMonth() + 1}` };
}

/** רצועת השבוע האחרון: יום־יום עד המבחן, ומה מתוכנן בכל יום מיוחד */
export function FinalWeek({ today, examDate, doneToday }: { today: string; examDate: string; doneToday: string[] }) {
  const days = finalWeekDays(examDate);
  const todayEntry = days.find((d) => d.date === today);
  const next = days.find((d) => d.date > today && d.special);
  const focus = todayEntry?.special ? todayEntry : next;

  return (
    <section className="card mt-4 p-4 sm:p-5" aria-labelledby="final-week">
      <h2 id="final-week" className="font-display text-[1.15rem] font-bold">
        {he.plan2.finalWeek}
      </h2>
      <ol className="mt-3 grid grid-cols-8 gap-1 sm:gap-2">
        {days.map((d) => {
          const { weekday, dayOfMonth, label } = dateParts(d.date);
          const isToday = d.date === today;
          const past = d.date < today;
          const doneKey = d.special ? DONE_KEY[d.special] : undefined;
          const done = isToday && doneKey != null && doneToday.includes(doneKey);
          const Icon = d.special ? ICON[d.special] : null;
          const state = isToday ? he.plan2.finalWeekToday : past ? he.plan2.finalWeekPast : null;
          return (
            <li
              key={d.date}
              aria-current={isToday ? 'date' : undefined}
              aria-label={[`יום ${he.plan2.weekdayNames[weekday]} ${label}`, d.special ? he.plan2.special[d.special].title : null, state, done ? 'בוצע' : null]
                .filter(Boolean)
                .join(', ')}
              className={clsx(
                'flex min-h-[4.75rem] min-w-0 flex-col items-center justify-start gap-0.5 rounded-[12px] py-1.5 text-center',
                isToday ? 'border-2 border-primary bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))]' : 'border border-line',
                past && 'opacity-50',
                d.special === 'examDay' && !isToday && 'bg-marker/30',
              )}
            >
              <span className="text-[0.7rem] text-muted" aria-hidden>
                {isToday ? he.plan2.finalWeekToday : he.plan2.weekdays[weekday]}
              </span>
              <bdi className="font-display text-[1.05rem] font-bold tabular leading-none" aria-hidden>
                {dayOfMonth}
              </bdi>
              {d.special && Icon && (
                <span className="mt-0.5 flex flex-col items-center gap-0.5" aria-hidden>
                  {done ? <Check size={15} strokeWidth={3} className="text-correct" /> : <Icon size={15} className="text-primary" />}
                  <span className="whitespace-nowrap text-[0.65rem] font-semibold leading-tight tracking-tight">{he.plan2.special[d.special].short}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {focus?.special && (
        <p className="mt-3 text-[0.9rem]">
          <span className="font-semibold">{focus.date === today ? `${he.plan2.finalWeekToday}: ` : `יום ${he.plan2.weekdayNames[dateParts(focus.date).weekday]} `}</span>
          {focus.date !== today && (
            <>
              <bdi className="tabular">{dateParts(focus.date).label}</bdi>
              {' — '}
            </>
          )}
          {he.plan2.special[focus.special].title}
        </p>
      )}
    </section>
  );
}
