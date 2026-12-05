import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import clsx from 'clsx';
import { AnimatePresence } from 'motion/react';
import { AlertTriangle, Check, Pause, Play, Share2, X } from 'lucide-react';
import { connectiveLabel, findConnectives } from '@/engine/connectives';
import { essayBank, useOfficialEssayPrompts } from '@/content';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { socialEnabled } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { Button, ProgressBar } from '@/components/ui';
import { ShareEssayDialog } from './ShareEssayDialog';

/** הנחה (לא רשמית): עמוד בכתב יד ≈ 230 מילים. הדרישה הרשמית: עמוד וחצי עד שני עמודים. */
const WORDS_PER_PAGE = 230;
const TARGET_MIN = 70; // המלצה שלנו לחלוקת הזמן — לא רשמית

export function WritingPad() {
  const nav = useNavigate();
  const g = useG();
  const [params] = useSearchParams();
  const includeOfficial = useProgress((s) => s.settings.includeOfficial);
  const officialEssayPrompts = useOfficialEssayPrompts();
  const prompts = useMemo(() => [...(includeOfficial ? officialEssayPrompts : []), ...essayBank.prompts], [includeOfficial, officialEssayPrompts]);
  const [promptId, setPromptId] = useState(params.get('prompt') ?? prompts[0]?.id ?? '');
  const prompt = prompts.find((p) => p.id === promptId);
  const draft = useProgress((s) => s.essays[promptId]);
  const save = useProgress((s) => s.saveEssay);
  const bump = useProgress((s) => s.bumpEssayStat);
  const addXp = useProgress((s) => s.addXp);

  const [text, setText] = useState(draft?.text ?? '');
  const [secs, setSecs] = useState(draft?.seconds ?? 0);
  const [running, setRunning] = useState(false);
  const [checks, setChecks] = useState<string[]>(draft?.checks ?? []);
  const [review, setReview] = useState(false);
  const [sharing, setSharing] = useState(false);
  const signedIn = useSocial((s) => !!s.userId) && socialEnabled;
  const textRef = useRef(text);
  textRef.current = text;

  // החלפת נושא — טעינת הטיוטה שלו
  useEffect(() => {
    const d = useProgress.getState().essays[promptId];
    setText(d?.text ?? '');
    setSecs(d?.seconds ?? 0);
    setChecks(d?.checks ?? []);
    setReview(false);
  }, [promptId]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

  // שמירה אוטומטית
  useEffect(() => {
    const t = setTimeout(() => {
      if (!promptId) return;
      if (!text && !checks.length) return;
      save({ promptId, text, seconds: secs, checks, updatedAt: Date.now() });
    }, 600);
    return () => clearTimeout(t);
  }, [text, secs, checks, promptId, save]);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const pages = words / WORDS_PER_PAGE;
  const mm = String(Math.floor(secs / 60)).padStart(2, '0');
  const ss = String(secs % 60).padStart(2, '0');

  // XP ו"חיבור שנכתב" — פעם אחת לכל נושא בביקור, גם אם לוחצים "סיימתי" שוב אחרי עריכה
  // הגעה מסימולציה מלאה: החיבור כבר נספר שם — הבדיקה כאן בלי ספירה ו-XP נוספים
  const rewarded = useRef(new Set<string>(params.get('from') === 'sim' && params.get('prompt') ? [params.get('prompt')!] : []));
  const finish = () => {
    setRunning(false);
    setReview(true);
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
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 bg-bg">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
        <span className="flex-1 font-display font-semibold">כתיבה על זמן</span>
        <button
          type="button"
          onClick={() => setRunning((r) => !r)}
          className={clsx('inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 font-display font-bold tabular', running ? 'bg-ink text-bg' : 'bg-surface-2')}
          aria-label={running ? 'השהיית טיימר' : 'הפעלת טיימר'}
        >
          {running ? <Pause size={16} /> : <Play size={16} />}
          <bdi>
            {mm}:{ss}
          </bdi>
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

      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (!running && !review) setRunning(true);
        }}
        dir="rtl"
        placeholder={g(['כתוב כאן. השאר שורה ריקה בין פסקאות.', 'כתבי כאן. השאירי שורה ריקה בין פסקאות.', 'כתבו כאן. השאירו שורה ריקה בין פסקאות.'])}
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
              <p className="font-semibold">{g(['ודא שענית על כל מילות המשימה:', 'ודאי שענית על כל מילות המשימה:', 'ודאו שעניתם על כל מילות המשימה:'])}</p>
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
        <div className="card p-4">
          <p className="font-display text-[1.1rem] font-bold">בדיקה עצמית</p>
          <p className="text-[0.9rem] text-muted">{g(['סמן כל מה שמתקיים בחיבור שלך.', 'סמני כל מה שמתקיים בחיבור שלך.', 'סמנו כל מה שמתקיים בחיבור שלכם.'])} הרשימה מבוססת על הנחיות הכתיבה הרשמיות.</p>
          <ul className="mt-3 space-y-1">
            {essayBank.selfCheck.map((c) => {
              const on = checks.includes(c.id);
              return (
                <li key={c.id}>
                  <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-[10px] p-2 hover:bg-surface-2">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => setChecks((cs) => (on ? cs.filter((x) => x !== c.id) : [...cs, c.id]))}
                      className="mt-1 h-5 w-5 accent-[var(--primary)]"
                    />
                    <span>
                      {c.text}
                      {c.source.tier === 'official' && <span className="ms-1 text-[0.75rem] text-muted">(רשמי)</span>}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 font-display font-semibold">
            <bdi>
              {checks.length}/{essayBank.selfCheck.length}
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
