import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { Check, Share2, X } from 'lucide-react';
import { countWords } from '@/engine/peerReview';
import { friendlyError, myGroups, socialEnabled, type Group } from '@/social/api';
import { shareEssay } from '@/social/essays';
import { useSocial } from '@/social/useSocial';
import { Button } from '@/components/ui';

const MIN_WORDS = 20;

/** שיתוף חיבור לביקורת בקבוצה — פעולה מפורשת, עם הסבר מה החברים יראו */
export function ShareEssayDialog({ promptId, body, onClose }: { promptId: string; body: string; onClose: () => void }) {
  const userId = useSocial((s) => s.userId);
  const activeGroupId = useSocial((s) => s.activeGroupId);
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [groupId, setGroupId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const words = countWords(body);

  useEffect(() => {
    if (!userId || !socialEnabled) return;
    myGroups()
      .then((gs) => {
        setGroups(gs);
        setGroupId(gs.find((x) => x.id === activeGroupId)?.id ?? gs[0]?.id ?? null);
      })
      .catch((e) => setErr(friendlyError(e)));
  }, [userId, activeGroupId]);

  const share = async () => {
    if (!groupId) return;
    setBusy(true);
    setErr(null);
    try {
      await shareEssay(groupId, promptId, body);
      setDone(groupId);
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <motion.div className="fixed inset-0 z-40 bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="שיתוף לביקורת בקבוצה"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 24 }}
        className="safe-bottom fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-[22px] bg-surface p-5 lg:inset-x-auto lg:start-1/2 lg:w-[480px] lg:-translate-x-1/2 lg:rtl:translate-x-1/2"
      >
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-2 font-display text-[1.2rem] font-bold">
            <Share2 size={20} /> שיתוף לביקורת בקבוצה
          </p>
          <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-surface-2" aria-label="סגירה">
            <X size={20} />
          </button>
        </div>

        {!socialEnabled || !userId ? (
          <div className="mt-3">
            <p>כדי לשתף חיבור צריך להתחבר ולהצטרף לקבוצת לימוד.</p>
            <Link to="/friends" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary">
              לחברים ולקבוצות
            </Link>
          </div>
        ) : done ? (
          <div className="mt-3">
            <p className="flex items-center gap-2 font-semibold text-correct">
              <Check size={20} /> החיבור שותף
            </p>
            <p className="mt-1 text-muted">חברי הקבוצה יראו אותו בעמוד הקבוצה, תחת "חיבורים לביקורת". הביקורות יופיעו בעמוד החיבור, תחת "הביקורות שקיבלתי".</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <Link to={`/group/${done}`} className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-line font-semibold">
                לעמוד הקבוצה
              </Link>
              <Button size="md" variant="secondary" onClick={onClose}>
                סגירה
              </Button>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-2 text-[0.95rem]">
              חברי הקבוצה יראו את החיבור ואת הכינוי שלך, ויוכלו לכתוב עליו ביקורת לפי רשימת הבדיקה. כל חברי הקבוצה יראו גם את הביקורות.
            </p>
            <p className="mt-2 text-[0.85rem] text-muted">
              אם כבר שיתפת את הנושא הזה באותה קבוצה — הגרסה החדשה מחליפה את הקודמת, והביקורות עליה נמחקות. אפשר להפסיק את השיתוף בכל רגע מעמוד החיבור.
            </p>
            <p className="mt-2 text-[0.85rem] text-muted">
              <bdi>{words}</bdi> מילים
              {words < MIN_WORDS && (
                <>
                  {' '}— צריך לפחות <bdi>{MIN_WORDS}</bdi> כדי לשתף.
                </>
              )}
            </p>

            {groups === null && !err && <p className="mt-4 text-muted">טוען קבוצות…</p>}
            {groups?.length === 0 && (
              <p className="mt-4">
                עוד לא הצטרפת לקבוצה.{' '}
                <Link to="/friends" className="inline-flex min-h-11 items-center font-semibold text-primary">
                  ליצירה או הצטרפות
                </Link>
              </p>
            )}
            {groups && groups.length > 0 && (
              <>
                <p className="mt-4 font-semibold">לאיזו קבוצה?</p>
                <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="קבוצה">
                  {groups.map((x) => (
                    <button
                      key={x.id}
                      type="button"
                      role="radio"
                      aria-checked={groupId === x.id}
                      onClick={() => setGroupId(x.id)}
                      className={clsx(
                        'inline-flex min-h-11 items-center gap-1.5 rounded-full border-2 px-4 font-semibold',
                        groupId === x.id ? 'border-primary bg-primary text-primary-ink' : 'border-line hover:bg-surface-2',
                      )}
                    >
                      {groupId === x.id && <Check size={16} aria-hidden />}
                      {x.name}
                    </button>
                  ))}
                </div>
              </>
            )}
            {err && <p className="mt-3 text-wrong">{err}</p>}
            <Button className="mt-5 w-full" disabled={busy || !groupId || words < MIN_WORDS} onClick={share}>
              <Share2 size={18} /> {busy ? 'משתף…' : 'לשתף עם הקבוצה'}
            </Button>
          </>
        )}
      </motion.div>
    </>
  );
}
