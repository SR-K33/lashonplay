import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ArrowLeft, FileText, Layers, Puzzle, Target, Undo2, Zap } from 'lucide-react';
import clsx from 'clsx';
import { blueprint } from '@/content';
import { TOPICS, TOPIC_ORDER } from '@/content/topics';
import { daysBetween } from '@/lib/date';
import { TodayPlan } from './TodayPlan';
import { FinalWeek } from './FinalWeek';
import { ExamDayCard } from './ExamDayCard';
import { useHomeToday } from './useHomeToday';
import { finalWeekDay } from '@/engine/dailyPlan';
import { StandingCard } from './StandingCard';
import { EssayActivityLine } from './EssayActivityLine';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { essayActivity, mistakeIds, readiness, topicProgress } from '@/engine/progress';
import { he } from '@/copy/he';
import { reviewCount } from '@/engine/review';
import { isDue } from '@/engine/srs';
import { officialIdioms } from '@/content';
import { Button, ProgressBar, Ring, SectionTitle, TopicIcon } from '@/components/ui';
import { ActiveRoomBanner } from '@/features/social/MyRooms';
import { HomeSocialBanner } from '@/features/social/HomeSocialBanner';

export function HomePage() {
  const g = useG();
  const nav = useNavigate();
  const name = useProgress((s) => s.profile.name);
  const items = useProgress((s) => s.items);
  const attempts = useProgress((s) => s.attempts);
  const essayStats = useProgress((s) => s.essayStats);
  const diagnostic = useProgress((s) => s.diagnostic);
  const day = useProgress((s) => s.day);
  const markDone = useProgress((s) => s.markDone);

  const progress = useMemo(() => TOPIC_ORDER.map((t) => topicProgress(t, items, attempts, essayStats)), [items, attempts, essayStats]);
  const ready = readiness(progress);
  const essay = useMemo(() => essayActivity(essayStats, items), [essayStats, items]);
  const today = useHomeToday();
  const left = daysBetween(today, blueprint.examDate);
  // השבוע האחרון (null עד 7 ימים לפני המבחן)
  const week = finalWeekDay(today, blueprint.examDate);
  const examToday = week?.special === 'examDay';
  // ביום שלפני המבחן וביום המבחן התוכנית עצמה מובילה לדף החזרה
  const reviewLed = examToday || week?.special === 'reviewOnly';
  const doneToday = day.key === today ? (day.done ?? []) : [];
  const mistakes = mistakeIds(items).length;
  // מה שדף החזרה מציג בפועל (בלי מילות קישור / פריטים שאינם בו) — כדי שהמספר יתאים לדף
  const reviewItems = useMemo(() => reviewCount(items), [items]);
  const now = Date.now();
  const dueIdioms = officialIdioms.filter((i) => isDue(items[i.id], now)).length;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'בוקר טוב' : hour < 18 ? 'צהריים טובים' : 'ערב טוב';

  return (
    <div>
      <ActiveRoomBanner />
      <HomeSocialBanner />
      {/* ברכה + ספירה לאחור */}
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-[24px] bg-ink p-5 text-bg sm:p-7"
      >
        <div className="pointer-events-none absolute -end-10 -top-8 h-40 w-56 -rotate-12 rounded-[30px] bg-marker opacity-90" aria-hidden />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <p className="text-[0.95rem] opacity-80">
              {greet}
              {name ? `, ${name}` : ''}
            </p>
            <p className="mt-3 font-display text-[1rem] opacity-80">מבחן הפטור בהבעה</p>
            <p className="font-display text-[2.6rem] font-bold leading-none">
              {left > 0 ? (
                <>
                  עוד <bdi className="tabular">{left}</bdi> {left === 1 ? 'יום' : 'ימים'}
                </>
              ) : left === 0 ? (
                'היום! בהצלחה'
              ) : (
                'המבחן מאחוריך'
              )}
            </p>
            <p className="mt-1 text-[0.9rem] opacity-75">13.12.2026 · ציון עובר 66</p>
          </div>
          <div className="relative text-ink" title={he.plan2.readinessHint}>
            <Ring value={ready} size={92} stroke={9} color="var(--primary)">
              <div className="grid h-[74px] w-[74px] place-items-center rounded-full bg-bg">
                <div className="text-center leading-tight">
                  <div className="font-display text-[1.35rem] font-bold tabular">{Math.round(ready * 100)}%</div>
                  <div className="text-[0.7rem] text-muted">{he.plan2.readiness}</div>
                </div>
              </div>
            </Ring>
          </div>
        </div>
        {/* ביום המבחן — פעילות אחת בלבד (כרטיס יום המבחן), בלי "המשך לתרגל" */}
        {!examToday && (
          <div className="relative mt-5">
            <Button variant="marker" className="w-full" onClick={() => nav('/session?mode=continue')}>
              {g(['המשך לתרגל', 'המשיכי לתרגל', 'המשיכו לתרגל'])}
              <ArrowLeft size={20} />
            </Button>
            <p className="mt-2 text-center text-[0.85rem] opacity-75">
              {dueIdioms > 0 ? `${dueIdioms} ניבים לחזרה · ` : ''}
              {mistakes > 0 ? `${mistakes} טעויות לתיקון · ` : ''}~5 דקות
            </p>
          </div>
        )}
      </motion.section>

      {/* שלושת הימים האחרונים — דף החזרה בראש */}
      {left >= 0 && left <= 3 && !reviewLed && <ReviewLink prominent count={reviewItems} />}

      {/* השבוע האחרון: הימים עד המבחן והסימולציות */}
      {week && !examToday && <FinalWeek today={today} examDate={blueprint.examDate} doneToday={doneToday} />}

      {/* התוכנית של היום — מחליפה את יעד ה-XP; ביום המבחן — כרטיס יום המבחן בלבד */}
      {examToday ? <ExamDayCard examToday onReview={() => markDone('review')} /> : <TodayPlan />}
      {week && !examToday && <ExamDayCard examToday={false} onReview={() => markDone('review')} />}

      {/* איפה אני עומד — ציון צפוי מסימולציות, לא מ-XP */}
      <StandingCard />

      {left > 3 && reviewItems > 0 && <ReviewLink count={reviewItems} />}

      {/* פעולות מהירות */}
      <SectionTitle>{g(['מה בא לך היום?', 'מה בא לך היום?', 'מה בא לכם היום?'])}</SectionTitle>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <QuickAction to="/idioms/cards" icon={<Layers size={22} />} title="כרטיסיות" sub="ניבים" color="var(--t-idiom)" />
        <QuickAction to="/session?mode=sprint" icon={<Zap size={22} />} title="אתגר 60 שניות" sub={g(he.plan2.sprintSub)} color="var(--t-punct)" />
        <QuickAction to="/idioms/match" icon={<Puzzle size={22} />} title="התאמת זוגות" sub="ניב ↔ פירוש" color="var(--t-spell)" />
        <QuickAction
          to="/mistakes"
          icon={<Undo2 size={22} />}
          title="מחברת טעויות"
          sub={mistakes ? `${mistakes} פריטים` : 'נקייה!'}
          color="var(--t-shib)"
        />
      </div>

      {!diagnostic && (
        <Link to="/session?mode=diagnostic" className="card mt-3 flex items-center gap-3 border-dashed p-4 transition-colors hover:bg-surface-2">
          <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-marker text-marker-ink">
            <Target size={22} />
          </span>
          <span className="flex-1">
            <span className="block font-display font-semibold">מבחן מיפוי — 12 שאלות</span>
            <span className="text-[0.9rem] text-muted">{g(['נגלה איפה אתה עומד ונתאים לך תרגול', 'נגלה איפה את עומדת ונתאים לך תרגול', 'נגלה איפה אתם עומדים ונתאים לכם תרגול'])}</span>
          </span>
          <ArrowLeft size={20} className="text-muted" />
        </Link>
      )}

      {/* התקדמות לפי נושא */}
      <SectionTitle action={<Link to="/progress" className="text-[0.9rem] font-semibold text-primary">לפירוט</Link>}>
        ההתקדמות שלך
      </SectionTitle>
      <div className="card divide-y divide-line">
        {progress.map((p) => (
          <Link key={p.topic} to={p.topic === 'essay' ? '/essay' : `/practice/${p.topic}`} className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2">
            <TopicIcon topic={p.topic} size={40} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display font-semibold">{TOPICS[p.topic].label}</span>
                <span className="text-[0.8rem] text-muted">{TOPICS[p.topic].weight}% מהציון</span>
              </div>
              {p.topic === 'essay' ? (
                <EssayActivityLine a={essay} className="mt-1.5" />
              ) : (
                <ProgressBar value={p.ratio} color={TOPICS[p.topic].colorVar} className="mt-2" label={TOPICS[p.topic].label} />
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function ReviewLink({ prominent = false, count }: { prominent?: boolean; count: number }) {
  return (
    <Link
      to="/review"
      className={clsx(
        'mt-4 flex min-h-14 items-center gap-3 rounded-[18px] p-4 transition-colors',
        prominent ? 'bg-marker text-marker-ink' : 'card hover:bg-surface-2',
      )}
    >
      <FileText size={22} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-display font-semibold">דף חזרה אחרון</span>
        <span className={clsx('text-[0.85rem]', prominent ? 'opacity-80' : 'text-muted')}>
          {count === 0 ? 'אין כרגע טעויות פתוחות' : `${count === 1 ? 'טעות פתוחה אחת' : `${count} טעויות פתוחות`}, מקובצות לפי כלל — אפשר להדפיס`}
        </span>
      </span>
      <ArrowLeft size={18} aria-hidden />
    </Link>
  );
}

function QuickAction({ to, icon, title, sub, color }: { to: string; icon: React.ReactNode; title: string; sub: string; color: string }) {
  return (
    <Link to={to} className="card group flex flex-col gap-3 p-4 transition-transform active:scale-[0.98]">
      <span className="grid h-11 w-11 place-items-center rounded-[14px] transition-transform group-hover:-rotate-6" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)`, color }}>
        {icon}
      </span>
      <span>
        <span className="block font-display font-semibold leading-tight">{title}</span>
        <span className="text-[0.85rem] text-muted">{sub}</span>
      </span>
    </Link>
  );
}
