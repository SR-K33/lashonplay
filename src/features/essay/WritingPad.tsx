import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import clsx from 'clsx';
import { AnimatePresence } from 'motion/react';
import { AlertTriangle, Check, ChevronDown, Pause, Play, Share2, Target, Timer, X } from 'lucide-react';
import { connectiveLabel, findConnectives } from '@/engine/connectives';
import { essayBank, questionsFor, ruleById, useOfficialEssayPrompts } from '@/content';
import type { SelfCheckItem, Topic } from '@/content/schema';
import { he } from '@/copy/he';
import { groupByDomain } from '@/engine/peerReview';
import { topProofreadRules } from '@/engine/proofread';
import { isVisible } from '@/engine/session';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { socialEnabled } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { Button, Pill, ProgressBar } from '@/components/ui';
import { RuleCard } from '@/features/practice/RuleCard';
import { ShareEssayDialog } from './ShareEssayDialog';

/** הנחה (לא רשמית): עמוד בכתב יד ≈ 230 מילים. הדרישה הרשמית: עמוד וחצי עד שני עמודים. */
const WORDS_PER_PAGE = 230;
const TARGET_MIN = 70; // המלצה שלנו לחלוקת הזמן — לא רשמית
const MAX_GOALS = 3;
/** כמה כללים במעבר ההגהה האישי (3–5 לפי התוכנית) */
const PROOF_RULES = 5;
const PART_A: Topic[] = ['shibbushim', 'punctuation', 'spelling'];
const t = he.essayLearn;

export function WritingPad() {
  const nav = useNavigate();
  const g = useG();
  const [params] = useSearchParams();
  const includeOfficial = useProgress((s) => s.settings.includeOfficial);
  const showUnverified = useProgress((s) => s.settings.showUnverified);
  const officialEssayPrompts = useOfficialEssayPrompts();
  const prompts = useMemo(() => [...(includeOfficial ? officialEssayPrompts : []), ...essayBank.prompts], [includeOfficial, officialEssayPrompts]);
  const [promptId, setPromptId] = useState(params.get('prompt') ?? prompts[0]?.id ?? '');
  const prompt = prompts.find((p) => p.id === promptId);
  const draft = useProgress((s) => s.essays[promptId]);
  const save = useProgress((s) => s.saveEssay);
  const bump = useProgress((s) => s.bumpEssayStat);
  const addXp = useProgress((s) => s.addXp);
  const attempts = useProgress((s) => s.attempts);

  const [text, setText] = useState(draft?.text ?? '');
  const [secs, setSecs] = useState(draft?.seconds ?? 0);
  // 1.6: בלי טיימר כברירת מחדל — רק מתג "על זמן" מפעיל אותו
  const [timed, setTimed] = useState(false);
  const [running, setRunning] = useState(false);
  const [checks, setChecks] = useState<string[]>(draft?.checks ?? []);
  const [outline, setOutline] = useState(draft?.outline ?? '');
  const [goals, setGoals] = useState<string[]>(draft?.goals ?? []);
  const [goalsOpen, setGoalsOpen] = useState(!draft?.text && !draft?.goals?.length);
  const [outlineOpen, setOutlineOpen] = useState(!!draft?.outline);
  const [review, setReview] = useState(false);
  const [sharing, setSharing] = useState(false);
  const signedIn = useSocial((s) => !!s.userId) && socialEnabled;

  // החלפת נושא — טעינת הטיוטה שלו
  useEffect(() => {
    const d = useProgress.getState().essays[promptId];
    setText(d?.text ?? '');
    setSecs(d?.seconds ?? 0);
    setChecks(d?.checks ?? []);
    setOutline(d?.outline ?? '');
    setGoals(d?.goals ?? []);
    setGoalsOpen(!d?.text && !d?.goals?.length);
    setOutlineOpen(!!d?.outline);
    setRunning(false);
    setReview(false);
  }, [promptId]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  // שמירה אוטומטית
  useEffect(() => {
    const id = setTimeout(() => {
      if (!promptId) return;
      if (!text && !checks.length && !outline && !goals.length) return;
      save({ promptId, text, seconds: secs, checks, updatedAt: Date.now(), outline: outline || undefined, goals: goals.length ? goals : undefined });
    }, 600);
    return () => clearTimeout(id);
  }, [text, secs, checks, outline, goals, promptId, save]);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const pages = words / WORDS_PER_PAGE;
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');

  const selfCheck = essayBank.selfCheck;
  const goalItems = goals.map((id) => selfCheck.find((c) => c.id === id)).filter((c): c is SelfCheckItem => !!c);
  const restGroups = groupByDomain(selfCheck.filter((c) => !goals.includes(c.id)));
  const checkedCount = selfCheck.filter((c) => checks.includes(c.id)).length;
  const toggleCheck = (id: string) => setChecks((cs) => (cs.includes(id) ? cs.filter((x) => x !== id) : [...cs, id]));
  const toggleGoal = (id: string) => setGoals((gs) => (gs.includes(id) ? gs.filter((x) => x !== id) : gs.length >= MAX_GOALS ? gs : [...gs, id]));

  // מעבר הגהה אישי: הכללים מחלק א' שבהם הלומד טעה הכי הרבה לאחרונה (נבנה רק במסך הבדיקה)
  const proofRules = useMemo(() => {
    if (!review) return [];
    const qs = new Map(PART_A.flatMap((tp) => questionsFor(tp, { includeOfficial: true })).map((q) => [q.id, q]));
    const rules = new Map([...ruleById].filter(([, r]) => isVisible(r.verification, showUnverified)));
    return topProofreadRules(attempts, qs, PROOF_RULES, rules);
  }, [review, attempts, showUnverified]);
  const [openRule, setOpenRule] = useState<string | null>(null);

  // XP ו"חיבור שנכתב" — פעם אחת לכל נושא בביקור, גם אם לוחצים "סיימתי" שוב אחרי עריכה
  // הגעה מסימולציה מלאה: החיבור כבר נספר שם — הבדיקה כאן בלי ספירה ו-XP נוספים
  const rewarded = useRef(new Set<string>(params.get('from') === 'sim' && params.get('prompt') ? [params.get('prompt')!] : []));
  const finish = () => {
    setRunning(false);
    setReview(true);
    setOpenRule(null);
    if (words >= 200 && !rewarded.current.has(promptId)) {
      rewarded.current.add(promptId);
      bump('written');
      addXp(50);
    }
  };

  // בדיקות אוטומטיות — מבנה בלבד (אורך, פסקאות, מילות קישור), לא תוכן
  const usedConnectives = useMemo(() => findConnectives(text, essayBank.connectives), [text]);
  const relations = new Set(usedConnectives.map((c) => c.relation));
  const autoChecks: { ok: boolean; title: string; detail: string }[] = [
    {
      ok: pages >= 1.5 && pages <= 2.2,
      title: 'אורך',
      detail:
        pages < 1.5
          ? `~${pages.toFixed(1)} עמודים — היעד הרשמי עמוד וחצי עד שני עמודים (כ־${Math.round(1.5 * WORDS_PER_PAGE)}–${2 * WORDS_PER_PAGE} מילים לפי ההערכה שלנו). חסרות כ־${Math.max(0, Math.round(1.5 * WORDS_PER_PAGE) - words)} מילים.`
          : pages > 2.2
            ? `~${pages.toFixed(1)} עמודים — יותר מהיעד (עד שני עמודים). כדאי לקצר.`
            : `~${pages.toFixed(1)} עמודים — בטווח היעד.`,
    },
    {
      ok: paragraphs >= 4,
      title: 'פסקאות',
      detail:
        paragraphs >= 4
          ? `${paragraphs} פסקאות — יש מקום לפתיחה, לפחות שתי פסקאות גוף וסיום.`
          : `${paragraphs === 1 ? 'פסקה אחת' : `${paragraphs} פסקאות`} — מומלץ לפחות 4: פתיחה, פסקת גוף לכל רעיון, וסיום. בין פסקאות משאירים שורה ריקה.`,
    },
    {
      ok: usedConnectives.length >= 4 && relations.size >= 2,
      title: 'מילות קישור',
      detail: usedConnectives.length
        ? `${usedConnectives.length} מילות קישור מ־${relations.size} סוגי קשר${usedConnectives.length < 4 || relations.size < 2 ? ' — כדאי לגוון ולקשר בין כל הפסקאות.' : '.'}`
        : 'לא נמצאו מילות קישור מהרשימה. הן מראות את הקשר בין הרעיונות (סיבה, ניגוד, מסקנה...).',
    },
  ];

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 pb-8">
      <header className="sticky top-0 z-10 flex h-14 items-center gap-2 bg-bg">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
        <span className="min-w-0 flex-1 truncate font-display font-semibold">{t.write.title}</span>
        {timed && (
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className={clsx('inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 font-display font-bold tabular', running ? 'bg-ink text-bg' : 'bg-surface-2')}
            aria-label={running ? t.pauseTimer : t.playTimer}
          >
            {running ? <Pause size={16} /> : <Play size={16} />}
            <bdi>
              {mm}:{ss}
            </bdi>
          </button>
        )}
        <button
          type="button"
          role="switch"
          aria-checked={timed}
          onClick={() => {
            const on = !timed;
            setTimed(on);
            setRunning(on && !review);
          }}
          className={clsx(
            'inline-flex min-h-11 items-center gap-2 rounded-full border px-3 text-[0.9rem] font-semibold',
            timed ? 'border-primary bg-[color-mix(in_srgb,var(--primary)_12%,transparent)] text-primary' : 'border-line text-muted hover:bg-surface-2',
          )}
        >
          <Timer size={16} className="hidden sm:block" aria-hidden />
          {t.timed}
          <span className={clsx('relative h-5 w-9 rounded-full transition-colors', timed ? 'bg-primary' : 'bg-line')} aria-hidden>
            <span className={clsx('absolute top-0.5 h-4 w-4 rounded-full bg-surface shadow transition-[inset-inline-start]', timed ? 'start-[1.125rem]' : 'start-0.5')} />
          </span>
        </button>
      </header>

      <label className="text-[0.9rem] font-semibold text-muted" htmlFor="prompt-select">
        נושא
      </label>
      <select id="prompt-select" value={promptId} onChange={(e) => setPromptId(e.target.value)} className="card mt-1 min-h-12 w-full px-3">
        {prompts.map((p, i) => (
          <option key={p.id} value={p.id}>
            {p.source.tier === 'official' ? '★ ' : ''}
            {i + 1}. {p.text.slice(0, 70)}
            {p.text.length > 70 ? '…' : ''}
          </option>
        ))}
      </select>
      {prompt && <p className="card mt-3 p-4 leading-relaxed">{prompt.text}</p>}

      {!review && selfCheck.length > 0 && (
        <section className="card mt-3" aria-label={t.beforeWriting}>
          <button type="button" onClick={() => setGoalsOpen((o) => !o)} aria-expanded={goalsOpen} className="flex min-h-14 w-full items-center gap-3 px-4 text-start">
            <Target size={19} className="shrink-0 text-t-essay" aria-hidden />
            <span className="flex-1 font-display font-semibold">{t.goalsTitle}</span>
            <Pill tone={goals.length >= 2 ? 'correct' : 'neutral'}>
              <bdi>{t.goalsCount(goals.length, MAX_GOALS)}</bdi>
            </Pill>
            <ChevronDown size={18} className={clsx('text-muted transition-transform', goalsOpen && 'rotate-180')} aria-hidden />
          </button>
          {goalsOpen ? (
            <div className="px-4 pb-4">
              <p className="text-[0.9rem] text-muted">{g(t.goalsHint)}</p>
              {groupByDomain(selfCheck).map((grp) => (
                <fieldset key={grp.domain} className="mt-3">
                  <legend className="font-display text-[0.95rem] font-bold text-muted">{t.domains[grp.domain]}</legend>
                  <ul className="mt-1 space-y-0.5">
                    {grp.items.map((c) => {
                      const on = goals.includes(c.id);
                      const full = !on && goals.length >= MAX_GOALS;
                      return (
                        <li key={c.id}>
                          <label className={clsx('flex min-h-11 items-start gap-3 rounded-[10px] p-2', full ? 'cursor-not-allowed opacity-50' : 'cursor-pointer hover:bg-surface-2')}>
                            <input type="checkbox" checked={on} disabled={full} onChange={() => toggleGoal(c.id)} className="mt-1 h-5 w-5 accent-[var(--primary)]" />
                            <span>{c.text}</span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </fieldset>
              ))}
              <Button variant="secondary" size="md" className="mt-3 w-full" onClick={() => setGoalsOpen(false)}>
                {t.goalsDone}
              </Button>
            </div>
          ) : (
            goalItems.length > 0 && (
              <ul className="space-y-1 px-4 pb-3 text-[0.92rem]">
                {goalItems.map((c) => (
                  <li key={c.id} className="flex items-start gap-2">
                    <Check size={16} className="mt-1 shrink-0 text-t-essay" aria-hidden />
                    <span className="line-clamp-2">{c.text}</span>
                  </li>
                ))}
              </ul>
            )
          )}
          <div className="border-t border-line">
            <button type="button" onClick={() => setOutlineOpen((o) => !o)} aria-expanded={outlineOpen} className="flex min-h-14 w-full items-center gap-3 px-4 text-start">
              <span className="flex-1 font-display font-semibold">{t.outlineTitle}</span>
              {outline.trim() && !outlineOpen && <Check size={18} className="text-correct" aria-label="יש ראשי פרקים" />}
              <ChevronDown size={18} className={clsx('text-muted transition-transform', outlineOpen && 'rotate-180')} aria-hidden />
            </button>
            {outlineOpen && (
              <div className="px-4 pb-4">
                <textarea
                  value={outline}
                  onChange={(e) => setOutline(e.target.value)}
                  dir="rtl"
                  rows={5}
                  placeholder={t.outlinePlaceholder}
                  aria-label={t.outlineTitle}
                  className="w-full resize-y rounded-[12px] border border-line bg-surface-2 p-3 leading-relaxed outline-none focus:border-primary"
                />
              </div>
            )}
          </div>
        </section>
      )}

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        dir="rtl"
        placeholder={g(['כתוב כאן. השאר שורה ריקה בין פסקאות.', 'כתבי כאן. השאירי שורה ריקה בין פסקאות.'])}
        className="card mt-3 min-h-[45dvh] w-full flex-1 resize-y p-4 text-[1.1rem] leading-[1.9] outline-none focus:border-primary"
        aria-label="טקסט החיבור"
      />

      <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[0.9rem]">
        <div className="card p-2">
          <div className="font-display text-[1.2rem] font-bold tabular">{words}</div>
          <div className="text-muted">מילים</div>
        </div>
        <div className="card p-2">
          <div className="font-display text-[1.2rem] font-bold tabular">{paragraphs}</div>
          <div className="text-muted">פסקאות</div>
        </div>
        <div className="card p-2">
          <div className="font-display text-[1.2rem] font-bold tabular"><bdi dir="ltr">~{pages.toFixed(1)}</bdi></div>
          <div className="text-muted">עמודים*</div>
        </div>
      </div>
      <ProgressBar value={pages / 2} color={pages >= 1.5 ? 'var(--correct)' : 'var(--t-essay)'} className="mt-2" label="אורך ביחס ליעד" />
      <p className="mt-1 text-[0.8rem] text-muted">
        * הערכה לפי ~{WORDS_PER_PAGE} מילים לעמוד בכתב יד. היעד הרשמי: עמוד וחצי עד שני עמודים. המלצת זמן (שלנו): כ-{TARGET_MIN} דק' לחיבור מתוך שעתיים.
      </p>

      {!review ? (
        <Button className="mt-4 w-full" disabled={words < 20} onClick={finish}>
          <Check size={19} /> סיימתי — לבדיקה עצמית
        </Button>
      ) : (
        <div className="mt-5 space-y-3">
          {goalItems.length > 0 && (
            <div className="card p-4">
              <p className="flex items-center gap-2 font-display text-[1.1rem] font-bold">
                <Target size={19} className="text-t-essay" aria-hidden /> {t.myGoals}
              </p>
              <p className="text-[0.9rem] text-muted">{g(t.myGoalsHint)}</p>
              <ul className="mt-2 space-y-1">
                {goalItems.map((c) => (
                  <CheckRow key={c.id} item={c} on={checks.includes(c.id)} onToggle={() => toggleCheck(c.id)} />
                ))}
              </ul>
            </div>
          )}

          <div className="card p-4">
            <p className="font-display text-[1.1rem] font-bold">בדיקה אוטומטית</p>
            <p className="text-[0.85rem] text-muted">בודקת מבנה בלבד — לא את התוכן ולא את הלשון.</p>
            <ul className="mt-3 space-y-3">
              {autoChecks.map((c) => (
                <li key={c.title} className="flex items-start gap-3">
                  <span
                    className={clsx('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full', c.ok ? 'bg-correct text-white' : 'bg-warning text-bg')}
                    aria-label={c.ok ? 'תקין' : 'כדאי לשפר'}
                  >
                    {c.ok ? <Check size={15} /> : <AlertTriangle size={14} />}
                  </span>
                  <span>
                    <b>{c.title}:</b> {c.detail}
                  </span>
                </li>
              ))}
            </ul>
            {usedConnectives.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="מילות הקישור שנמצאו">
                {usedConnectives.map((c) => (
                  <li key={c.id} className="rounded-full bg-surface-2 px-2.5 py-0.5 text-[0.85rem]">
                    {connectiveLabel(c.word)} <span className="text-muted">· {c.relation}</span>
                  </li>
                ))}
              </ul>
            )}
            {prompt && prompt.taskWords.length > 0 && (
              <div className="mt-4 border-t border-line pt-3">
                <p className="font-semibold">{g(['ודא שענית על כל מילות המשימה:', 'ודאי שענית על כל מילות המשימה:'])}</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {prompt.taskWords.map((w) => (
                    <li key={w} className="rounded-[8px] bg-marker px-2 py-0.5 font-semibold text-marker-ink">
                      {w}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {proofRules.length > 0 && (
            <div className="card p-4">
              <p className="font-display text-[1.1rem] font-bold">{t.proofTitle}</p>
              <p className="text-[0.9rem] text-muted">{g(t.proofHint)}</p>
              <ul className="mt-3 divide-y divide-line">
                {proofRules.map((r) => {
                  const open = openRule === r.id;
                  return (
                    <li key={r.id}>
                      <button type="button" onClick={() => setOpenRule(open ? null : r.id)} aria-expanded={open} className="flex min-h-12 w-full items-center gap-3 py-2 text-start">
                        <span className="flex-1 font-semibold">{r.title}</span>
                        <ChevronDown size={18} className={clsx('text-muted transition-transform', open && 'rotate-180')} aria-hidden />
                      </button>
                      {open && <RuleCard rule={r} compact className="pb-4" />}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="card p-4">
            <p className="font-display text-[1.1rem] font-bold">{goalItems.length > 0 ? t.restChecks : 'בדיקה עצמית'}</p>
            <p className="text-[0.9rem] text-muted">{g(['סמן כל מה שמתקיים בחיבור שלך.', 'סמני כל מה שמתקיים בחיבור שלך.'])} הרשימה מבוססת על הנחיות הכתיבה הרשמיות.</p>
            {restGroups.map((grp) => (
              <fieldset key={grp.domain} className="mt-3">
                <legend className="font-display text-[0.95rem] font-bold text-muted">{t.domains[grp.domain]}</legend>
                <ul className="mt-1 space-y-1">
                  {grp.items.map((c) => (
                    <CheckRow key={c.id} item={c} on={checks.includes(c.id)} onToggle={() => toggleCheck(c.id)} />
                  ))}
                </ul>
              </fieldset>
            ))}
            <p className="mt-3 font-display font-semibold">
              <bdi>
                {checkedCount}/{selfCheck.length}
              </bdi>{' '}
              קריטריונים מתקיימים
            </p>
            <p className="mt-1 text-[0.85rem] text-muted">זו הערכה עצמית בלבד — לא ציון. משוב אוטומטי על חיבורים מתוכנן בהמשך.</p>
            <Button variant="secondary" className="mt-3 w-full" onClick={() => setReview(false)}>
              חזרה לעריכה
            </Button>
          </div>
          {signedIn && (
            <div className="card p-4">
              <p className="font-display text-[1.1rem] font-bold">משוב מחברים</p>
              <p className="text-[0.9rem] text-muted">אין מחוון רשמי, אז האפליקציה לא נותנת ציון לחיבור. חבר מהקבוצה שקורא אותו לפי רשימת הבדיקה הוא המשוב הכי קרוב למה שבודק יראה.</p>
              <Button variant="secondary" className="mt-3 w-full" onClick={() => setSharing(true)}>
                <Share2 size={18} /> שיתוף לביקורת בקבוצה
              </Button>
            </div>
          )}
        </div>
      )}
      <AnimatePresence>{sharing && <ShareEssayDialog promptId={promptId} body={text} onClose={() => setSharing(false)} />}</AnimatePresence>
    </div>
  );
}

function CheckRow({ item, on, onToggle }: { item: SelfCheckItem; on: boolean; onToggle: () => void }) {
  return (
    <li>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[10px] p-2 hover:bg-surface-2">
        <input type="checkbox" checked={on} onChange={onToggle} className="mt-1 h-5 w-5 accent-[var(--primary)]" />
        <span>
          {item.text}
          {item.source.tier === 'official' && <span className="ms-1 text-[0.75rem] text-muted">(רשמי)</span>}
        </span>
      </label>
    </li>
  );
}
