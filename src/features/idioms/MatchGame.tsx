import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { RotateCcw, Timer, X } from 'lucide-react';
import { officialIdioms } from '@/content';
import { useProgress } from '@/store/useProgress';
import { useG } from '@/lib/gender';
import { hasUsableMeaning } from '@/engine/idioms';
import { masteryOf } from '@/engine/srs';
import { sample, shuffle } from '@/engine/random';
import { Button } from '@/components/ui';

const PAIRS = 6;

export function MatchGame() {
  const nav = useNavigate();
  const g = useG();
  const record = useProgress((s) => s.recordAnswer);
  const addXp = useProgress((s) => s.addXp);
  const setBest = useProgress((s) => s.setMatchBest);
  const best = useProgress((s) => s.matchBest);
  const showUnverified = useProgress((s) => s.settings.showUnverified);
  const [round, setRound] = useState(0);

  const pairs = useMemo(() => {
    const items = useProgress.getState().items;
    const pool = officialIdioms.filter((i) => hasUsableMeaning(i, showUnverified));
    // עדיפות לניבים שכבר נראו אך לא נשלטו
    const learning = pool.filter((i) => ['learning', 'review'].includes(masteryOf(items[i.id])));
    const chosen = [...sample(learning, 3), ...sample(pool, PAIRS * 2)];
    const uniq = [...new Map(chosen.map((i) => [i.id, i])).values()].slice(0, PAIRS);
    return uniq;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, showUnverified]);

  const left = useMemo(() => shuffle(pairs.map((p) => ({ id: p.id, text: p.text }))), [pairs]);
  const right = useMemo(() => shuffle(pairs.map((p) => ({ id: p.id, text: p.meaningShort as string }))), [pairs]);
  const [selL, setSelL] = useState<string | null>(null);
  const [selR, setSelR] = useState<string | null>(null);
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [wrong, setWrong] = useState<string | null>(null);
  const [missed, setMissed] = useState<Set<string>>(new Set());
  const [secs, setSecs] = useState(0);
  const done = matched.size === pairs.length && pairs.length > 0;

  useEffect(() => {
    setMatched(new Set());
    setMissed(new Set());
    setSecs(0);
    setSelL(null);
    setSelR(null);
  }, [pairs]);

  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [done]);

  useEffect(() => {
    if (!selL || !selR) return;
    if (selL === selR) {
      const id = selL;
      setMatched((m) => new Set(m).add(id));
      record({ conceptId: id, topic: 'idioms', correct: !missed.has(id), confidence: 2, combo: 0 });
      setSelL(null);
      setSelR(null);
    } else {
      setWrong(selL + '|' + selR);
      setMissed((m) => new Set(m).add(selL));
      if (navigator.vibrate) navigator.vibrate(50);
      const t = setTimeout(() => {
        setWrong(null);
        setSelL(null);
        setSelR(null);
      }, 500);
      return () => clearTimeout(t);
    }
  }, [selL, selR, missed, record]);

  useEffect(() => {
    if (done) {
      setBest(secs);
      addXp(PAIRS * 5);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  if (pairs.length < 3) {
    return (
      <div className="mx-auto max-w-md p-6 text-center">
        <p className="mt-20 font-display text-[1.2rem]">אין עדיין מספיק פירושים מאומתים למשחק.</p>
        <Button className="mt-6" onClick={() => nav('/idioms')}>חזרה</Button>
      </div>
    );
  }

  const cell = (side: 'L' | 'R', o: { id: string; text: string }) => {
    const sel = side === 'L' ? selL === o.id : selR === o.id;
    const isMatched = matched.has(o.id);
    const isWrong = wrong != null && (side === 'L' ? wrong.startsWith(o.id + '|') : wrong.endsWith('|' + o.id));
    return (
      <motion.button
        key={side + o.id}
        type="button"
        disabled={isMatched}
        onClick={() => (side === 'L' ? setSelL(o.id) : setSelR(o.id))}
        animate={isWrong ? { x: [0, -6, 6, -3, 3, 0] } : isMatched ? { scale: [1, 1.05, 1] } : {}}
        transition={{ duration: 0.35 }}
        className={clsx(
          'min-h-16 w-full rounded-[14px] border-2 px-3 py-2 text-center leading-snug transition-colors',
          side === 'L' ? 'font-display text-[1.02rem] font-semibold' : 'text-[0.95rem]',
          isMatched && 'border-transparent bg-marker text-marker-ink opacity-70',
          !isMatched && isWrong && 'border-wrong bg-wrong-soft',
          !isMatched && !isWrong && sel && 'border-primary bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))]',
          !isMatched && !isWrong && !sel && 'border-line bg-surface hover:border-[color-mix(in_srgb,var(--primary)_40%,var(--border))]',
        )}
      >
        {o.text}
      </motion.button>
    );
  };

  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-4 pb-10">
      <header className="flex h-14 items-center gap-3">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
        <span className="flex-1 font-display font-semibold">התאמת זוגות</span>
        <span className="inline-flex items-center gap-1 font-display font-bold tabular">
          <Timer size={18} /> <bdi>{secs}</bdi>
        </span>
      </header>
      <p className="text-muted">{g(['חבר כל ניב לפירוש שלו.', 'חברי כל ניב לפירוש שלו.', 'חברו כל ניב לפירוש שלו.'])}</p>
      {done ? (
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="card mt-8 p-6 text-center">
          <p className="font-display text-[2rem] font-bold">
            <bdi>{secs}</bdi> שניות
          </p>
          <p className="mt-1 text-muted">
            {missed.size === 0 ? 'בלי אף טעות!' : `${missed.size} התאמות שגויות בדרך`} · השיא שלך: <bdi>{best ?? secs}</bdi> שנ'
          </p>
          <p className="mt-2 font-display font-semibold">+{PAIRS * 5} XP</p>
          <div className="mt-6 grid gap-3">
            <Button onClick={() => setRound((r) => r + 1)}>
              <RotateCcw size={19} /> עוד משחק
            </Button>
            <Button variant="secondary" onClick={() => nav('/idioms')}>
              לניבים
            </Button>
          </div>
        </motion.div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="space-y-3">{left.map((o) => cell('L', o))}</div>
          <div className="space-y-3">{right.map((o) => cell('R', o))}</div>
        </div>
      )}
    </div>
  );
}
