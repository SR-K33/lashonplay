import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { Layers, Lightbulb, ListChecks, Puzzle, Search, X } from 'lucide-react';
import { officialIdioms, idioms as allIdioms } from '@/content';
import type { Idiom } from '@/content/schema';
import { useProgress } from '@/store/useProgress';
import { masteryOf, type Mastery } from '@/engine/srs';
import { SourceBadge } from '@/components/SourceBadge';
import { PageHeader, ProgressBar, SectionTitle } from '@/components/ui';

const M_LABEL: Record<Mastery, string> = { new: 'חדש', learning: 'בלמידה', review: 'בחזרה', mastered: 'נשלט' };
const M_CLASS: Record<Mastery, string> = {
  new: 'bg-surface-2 text-muted',
  learning: 'bg-[color-mix(in_srgb,var(--t-idiom)_22%,transparent)] text-ink',
  review: 'bg-[color-mix(in_srgb,var(--t-idiom)_50%,transparent)] text-ink',
  mastered: 'bg-marker text-marker-ink',
};

export function IdiomsHub() {
  const items = useProgress((s) => s.items);
  const [open, setOpen] = useState<Idiom | null>(null);
  const [q, setQ] = useState('');
  const counts = useMemo(() => {
    const c: Record<Mastery, number> = { new: 0, learning: 0, review: 0, mastered: 0 };
    for (const i of officialIdioms) c[masteryOf(items[i.id])]++;
    return c;
  }, [items]);
  const bonus = allIdioms.filter((i) => i.officialNo == null);
  const filtered = q.trim() ? officialIdioms.filter((i) => i.text.includes(q.trim()) || i.meaning?.includes(q.trim())) : officialIdioms;

  return (
    <div>
      <PageHeader title="ניבים וביטויים" subtitle="כל 149 הניבים מהרשימה הרשמית · 15% מהציון" />

      <div className="card p-4">
        <div className="flex justify-between font-display font-semibold">
          <span>
            נשלטו <bdi>{counts.mastered}</bdi>/149
          </span>
          <span className="text-[0.9rem] text-muted">
            בלמידה {counts.learning + counts.review} · חדשים {counts.new}
          </span>
        </div>
        <ProgressBar value={(counts.mastered + counts.review * 0.5) / 149} color="var(--t-idiom)" className="mt-2" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Mode to="/idioms/cards" icon={<Layers size={22} />} title="כרטיסיות" sub="להפוך ולזכור" />
        <Mode to="/idioms/match" icon={<Puzzle size={22} />} title="התאמת זוגות" sub="ניב ↔ פירוש, על זמן" />
        <Mode to="/session?mode=topic&topic=idioms" icon={<ListChecks size={22} />} title="כמו במבחן" sub="פירוש · צורה נכונה" />
        <Mode to="/session?mode=sprint" icon={<Lightbulb size={22} />} title="אתגר מהיר" sub="60 שניות מעורב" />
      </div>

      <SectionTitle>מפת הניבים</SectionTitle>
      <label className="card mb-3 flex items-center gap-2 px-3">
        <Search size={18} className="text-muted" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש ניב או פירוש" className="min-h-12 flex-1 bg-transparent outline-none" />
      </label>
      <div className="mb-3 flex flex-wrap gap-2 text-[0.8rem]">
        {(Object.keys(M_LABEL) as Mastery[]).map((m) => (
          <span key={m} className={clsx('rounded-full px-2.5 py-0.5 font-semibold', M_CLASS[m])}>
            {M_LABEL[m]}
          </span>
        ))}
      </div>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {filtered.map((i) => {
          const m = masteryOf(items[i.id]);
          return (
            <li key={i.id}>
              <button type="button" onClick={() => setOpen(i)} className="card flex min-h-12 w-full items-center gap-3 px-3 py-2 text-start transition-colors hover:bg-surface-2">
                <span className={clsx('grid h-8 w-9 shrink-0 place-items-center rounded-[8px] font-display text-[0.8rem] font-bold tabular', M_CLASS[m])}>{i.officialNo}</span>
                <span className="flex-1 font-semibold leading-snug">{i.text}</span>
                {i.verification.status === 'needs_review' && <span className="h-2 w-2 rounded-full bg-warning" title="פירוש טרם אומת" />}
              </button>
            </li>
          );
        })}
      </ul>
      {bonus.length > 0 && !q && (
        <>
          <SectionTitle>בונוס — מחוץ לרשימה</SectionTitle>
          <p className="mb-2 text-[0.9rem] text-muted">מופיע בשאלון לדוגמה הרשמי אך לא ברשימת 149.</p>
          {bonus.map((i) => (
            <button key={i.id} type="button" onClick={() => setOpen(i)} className="card flex min-h-12 w-full items-center gap-3 px-3 py-2 text-start">
              <span className="grid h-8 w-9 place-items-center rounded-[8px] bg-ink font-display text-[0.8rem] font-bold text-bg">+</span>
              <span className="font-semibold">{i.text}</span>
            </button>
          ))}
        </>
      )}

      <AnimatePresence>{open && <IdiomSheet idiom={open} onClose={() => setOpen(null)} />}</AnimatePresence>
    </div>
  );
}

function Mode({ to, icon, title, sub }: { to: string; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <Link to={to} className="card flex flex-col gap-2 p-4 transition-transform active:scale-[0.98]">
      <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-[color-mix(in_srgb,var(--t-idiom)_16%,transparent)] text-t-idiom">{icon}</span>
      <span className="font-display font-semibold leading-tight">{title}</span>
      <span className="text-[0.82rem] text-muted">{sub}</span>
    </Link>
  );
}

export function IdiomSheet({ idiom, onClose }: { idiom: Idiom; onClose: () => void }) {
  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={idiom.text}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        className="safe-bottom fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[24px] bg-surface lg:inset-x-auto lg:start-1/2 lg:w-[560px] lg:-translate-x-1/2 lg:rtl:translate-x-1/2"
      >
        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              {idiom.officialNo && <p className="text-[0.85rem] text-muted">ניב מס' {idiom.officialNo} ברשימה</p>}
              <h2 className="font-display text-[1.6rem] font-bold leading-tight">
                <span className="marker">{idiom.text}</span>
              </h2>
            </div>
            <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface-2" aria-label="סגירה" autoFocus>
              <X size={22} />
            </button>
          </div>
          {idiom.meaning && idiom.verification.status !== 'draft' && idiom.verification.status !== 'rejected' ? (
            <div className="mt-4 space-y-3">
              <p className="text-[1.1rem]">{idiom.meaning}</p>
              {idiom.literal && <p className="text-muted">מילולית: {idiom.literal}</p>}
              {idiom.example && (
                <p className="rounded-[12px] bg-surface-2 p-3">
                  <span className="font-semibold">דוגמה: </span>
                  {idiom.example}
                </p>
              )}
              {idiom.mnemonic && (
                <p className="flex gap-2">
                  <Lightbulb size={18} className="mt-1 shrink-0 text-warning" />
                  {idiom.mnemonic}
                </p>
              )}
              {idiom.origin && <p className="text-[0.9rem] text-muted">מקור הביטוי: {idiom.origin}</p>}
            </div>
          ) : (
            <p className="mt-4 text-muted">הפירוש לניב זה עדיין בבדיקה.</p>
          )}
          <div className="mt-4">
            <SourceBadge source={idiom.sources[idiom.sources.length - 1] ?? idiom.sources[0]!} verification={idiom.verification} sources={idiom.sources} />
          </div>
          <p className="mt-3 text-[0.8rem] text-muted">הדוגמה והטיפ לזכירה נכתבו במיוחד לאפליקציה.</p>
        </div>
      </motion.div>
    </>
  );
}
