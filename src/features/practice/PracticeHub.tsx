import { useMemo } from 'react';
import { ScrollText, Target } from 'lucide-react';
import { hasOfficialPack } from '@/content';
import { TOPICS, TOPIC_ORDER } from '@/content/topics';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { availableCount } from '@/engine/session';
import { topicProgress } from '@/engine/progress';
import { PageHeader } from '@/components/ui';
import { MasteryBar } from '@/components/Mastery';
import { Row, Rows } from '@/components/Row';
import { QuickActions } from './QuickActions';

export function PracticeHub() {
  const g = useG();
  const settings = useProgress((s) => s.settings);
  const items = useProgress((s) => s.items);
  const attempts = useProgress((s) => s.attempts);
  const essayStats = useProgress((s) => s.essayStats);
  const progress = useMemo(() => TOPIC_ORDER.map((t) => topicProgress(t, items, attempts, essayStats)), [items, attempts, essayStats]);

  return (
    <div className="space-y-8">
      <PageHeader title="תרגול" subtitle={g(['בחר נושא, או תן למערכת לבחור בשבילך', 'בחרי נושא, או תני למערכת לבחור בשבילך'])} />

      <QuickActions />

      <section aria-labelledby="topics">
        <h2 id="topics" className="mb-2 font-display text-[1.25rem] font-medium">
          לפי נושא
        </h2>
        <Rows>
          {progress.map((p) => {
            const t = p.topic;
            const count = availableCount(t, settings.showUnverified, settings.includeOfficial);
            return (
              <Row
                key={t}
                to={t === 'essay' ? '/essay' : t === 'idioms' ? '/idioms' : `/practice/${t}`}
                title={TOPICS[t].label}
                sub={
                  <span className="block">
                    {TOPICS[t].weight} נק׳ במבחן, {count} {t === 'idioms' ? 'ניבים' : t === 'essay' ? 'נושאים' : 'שאלות'}
                    {t !== 'essay' && <MasteryBar counts={p.counts} label={TOPICS[t].label} compact className="mt-1.5" />}
                  </span>
                }
              />
            );
          })}
        </Rows>
      </section>

      <section aria-labelledby="modes">
        <h2 id="modes" className="mb-2 font-display text-[1.25rem] font-medium">
          מצבי תרגול
        </h2>
        <Rows>
          <Row to="/session?mode=continue" lead={<Target size={20} strokeWidth={1.75} aria-hidden />} title="תרגול מותאם" sub="המערכת בוחרת לפי חולשות, טעויות וחזרה מרווחת" />
          <Row to="/session?mode=diagnostic" lead={<Target size={20} strokeWidth={1.75} aria-hidden />} title="מבחן מיפוי" sub="12 שאלות לפי משקלות המבחן, ובסוף תמונת מצב" />
          {hasOfficialPack && (
            <Row to="/session?mode=official" lead={<ScrollText size={20} strokeWidth={1.75} aria-hidden />} title="השאלון הרשמי לדוגמה" sub="32 שאלות חלק א׳ בסדר המקורי, זמין מקומית בלבד" />
          )}
        </Rows>
      </section>
    </div>
  );
}
