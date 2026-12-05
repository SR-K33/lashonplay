import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import { ChevronDown, NotebookPen, RotateCcw, Target } from 'lucide-react';
import { blueprint } from '@/content';
import { TOPICS } from '@/content/topics';
import type { Topic } from '@/content/schema';
import { useG } from '@/lib/gender';
import type { SimRecord } from '@/store/useProgress';
import { essayNeeded, SIM_SECTIONS } from '@/engine/sim';
import { weakestSimSection } from '@/engine/progress';
import { he } from '@/copy/he';
import type { PracticeItem } from '@/engine/types';
import { Button, ProgressBar } from '@/components/ui';
import { SourceBadge } from '@/components/SourceBadge';

function minutes(sec: number) {
  return Math.max(1, Math.round(sec / 60));
}

export function SimResult({
  record,
  items,
  answers,
  correct,
  essay,
  timeUp,
  previous,
}: {
  record: SimRecord;
  items: PracticeItem[];
  answers: Record<string, string>;
  correct: Record<string, boolean>;
  essay: { promptId: string; text: string };
  timeUp: boolean;
  previous: SimRecord | null;
}) {
  const g = useG();
  const nav = useNavigate();
  const [openWrong, setOpenWrong] = useState(true);
  const need = essayNeeded(record.partA);
  const delta = previous ? record.partA - previous.partA : null;
  const wrong = items.filter((i) => !correct[i.key]);
  const sections = SIM_SECTIONS.map(({ topic }) => {
    const list = items.filter((i) => i.topic === topic);
    return { topic, ok: list.filter((i) => correct[i.key]).length, n: list.length };
  });
  const weakest = weakestSimSection(sections);
  const words = essay.text.trim() ? essay.text.trim().split(/\s+/).length : 0;

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-12 pt-6">
      {timeUp && (
        <p className="mb-4 rounded-[12px] bg-warning-soft p-3 text-center font-semibold text-warning" role="status">
          הזמן נגמר — המבחן הוגש אוטומטית.
        </p>
      )}
      <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-[24px] bg-ink p-6 text-bg">
        <p className="font-display opacity-80">{record.kind === 'full' ? 'סימולציה מלאה' : "סימולציה — חלק א'"}</p>
        <p className="mt-2 font-display text-[3rem] font-bold leading-none tabular">
          <bdi>
            {record.partA}/50
          </bdi>
        </p>
        <p className="mt-1 opacity-80">ציון חלק א' (משוקלל לפי משקלות המבחן)</p>
        {delta != null && (
          <p className="mt-3 inline-block rounded-full bg-[color-mix(in_srgb,var(--bg)_15%,transparent)] px-3 py-1 font-semibold">
            לעומת הסימולציה הקודמת: <bdi dir="ltr">{delta > 0 ? `+${delta}` : delta}</bdi>
          </p>
        )}
      </motion.section>

      <section className="card mt-4 p-5">
        <p className="font-display text-[1.1rem] font-bold">מה החיבור צריך</p>
        {need > 50 ? (
          <p className="mt-1 leading-relaxed">
            עם <bdi>{record.partA}</bdi> בחלק א', גם חיבור מושלם (<bdi>50</bdi>) לא יספיק ל-<bdi>{blueprint.passScore}</bdi>. כדאי להתמקד קודם בחלק א'.
          </p>
        ) : (
          <p className="mt-1 leading-relaxed">
            כדי להגיע ל-<bdi>{blueprint.passScore}</bdi>, החיבור צריך לפחות <b className="font-display text-[1.2rem]"><bdi>{need}</bdi>/50</b>.
          </p>
        )}
        <p className="mt-2 text-[0.85rem] text-muted">אין לנו מחוון רשמי לחיבור, ולכן לא ננחש לו ציון.</p>
      </section>

      <section className="card mt-4 p-5">
        <p className="font-display text-[1.1rem] font-bold">לפי סעיף</p>
        <ul className="mt-3 space-y-3">
          {sections.map(({ topic, ok, n }) => {
            return (
              <li key={topic}>
                <div className="flex justify-between text-[0.95rem]">
                  <span className="font-semibold">{TOPICS[topic as Topic].label}</span>
                  <span className="text-muted">
                    <bdi>
                      {ok}/{n}
                    </bdi>{' '}
                    נכונות · <bdi>{TOPICS[topic as Topic].weight}</bdi>% מהציון
                  </span>
                </div>
                <ProgressBar value={n ? ok / n : 0} color={TOPICS[topic as Topic].colorVar} className="mt-1.5" label={TOPICS[topic as Topic].label} />
              </li>
            );
          })}
        </ul>
        <p className="mt-4 text-[0.85rem] text-muted">
          ענית על <bdi>{record.answered}</bdi> מתוך <bdi>{items.length}</bdi> · <bdi>{minutes(record.seconds)}</bdi> דק'
        </p>
      </section>

      {record.kind === 'full' && (
        <section className="card mt-4 p-5">
          <p className="font-display text-[1.1rem] font-bold">החיבור</p>
          {words ? (
            <>
              <p className="mt-1">
                <bdi>{words}</bdi> מילים. {words >= 200 ? 'נשמר בטיוטות ונספר כחיבור על זמן.' : 'נשמר בטיוטות (חיבור נספר מ-200 מילים).'}
              </p>
              <Link to={`/essay/write?prompt=${essay.promptId}&from=sim`} className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-primary">
                <NotebookPen size={18} /> לבדיקת המבנה ולרשימת התיוג
              </Link>
            </>
          ) : (
            <p className="mt-1 text-muted">לא נכתב חיבור בסימולציה הזו.</p>
          )}
        </section>
      )}

      {wrong.length > 0 && (
        <section className="mt-4">
          <button type="button" onClick={() => setOpenWrong((v) => !v)} className="flex min-h-12 w-full items-center justify-between font-display text-[1.1rem] font-bold" aria-expanded={openWrong}>
            <span>
              הטעויות (<bdi>{wrong.length}</bdi>) — {g(['עבור עליהן עכשיו', 'עברי עליהן עכשיו', 'עברו עליהן עכשיו'])}
            </span>
            <ChevronDown size={20} className={openWrong ? 'rotate-180 transition-transform' : 'transition-transform'} />
          </button>
          {openWrong && (
            <ul className="mt-2 space-y-3">
              {wrong.map((it) => {
                if (it.kind !== 'choice') return null;
                const mine = it.options.find((o) => o.id === answers[it.key]);
                const right = it.options.find((o) => o.id === it.correctId);
                return (
                  <li key={it.key} className="card p-4">
                    <p className="text-[0.8rem] font-semibold text-muted">{TOPICS[it.topic].short}</p>
                    <p className="mt-1 font-semibold leading-snug">{it.prompt}</p>
                    {it.stem && <p className="mt-1 leading-relaxed">{it.stem}</p>}
                    <p className="mt-2 rounded-[10px] bg-wrong-soft p-2 text-[0.95rem]">
                      <span className="font-semibold text-wrong">{g(['ענית', 'ענית', 'עניתם'])}: </span>
                      {mine ? mine.text : 'לא נענתה'}
                    </p>
                    <p className="mt-1.5 rounded-[10px] bg-correct-soft p-2 text-[0.95rem]">
                      <span className="font-semibold text-correct">התשובה הנכונה: </span>
                      {right?.text}
                    </p>
                    {it.explanation && <p className="mt-2 text-[0.95rem] leading-relaxed">{it.explanation}</p>}
                    <div className="mt-2">
                      <SourceBadge source={it.source} verification={it.verification} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-[0.85rem] text-muted">הטעויות נוספו למחברת הטעויות ויחזרו בתרגול.</p>
        </section>
      )}

      {weakest && (
        <section className="card mt-4 p-5">
          <p className="text-[0.9rem] text-muted">
            {he.plan2.practiceWeakSub} <b className="text-ink">{TOPICS[weakest].label}</b>
          </p>
          <Button className="mt-3 w-full" onClick={() => nav(`/session?mode=topic&topic=${weakest}`)}>
            <Target size={18} aria-hidden /> {he.plan2.practiceWeak}
          </Button>
        </section>
      )}

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <Button onClick={() => nav('/')}>לדף הבית</Button>
        <Button variant="secondary" onClick={() => nav(0)}>
          <RotateCcw size={18} /> סימולציה נוספת
        </Button>
      </div>
    </div>
  );
}
