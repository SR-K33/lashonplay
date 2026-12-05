import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import clsx from 'clsx';
import { AlertTriangle, ArrowLeft, Check, RotateCcw, Scale, X } from 'lucide-react';
import { essayBank } from '@/content';
import type { ModelPair } from '@/content/schema';
import { he } from '@/copy/he';
import { isVisible } from '@/engine/session';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { SourceBadge } from '@/components/SourceBadge';
import { Button } from '@/components/ui';
import { gradeFlaws, markExcerpts } from './modelPairLogic';

const t = he.essayLearn;

export function useVisiblePairs(): ModelPair[] {
  const showUnverified = useProgress((s) => s.settings.showUnverified);
  return essayBank.modelPairs.filter((p) => isVisible(p.verification, showUnverified));
}

/** כרטיס כניסה לזוג דגם — בעמוד החיבור */
export function PairLink({ pair }: { pair: ModelPair }) {
  return (
    <Link to={`/essay/model/${pair.id}`} className="card flex h-full min-h-16 items-center gap-4 p-4 transition-transform active:scale-[0.99]">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[color-mix(in_srgb,var(--t-essay)_15%,transparent)] text-t-essay">
        <Scale size={22} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display font-semibold">{t.modelTitle}</span>
        <span className="block text-[0.85rem] text-muted">
          {t.taskType[pair.taskType]} · {t.modelCta}
        </span>
      </span>
      <ArrowLeft size={18} className="shrink-0 text-muted" />
    </Link>
  );
}

/** זוג דגם: הלומד מסמן פגמים בחיבור החלש, ורק אז רואה את ההערות ואת החיבור החזק */
export function ModelPairPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const pair = useVisiblePairs().find((p) => p.id === id);
  return (
    <div className="mx-auto min-h-dvh max-w-6xl px-4 pb-12">
      <header className="flex h-14 items-center gap-3">
        <button type="button" onClick={() => nav('/essay')} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label={t.backToEssay}>
          <X size={22} />
        </button>
        <span className="flex-1 font-display font-semibold">{t.modelTitle}</span>
      </header>
      {pair ? (
        <PairBody key={pair.id} pair={pair} />
      ) : (
        <div className="card mx-auto mt-6 max-w-3xl p-6 text-center">
          <p className="font-semibold">{t.modelNotFound}</p>
          <Link to="/essay" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary">
            {t.backToEssay}
          </Link>
        </div>
      )}
    </div>
  );
}

function PairBody({ pair }: { pair: ModelPair }) {
  const g = useG();
  const nav = useNavigate();
  const [selected, setSelected] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const grade = useMemo(() => gradeFlaws(selected, pair.weakFlaws), [selected, pair.weakFlaws]);
  const flawLabel = (fid: string) => pair.flawOptions.find((f) => f.id === fid)?.label;
  const resultRef = useRef<HTMLElement>(null);
  // אחרי "לבדוק" — התוצאה בראש המסך (הכפתור נמצא בתחתית רשימה ארוכה)
  useEffect(() => {
    if (revealed) resultRef.current?.scrollIntoView?.({ block: 'start' });
  }, [revealed]);

  const weakNotes = pair.annotations.filter((a) => a.target === 'weak');
  const strongNotes = pair.annotations.filter((a) => a.target === 'strong');

  return (
    <div>
      <section className="card mx-auto max-w-3xl p-4">
        <p className="text-[0.85rem] font-semibold text-muted">
          {t.modelPrompt} · {t.taskType[pair.taskType]}
        </p>
        <p className="mt-1 leading-relaxed">{pair.promptText}</p>
      </section>

      {!revealed ? (
        <div className="mx-auto max-w-3xl">
          <EssayText title={t.weakEssay} text={pair.weakText} tone="weak" notes={[]} className="mt-4" />
          <section className="card mt-4 p-4" aria-labelledby="flaws-title">
            <h2 id="flaws-title" className="font-display text-[1.1rem] font-bold">
              {g(t.findFlaws)}
            </h2>
            <ul className="mt-3 space-y-1">
              {pair.flawOptions.map((f) => {
                const on = selected.includes(f.id);
                return (
                  <li key={f.id}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[10px] p-2 hover:bg-surface-2">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => setSelected((s) => (on ? s.filter((x) => x !== f.id) : [...s, f.id]))}
                        className="mt-1 h-5 w-5 accent-[var(--primary)]"
                      />
                      <span>{f.label}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <Button className="mt-3 w-full" onClick={() => setRevealed(true)}>
              {t.checkFlaws}
            </Button>
          </section>
        </div>
      ) : (
        <>
          <section ref={resultRef} className="card mx-auto mt-4 max-w-3xl scroll-mt-4 p-4" aria-labelledby="result-title" role="status">
            <h2 id="result-title" className="font-display text-[1.2rem] font-bold">
              {t.flawCaught}: <bdi>{t.flawScore(grade.caught.length, pair.weakFlaws.length)}</bdi>
            </h2>
            <ul className="mt-3 space-y-2">
              {pair.flawOptions.map((f) => {
                const caught = grade.caught.includes(f.id);
                const missed = grade.missed.includes(f.id);
                const wrong = grade.wrong.includes(f.id);
                const status = caught ? t.flawCaught : missed ? t.flawMissed : wrong ? t.flawWrong : null;
                return (
                  <li
                    key={f.id}
                    className={clsx(
                      'flex items-start gap-3 rounded-[12px] px-3 py-2',
                      caught && 'bg-correct-soft',
                      missed && 'bg-warning-soft',
                      wrong && 'bg-wrong-soft',
                      !status && 'text-muted',
                    )}
                  >
                    <span className="mt-0.5 shrink-0" aria-hidden>
                      {caught ? <Check size={18} strokeWidth={3} className="text-correct" /> : missed ? <AlertTriangle size={18} className="text-warning" /> : wrong ? <X size={18} strokeWidth={3} className="text-wrong" /> : <span className="inline-block w-[18px]" />}
                    </span>
                    <span className="flex-1">
                      {f.label}
                      {status && <span className={clsx('ms-2 text-[0.85rem] font-semibold', caught ? 'text-correct' : missed ? 'text-warning' : 'text-wrong')}>· {status}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <EssayText title={t.weakEssay} text={pair.weakText} tone="weak" notes={weakNotes} flawLabel={flawLabel} />
            <EssayText title={t.strongEssay} text={pair.strongText} tone="strong" notes={strongNotes} flawLabel={flawLabel} />
          </div>

          <div className="mx-auto mt-4 max-w-3xl space-y-3">
            <SourceBadge source={pair.sources[0] ?? { tier: 'draft', name: 'מקורי' }} sources={pair.sources} verification={pair.verification} />
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                variant="secondary"
                onClick={() => {
                  setSelected([]);
                  setRevealed(false);
                }}
              >
                <RotateCcw size={18} /> {t.tryAgain}
              </Button>
              <Button onClick={() => nav('/essay')}>{t.backToEssay}</Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

type Note = ModelPair['annotations'][number];

/** טקסט חיבור עם קטעים מסומנים וממוספרים, ומתחתיו ההערות לפי המספרים */
function EssayText({
  title,
  text,
  tone,
  notes,
  flawLabel,
  className,
}: {
  title: string;
  text: string;
  tone: 'weak' | 'strong';
  notes: Note[];
  flawLabel?: (id: string) => string | undefined;
  className?: string;
}) {
  // מספור לפי סדר ההופעה בטקסט; הערה שהקטע שלה לא נמצא — בסוף, בלי סימון בטקסט
  const sorted = useMemo(() => {
    const pos = (n: Note) => {
      const i = n.excerpt ? text.indexOf(n.excerpt) : -1;
      return i < 0 ? Number.MAX_SAFE_INTEGER : i;
    };
    return [...notes].sort((a, b) => pos(a) - pos(b));
  }, [text, notes]);
  const { segments } = useMemo(() => markExcerpts(text, sorted), [text, sorted]);
  const num = new Map(sorted.map((n, i) => [n.id, i + 1]));
  const markCls = tone === 'weak' ? 'bg-warning-soft' : 'bg-correct-soft';
  return (
    <section className={clsx('card p-4', className)} aria-label={title}>
      <h2 className="flex items-center gap-2 font-display text-[1.1rem] font-bold">
        {tone === 'weak' ? <AlertTriangle size={18} className="text-warning" aria-hidden /> : <Check size={18} strokeWidth={3} className="text-correct" aria-hidden />}
        {title}
      </h2>
      <div className="mt-2 whitespace-pre-wrap text-[1.02rem] leading-[1.9]">
        {segments.map((s, i) => {
          if (!s.ids.length) return <span key={i}>{s.text}</span>;
          // מספר ההערה מוצג בסוף הקטע — רק במקום שבו הקטע שלה נגמר
          const endsHere = s.ids.filter((id) => !segments[i + 1]?.ids.includes(id));
          return (
            <span key={i}>
              <mark className={clsx('rounded-[4px] px-0.5 text-ink', markCls)}>{s.text}</mark>
              {endsHere.map((id) => (
                <sup key={id} className="ms-0.5 font-display text-[0.75rem] font-bold text-muted">
                  <bdi>{num.get(id)}</bdi>
                </sup>
              ))}
            </span>
          );
        })}
      </div>
      {notes.length > 0 && (
        <div className="mt-4 border-t border-line pt-3">
          <p className="font-semibold">{t.notes}</p>
          <ol className="mt-2 space-y-2">
            {sorted.map((n) => {
              const label = n.flawId ? flawLabel?.(n.flawId) : undefined;
              return (
                <li key={n.id} className="flex items-start gap-2 text-[0.95rem]">
                  <span className={clsx('grid h-6 w-6 shrink-0 place-items-center rounded-full font-display text-[0.8rem] font-bold', markCls)}>
                    <bdi>{num.get(n.id)}</bdi>
                  </span>
                  <span className="flex-1">
                    {label && <span className="block text-[0.85rem] font-semibold text-muted">{label}</span>}
                    {n.comment}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
