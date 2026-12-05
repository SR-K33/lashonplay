import { useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence } from 'motion/react';
import { ArrowLeft, ChevronDown, Highlighter, Link2, ListOrdered, NotebookPen, Share2 } from 'lucide-react';
import clsx from 'clsx';
import { essayBank, getOfficialEssayPrompts } from '@/content';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { he } from '@/copy/he';
import { countWords } from '@/engine/peerReview';
import { socialEnabled } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { SourceBadge } from '@/components/SourceBadge';
import { PageHeader, Pill, SectionTitle } from '@/components/ui';
import { EssayCounter } from '@/features/home/StandingCard';
import { MyEssayReviews } from './MyEssayReviews';
import { ShareEssayDialog } from './ShareEssayDialog';
import { LessonLink, useVisibleLessons } from './EssayLessons';
import { PairLink, useVisiblePairs } from './ModelPairPage';

const t = he.essayLearn;

export function EssayHub() {
  const g = useG();
  const stats = useProgress((s) => s.essayStats);
  const essays = useProgress((s) => s.essays);
  const [open, setOpen] = useState<string | null>(null);
  const [sharing, setSharing] = useState<{ promptId: string; body: string } | null>(null);
  const signedIn = useSocial((s) => !!s.userId) && socialEnabled;
  const lessons = useVisibleLessons();
  const pairs = useVisiblePairs();

  return (
    <div>
      <PageHeader title="כתיבת חיבור" subtitle="50% מהציון · נושא אחד מתוך ארבעה · עמוד וחצי עד שני עמודים" />

      <div className="relative overflow-hidden rounded-[20px] bg-[color-mix(in_srgb,var(--t-essay)_12%,var(--surface))] p-5">
        <p className="font-display text-[1.1rem] font-bold">{t.stagesTitle}</p>
        <ol className="mt-2 space-y-1 text-[0.98rem]">
          {t.stages.map((st, i) => (
            <li key={st.name}>
              <span className={clsx('font-semibold', i === 0 && 'marker')}>
                <bdi>{i + 1}</bdi>. {st.name}
              </span>{' '}
              — {st.text}
            </li>
          ))}
        </ol>
      </div>

      <EssayCounter className="mt-4" />

      {(lessons.length > 0 || pairs.length > 0) && (
        <>
          <SectionTitle>{t.learnTitle}</SectionTitle>
          <ul className="grid gap-3 sm:grid-cols-2">
            {lessons.map((l, i) => (
              <li key={l.id}>
                <LessonLink lesson={l} n={i + 1} />
              </li>
            ))}
            {pairs.map((p) => (
              <li key={p.id}>
                <PairLink pair={p} />
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle>{t.toolsTitle}</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        <Tool stage={0} to="/essay/task-words" icon={<Highlighter size={22} />} title="פענוח משימה" sub={g(['סמן בטוש את מילות המשימה', 'סמני בטוש את מילות המשימה'])} done={stats.taskWords} />
        <Tool stage={2} to="/essay/outline" icon={<ListOrdered size={22} />} title="בונה שלד" sub={g(['סדר פסקאות לחיבור הגיוני', 'סדרי פסקאות לחיבור הגיוני'])} done={stats.outlines} />
        <Tool stage={3} to="/session?mode=connectives" icon={<Link2 size={22} />} title="מילות קישור" sub={`${essayBank.connectives.length} מילים לפי סוג הקשר`} />
        <Tool stage={3} to="/essay/write" icon={<NotebookPen size={22} />} title={t.write.title} sub={t.write.sub} done={stats.written} />
      </div>

      {essayBank.paragraphTemplates.length > 0 && (
        <>
          <SectionTitle>איך בונים פסקה</SectionTitle>
          <div className="space-y-2">
            {essayBank.paragraphTemplates.map((tp) => {
              const isOpen = open === tp.id;
              return (
                <div key={tp.id} className="card">
                  <button type="button" onClick={() => setOpen(isOpen ? null : tp.id)} aria-expanded={isOpen} className="flex min-h-14 w-full items-center gap-3 px-4 text-start">
                    <span className="flex-1 font-display font-semibold">{tp.title}</span>
                    <ChevronDown size={18} className={clsx('text-muted transition-transform', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div className="space-y-3 px-4 pb-4">
                      <ol className="list-inside list-decimal space-y-1">
                        {tp.steps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ol>
                      {tp.exampleText && <p className="rounded-[12px] bg-surface-2 p-3 text-[0.95rem]">{tp.exampleText}</p>}
                      <SourceBadge source={tp.source} verification={tp.verification} />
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

function Tool({ stage, to, icon, title, sub, done }: { stage: number; to: string; icon: React.ReactNode; title: string; sub: string; done?: number }) {
  return (
    <Link to={to} className="card flex items-center gap-4 p-4 transition-transform active:scale-[0.99]">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[14px] bg-[color-mix(in_srgb,var(--t-essay)_15%,transparent)] text-t-essay">{icon}</span>
      <span className="flex-1">
        <span className="block text-[0.78rem] font-semibold text-muted">
          {t.stageTag} <bdi>{stage + 1}</bdi> · {t.stages[stage]?.name}
        </span>
        <span className="block font-display font-semibold">{title}</span>
        <span className="text-[0.9rem] text-muted">{sub}</span>
      </span>
      {done ? <Pill tone="correct">✓ {done}</Pill> : <ArrowLeft size={18} className="text-muted" />}
    </Link>
  );
}
