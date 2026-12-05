import { Link } from 'react-router';
import { ArrowLeft, FileText } from 'lucide-react';
import clsx from 'clsx';
import { blueprint } from '@/content';
import { he } from '@/copy/he';
import { useG } from '@/lib/gender';
import { ESSAY_RECOMMENDED_MIN, PART_A_PACE_MIN } from '@/engine/sim';

/** חלוקת החיבור לשלבים — הערכה שלנו, לא רשמית */
const ESSAY_PLAN_MIN = 10;
const ESSAY_PROOF_MIN = 10;

const t = he.plan2.examCard;

function Ours({ children }: { children: string }) {
  return <span className="ms-2 rounded-full bg-warning-soft px-2 py-0.5 text-[0.72rem] font-semibold text-warning">{children}</span>;
}

/**
 * כרטיס יום המבחן: חלוקת זמן מוצעת בתוך משך המבחן (blueprint), אורך החיבור לפי
 * דפי ההדרכה, ודף החזרה המודפס כפעילות היחידה ביום המבחן.
 * כל מה שאינו מדפי ההדרכה מסומן "הערכה שלנו" / "הצעה שלנו".
 */
export function ExamDayCard({ examToday, onReview }: { examToday: boolean; onReview: () => void }) {
  const g = useG();
  const total = blueprint.durationMinutes;
  const essayWrite = ESSAY_RECOMMENDED_MIN - ESSAY_PLAN_MIN - ESSAY_PROOF_MIN;
  const split = [
    { label: t.partA, min: PART_A_PACE_MIN, color: 'var(--t-shib)' },
    { label: t.essayPlan, min: ESSAY_PLAN_MIN, color: 'var(--t-essay)' },
    { label: t.essayWrite, min: essayWrite, color: 'var(--t-essay)' },
    { label: t.essayProof, min: ESSAY_PROOF_MIN, color: 'var(--t-essay)' },
  ];

  return (
    <section className={clsx('mt-4 rounded-[18px] p-4 sm:p-5', examToday ? 'border-2 border-primary bg-surface' : 'card')} aria-labelledby="exam-day">
      <h2 id="exam-day" className="font-display text-[1.15rem] font-bold">
        {examToday ? t.titleToday : t.titleBefore}
      </h2>

      {/* פעילות אחת ביום המבחן */}
      <div className="mt-3">
        {!examToday && <h3 className="font-display font-semibold">{t.oneThingTitle}</h3>}
        <p className="mt-1 text-[0.95rem]">
          {g(t.oneThing)}
          <Ours>{t.oursSuggestion}</Ours>
        </p>
        <Link
          to="/review"
          onClick={onReview}
          className={clsx(
            'mt-2 flex min-h-12 items-center gap-3 rounded-[14px] px-4 py-2 font-semibold transition-colors',
            examToday ? 'bg-marker text-marker-ink' : 'border border-line hover:bg-surface-2',
          )}
        >
          <FileText size={20} aria-hidden />
          <span className="flex-1">{t.reviewLink}</span>
          <ArrowLeft size={18} aria-hidden />
        </Link>
      </div>

      {/* חלוקת הזמן */}
      <div className="mt-5">
        <h3 className="font-display font-semibold">
          {t.splitTitle} · <bdi className="tabular">{total}</bdi> {t.minutesOf}
          <Ours>{t.ours}</Ours>
        </h3>
        <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          {split.map((s, n) => (
            <span
              key={s.label}
              className={clsx('h-full', n > 0 && 'border-s-2 border-surface')}
              style={{ width: `${(s.min / total) * 100}%`, background: s.color, opacity: n === 0 ? 1 : 0.55 + n * 0.15 }}
            />
          ))}
        </div>
        <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[0.9rem] sm:grid-cols-4">
          {split.map((s) => (
            <li key={s.label} className="flex items-baseline gap-2 sm:block">
              <span>{s.label}</span>{' '}
              <span className="font-semibold">
                <bdi className="tabular">{s.min}</bdi> דק'
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* אורך החיבור — רק לפני המבחן, כשעוד אפשר לתרגל */}
      {!examToday && (
        <div className="mt-5">
          <h3 className="font-display font-semibold">{t.lengthTitle}</h3>
          <p className="mt-1 text-[0.95rem]">
            <span className="font-semibold">{t.lengthOfficial}</span> <span className="text-[0.85rem] text-muted">({t.lengthSource})</span>
          </p>
          <p className="mt-1 text-[0.95rem]">
            {g(t.lengthTip)}
            <Ours>{t.oursSuggestion}</Ours>
          </p>
        </div>
      )}
    </section>
  );
}
