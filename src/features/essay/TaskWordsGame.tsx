import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { ArrowLeft, RotateCcw, X } from 'lucide-react';
import { essayBank, useOfficialEssayPrompts } from '@/content';
import type { EssayPrompt } from '@/content/schema';
import { verificationKind } from '@/content/verification';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { shuffle } from '@/engine/random';
import { Button } from '@/components/ui';
import { SourceBadge } from '@/components/SourceBadge';

const TYPE_LABEL: Record<EssayPrompt['taskType'], string> = {
  argument: 'חיבור טיעון',
  expository: 'חיבור עיוני',
  quote_response: 'תגובה לציטוט',
};

function tokenize(text: string, taskWords: string[]) {
  const tokens: { t: string; a: number; b: number }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) tokens.push({ t: m[0], a: m.index, b: m.index + m[0].length });
  const target = new Set<number>();
  const isBoundary = (ch: string | undefined) => ch === undefined || /[\s"'(),.?!:;״׳-]/.test(ch);
  for (const w of taskWords) {
    // מופע ראשון כמילה שלמה (כדי ש"או" לא יימצא בתוך "האומנם")
    let s = text.indexOf(w);
    while (s >= 0 && !(isBoundary(text[s - 1]) && isBoundary(text[s + w.length]))) s = text.indexOf(w, s + 1);
    if (s < 0) continue;
    const e = s + w.length;
    tokens.forEach((tk, i) => {
      if (tk.a < e && tk.b > s) target.add(i);
    });
  }
  return { tokens, target };
}

export function TaskWordsGame() {
  const nav = useNavigate();
  const g = useG();
  const bump = useProgress((s) => s.bumpEssayStat);
  const addXp = useProgress((s) => s.addXp);
  const showUnverified = useProgress((s) => s.settings.showUnverified);
  const includeOfficial = useProgress((s) => s.settings.includeOfficial);
  const officialEssayPrompts = useOfficialEssayPrompts();
  const deck = useMemo(
    // נושאים מקוריים לתרגול אינם "תוכן שטרם אומת" — מוצגים תמיד; רק מה שבאמת ממתין לאימות מסונן
    () => shuffle([...(includeOfficial ? officialEssayPrompts : []), ...essayBank.prompts.filter((p) => showUnverified || verificationKind(p.source, p.verification) !== 'pending')]),
    [includeOfficial, showUnverified, officialEssayPrompts],
  );
  const [i, setI] = useState(0);
  const prompt = deck[i % Math.max(deck.length, 1)];
  const [marked, setMarked] = useState<Set<number>>(new Set());
  const [checked, setChecked] = useState(false);
  const { tokens, target } = useMemo(() => (prompt ? tokenize(prompt.text, prompt.taskWords) : { tokens: [], target: new Set<number>() }), [prompt]);

  if (!prompt) {
    return <p className="p-10 text-center">אין נושאים זמינים כרגע.</p>;
  }

  const hits = [...marked].filter((x) => target.has(x)).length;
  const extra = [...marked].filter((x) => !target.has(x)).length;
  const score = target.size ? Math.max(0, hits - extra * 0.5) / target.size : 0;

  const check = () => {
    setChecked(true);
    bump('taskWords');
    addXp(Math.round(score * 20) + 5);
  };
  const nextPrompt = () => {
    setI((x) => x + 1);
    setMarked(new Set());
    setChecked(false);
  };

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-12">
      <header className="flex h-14 items-center gap-3">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
        <span className="flex-1 font-display font-semibold">פענוח משימה</span>
      </header>
      <p className="text-muted">
        {g(['הקש', 'הקישי', 'הקישו'])} על המילים שמגדירות <b>מה בדיוק צריך לעשות</b> בחיבור — כמו שהתשובון הרשמי מסמן בטוש.
      </p>

      <div className="mt-4 flex gap-2">
        <span className="rounded-full bg-[color-mix(in_srgb,var(--t-essay)_15%,transparent)] px-3 py-0.5 text-[0.85rem] font-semibold text-t-essay">{TYPE_LABEL[prompt.taskType]}</span>
        {prompt.source.tier === 'official' && <span className="rounded-full bg-ink px-3 py-0.5 text-[0.85rem] font-semibold text-bg">נושא רשמי</span>}
      </div>

      <div className="card mt-3 p-5">
        <p className="flex flex-wrap gap-x-1 gap-y-2 text-[1.25rem] leading-relaxed">
          {tokens.map((tk, idx) => {
            const on = marked.has(idx);
            const isT = target.has(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={checked}
                onClick={() =>
                  setMarked((m) => {
                    const n = new Set(m);
                    if (n.has(idx)) n.delete(idx);
                    else n.add(idx);
                    return n;
                  })
                }
                className={clsx(
                  'relative rounded-[4px] px-0.5 transition-colors',
                  !checked && on && 'bg-marker text-marker-ink',
                  !checked && !on && 'hover:bg-surface-2',
                  checked && isT && on && 'bg-marker text-marker-ink',
                  checked && isT && !on && 'bg-correct-soft font-semibold text-correct outline-2 outline-offset-1 outline-correct outline-dashed',
                  checked && !isT && on && 'text-wrong line-through decoration-2',
                )}
                aria-label={checked ? `${tk.t}${isT && on ? ' — סימנת נכון' : isT ? ' — מילת משימה שפוספסה' : on ? ' — לא מילת משימה' : ''}` : undefined}
              >
                {tk.t}
              </button>
            );
          })}
        </p>
        {checked && (
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-[0.85rem] text-muted" aria-label="מקרא">
            <li className="flex items-center gap-1.5">
              <span className="rounded-[4px] bg-marker px-1 text-marker-ink">מילה</span> סימנת נכון
            </li>
            <li className="flex items-center gap-1.5">
              <span className="rounded-[4px] bg-correct-soft px-1 font-semibold text-correct outline-2 outline-offset-1 outline-correct outline-dashed">מילה</span> היה צריך לסמן
            </li>
            <li className="flex items-center gap-1.5">
              <span className="text-wrong line-through decoration-2">מילה</span> לא מילת משימה
            </li>
          </ul>
        )}
      </div>

      {checked && (
        <div className="card mt-3 p-4">
          <p className="font-display font-semibold">מילות המשימה בנושא הזה</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {prompt.taskWords.map((w) => (
              <li key={w} className="rounded-[8px] bg-marker px-2 py-0.5 font-semibold text-marker-ink">
                {w}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!checked ? (
        <Button className="mt-5 w-full" disabled={marked.size === 0} onClick={check}>
          בדיקה
        </Button>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-5 space-y-3">
          <div className="card p-4">
            <p className="font-display text-[1.1rem] font-bold">
              {score >= 0.9 ? 'פענוח מדויק!' : score >= 0.5 ? g(['כמעט — שים לב למילים במסגרת הירוקה', 'כמעט — שימי לב למילים במסגרת הירוקה', 'כמעט — שימו לב למילים במסגרת הירוקה']) : 'פספסת חלק מהמשימה — המילים במסגרת הירוקה'}
            </p>
            <p className="mt-1 text-[0.95rem] text-muted">
              סימנת נכון <bdi>{hits}</bdi> מתוך <bdi>{target.size}</bdi> מילות משימה{extra ? ` · ${extra} מילים מיותרות` : ''}
            </p>
            {prompt.demand && <p className="mt-3">{prompt.demand}</p>}
          </div>
          {prompt.outline && (
            <div className="card p-4 text-[0.98rem]">
              <p className="font-display font-semibold">שלד מוצע</p>
              <p className="mt-2">
                <b>פתיחה:</b> {prompt.outline.opening}
              </p>
              <ul className="mt-1 list-inside list-disc">
                {prompt.outline.body.map((b, k) => (
                  <li key={k}>{b}</li>
                ))}
              </ul>
              <p className="mt-1">
                <b>סיום:</b> {prompt.outline.conclusion}
              </p>
            </div>
          )}
          <SourceBadge source={prompt.source} verification={prompt.verification} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Button onClick={nextPrompt}>
              <RotateCcw size={19} /> נושא נוסף
            </Button>
            <Button variant="secondary" onClick={() => nav(`/essay/write?prompt=${prompt.id}`)}>
              לכתוב על הנושא <ArrowLeft size={19} />
            </Button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
