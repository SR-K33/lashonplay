import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import clsx from 'clsx';
import { ArrowRight, Gamepad2 } from 'lucide-react';
import type { Topic } from '@/content/schema';
import { buildSession } from '@/engine/session';
import { defaultRng, shuffle } from '@/engine/random';
import type { PracticeItem } from '@/engine/types';
import { createRoom, friendlyError, myGroups, type Group, type RoomKey, type RoomQuestion } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { Button } from '@/components/ui';

type RoomTopic = 'mixed' | Exclude<Topic, 'essay'>;
const TOPICS: [RoomTopic, string][] = [
  ['mixed', 'מעורב'],
  ['idioms', 'ניבים'],
  ['shibbushim', 'שיבושים'],
  ['spelling', 'כתיב'],
  ['punctuation', 'פיסוק'],
];

/**
 * בונה שאלות לחדר מהמאגר המקומי.
 * במשחק משותף: רק תוכן מאומת, ובלי השאלון הרשמי (פרטי) — לפי מדיניות התוכן.
 */
function buildRoomItems(topic: RoomTopic, count: number): PracticeItem[] {
  const ctx = { items: {}, showUnverified: false, includeOfficial: false, now: Date.now(), rng: defaultRng };
  const raw =
    topic === 'mixed'
      ? buildSession({ mode: 'sprint' }, ctx)
      : buildSession({ mode: 'topic', topic, size: count * 2 }, ctx);
  return shuffle(raw.filter((i) => i.kind === 'choice')).slice(0, count);
}

export function CreateRoomPage() {
  const nav = useNavigate();
  const nickname = useSocial((s) => s.nickname);
  const userId = useSocial((s) => s.userId);
  const [topic, setTopic] = useState<RoomTopic>('mixed');
  const [count, setCount] = useState(10);
  const [seconds, setSeconds] = useState(20);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState<string | null>(useSocial.getState().activeGroupId);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) {
      nav('/friends', { replace: true });
      return;
    }
    myGroups()
      .then(setGroups)
      .catch(() => setGroups([]));
  }, [userId, nav]);

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const items = buildRoomItems(topic, count);
      if (items.length < 3) throw new Error('not enough');
      const questions: RoomQuestion[] = [];
      const keys: RoomKey[] = [];
      for (const it of items) {
        if (it.kind !== 'choice') continue;
        questions.push({ topic: it.topic, prompt: it.prompt, stem: it.stem ?? null, options: it.options });
        keys.push({
          correct: it.correctId,
          explanation: { text: it.idiom?.meaning ?? it.explanation ?? null, idiom: it.idiom?.text ?? null },
        });
      }
      const room = await createRoom({ topic, seconds, questions, keys, nickname, groupId });
      nav(`/room/${room.id}`, { replace: true });
    } catch (e) {
      setErr(e instanceof Error && e.message === 'not enough' ? 'אין מספיק שאלות מאומתות בנושא הזה.' : friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-10">
      <header className="flex h-14 items-center gap-2">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="חזרה">
          <ArrowRight size={22} />
        </button>
        <span className="font-display font-semibold">חדר חדש</span>
      </header>
      <div className="flex items-center gap-3">
        <Gamepad2 size={34} style={{ color: 'var(--t-punct)' }} />
        <h1 className="font-display text-[1.7rem] font-bold">משחק חי עם חברים</h1>
      </div>

      <Field label="נושא">
        <div className="flex flex-wrap gap-2">
          {TOPICS.map(([v, l]) => (
            <Chip key={v} on={topic === v} onClick={() => setTopic(v)}>
              {l}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="מספר שאלות">
        <div className="flex gap-2">
          {[5, 10, 15].map((n) => (
            <Chip key={n} on={count === n} onClick={() => setCount(n)}>
              {n}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="זמן לשאלה">
        <div className="flex gap-2">
          {[15, 20, 30].map((n) => (
            <Chip key={n} on={seconds === n} onClick={() => setSeconds(n)}>
              {n} שנ'
            </Chip>
          ))}
        </div>
      </Field>
      {groups.length > 0 && (
        <Field label="לשייך לקבוצה (התוצאות יופיעו בקבוצה)">
          <div className="flex flex-wrap gap-2">
            <Chip on={groupId === null} onClick={() => setGroupId(null)}>
              ללא
            </Chip>
            {groups.map((g) => (
              <Chip key={g.id} on={groupId === g.id} onClick={() => setGroupId(g.id)}>
                {g.name}
              </Chip>
            ))}
          </div>
        </Field>
      )}

      <p className="mt-6 text-[0.85rem] text-muted">במשחק המשותף משתתפות רק שאלות מקוריות שאומתו מול מקור.</p>
      {err && <p className="mt-2 text-wrong">{err}</p>}
      <Button className="mt-4 w-full" disabled={busy} onClick={create}>
        {busy ? 'יוצר חדר…' : 'יצירת החדר'}
      </Button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-6">
      <p className="mb-2 font-semibold">{label}</p>
      {children}
    </div>
  );
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={clsx('min-h-11 rounded-full border-2 px-4 font-semibold transition-colors', on ? 'border-primary bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))] text-primary' : 'border-line bg-surface')}
    >
      {children}
    </button>
  );
}
