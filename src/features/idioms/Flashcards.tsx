import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { Check, Lightbulb, RotateCcw, X } from 'lucide-react';
import { officialIdioms } from '@/content';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { isDue, masteryOf } from '@/engine/srs';
import { shuffle } from '@/engine/random';
import type { Idiom } from '@/content/schema';
import { Button, ProgressBar } from '@/components/ui';
import { SourceBadge } from '@/components/SourceBadge';

const DECK = 12;

function buildDeck(items: ReturnType<typeof useProgress.getState>['items']): Idiom[] {
  const now = Date.now();
  const due = officialIdioms.filter((i) => isDue(items[i.id], now));
  const learning = officialIdioms.filter((i) => !isDue(items[i.id], now) && ['learning', 'review'].includes(masteryOf(items[i.id])));
  const fresh = officialIdioms.filter((i) => masteryOf(items[i.id]) === 'new');
  return [...shuffle(due), ...shuffle(learning).slice(0, 4), ...fresh].slice(0, DECK);
}

export function Flashcards() {
  const nav = useNavigate();
  const g = useG();
  const record = useProgress((s) => s.recordAnswer);
  const complete = useProgress((s) => s.completeSession);
  const [round, setRound] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const deck = useMemo(() => buildDeck(useProgress.getState().items), [round]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState(0);
  const card = deck[idx];

  const answer = (knew: boolean) => {
    if (!card) return;
    record({ conceptId: card.id, topic: 'idioms', correct: knew, confidence: knew ? 2 : 1, combo: 0 });
    if (knew) setKnown((k) => k + 1);
    setFlipped(false);
    if (idx + 1 >= deck.length) complete();
    setIdx((i) => i + 1);
  };

  if (!card) {
    return (
      <div className="mx-auto grid min-h-dvh max-w-md place-items-center px-4 text-center">
        <div>
          <p className="font-display text-[2rem] font-bold">סיימת סבב!</p>
          <p className="mt-2 text-muted">
            {g(['ידעת', 'ידעת', 'ידעתם'])} <bdi>{known}</bdi> מתוך <bdi>{deck.length}</bdi>. הכרטיסים שלא ידעת יחזרו בקרוב.
          </p>
          <div className="mt-8 grid gap-3">
            <Button
              onClick={() => {
                setRound((r) => r + 1);
                setIdx(0);
                setKnown(0);
              }}
            >
              <RotateCcw size={19} /> עוד סבב
            </Button>
            <Button variant="secondary" onClick={() => nav('/idioms')}>
              לניבים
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
        {g(['הקש להפוך · גרור ימינה אם ידעת, שמאלה אם לא', 'הקישי להפוך · גררי ימינה אם ידעת, שמאלה אם לא', 'הקישו להפוך · גררו ימינה אם ידעתם, שמאלה אם לא'])}
      </p>

      <div className="relative mt-4 flex-1" style={{ perspective: 1200 }}>
        <AnimatePresence mode="popLayout">
          <SwipeCard key={card.id + idx} card={card} flipped={flipped} onFlip={() => setFlipped((f) => !f)} onDecide={answer} />
        </AnimatePresence>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="secondary" onClick={() => answer(false)}>
          <X size={20} className="text-wrong" /> עוד לא
        </Button>
        <Button onClick={() => answer(true)}>
          <Check size={20} /> {g(['ידעתי', 'ידעתי', 'ידענו'])}
        </Button>
      </div>
    </div>
  );
}

function SwipeCard({ card, flipped, onFlip, onDecide }: { card: Idiom; flipped: boolean; onFlip: () => void; onDecide: (knew: boolean) => void }) {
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
      drag="x"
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
        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), onFlip())}
        className="relative h-full min-h-[340px] w-full cursor-pointer"
        style={{ transformStyle: 'preserve-3d' }}
        animate={{ rotateY: flipped ? 180 : 0 }}
        transition={{ duration: 0.4, ease: [0.3, 0.7, 0.3, 1] }}
      >
        {/* פנים */}
        <div className="card absolute inset-0 flex flex-col items-center justify-center p-6 text-center" style={{ backfaceVisibility: 'hidden' }}>
          <span className="rounded-full bg-[color-mix(in_srgb,var(--t-idiom)_15%,transparent)] px-3 py-0.5 text-[0.8rem] font-semibold text-t-idiom">ניב {card.officialNo}</span>
          <p className="mt-5 font-display text-[2rem] font-bold leading-tight">{card.text}</p>
          <p className="mt-6 text-[0.9rem] text-muted">מה הפירוש?</p>
          <motion.span style={{ opacity: knewOpacity }} className="absolute end-5 top-5 rounded-[10px] border-2 border-correct px-2 py-0.5 font-display font-bold text-correct">
            ידעתי
          </motion.span>
          <motion.span style={{ opacity: notOpacity }} className="absolute start-5 top-5 rounded-[10px] border-2 border-wrong px-2 py-0.5 font-display font-bold text-wrong">
            עוד לא
          </motion.span>
        </div>
        {/* גב */}
        <div className="card absolute inset-0 flex flex-col overflow-y-auto p-6" style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}>
          <p className="font-display text-[1.25rem] font-bold">
            <span className="marker">{card.text}</span>
          </p>
          {card.meaning ? (
            <>
              <p className="mt-3 text-[1.15rem] leading-relaxed">{card.meaning}</p>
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
