import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { Check, Eye, Lightbulb, RotateCcw, X } from 'lucide-react';
import { officialIdioms } from '@/content';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { isDue, masteryOf } from '@/engine/srs';
import { hasUsableMeaning } from '@/engine/idioms';
import { gradeToAnswer, type CardGrade } from '@/engine/cards';
import { shuffle } from '@/engine/random';
import type { Idiom } from '@/content/schema';
import { Button, ProgressBar } from '@/components/ui';
import { SourceBadge } from '@/components/SourceBadge';

const DECK = 12;
const MAX_DUE_IN_PLAN = 12;

/**
 * newCount (מהתוכנית היומית): ניבים שהגיע זמנם + מכסת חדשים בדיוק.
 * בלי newCount — החפיסה הרגילה (זמנם הגיע, 4 בלמידה, ואז חדשים).
 */
export function buildDeck(items: ReturnType<typeof useProgress.getState>['items'], showUnverified: boolean, newCount?: number): Idiom[] {
  const now = Date.now();
  // רק ניבים שמותר להציג את הפירוש שלהם (טיוטה לא משמשת כהסבר)
  const pool = officialIdioms.filter((i) => hasUsableMeaning(i, showUnverified));
  const due = pool.filter((i) => isDue(items[i.id], now));
  const learning = pool.filter((i) => !isDue(items[i.id], now) && ['learning', 'review'].includes(masteryOf(items[i.id])));
  const fresh = pool.filter((i) => masteryOf(items[i.id]) === 'new');
  if (newCount != null) {
    const deck = [...shuffle(due).slice(0, MAX_DUE_IN_PLAN), ...fresh.slice(0, newCount)];
    // אין חדשים ואין חזרות שהגיע זמנן — חזרה קצרה על מה שעוד בלמידה
    return deck.length ? deck : shuffle(learning).slice(0, 8);
  }
  return [...shuffle(due), ...shuffle(learning).slice(0, 4), ...fresh].slice(0, DECK);
}

const KEY_GRADE: Record<string, CardGrade> = { '1': 'no', '2': 'partial', '3': 'knew', ArrowLeft: 'no', ArrowRight: 'knew' };

export function Flashcards() {
  const nav = useNavigate();
  const g = useG();
  const [params] = useSearchParams();
  const newParam = params.get('new');
  const newCount = newParam != null && /^\d+$/.test(newParam) ? Number(newParam) : undefined;
  const record = useProgress((s) => s.recordAnswer);
  const complete = useProgress((s) => s.completeSession);
  const showUnverified = useProgress((s) => s.settings.showUnverified);
  const [round, setRound] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const deck = useMemo(() => buildDeck(useProgress.getState().items, showUnverified, round === 0 ? newCount : undefined), [round, showUnverified, newCount]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [guess, setGuess] = useState('');
  const [known, setKnown] = useState(0);
  const [notYet, setNotYet] = useState<Idiom[]>([]);
  const card = deck[idx];

  // חפיסה ריקה (הכול נשלט) — אין מה לעשות היום, הצעד נחשב בוצע
  // בלי XP ובלי רצף — רק שהצעד בתוכנית לא יישאר פתוח
  const markDone = useProgress((s) => s.markDone);
  useEffect(() => {
    if (deck.length === 0) markDone('cards');
  }, [deck, markDone]);

  const answer = (grade: CardGrade) => {
    if (!card || !flipped) return;
    const a = gradeToAnswer(grade);
    record({ conceptId: card.id, topic: 'idioms', correct: a.correct, confidence: a.confidence, combo: 0 });
    if (grade === 'knew') setKnown((k) => k + 1);
    else setNotYet((n) => [...n, card]);
    setFlipped(false);
    setGuess('');
    if (idx + 1 >= deck.length) complete('cards');
    setIdx((i) => i + 1);
  };

  // מקלדת: רווח/Enter — היפוך · אחרי היפוך: 1/← לא ידעתי · 2 בערך · 3/→ ידעתי
  const keyRef = useRef({ answer, card, flipped });
  keyRef.current = { answer, card, flipped };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!keyRef.current.card || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return;
      // Enter/רווח על כפתור (דירוג, יציאה...) מפעילים את הכפתור עצמו — לא הופכים את הכרטיס
      if ((e.key === ' ' || e.key === 'Enter') && target && (target.tagName === 'BUTTON' || target.tagName === 'A')) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        setFlipped((f) => !f);
        return;
      }
      const grade = KEY_GRADE[e.key];
      if (grade && keyRef.current.flipped) {
        e.preventDefault();
        keyRef.current.answer(grade);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!card) {
    return (
      <div className="mx-auto min-h-dvh max-w-md px-4 py-10 text-center">
        <div>
          {deck.length === 0 ? (
            <>
              <p className="font-display text-[2rem] font-bold">אין כרגע ניבים לחזרה</p>
              <p className="mt-2 text-muted">כל הניבים שלמדת נשלטו או שעוד לא הגיע זמנם לחזור.</p>
            </>
          ) : (
            <>
              <p className="font-display text-[2rem] font-bold">סיימת סבב!</p>
              <p className="mt-2 text-muted">
                {g(['ידעת', 'ידעת', 'ידעתם'])} <bdi>{known}</bdi> מתוך <bdi>{deck.length}</bdi>.
                {notYet.length > 0 ? ' הכרטיסים שעוד לא — כאן לחזרה מהירה, והם יחזרו בקרוב.' : ''}
              </p>
            </>
          )}
          {notYet.length > 0 && (
            <ul className="mt-5 space-y-2 text-start" aria-label="ניבים לחזרה">
              {notYet.map((i) => (
                <li key={i.id} className="card p-3">
                  <p className="font-display font-semibold">
                    <span className="marker">{i.text}</span>
                  </p>
                  <p className="mt-1 text-[0.95rem]">{i.meaning}</p>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-8 grid gap-3">
            <Button
              onClick={() => {
                setRound((r) => r + 1);
                setIdx(0);
                setKnown(0);
                setNotYet([]);
              }}
            >
              <RotateCcw size={19} /> עוד סבב
            </Button>
            <Button variant="secondary" onClick={() => nav(newCount != null ? '/' : '/idioms')}>
              {newCount != null ? 'חזרה לתוכנית' : 'לניבים'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-6">
      <header className="flex h-14 items-center gap-3">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
        <ProgressBar value={idx / deck.length} color="var(--t-idiom)" className="flex-1" />
        <span className="font-display text-[0.9rem] font-semibold text-muted tabular">
          <bdi>
            {idx + 1}/{deck.length}
          </bdi>
        </span>
      </header>
      <p className="mt-2 text-center text-[0.9rem] text-muted">
        {flipped
          ? g(['כמה ידעת? גרור ימינה אם ידעת, שמאלה אם לא', 'כמה ידעת? גררי ימינה אם ידעת, שמאלה אם לא', 'כמה ידעתם? גררו ימינה אם ידעתם, שמאלה אם לא'])
          : g(['קודם נסה להיזכר בפירוש — ורק אז הפוך', 'קודם נסי להיזכר בפירוש — ורק אז הפכי', 'קודם נסו להיזכר בפירוש — ורק אז הפכו'])}
        <span className="hidden sm:inline">{flipped ? ' · במקלדת: 1 לא ידעתי, 2 בערך, 3 ידעתי' : ' · במקלדת: רווח להפוך'}</span>
      </p>

      <div className="relative mt-4 min-h-[300px] flex-1" style={{ perspective: 1200 }}>
        <AnimatePresence mode="popLayout">
          <SwipeCard key={card.id + idx} card={card} flipped={flipped} guess={guess} onFlip={() => setFlipped((f) => !f)} onDecide={(knew) => answer(knew ? 'knew' : 'no')} />
        </AnimatePresence>
      </div>

      {flipped ? (
        <div className="mt-5 grid grid-cols-3 gap-2">
          <Button variant="secondary" onClick={() => answer('no')}>
            <X size={20} className="text-wrong" /> {g(['לא ידעתי', 'לא ידעתי', 'לא ידענו'])}
          </Button>
          <Button variant="secondary" onClick={() => answer('partial')}>
            בערך
          </Button>
          <Button onClick={() => answer('knew')}>
            <Check size={20} /> {g(['ידעתי', 'ידעתי', 'ידענו'])}
          </Button>
        </div>
      ) : (
        <div className="mt-5 grid gap-3">
          <label className="sr-only" htmlFor="guess">
            הניסוח שלי
          </label>
          <textarea
            id="guess"
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            rows={2}
            placeholder={g(['הניסוח שלך (רשות) — מה לדעתך הפירוש?', 'הניסוח שלך (רשות) — מה לדעתך הפירוש?', 'הניסוח שלכם (רשות) — מה לדעתכם הפירוש?'])}
            className="card min-h-14 resize-none px-4 py-3 text-[1.05rem] outline-none focus:border-primary"
          />
          <Button onClick={() => setFlipped(true)}>
            <Eye size={20} /> {g(['הפוך לבדיקה', 'הפכי לבדיקה', 'הפכו לבדיקה'])}
          </Button>
        </div>
      )}
    </div>
  );
}

function SwipeCard({ card, flipped, guess, onFlip, onDecide }: { card: Idiom; flipped: boolean; guess: string; onFlip: () => void; onDecide: (knew: boolean) => void }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-200, 200], [-12, 12]);
  const knewOpacity = useTransform(x, [20, 120], [0, 1]);
  const notOpacity = useTransform(x, [-120, -20], [1, 0]);
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > 110) onDecide(true);
    else if (info.offset.x < -110) onDecide(false);
  };
  return (
    <motion.div
      className="absolute inset-0"
      style={{ x, rotate }}
      // דירוג בגרירה רק אחרי שהכרטיס הפוך — קודם מנסים להיזכר
      drag={flipped ? 'x' : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.9}
      onDragEnd={onDragEnd}
      initial={{ scale: 0.92, opacity: 0, y: 20 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
    >
      <motion.div
        role="button"
        tabIndex={0}
        aria-label={flipped ? 'הצג את הניב' : 'הצג את הפירוש'}
        onClick={onFlip}
        className="relative h-full min-h-[300px] w-full cursor-pointer"
        style={{ transformStyle: 'preserve-3d' }}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.4, ease: [0.3, 0.7, 0.3, 1] }}
      >
        {/* פנים */}
        <div className="card absolute inset-0 flex flex-col items-center justify-center p-6 text-center" style={{ backfaceVisibility: 'hidden' }} aria-hidden={flipped}>
          <span className="rounded-full bg-[color-mix(in_srgb,var(--t-idiom)_15%,transparent)] px-3 py-0.5 text-[0.8rem] font-semibold text-t-idiom">ניב {card.officialNo}</span>
          <p className="mt-5 font-display text-[2rem] font-bold leading-tight">{card.text}</p>
          <p className="mt-6 text-[0.9rem] text-muted">מה הפירוש?</p>
          <motion.span style={{ opacity: knewOpacity }} className="absolute end-5 top-5 rounded-[10px] border-2 border-correct px-2 py-0.5 font-display font-bold text-correct">
            ידעתי
          </motion.span>
          <motion.span style={{ opacity: notOpacity }} className="absolute start-5 top-5 rounded-[10px] border-2 border-wrong px-2 py-0.5 font-display font-bold text-wrong">
            לא ידעתי
          </motion.span>
        </div>
        {/* גב */}
        {/* הגב מוסתר גם מקוראי מסך עד ההיפוך — שלא יקריאו את התשובה לפני הניסיון */}
        <div className="card absolute inset-0 flex flex-col overflow-y-auto p-6" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }} aria-hidden={!flipped}>
          <p className="font-display text-[1.25rem] font-bold">
            <span className="marker">{card.text}</span>
          </p>
          {guess.trim() && (
            <div className="mt-3 rounded-[12px] border border-dashed border-line p-3">
              <p className="text-[0.8rem] font-semibold text-muted">הניסוח שלך</p>
              <p className="mt-0.5 text-[1rem]">{guess.trim()}</p>
            </div>
          )}
          {card.meaning ? (
            <>
              {guess.trim() && <p className="mt-3 text-[0.8rem] font-semibold text-muted">הפירוש</p>}
              <p className={guess.trim() ? 'mt-0.5 text-[1.15rem] leading-relaxed' : 'mt-3 text-[1.15rem] leading-relaxed'}>{card.meaning}</p>
              {card.example && <p className="mt-3 rounded-[12px] bg-surface-2 p-3 text-[0.98rem]">{card.example}</p>}
              {card.mnemonic && (
                <p className="mt-3 flex gap-2 text-[0.95rem]">
                  <Lightbulb size={18} className="mt-0.5 shrink-0 text-warning" />
                  {card.mnemonic}
                </p>
              )}
            </>
          ) : (
            <p className="mt-3 text-muted">הפירוש בבדיקה.</p>
          )}
          <div className="mt-auto pt-4" onClick={(e) => e.stopPropagation()}>
            <SourceBadge source={card.sources[card.sources.length - 1] ?? card.sources[0]!} verification={card.verification} sources={card.sources} />
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
