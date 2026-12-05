import { Link } from 'react-router';
import { ArrowLeft, ScrollText, Target, Undo2, Zap } from 'lucide-react';
import { useHasOfficialPack } from '@/content';
import { TOPICS, TOPIC_ORDER } from '@/content/topics';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { availableCount } from '@/engine/session';
import { mistakeIds } from '@/engine/progress';
import { PageHeader, SectionTitle, TopicIcon } from '@/components/ui';

export function PracticeHub() {
  const g = useG();
  const settings = useProgress((s) => s.settings);
  const items = useProgress((s) => s.items);
  const mistakes = mistakeIds(items).length;
  const hasOfficial = useHasOfficialPack();
  return (
    <div>
      <PageHeader title="תרגול" subtitle={g(['בחר נושא — או תן למערכת לבחור בשבילך', 'בחרי נושא — או תני למערכת לבחור בשבילך', 'בחרו נושא — או תנו למערכת לבחור בשבילכם'])} />

      <div className="grid gap-3 sm:grid-cols-2">
        {TOPIC_ORDER.map((t) => (
          <Link key={t} to={t === 'essay' ? '/essay' : t === 'idioms' ? '/idioms' : `/practice/${t}`} className="card flex items-center gap-4 p-4 transition-transform active:scale-[0.99]">
            <TopicIcon topic={t} size={52} />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[1.1rem] font-bold">{TOPICS[t].label}</p>
              <p className="text-[0.9rem] text-muted">{TOPICS[t].blurb}</p>
              <p className="mt-1 text-[0.8rem] font-semibold" style={{ color: TOPICS[t].colorVar }}>
                {TOPICS[t].weight}% מהציון · {availableCount(t, settings.showUnverified, settings.includeOfficial)} {t === 'idioms' ? 'ניבים' : t === 'essay' ? 'נושאים' : 'שאלות'}
              </p>
            </div>
            <ArrowLeft size={20} className="text-muted" />
          </Link>
        ))}
      </div>

      <SectionTitle>מצבי תרגול</SectionTitle>
      <div className="card divide-y divide-line">
        <Row to="/session?mode=continue" icon={<Target size={20} />} title="תרגול מותאם" sub="המערכת בוחרת לפי חולשות, טעויות וחזרה מרווחת" />
        <Row to="/session?mode=sprint" icon={<Zap size={20} />} title="אתגר 60 שניות" sub="כמה תשובות נכונות בדקה אחת?" />
        <Row to="/mistakes" icon={<Undo2 size={20} />} title="מחברת הטעויות" sub={mistakes ? `${mistakes} פריטים לתיקון` : 'אין כרגע טעויות פתוחות'} />
        <Row to="/session?mode=diagnostic" icon={<Target size={20} />} title="מבחן מיפוי" sub="12 שאלות לפי משקלות המבחן — ובסוף תמונת מצב" />
        {hasOfficial && (
          <Row to="/session?mode=official" icon={<ScrollText size={20} />} title="השאלון הרשמי לדוגמה" sub="32 שאלות חלק א' בסדר המקורי" />
        )}
      </div>
    </div>
  );
}

function Row({ to, icon, title, sub }: { to: string; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2">
      <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-surface-2 text-primary">{icon}</span>
      <span className="flex-1">
        <span className="block font-display font-semibold">{title}</span>
        <span className="text-[0.9rem] text-muted">{sub}</span>
      </span>
      <ArrowLeft size={18} className="text-muted" />
    </Link>
  );
}
