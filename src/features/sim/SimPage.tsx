import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, Clock, LayoutGrid, X } from 'lucide-react';
import { essayBank, useOfficialEssayPrompts } from '@/content';
import { TOPICS } from '@/content/topics';
import { useG } from '@/lib/gender';
import { useProgress, type SimRecord } from '@/store/useProgress';
import { defaultRng } from '@/engine/random';
import {
  answersToRecord,
  buildSimulation,
  ESSAY_RECOMMENDED_MIN,
  FULL_MINUTES,
  PART_A_PACE_MIN,
  scoreSimulation,
  SIM_TIMER_MINUTES,
  suggestedTimer,
  type SimKind,
  type SimTimer,
} from '@/engine/sim';
import { Button, ProgressBar } from '@/components/ui';
import { ChoiceView } from '@/features/session/QuestionViews';
import { clearDraft, loadDraft, saveDraft, type SimDraft } from './simDraft';
import { SimResult } from './SimResult';

const MIN_WORDS_COUNTED = 200; // כמו בכתיבה על זמן
const NO_SIMS: SimRecord[] = []; // הפניה יציבה — מערך חדש בכל קריאה היה גורם ללולאת רינדור

function wordCount(t: string) {
  return t.trim() ? t.trim().split(/\s+/).length : 0;
}

/** ‎mm:ss (או h:mm:ss) */
function fmt(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    const onVis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [active]);
  return now;
}

export function SimPage() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const kind: SimKind = params.get('kind') === 'full' ? 'full' : 'a';
  // ?timer= — בחירה מראש של לחץ הזמן (מהתוכנית בשבוע האחרון); אפשר לשנות במסך
  const timerParam = params.get('timer');
  const presetTimer = timerParam && Object.hasOwn(SIM_TIMER_MINUTES, timerParam) ? (timerParam as SimTimer) : null;
  const sims = useProgress((s) => s.sims) ?? NO_SIMS;
  const [draft, setDraft] = useState<SimDraft | null>(() => {
    const d = loadDraft();
    return d && d.kind === kind ? d : null;
  });
  // סימולציה מסוג אחר שבאמצע — לא דורסים אותה בשקט
  const [otherDraft] = useState(() => {
    const d = loadDraft();
    return d && d.kind !== kind ? d : null;
  });
  const [result, setResult] = useState<{ record: SimRecord; draft: SimDraft; correct: Record<string, boolean>; timeUp: boolean } | null>(null);

  // אחרי הגשה (גם אוטומטית בטעינה) — לא לשמור שוב את הטיוטה שכבר הוגשה
  const submittedRef = useRef<number | null>(null);
  useEffect(() => {
    if (draft && draft.startedAt !== submittedRef.current) saveDraft(draft);
  }, [draft]);

  const start = (timer: SimTimer) => {
    const st = useProgress.getState();
    const seenInSims = new Set((st.sims ?? []).flatMap((s) => s.itemIds));
    const items = buildSimulation({ items: st.items, seenInSims, rng: defaultRng });
    const now = Date.now();
    const minutes = kind === 'full' ? FULL_MINUTES : SIM_TIMER_MINUTES[timer];
    setDraft({
      v: 1,
      kind,
      timer: kind === 'full' ? 'exam' : timer,
      startedAt: now,
      deadline: minutes ? now + minutes * 60_000 : null,
      items,
      answers: {},
      idx: 0,
      stage: 'partA',
      essay: { promptId: '', text: '' },
    });
  };

  const finalize = useCallback(
    (d: SimDraft, timeUp: boolean) => {
      if (submittedRef.current === d.startedAt) return;
      submittedRef.current = d.startedAt;
      const st = useProgress.getState();
      const score = scoreSimulation(d.items, d.answers);
      // תשובות שנענו נכנסות לחזרה המרווחת — טעויות מגיעות למחברת הטעויות
      for (const a of answersToRecord(d.items, d.answers, score.correct)) st.recordAnswer({ ...a, confidence: 2, combo: 0 });
      const end = Math.min(Date.now(), d.deadline ?? Infinity);
      const seconds = Math.round((end - d.startedAt) / 1000);
      if (d.kind === 'full' && d.essay.promptId && d.essay.text.trim()) {
        const essaySeconds = Math.round((end - (d.essayStartedAt ?? d.startedAt)) / 1000);
        st.saveEssay({ promptId: d.essay.promptId, text: d.essay.text, seconds: essaySeconds, checks: [], updatedAt: Date.now() });
        if (wordCount(d.essay.text) >= MIN_WORDS_COUNTED) st.bumpEssayStat('written');
      }
      const record: SimRecord = {
        id: `sim-${d.startedAt}`,
        at: Date.now(),
        kind: d.kind,
        timer: d.timer,
        scores: score.scores,
        partA: score.partA,
        answered: score.answered,
        seconds,
        essayPromptId: d.kind === 'full' ? d.essay.promptId || undefined : undefined,
        itemIds: d.items.map((i) => i.conceptId),
      };
      st.addSim(record);
      clearDraft();
      setDraft(null);
      setResult({ record, draft: d, correct: score.correct, timeUp });
    },
    [],
  );

  if (result) {
    const previous = sims.filter((s) => s.id !== result.record.id).at(-1) ?? null;
    return <SimResult record={result.record} items={result.draft.items} answers={result.draft.answers} correct={result.correct} essay={result.draft.essay} timeUp={result.timeUp} previous={previous} />;
  }
  if (!draft) return <SimSetup kind={kind} preset={presetTimer} pastCount={sims.length} otherDraft={otherDraft} onStart={start} onClose={() => nav(-1)} />;
  return <SimRunner draft={draft} setDraft={setDraft} onFinish={finalize} onClose={() => nav('/')} />;
}

/* ===== לפני ההתחלה ===== */

const TIMER_TEXT: Record<SimTimer, { title: string; sub: string }> = {
  off: { title: 'בלי לחץ', sub: 'שעון שרק מראה כמה זמן עבר' },
  double: { title: 'זמן כפול', sub: `${PART_A_PACE_MIN * 2} דק' — לאט ובטוח` },
  exam: { title: 'קצב מבחן', sub: `${PART_A_PACE_MIN} דק' (המלצה שלנו)` },
};

function SimSetup({
  kind,
  preset,
  pastCount,
  otherDraft,
  onStart,
  onClose,
}: {
  kind: SimKind;
  preset: SimTimer | null;
  pastCount: number;
  otherDraft: SimDraft | null;
  onStart: (t: SimTimer) => void;
  onClose: () => void;
}) {
  const g = useG();
  const suggested = suggestedTimer(pastCount);
  const [timer, setTimer] = useState<SimTimer>(preset ?? suggested);
  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-10">
      <header className="flex h-14 items-center">
        <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
      </header>
      <h1 className="mt-4 font-display text-[1.9rem] font-bold leading-tight">{kind === 'full' ? 'סימולציה מלאה' : "סימולציה — חלק א'"}</h1>
      {otherDraft && (
        <div className="mt-4 rounded-[14px] bg-warning-soft p-4 text-warning" role="alert">
          <p className="font-semibold">
            יש {otherDraft.kind === 'full' ? 'סימולציה מלאה' : "סימולציה של חלק א'"} באמצע. התחלה של סימולציה חדשה תמחק אותה.
          </p>
          <Link to={`/sim?kind=${otherDraft.kind}`} reloadDocument className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4">
            {g(['להמשיך אותה במקום', 'להמשיך אותה במקום', 'להמשיך אותה במקום'])} <ArrowLeft size={17} />
          </Link>
        </div>
      )}
      <ul className="mt-4 space-y-2 text-[1rem] leading-relaxed">
        <li>
          • <bdi>32</bdi> שאלות כמו בשאלון לדוגמה: <bdi>16</bdi> שיבושי לשון, <bdi>5</bdi> ניבים, <bdi>6</bdi> כתיב, <bdi>5</bdi> פיסוק.
        </li>
        <li>• בלי משוב עד ההגשה. {g(['אפשר לחזור לשאלות ולשנות תשובה.', 'אפשר לחזור לשאלות ולשנות תשובה.', 'אפשר לחזור לשאלות ולשנות תשובה.'])}</li>
        <li>• שאלה שלא נענתה נחשבת שגויה, כמו במבחן.</li>
        {kind === 'full' ? (
          <li>
            • שעון אחד של <bdi>{FULL_MINUTES}</bdi> דק' לכל המבחן: קודם חלק א', ואז חיבור. המלצה שלנו: עד <bdi>{PART_A_PACE_MIN}</bdi> דק' לחלק א' ו-<bdi>{ESSAY_RECOMMENDED_MIN}</bdi> לחיבור (לא רשמי).
          </li>
        ) : (
          <li>• בסוף: ציון מתוך 50, מה החיבור צריך כדי לעבור, וכל טעות עם הסבר.</li>
        )}
        <li>• {g(['אם תצא באמצע — הסימולציה נשמרת במכשיר ותמשיך מאותה נקודה.', 'אם תצאי באמצע — הסימולציה נשמרת במכשיר ותמשיכי מאותה נקודה.', 'אם תצאו באמצע — הסימולציה נשמרת במכשיר ותמשיכו מאותה נקודה.'])}</li>
      </ul>

      {kind === 'a' && (
        <>
          <p className="mt-6 font-semibold" id="timer-label">
            לחץ זמן
          </p>
          <div className="mt-2 grid gap-2" role="radiogroup" aria-labelledby="timer-label">
            {(['off', 'double', 'exam'] as SimTimer[]).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={timer === t}
                onClick={() => setTimer(t)}
                className={clsx(
                  'flex min-h-14 items-center justify-between gap-3 rounded-[14px] border-2 px-4 py-2 text-start transition-colors',
                  timer === t ? 'border-primary bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))]' : 'border-line bg-surface hover:bg-surface-2',
                )}
              >
                <span>
                  <span className="block font-display font-semibold">{TIMER_TEXT[t].title}</span>
                  <span className="text-[0.85rem] text-muted">{TIMER_TEXT[t].sub}</span>
                </span>
                {t === suggested && <span className="shrink-0 rounded-full bg-marker px-2 py-0.5 text-[0.75rem] font-bold text-marker-ink">מומלץ עכשיו</span>}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[0.85rem] text-muted">מעלים את לחץ הזמן בהדרגה: קודם בלי לחץ, אחר כך זמן כפול, ובסוף קצב מבחן.</p>
        </>
      )}

      <Button className="mt-8 w-full" onClick={() => onStart(timer)}>
        {g(['להתחיל', 'להתחיל', 'להתחיל'])} <ArrowLeft size={20} />
      </Button>
    </div>
  );
}

/* ===== במהלך הסימולציה ===== */

function SimRunner({
  draft,
  setDraft,
  onFinish,
  onClose,
}: {
  draft: SimDraft;
  setDraft: (u: (d: SimDraft | null) => SimDraft | null) => void;
  onFinish: (d: SimDraft, timeUp: boolean) => void;
  onClose: () => void;
}) {
  const g = useG();
  const now = useNow(true);
  const [grid, setGrid] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const { items, answers, idx, stage, deadline } = draft;
  const item = items[idx];
  const answered = items.filter((i) => answers[i.key]).length;
  const remaining = deadline != null ? deadline - now : null;

  // הזמן נגמר — הגשה אוטומטית (גם אם הטאב היה ברקע)
  const finishedRef = useRef(false);
  useEffect(() => {
    if (remaining != null && remaining <= 0 && !finishedRef.current) {
      finishedRef.current = true;
      onFinish(draft, true);
    }
  }, [remaining, draft, onFinish]);

  const update = (patch: Partial<SimDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const select = (id: string) => item && update({ answers: { ...answers, [item.key]: id } });
  const go = (n: number) => {
    update({ idx: Math.max(0, Math.min(items.length - 1, n)) });
    setGrid(false);
    window.scrollTo({ top: 0 });
  };

  // מקלדת: 1–4 לבחירה (לא בתוך שדה טקסט)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (stage !== 'partA' || !item || item.kind !== 'choice' || (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT'))) return;
      const n = Number(e.key);
      const o = n >= 1 ? item.options[n - 1] : undefined;
      if (o) setDraft((d) => (d ? { ...d, answers: { ...d.answers, [item.key]: o.id } } : d));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, item, setDraft]);

  const paceHint = draft.kind === 'full' && stage === 'partA' && now - draft.startedAt > PART_A_PACE_MIN * 60_000;

  const clock = (
    <span
      className={clsx('inline-flex items-center gap-1 font-display font-bold tabular', remaining != null && remaining < 5 * 60_000 && 'text-wrong')}
      aria-label={remaining != null ? `נותרו ${fmt(remaining)}` : `עברו ${fmt(now - draft.startedAt)}`}
    >
      <Clock size={17} aria-hidden /> <bdi dir="ltr">{remaining != null ? fmt(remaining) : fmt(now - draft.startedAt)}</bdi>
    </span>
  );

  const header = (
    <header className="sticky top-0 z-20 bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4">
        <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה — הסימולציה נשמרת">
          <X size={22} />
        </button>
        {stage === 'partA' ? (
          <ProgressBar value={answered / items.length} className="flex-1" label="שאלות שנענו" />
        ) : (
          <span className="flex-1 font-display font-semibold">חלק ב' — חיבור</span>
        )}
        {clock}
      </div>
    </header>
  );

  if (stage === 'essay') return <SimEssay draft={draft} update={update} header={header} onSubmit={() => onFinish(draft, false)} />;
  if (!item || item.kind !== 'choice') return null;
  const isLast = idx === items.length - 1;
  const topic = TOPICS[item.topic];

  const submitPartA = () => {
    setConfirm(false);
    if (draft.kind === 'full') update({ stage: 'essay', essayStartedAt: Date.now() });
    else onFinish(draft, false);
  };

  return (
    <div className="min-h-dvh">
      {header}
      <main className="mx-auto max-w-2xl px-4 pb-40 pt-2">
        {paceHint && (
          <p className="mb-3 rounded-[12px] bg-warning-soft p-3 text-[0.9rem] font-semibold text-warning" role="status">
            עברו <bdi>{PART_A_PACE_MIN}</bdi> דק' — לפי ההמלצה שלנו זה הזמן לעבור לחיבור.
          </p>
        )}
        <div className="flex items-center justify-between gap-2 text-[0.85rem]">
          <span className="rounded-full px-2.5 py-0.5 font-semibold" style={{ background: `color-mix(in srgb, ${topic.colorVar} 15%, transparent)`, color: topic.colorVar }}>
            {topic.short}
          </span>
          <button type="button" onClick={() => setGrid((v) => !v)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-semibold text-muted hover:bg-surface-2"
            aria-expanded={grid}
            aria-label={`שאלה ${idx + 1} מתוך ${items.length} — מפת השאלות`}
          >
            <LayoutGrid size={17} aria-hidden /> שאלה <bdi>{idx + 1}</bdi> מתוך <bdi>{items.length}</bdi>
          </button>
        </div>

        {grid && (
          <div className="card mt-3 p-3">
            <p className="mb-2 text-[0.85rem] text-muted">
              ענית על <bdi>{answered}</bdi> מתוך <bdi>{items.length}</bdi> · מלא = נענתה
            </p>
            <ol className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
              {items.map((it, n) => (
                <li key={it.key}>
                  <button
                    type="button"
                    onClick={() => go(n)}
                    aria-label={`שאלה ${n + 1}${answers[it.key] ? ' — נענתה' : ' — לא נענתה'}`}
                    aria-current={n === idx ? 'step' : undefined}
                    className={clsx(
                      'grid h-11 w-full place-items-center rounded-[10px] border-2 font-display text-[0.85rem] font-bold tabular',
                      answers[it.key] ? 'border-primary bg-primary text-primary-ink' : 'border-line',
                      n === idx && 'ring-2 ring-marker ring-offset-2 ring-offset-surface',
                    )}
                  >
                    {n + 1}
                  </button>
                </li>
              ))}
            </ol>
          </div>
        )}

        <h1 className="mt-3 font-display text-[1.3rem] font-bold leading-snug">{item.prompt}</h1>
        <ChoiceView item={item} selected={answers[item.key] ?? null} phase="answering" onSelect={select} />
      </main>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-[color-mix(in_srgb,var(--bg)_92%,transparent)] backdrop-blur-md">
        <div className="mx-auto max-w-2xl px-4 py-3">
          {confirm ? (
            <div>
              <p className="mb-2 text-center font-semibold">
                ענית על <bdi>{answered}</bdi> מתוך <bdi>{items.length}</bdi>.
                {answered < items.length ? ' שאלות שלא נענו ייחשבו שגויות.' : ''}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setConfirm(false)}>
                  {g(['חזור לשאלות', 'חזרי לשאלות', 'חזרו לשאלות'])}
                </Button>
                <Button onClick={submitPartA}>{draft.kind === 'full' ? 'לחיבור' : 'הגשה'}</Button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" disabled={idx === 0} onClick={() => go(idx - 1)}>
                <ArrowRight size={19} /> הקודמת
              </Button>
              {isLast ? (
                <Button onClick={() => setConfirm(true)}>{draft.kind === 'full' ? "סיום חלק א'" : 'סיום והגשה'}</Button>
              ) : (
                <Button onClick={() => go(idx + 1)}>
                  הבאה <ArrowLeft size={19} />
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ===== חלק ב' בסימולציה מלאה ===== */

function SimEssay({ draft, update, header, onSubmit }: { draft: SimDraft; update: (p: Partial<SimDraft>) => void; header: React.ReactNode; onSubmit: () => void }) {
  const g = useG();
  const includeOfficial = useProgress((s) => s.settings.includeOfficial);
  const existing = useProgress((s) => s.essays);
  const officialEssayPrompts = useOfficialEssayPrompts();
  const prompts = useMemo(() => [...(includeOfficial ? officialEssayPrompts : []), ...essayBank.prompts], [includeOfficial, officialEssayPrompts]);
  const [confirm, setConfirm] = useState(false);
  const promptId = draft.essay.promptId || (prompts.find((p) => !existing[p.id]?.text.trim()) ?? prompts[0])?.id || '';
  const prompt = prompts.find((p) => p.id === promptId);
  const words = wordCount(draft.essay.text);
  const paragraphs = draft.essay.text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const setEssay = (patch: Partial<SimDraft['essay']>) => update({ essay: { ...draft.essay, promptId, ...patch } });

  return (
    <div className="min-h-dvh">
      {header}
      <main className="mx-auto max-w-3xl px-4 pb-10 pt-2">
        <label className="text-[0.9rem] font-semibold text-muted" htmlFor="sim-prompt">
          {g(['בחר נושא אחד', 'בחרי נושא אחד', 'בחרו נושא אחד'])}
        </label>
        <select id="sim-prompt" value={promptId} onChange={(e) => setEssay({ promptId: e.target.value })} className="card mt-1 min-h-12 w-full px-3">
          {prompts.map((p, i) => (
            <option key={p.id} value={p.id}>
              {p.source.tier === 'official' ? '★ ' : ''}
              {i + 1}. {p.text.slice(0, 60)}
              {p.text.length > 60 ? '…' : ''}
              {existing[p.id]?.text.trim() ? ' (יש טיוטה — תוחלף)' : ''}
            </option>
          ))}
        </select>
        {prompt && <p className="card mt-3 p-4 leading-relaxed">{prompt.text}</p>}
        <textarea
          value={draft.essay.text}
          onChange={(e) => setEssay({ text: e.target.value })}
          dir="rtl"
          placeholder={g(['כתוב כאן. השאר שורה ריקה בין פסקאות.', 'כתבי כאן. השאירי שורה ריקה בין פסקאות.', 'כתבו כאן. השאירו שורה ריקה בין פסקאות.'])}
          className="card mt-3 min-h-[50dvh] w-full resize-y p-4 text-[1.1rem] leading-[1.9] outline-none focus:border-primary"
          aria-label="טקסט החיבור"
        />
        <p className="mt-2 text-[0.9rem] text-muted">
          <bdi>{words}</bdi> מילים · {paragraphs === 1 ? 'פסקה אחת' : <><bdi>{paragraphs}</bdi> פסקאות</>} · היעד הרשמי: עמוד וחצי עד שני עמודים
        </p>
        {confirm ? (
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              {g(['להמשיך לכתוב', 'להמשיך לכתוב', 'להמשיך לכתוב'])}
            </Button>
            <Button onClick={onSubmit}>הגשת המבחן</Button>
          </div>
        ) : (
          <Button className="mt-4 w-full" onClick={() => setConfirm(true)}>
            סיום והגשה
          </Button>
        )}
      </main>
    </div>
  );
}
