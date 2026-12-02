import { useMemo } from 'react';
import { Link } from 'react-router';
import { ChevronLeft, FileText, Target } from 'lucide-react';
import clsx from 'clsx';
import { blueprint } from '@/content';
import { TOPIC_ORDER } from '@/content/topics';
import { daysBetween } from '@/lib/date';
import { useToday } from '@/lib/useToday';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { topicProgress } from '@/engine/progress';
import { homeHeadline } from '@/engine/dailyPlan';
import { reviewCount } from '@/engine/review';
import { Row, Rows } from '@/components/Row';
import { TodayPlan, useDailyPlan } from './TodayPlan';
import { StandingCard } from './StandingCard';
import { HomeSocialLine } from './HomeSocialLine';

export function HomePage() {
  const g = useG();
  const name = useProgress((s) => s.profile.name);
  const items = useProgress((s) => s.items);
  const attempts = useProgress((s) => s.attempts);
  const essayStats = useProgress((s) => s.essayStats);
  const diagnostic = useProgress((s) => s.diagnostic);

  const progress = useMemo(() => TOPIC_ORDER.map((t) => topicProgress(t, items, attempts, essayStats)), [items, attempts, essayStats]);
  const plan = useDailyPlan(progress);
  const head = homeHeadline(plan);
  const left = daysBetween(useToday(), blueprint.examDate);
  // מה שדף החזרה מציג בפועל — כדי שהמספר יתאים לדף
  const reviewItems = useMemo(() => reviewCount(items), [items]);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'בוקר טוב' : hour < 18 ? 'צהריים טובים' : 'ערב טוב';
  const finalDays = left >= 0 && left <= 3;

  return (
    <div className="space-y-7 pt-1">
      {finalDays && <ReviewLink prominent count={reviewItems} />}

      <section className="space-y-3">
        <div className="flex items-baseline justify-between gap-3 text-[0.85rem] text-muted">
          <span>
            {greet}
            {name ? `, ${name}` : ''}
          </span>
          <span className="font-semibold text-ink">
            {left > 1 ? (
              <>
                <bdi className="tabular">{left}</bdi> ימים למבחן
              </>
            ) : left === 1 ? (
              'מחר המבחן'
            ) : left === 0 ? (
              'היום המבחן. בהצלחה!'
            ) : (
              'המבחן מאחוריך'
            )}
          </span>
        </div>

        {left >= 0 && (
          <h1 className="font-display text-[1.8rem] font-medium leading-tight text-balance sm:text-[2.1rem]">
            {head.state === 'allDone' ? (
              <>
                כל התוכנית של היום <span className="marker">הושלמה</span>.
              </>
            ) : head.state === 'minimumDone' ? (
              <>
                <span className="marker">המינימום הושלם</span>. מה שנשאר הוא בונוס.
              </>
            ) : (
              <>
                עוד <span className="marker">{head.stepsLeft === 1 ? 'צעד אחד' : `${head.stepsLeft} צעדים`}</span> {g(['ותסיים', 'ותסיימי'])} את המינימום של היום.
              </>
            )}
          </h1>
        )}

        <Link
          to="/session?mode=continue"
          className="flex min-h-14 items-center justify-between rounded-[14px] bg-primary px-5 text-primary-ink transition-transform active:scale-[0.99]"
        >
          <span className="text-[1.05rem] font-semibold">{g(['המשך לתרגל', 'המשיכי לתרגל'])}</span>
          <ChevronLeft size={22} className="text-marker dark:text-primary-ink" aria-hidden />
        </Link>
        <HomeSocialLine />
      </section>

      {left >= 0 && <TodayPlan plan={plan} />}

      <StandingCard />

      <Rows>
        {!finalDays && reviewItems > 0 && <ReviewLink count={reviewItems} />}
        {!diagnostic && (
          <Row
            to="/session?mode=diagnostic"
            lead={<Target size={20} strokeWidth={1.75} aria-hidden />}
            title="מבחן מיפוי, 12 שאלות"
            sub={g(['נגלה איפה אתה עומד ונתאים לך תרגול', 'נגלה איפה את עומדת ונתאים לך תרגול'])}
          />
        )}
      </Rows>
    </div>
  );
}

function ReviewLink({ prominent = false, count }: { prominent?: boolean; count: number }) {
  const sub = count === 0 ? 'אין כרגע טעויות פתוחות' : `${count === 1 ? 'טעות פתוחה אחת' : `${count} טעויות פתוחות`}, מקובצות לפי כלל. אפשר להדפיס.`;
  if (!prominent) return <Row to="/review" lead={<FileText size={20} strokeWidth={1.75} aria-hidden />} title="דף חזרה" sub={sub} />;
  return (
    <Link to="/review" className={clsx('flex min-h-14 items-center gap-3 rounded-[14px] bg-marker px-4 py-3 text-marker-ink')}>
      <FileText size={22} strokeWidth={1.75} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[1.15rem] font-medium">דף חזרה אחרון</span>
        <span className="block text-[0.85rem] opacity-80">{sub}</span>
      </span>
      <ChevronLeft size={18} aria-hidden />
    </Link>
  );
}
