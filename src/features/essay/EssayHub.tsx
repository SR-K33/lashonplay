import { useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence } from 'motion/react';
import { ArrowLeft, ChevronDown, Highlighter, Link2, ListOrdered, NotebookPen, Share2 } from 'lucide-react';
import clsx from 'clsx';
import { essayBank, getOfficialEssayPrompts } from '@/content';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { countWords } from '@/engine/peerReview';
import { socialEnabled } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { SourceBadge } from '@/components/SourceBadge';
import { PageHeader, Pill, SectionTitle } from '@/components/ui';
import { EssayCounter } from '@/features/home/StandingCard';
import { MyEssayReviews } from './MyEssayReviews';
import { ShareEssayDialog } from './ShareEssayDialog';

export function EssayHub() {
  const g = useG();
  const stats = useProgress((s) => s.essayStats);
  const essays = useProgress((s) => s.essays);
  const [open, setOpen] = useState<string | null>(null);
  const [sharing, setSharing] = useState<{ promptId: string; body: string } | null>(null);
  const signedIn = useSocial((s) => !!s.userId) && socialEnabled;

  return (
    <div>
      <PageHeader title="כתיבת חיבור" subtitle="50% מהציון · נושא אחד מתוך ארבעה · עמוד וחצי עד שני עמודים" />

      <div className="relative overflow-hidden rounded-[20px] bg-[color-mix(in_srgb,var(--t-essay)_12%,var(--surface))] p-5">
        <p className="font-display text-[1.1rem] font-bold">ארבעה שלבים לחיבור טוב</p>
        <ol className="mt-2 space-y-1 text-[0.98rem]">
          <li>
            <span className="marker font-semibold">1. פענוח</span> — מה בדיוק השאלה דורשת?
          </li>
          <li>
            <span className="font-semibold">2. שלד</span> — פתיחה, פסקאות טיעון, סיום
          </li>
          <li>
            <span className="font-semibold">3. קישור</span> — מילות קישור מדויקות בין רעיונות ופסקאות
          </li>
          <li>
            <span className="font-semibold">4. כתיבה ובדיקה</span> — על זמן, ואז רשימת בדיקה
          </li>
        </ol>
      </div>

      <EssayCounter className="mt-4" />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Tool to="/essay/task-words" icon={<Highlighter size={22} />} title="פענוח משימה" sub={g(['סמן בטוש את מילות המשימה', 'סמני בטוש את מילות המשימה', 'סמנו בטוש את מילות המשימה'])} done={stats.taskWords} />
        <Tool to="/essay/outline" icon={<ListOrdered size={22} />} title="בונה שלד" sub={g(['סדר פסקאות לחיבור הגיוני', 'סדרי פסקאות לחיבור הגיוני', 'סדרו פסקאות לחיבור הגיוני'])} done={stats.outlines} />
        <Tool to="/session?mode=connectives" icon={<Link2 size={22} />} title="מילות קישור" sub={`${essayBank.connectives.length} מילים לפי סוג הקשר`} />
        <Tool to="/essay/write" icon={<NotebookPen size={22} />} title="כתיבה על זמן" sub="טיימר, מונה מילים ובדיקה עצמית" done={stats.written} />
      </div>

      {essayBank.paragraphTemplates.length > 0 && (
        <>
          <SectionTitle>איך בונים פסקה</SectionTitle>
          <div className="space-y-2">
            {essayBank.paragraphTemplates.map((t) => {
              const isOpen = open === t.id;
              return (
                <div key={t.id} className="card">
                  <button type="button" onClick={() => setOpen(isOpen ? null : t.id)} aria-expanded={isOpen} className="flex min-h-14 w-full items-center gap-3 px-4 text-start">
                    <span className="flex-1 font-display font-semibold">{t.title}</span>
                    <ChevronDown size={18} className={clsx('text-muted transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div className="space-y-3 px-4 pb-4">
                      <ol className="list-inside list-decimal space-y-1">
                        {t.steps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ol>
                      {t.exampleText && <p className="rounded-[12px] bg-surface-2 p-3 text-[0.95rem]">{t.exampleText}</p>}
                      <SourceBadge source={t.source} verification={t.verification} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {Object.keys(essays).length > 0 && (
        <>
          <SectionTitle>הטיוטות שלי</SectionTitle>
          <ul className="space-y-2">
            {Object.values(essays).map((e) => {
              const p = [...getOfficialEssayPrompts(), ...essayBank.prompts].find((x) => x.id === e.promptId);
              const words = countWords(e.text);
              return (
                <li key={e.promptId} className="card flex items-stretch">
                  <Link to={`/essay/write?prompt=${e.promptId}`} className="flex min-w-0 flex-1 items-center gap-3 rounded-[inherit] p-4 hover:bg-surface-2">
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-1 font-semibold">{p?.text ?? e.promptId}</span>
                      <span className="text-[0.85rem] text-muted">
                        <bdi>{words}</bdi> מילים · {new Date(e.updatedAt).toLocaleDateString('he-IL')}
                      </span>
                    </span>
                    <ArrowLeft size={18} className="text-muted" />
                  </Link>
                  {signedIn && words >= 20 && (
                    <button
                      type="button"
                      onClick={() => setSharing({ promptId: e.promptId, body: e.text })}
                      className="grid w-14 shrink-0 place-items-center border-s border-line text-muted hover:bg-surface-2 hover:text-primary"
                      aria-label="שיתוף לביקורת בקבוצה"
                      title="שיתוף לביקורת בקבוצה"
                    >
                      <Share2 size={19} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <MyEssayReviews />

      <AnimatePresence>{sharing && <ShareEssayDialog promptId={sharing.promptId} body={sharing.body} onClose={() => setSharing(null)} />}</AnimatePresence>
    </div>
  );
}

function Tool({ to, icon, title, sub, done }: { to: string; icon: React.ReactNode; title: string; sub: string; done?: number }) {
  return (
    <Link to={to} className="card flex items-center gap-4 p-4 transition-transform active:scale-[0.99]">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[color-mix(in_srgb,var(--t-essay)_15%,transparent)] text-t-essay">{icon}</span>
      <span className="flex-1">
        <span className="block font-display font-semibold">{title}</span>
        <span className="text-[0.9rem] text-muted">{sub}</span>
      </span>
      {done ? <Pill tone="correct">✓ {done}</Pill> : <ArrowLeft size={18} className="text-muted" />}
    </Link>
  );
}
