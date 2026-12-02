import { motion } from 'motion/react';
import { Flame, RotateCcw, Trophy } from 'lucide-react';
import type { Topic } from '@/content/schema';
import { TOPICS } from '@/content/topics';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { weightedPartA } from '@/engine/scoring';
import type { AnswerRecord, SessionMode } from '@/engine/types';
import { Button, ProgressBar, Ring } from '@/components/ui';

export function SessionSummary({ mode, records, onAgain, onHome }: { mode: SessionMode; records: AnswerRecord[]; onAgain: () => void; onHome: () => void }) {
  const g = useG();
  const sprintBest = useProgress((s) => s.sprintBest);
  const correct = records.filter((r) => r.correct).length;
  const total = records.length;
  const acc = total ? correct / total : 0;
  const xp = records.reduce((a, r) => a + r.xp, 0) + 20;
  let best = 0;
  let run = 0;
  for (const r of records) {
    run = r.correct ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const misconceptions = records.filter((r) => !r.correct && r.confidence === 3).length;
  const lucky = records.filter((r) => r.correct && r.confidence === 1).length;

  const byTopic = (['idioms', 'shibbushim', 'spelling', 'punctuation'] as Topic[])
    .map((t) => {
      const r = records.filter((x) => x.topic === t);
      return { t, n: r.length, acc: r.length ? r.filter((x) => x.correct).length / r.length : 0 };
    })
    .filter((x) => x.n > 0);

  const title =
    mode === 'sprint'
      ? `${correct} תשובות נכונות!`
      : acc >= 0.9
        ? 'מצוין!'
        : acc >= 0.7
          ? 'עבודה טובה'
          : g(['ממשיכים להתאמן', 'ממשיכים להתאמן', 'ממשיכים להתאמן']);

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-10 pt-10">
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} className="text-center">
        <div className="mx-auto w-fit">
          <Ring value={acc} size={132} stroke={12} color={acc >= 0.7 ? 'var(--correct)' : 'var(--primary)'}>
            <div className="text-center">
              <div className="font-display text-[2rem] font-bold tabular">{Math.round(acc * 100)}%</div>
              <div className="text-[0.85rem] text-muted">
                <bdi>
                  {correct}/{total}
                </bdi>
              </div>
            </div>
          </Ring>
        </div>
        <h1 className="mt-5 font-display text-[1.9rem] font-bold">{title}</h1>
        {mode === 'sprint' && <p className="mt-1 text-muted">השיא שלך: {sprintBest}</p>}
      </motion.div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        <Stat label="XP" value={`+${xp}`} accent />
        <Stat label="רצף שיא" value={String(best)} icon={<Flame size={16} />} />
        <Stat label="טעויות בביטחון" value={String(misconceptions)} />
      </div>

      {mode === 'diagnostic' && byTopic.length > 0 && (
        <div className="card mt-5 p-4">
          <p className="font-display font-semibold">תמונת מצב — חלק א'</p>
          <p className="text-[0.9rem] text-muted">
            הערכה משוקללת לפי משקלות המבחן: <bdi className="font-semibold text-ink">{weightedPartA(Object.fromEntries(byTopic.map((b) => [b.t, b.acc])))}/50</bdi> (הערכה בלבד, על מדגם קטן)
          </p>
          <div className="mt-3 space-y-3">
            {byTopic.map((b) => (
              <div key={b.t}>
                <div className="flex justify-between text-[0.95rem]">
                  <span>{TOPICS[b.t].label}</span>
                  <span className="tabular">{Math.round(b.acc * 100)}%</span>
                </div>
                <ProgressBar value={b.acc} color={TOPICS[b.t].colorVar} className="mt-1" />
              </div>
            ))}
          </div>
          <p className="mt-3 text-[0.95rem]">
            {g(['כדאי להתחיל מ', 'כדאי להתחיל מ', 'כדאי להתחיל מ'])}
            <span className="marker font-semibold">{TOPICS[[...byTopic].sort((a, b) => a.acc - b.acc)[0]!.t].label}</span>.
          </p>
        </div>
      )}

      {(misconceptions > 0 || lucky > 0) && (
        <p className="card mt-4 p-4 text-[0.95rem]">
          {misconceptions > 0 && <>יש {misconceptions} {misconceptions === 1 ? 'טעות' : 'טעויות'} שענית עליהן בביטחון — הן ייכנסו לחזרה בעדיפות עליונה. </>}
          {lucky > 0 && <>{lucky} תשובות נכונות היו ניחוש — נחזור אליהן כדי לוודא שזה ידע.</>}
        </p>
      )}

      <div className="mt-8 grid gap-3">
        <Button onClick={onAgain}>
          <RotateCcw size={19} /> עוד סבב
        </Button>
        <Button variant="secondary" onClick={onHome}>
          <Trophy size={19} /> לדף הבית
        </Button>
      </div>
    </div>
  );
}

function Stat({ label, value, icon, accent }: { label: string; value: string; icon?: React.ReactNode; accent?: boolean }) {
  return (
    <div className={accent ? 'rounded-[16px] bg-marker p-3 text-center text-marker-ink' : 'card p-3 text-center'}>
      <div className="flex items-center justify-center gap-1 font-display text-[1.4rem] font-bold tabular">
        {icon}
        <bdi>{value}</bdi>
      </div>
      <div className="text-[0.8rem] opacity-75">{label}</div>
    </div>
  );
}
