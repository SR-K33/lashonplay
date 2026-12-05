import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import clsx from 'clsx';
import { ArrowLeft, Check, Flame, Timer, X } from 'lucide-react';
import type { Topic } from '@/content/schema';
import { TOPICS } from '@/content/topics';
import { he } from '@/copy/he';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { buildSession, deferItem, ruleToTeach, siblingFor } from '@/engine/session';
import { defaultRng } from '@/engine/random';
import type { AnswerRecord, Confidence, PracticeItem, SessionMode } from '@/engine/types';
import { Button, ProgressBar } from '@/components/ui';
import { ChoiceView, SpotView, spotTokens, type Phase } from './QuestionViews';
import { FeedbackPanel } from './FeedbackPanel';
import { sfx } from '@/lib/sound';
import { SessionSummary } from './SessionSummary';
import { RuleCard } from '@/features/practice/RuleCard';

const SPRINT_SECONDS = 60;

const MODE_TITLE: Record<SessionMode, string> = {
  continue: 'תרגול מותאם',
  topic: 'תרגול',
  mistakes: 'מחברת הטעויות',
  diagnostic: 'מבחן מיפוי',
  official: 'השאלון הרשמי',
  sprint: 'אתגר 60 שניות',
  connectives: 'מילות קישור',
};

export function SessionPage() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const g = useG();
  const mode = (params.get('mode') ?? 'continue') as SessionMode;
  const topic = (params.get('topic') ?? undefined) as Topic | undefined;
  const subtopic = params.get('sub') ?? undefined;

  const settings = useProgress((s) => s.settings);
  const recordAnswer = useProgress((s) => s.recordAnswer);
  const setCombo = useProgress((s) => s.setCombo);
  const completeSession = useProgress((s) => s.completeSession);
  const setDiagnostic = useProgress((s) => s.setDiagnostic);
  const setSprintBest = useProgress((s) => s.setSprintBest);
  const seenRules = useProgress((s) => s.seenRules);
  const markRuleSeen = useProgress((s) => s.markRuleSeen);

  const [seed, setSeed] = useState(0);
  const items = useMemo<PracticeItem[]>(() => {
    const st = useProgress.getState();
    return buildSession(
      { mode, topic, subtopic, size: mode === 'diagnostic' ? 12 : 10 },
      { items: st.items, showUnverified: st.settings.showUnverified, includeOfficial: st.settings.includeOfficial, now: Date.now(), rng: defaultRng },
    );
    // seed מאפשר "עוד סבב"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, topic, subtopic, seed]);

  const [queue, setQueue] = useState<PracticeItem[]>(items);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('answering');
  const [last, setLast] = useState<{ correct: boolean; xp: number; misconception: boolean } | null>(null);
  const [combo, setComboState] = useState(0);
  const [records, setRecords] = useState<AnswerRecord[]>([]);
  const [done, setDone] = useState(false);
  const [timeLeft, setTimeLeft] = useState(SPRINT_SECONDS);
  const retried = useRef(new Set<string>());

  useEffect(() => {
    setQueue(items);
    setIdx(0);
    setSelected(null);
    setPhase('answering');
    setRecords([]);
    setComboState(0);
    setDone(false);
    setTimeLeft(SPRINT_SECONDS);
    retried.current.clear();
  }, [items]);

  const isSprint = mode === 'sprint';
  // משוב אחרי כל תשובה בכל המצבים (גם במבחן המיפוי). במיפוי — בלי חזרה על טעויות, כדי שהמיפוי יישאר נקי
  const noRetry = mode === 'diagnostic' || mode === 'official' || mode === 'sprint';
  const askConfidence = settings.confidenceRequired && !isSprint;
  // "אחזור לזה" — בתרגול רגיל בלבד (מיפוי ושאלון רשמי נשארים בסדר המקורי)
  const canDefer = !noRetry;
  const item = queue[idx];
  // "קודם לומדים": כרטיס הכלל לפני השאלה הראשונה עליו (רק בתרגול — לא ברשמי, בספרינט ובמיפוי)
  const teach = item && phase === 'answering' ? ruleToTeach(item, mode, seenRules ?? {}, settings.showUnverified) : null;

  // טיימר לאתגר
  useEffect(() => {
    if (!isSprint || done) return;
    if (timeLeft <= 0) {
      finish();
      return;
    }
    const t = setTimeout(() => setTimeLeft((v) => v - 1), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSprint, timeLeft, done]);

  const finish = useCallback(() => {
    setDone(true);
    completeSession(mode === 'topic' ? `session:topic:${topic ?? 'idioms'}` : `session:${mode}`);
  }, [completeSession, mode, topic]);

  const finalize = useCallback(
    (recs: AnswerRecord[]) => {
      if (mode === 'diagnostic') {
        const byTopic: Partial<Record<Topic, number>> = {};
        for (const t of ['idioms', 'shibbushim', 'spelling', 'punctuation'] as Topic[]) {
          const r = recs.filter((x) => x.topic === t);
          if (r.length) byTopic[t] = r.filter((x) => x.correct).length / r.length;
        }
        setDiagnostic(byTopic);
      }
      if (isSprint) setSprintBest(recs.filter((r) => r.correct).length);
      finish();
    },
    [mode, isSprint, setDiagnostic, setSprintBest, finish],
  );

  const submit = useCallback(
    (confidence: Confidence) => {
      if (!item || selected == null) return;
      let correct: boolean;
      if (item.kind === 'choice') correct = selected === item.correctId;
      else correct = spotTokens(item.sentence, item.errorText).targets.has(Number(selected));
      const newCombo = correct ? combo + 1 : 0;
      setComboState(newCombo);
      setCombo(newCombo);
      const xp = recordAnswer({ conceptId: item.conceptId, topic: item.topic, correct, confidence, combo: newCombo });
      if (correct) sfx.correct();
      else sfx.wrong();
      const rec: AnswerRecord = { key: item.key, conceptId: item.conceptId, topic: item.topic, correct, confidence, xp };
      const recs = [...records, rec];
      setRecords(recs);
      setLast({ correct, xp, misconception: !correct && confidence === 3 });
      if (!correct && navigator.vibrate) navigator.vibrate(60);

      // טעות חוזרת בסוף הסשן (פעם אחת). במחברת הטעויות — שאלה אחרת על אותו כלל, אם יש
      if (!correct && !noRetry && !retried.current.has(item.key)) {
        retried.current.add(item.key);
        const st = useProgress.getState();
        const sibling =
          mode === 'mistakes'
            ? siblingFor(item, queue, { items: st.items, showUnverified: st.settings.showUnverified, includeOfficial: st.settings.includeOfficial, now: Date.now(), rng: defaultRng })
            : null;
        setQueue((q) => [...q, sibling ? { ...sibling, key: sibling.key + ':sibling' } : { ...item, key: item.key + ':retry' }]);
      }

      if (isSprint) {
        // מעבר מהיר
        setPhase('feedback');
        setTimeout(
          () => {
            if (idx + 1 >= queue.length) finalize(recs);
            else {
              setIdx((i) => i + 1);
              setSelected(null);
              setPhase('answering');
            }
          },
          isSprint ? 750 : 150,
        );
      } else {
        setPhase('feedback');
      }
    },
    [item, selected, combo, records, recordAnswer, setCombo, isSprint, noRetry, idx, queue, mode, finalize],
  );

  const next = useCallback(() => {
    if (idx + 1 >= queue.length) finalize(records);
    else {
      setIdx((i) => i + 1);
      setSelected(null);
      setPhase('answering');
      setLast(null);
    }
  }, [idx, queue.length, records, finalize]);

  // מקלדת: 1–4 לבחירה, Enter להמשך
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || !item) return;
      if (teach) {
        // כרטיס הכלל: Enter ממשיך לשאלה (על הכפתור עצמו — הלחיצה שלו מטפלת)
        if (e.key === 'Enter' && !(e.target as HTMLElement | null)?.closest?.('[data-rule-continue]')) {
          e.preventDefault();
          markRuleSeen(teach.id);
        }
        return;
      }
      if (phase === 'answering' && item.kind === 'choice') {
        const n = Number(e.key);
        if (n >= 1 && n <= item.options.length) {
          const o = item.options[n - 1];
          if (o) setSelected(o.id);
        }
        if (e.key === 'Enter' && selected && !askConfidence) submit(2);
      } else if (phase === 'feedback' && !isSprint && e.key === 'Enter') {
        // Enter על כפתור "המשך" עצמו — הלחיצה שלו מטפלת (אחרת היה מתקדם פעמיים).
        // מכל מקום אחר (גם אחרי לחיצה על "למה טעיתי?") — Enter ממשיך, ולא מבטל סימון.
        if ((e.target as HTMLElement | null)?.closest?.('[data-feedback-next]')) return;
        e.preventDefault();
        next();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [done, item, phase, selected, askConfidence, submit, next, isSprint, teach, markRuleSeen]);

  // בספרינט — בחירה מגישה מיד
  const onSelect = (id: string) => {
    setSelected(id);
    if (isSprint) setTimeout(() => submitRef.current?.(2), 0);
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  if (queue.length === 0) {
    return (
      <Shell title={MODE_TITLE[mode]} onClose={() => nav(-1)}>
        <div className="card mt-10 p-6 text-center">
          <p className="font-display text-[1.2rem] font-semibold">{mode === 'mistakes' ? 'אין טעויות לתרגל — כל הכבוד!' : 'אין עדיין פריטים זמינים כאן.'}</p>
          <p className="mt-2 text-muted">{mode === 'mistakes' ? 'טעויות שתעשה בתרגול יופיעו כאן אוטומטית.' : 'התוכן לנושא הזה עדיין בהכנה.'}</p>
          <Button className="mt-6 w-full" onClick={() => nav('/')}>לדף הבית</Button>
        </div>
      </Shell>
    );
  }

  if (done) {
    return (
      <SessionSummary
        mode={mode}
        records={records}
        onAgain={() => setSeed((s) => s + 1)}
        onHome={() => nav('/')}
      />
    );
  }

  if (!item) return null;
  const progress = isSprint ? timeLeft / SPRINT_SECONDS : idx / queue.length;
  const topicMeta = TOPICS[item.topic];
  const shellTitle = mode === 'topic' && topic ? TOPICS[topic].label : MODE_TITLE[mode];

  if (teach) {
    return (
      <Shell title={shellTitle} onClose={() => nav(-1)} progress={progress} progressColor={topicMeta.colorVar}>
        <motion.div key={`rule-${teach.id}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="pb-36">
          <p className="mt-2 text-[0.9rem] font-semibold text-muted">{he.learn.beforeQuestion}</p>
          <RuleCard rule={teach} className="mt-2" />
        </motion.div>
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] backdrop-blur-md">
          <div className="mx-auto max-w-2xl px-4 py-3">
            <Button className="w-full" autoFocus data-rule-continue onClick={() => markRuleSeen(teach.id)}>
              {he.learn.gotIt} <ArrowLeft size={20} />
            </Button>
          </div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell
      title={shellTitle}
      onClose={() => nav(-1)}
      progress={progress}
      progressColor={isSprint ? 'var(--t-punct)' : topicMeta.colorVar}
      right={
        isSprint ? (
          <span className={clsx('inline-flex items-center gap-1 font-display font-bold tabular', timeLeft <= 10 && 'text-wrong')}>
            <Timer size={18} /> <bdi>{timeLeft}</bdi>
          </span>
        ) : (
          <span className="font-display text-[0.9rem] font-semibold text-muted tabular">
            <bdi>
              {Math.min(idx + 1, queue.length)}/{queue.length}
            </bdi>
          </span>
        )
      }
    >
      {/* אתגר מהיר: סימון ✓/✗ גדול וברור לכל תשובה */}
      <AnimatePresence>
        {isSprint && phase === 'feedback' && last && (
          <motion.div
            key={`flash-${idx}`}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center"
            role="status"
            aria-live="assertive"
          >
            <span className={clsx('inline-flex items-center gap-2 rounded-full px-6 py-3 font-display text-[1.4rem] font-bold text-white shadow-xl', last.correct ? 'bg-correct' : 'bg-wrong')}>
              {last.correct ? <Check size={26} strokeWidth={3} /> : <X size={26} strokeWidth={3} />}
              {last.correct ? 'נכון!' : 'לא נכון'}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {combo >= 3 && (
          <motion.div
            key={combo}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed start-1/2 top-16 z-30 -translate-x-1/2 rtl:translate-x-1/2"
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-[#ff7a1a] px-3 py-1 font-display text-[0.9rem] font-bold text-white shadow-lg">
              <Flame size={16} fill="currentColor" /> רצף ×<bdi>{combo}</bdi>
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.div
          key={item.key + idx}
          initial={{ opacity: 0, x: -24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 24 }}
          transition={{ duration: 0.2 }}
          className="pb-56"
        >
          <div className="flex flex-wrap items-center gap-2 text-[0.85rem]">
            <span className="rounded-full px-2.5 py-0.5 font-semibold" style={{ background: `color-mix(in srgb, ${topicMeta.colorVar} 15%, transparent)`, color: topicMeta.colorVar }}>
              {topicMeta.short}
            </span>
            {item.official && <span className="rounded-full bg-ink px-2.5 py-0.5 font-semibold text-bg">שאלון רשמי</span>}
            {item.key.includes(':retry') && <span className="rounded-full bg-wrong-soft px-2.5 py-0.5 font-semibold text-wrong">ניסיון חוזר</span>}
            {item.key.endsWith(':sibling') && <span className="rounded-full bg-[color-mix(in_srgb,var(--primary)_14%,transparent)] px-2.5 py-0.5 font-semibold text-primary">{he.learn.siblingRetry}</span>}
          </div>
          <h1 className="mt-3 font-display text-[1.3rem] font-bold leading-snug">{item.prompt}</h1>

          {item.kind === 'choice' ? (
            <ChoiceView item={item} selected={selected} phase={phase} onSelect={onSelect} />
          ) : (
            <SpotView item={item} selected={selected} phase={phase} onSelect={setSelected} />
          )}
        </motion.div>
      </AnimatePresence>

      {/* אזור פעולה */}
      {phase === 'answering' && !isSprint && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] backdrop-blur-md">
          <div className="mx-auto max-w-2xl px-4 py-3">
            {canDefer && !item.key.endsWith(':later') && idx < queue.length - 1 && (
              <button
                type="button"
                onClick={() => {
                  setQueue((q) => deferItem(q, idx));
                  setSelected(null);
                }}
                className="mx-auto mb-2 flex min-h-11 items-center px-3 text-[0.9rem] font-semibold text-muted underline-offset-4 hover:underline"
              >
                {g(['אחזור לזה בסוף ←', 'אחזור לזה בסוף ←', 'נחזור לזה בסוף ←'])}
              </button>
            )}
            {askConfidence ? (
              <>
                <p className="mb-2 text-center text-[0.9rem] font-semibold text-muted">{selected ? g(he.confidence.question) : g(['בחר תשובה', 'בחרי תשובה', 'בחרו תשובה'])}</p>
                <div className="grid grid-cols-3 gap-2">
                  <ConfButton disabled={!selected} onClick={() => submit(3)} dots={3} label={g(he.confidence.sure)} tone="sure" />
                  <ConfButton disabled={!selected} onClick={() => submit(2)} dots={2} label={g(he.confidence.unsure)} tone="unsure" />
                  <ConfButton disabled={!selected} onClick={() => submit(1)} dots={1} label={g(he.confidence.guess)} tone="guess" />
                </div>
              </>
            ) : (
              <Button className="w-full" disabled={!selected} onClick={() => submit(2)}>
                {he.feedback.check}
              </Button>
            )}
          </div>
        </div>
      )}

      {phase === 'feedback' && !isSprint && last && (
        <FeedbackPanel item={item} correct={last.correct} xp={last.xp} misconception={last.misconception} onNext={next} isLast={idx + 1 >= queue.length} />
      )}
    </Shell>
  );
}

function ConfButton({ disabled, onClick, dots, label, tone }: { disabled: boolean; onClick: () => void; dots: number; label: string; tone: 'sure' | 'unsure' | 'guess' }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        'flex min-h-14 flex-col items-center justify-center gap-1 rounded-[14px] font-display font-semibold transition-all active:translate-y-[2px] disabled:opacity-40',
        tone === 'sure' && 'bg-primary text-primary-ink shadow-[0_3px_0_var(--primary-strong)]',
        tone === 'unsure' && 'border border-line bg-surface text-ink shadow-[0_3px_0_var(--border)]',
        tone === 'guess' && 'border border-line bg-surface text-muted shadow-[0_3px_0_var(--border)]',
      )}
    >
      <span className="flex gap-0.5" aria-hidden>
        {[1, 2, 3].map((d) => (
          <span key={d} className={clsx('h-1.5 w-1.5 rounded-full', d <= dots ? 'bg-current' : 'bg-current opacity-25')} />
        ))}
      </span>
      {label}
    </button>
  );
}

function Shell({
  title,
  onClose,
  progress,
  progressColor,
  right,
  children,
}: {
  title: string;
  onClose: () => void;
  progress?: number;
  progressColor?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4">
          <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
            <X size={22} />
          </button>
          {progress != null ? (
            <ProgressBar value={progress} color={progressColor} className="flex-1" label={title} />
          ) : (
            <span className="flex-1 font-display font-semibold">{title}</span>
          )}
          {right}
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pt-2">{children}</main>
    </div>
  );
}
