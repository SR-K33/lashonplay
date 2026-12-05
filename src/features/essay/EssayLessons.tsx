import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import clsx from 'clsx';
import { ArrowLeft, BookOpen, Check, X } from 'lucide-react';
import { essayBank } from '@/content';
import type { EssayLesson } from '@/content/schema';
import { he } from '@/copy/he';
import { isVisible } from '@/engine/session';
import { seeded, shuffle } from '@/engine/random';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { SourceBadge } from '@/components/SourceBadge';
import { Button } from '@/components/ui';

const t = he.essayLearn;

/** שיעורים שמוצגים ללומד (לפי הגדרת "להציג תוכן שטרם אומת") */
export function useVisibleLessons(): EssayLesson[] {
  const showUnverified = useProgress((s) => s.settings.showUnverified);
  return essayBank.lessons.filter((l) => isVisible(l.verification, showUnverified));
}

/** זרע מספרי יציב ממזהה (FNV-1a) */
function seedFrom(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** סדר תצוגה של אפשרויות שאלת השליפה: מעורבב, אבל יציב לכל שיעור (בתוכן התשובה הנכונה כתובה ראשונה) */
export function recallOptionsOrder(lesson: Pick<EssayLesson, 'id' | 'recall'>): EssayLesson['recall']['options'] {
  return shuffle(lesson.recall.options, seeded(seedFrom(lesson.id)));
}

/** כרטיס כניסה לשיעור — בעמוד החיבור */
export function LessonLink({ lesson, n }: { lesson: EssayLesson; n: number }) {
  return (
    <Link to={`/essay/learn/${lesson.id}`} className="card flex h-full min-h-16 items-center gap-4 p-4 transition-transform active:scale-[0.99]">
      <span
        className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-[color-mix(in_srgb,var(--t-essay)_15%,transparent)] font-display text-[1.1rem] font-bold text-t-essay"
        aria-label={`${t.lesson} ${n}`}
      >
        <bdi>{n}</bdi>
      </span>
      <span className="min-w-0 flex-1 font-display font-semibold leading-snug">{lesson.title}</span>
      <ArrowLeft size={18} className="shrink-0 text-muted" />
    </Link>
  );
}

/** דף שיעור: הסבר, דוגמאות, ובסוף שאלת שליפה — ההסבר שלה נחשף רק אחרי תשובה */
export function EssayLessonPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const lessons = useVisibleLessons();
  const idx = lessons.findIndex((l) => l.id === id);
  const lesson = idx >= 0 ? lessons[idx] : undefined;
  const next = idx >= 0 ? lessons[idx + 1] : undefined;

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-12">
      <header className="flex h-14 items-center gap-3">
        <button type="button" onClick={() => nav('/essay')} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label={t.backToEssay}>
          <X size={22} />
        </button>
        <span className="flex-1 font-display font-semibold">{t.lessonsHeader}</span>
        {lesson && (
          <span className="text-[0.9rem] text-muted">
            {t.lesson} <bdi>{idx + 1}</bdi> {t.lessonOf} <bdi>{lessons.length}</bdi>
          </span>
        )}
      </header>
      {lesson ? (
        <LessonBody key={lesson.id} lesson={lesson} onNext={() => nav(next ? `/essay/learn/${next.id}` : '/essay')} hasNext={!!next} />
      ) : (
        <div className="card mt-6 p-6 text-center">
          <p className="font-semibold">{t.notFound}</p>
          <Link to="/essay" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary">
            {t.backToEssay}
          </Link>
        </div>
      )}
    </div>
  );
}

function LessonBody({ lesson, onNext, hasNext }: { lesson: EssayLesson; onNext: () => void; hasNext: boolean }) {
  const g = useG();
  const [picked, setPicked] = useState<string | null>(null);
  const { recall } = lesson;
  const options = useMemo(() => recallOptionsOrder(lesson), [lesson]);
  const right = picked === recall.correct;

  // מקלדת: 1–4 לבחירה, Enter להמשך אחרי תשובה
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (picked === null) {
        const n = Number(e.key);
        const opt = options[n - 1];
        if (opt) setPicked(opt.id);
      } else if (e.key === 'Enter' && (e.target as HTMLElement | null)?.tagName !== 'BUTTON') {
        onNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picked, options, onNext]);

  return (
    <article aria-labelledby="lesson-title">
      <h1 id="lesson-title" className="mt-2 flex items-start gap-2 font-display text-[1.5rem] font-bold leading-tight">
        <BookOpen size={24} className="mt-1 shrink-0 text-t-essay" aria-hidden />
        <span>{lesson.title}</span>
      </h1>

      <div className="mt-4 space-y-4">
        {lesson.sections.map((s, i) => (
          <section key={i} className="card p-4">
            <h2 className="font-display text-[1.1rem] font-bold">{s.heading}</h2>
            <p className="mt-1 whitespace-pre-line leading-relaxed">{s.body}</p>
          </section>
        ))}
      </div>

      {lesson.examples && lesson.examples.length > 0 && (
        <section className="mt-5">
          <h2 className="font-display text-[1.1rem] font-bold">{t.examples}</h2>
          <ul className="mt-2 space-y-3">
            {lesson.examples.map((ex, i) => (
              <li key={i} className="card space-y-2 p-4">
                {ex.good && <Example kind="good" text={ex.good} />}
                {ex.bad && <Example kind="bad" text={ex.bad} />}
                {ex.note && <p className="text-[0.95rem] text-muted">{ex.note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-4">
        <SourceBadge source={lesson.sources[0] ?? { tier: 'draft', name: 'מקורי' }} sources={lesson.sources} verification={lesson.verification} />
      </div>

      <section className="card mt-6 p-4" aria-labelledby="recall-title">
        <h2 id="recall-title" className="font-display text-[1.15rem] font-bold">
          {t.recallTitle}
        </h2>
        {picked === null && <p className="text-[0.9rem] text-muted">{g(t.recallHint)}</p>}
        <p className="mt-2 font-semibold leading-relaxed">{recall.prompt}</p>
        <ul className="mt-3 space-y-2">
          {options.map((o, i) => {
            const isPicked = picked === o.id;
            const isRight = o.id === recall.correct;
            const reveal = picked !== null;
            return (
              <li key={o.id}>
                <button
                  type="button"
                  disabled={reveal}
                  onClick={() => setPicked(o.id)}
                  className={clsx(
                    'flex min-h-12 w-full items-start gap-3 rounded-[14px] border-2 p-3 text-start transition-colors',
                    !reveal && 'border-line hover:bg-surface-2',
                    reveal && isRight && 'border-correct bg-correct-soft',
                    reveal && isPicked && !isRight && 'border-wrong bg-wrong-soft',
                    reveal && !isPicked && !isRight && 'border-line opacity-70',
                  )}
                >
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-[0.85rem] font-bold" aria-hidden>
                    {reveal && isRight ? <Check size={16} strokeWidth={3} className="text-correct" /> : reveal && isPicked ? <X size={16} strokeWidth={3} className="text-wrong" /> : <bdi>{i + 1}</bdi>}
                  </span>
                  <span className="flex-1">{o.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {picked !== null && (
          <div className="mt-4 space-y-2" role="status">
            <p className={clsx('flex items-center gap-1.5 font-display text-[1.1rem] font-bold', right ? 'text-correct' : 'text-wrong')}>
              {right ? <Check size={20} strokeWidth={3} aria-hidden /> : <X size={20} strokeWidth={3} aria-hidden />}
              {right ? t.rightAnswer : t.wrongAnswer}
            </p>
            <p className="leading-relaxed">
              <span className="font-semibold">{t.explanation}: </span>
              {recall.explanation}
            </p>
          </div>
        )}
      </section>

      {picked !== null && (
        <Button className="mt-4 w-full" onClick={onNext} autoFocus>
          {hasNext ? t.nextLesson : t.backToEssay}
        </Button>
      )}
    </article>
  );
}

function Example({ kind, text }: { kind: 'good' | 'bad'; text: string }) {
  const good = kind === 'good';
  return (
    <p className={clsx('flex items-start gap-2 rounded-[10px] px-3 py-2', good ? 'bg-correct-soft' : 'bg-wrong-soft')}>
      {good ? <Check size={18} strokeWidth={3} className="mt-0.5 shrink-0 text-correct" aria-hidden /> : <X size={18} strokeWidth={3} className="mt-0.5 shrink-0 text-wrong" aria-hidden />}
      <span>
        <span className={clsx('font-semibold', good ? 'text-correct' : 'text-wrong')}>{good ? t.goodEx : t.badEx}: </span>
        {text}
      </span>
    </p>
  );
}
