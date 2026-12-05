import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { MessagesSquare, Trash2 } from 'lucide-react';
import { essayBank, getOfficialEssayPrompts } from '@/content';
import { promptLabel } from '@/engine/peerReview';
import { friendlyError, socialEnabled } from '@/social/api';
import { deleteEssayShare, myEssayShares, type MyShare } from '@/social/essays';
import { useSocial } from '@/social/useSocial';
import { SectionTitle } from '@/components/ui';
import { ReviewsSummary } from './ReviewsSummary';

const known = () => [...getOfficialEssayPrompts(), ...essayBank.prompts];

/** "הביקורות שקיבלתי" — החיבורים ששיתפתי בקבוצות והביקורות עליהם */
export function MyEssayReviews() {
  const userId = useSocial((s) => s.userId);
  const [shares, setShares] = useState<MyShare[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // כשל בטעינה (אין רשת / השרת עוד לא עודכן) — לא מציגים כלום ושומרים את מה שכבר נטען; זו תוספת, לא עיקר העמוד
  const load = useCallback(() => {
    myEssayShares()
      .then(setShares)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (userId && socialEnabled) load();
  }, [userId, load]);

  if (!userId || !socialEnabled) return null;
  if (!shares?.length) return null;

  const stop = async (id: string) => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      await deleteEssayShare(id);
      setConfirm(null);
      setShares((ss) => ss?.filter((s) => s.id !== id) ?? null);
      load();
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <SectionTitle>הביקורות שקיבלתי</SectionTitle>
      {err && <p className="mb-2 text-wrong" role="alert">{err}</p>}
      <ul className="space-y-3">
        {shares.map((s) => (
          <li key={s.id} className="card p-4">
            <p className="line-clamp-2 font-semibold">{promptLabel(s.prompt_id, known())}</p>
            <p className="mt-0.5 text-[0.85rem] text-muted">
              {s.group_name} · <bdi>{s.words}</bdi> מילים ·{' '}
              <span className="inline-flex items-center gap-1">
                <MessagesSquare size={14} aria-hidden />
                {s.reviews.length === 0 ? 'עוד אין ביקורות' : s.reviews.length === 1 ? 'ביקורת אחת' : <><bdi>{s.reviews.length}</bdi> ביקורות</>}
              </span>
            </p>
            {s.reviews.length > 0 && (
              <div className="mt-3 border-t border-line pt-3">
                <ReviewsSummary reviews={s.reviews} />
              </div>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Link to={`/essay-review/${s.id}`} className="inline-flex min-h-11 items-center rounded-[12px] px-3 font-semibold text-primary hover:bg-surface-2">
                לעמוד החיבור בקבוצה
              </Link>
              {confirm === s.id ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[0.9rem]">להפסיק את השיתוף? גם הביקורות יימחקו.</span>
                  <button type="button" disabled={busy} onClick={() => void stop(s.id)} className="min-h-11 rounded-[12px] bg-wrong-soft px-3 font-semibold text-wrong disabled:opacity-50">
                    כן, להפסיק
                  </button>
                  <button type="button" onClick={() => setConfirm(null)} className="min-h-11 rounded-[12px] px-3 font-semibold text-muted hover:bg-surface-2">
                    ביטול
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirm(s.id)} className="inline-flex min-h-11 items-center gap-1 rounded-[12px] px-3 text-muted hover:bg-surface-2">
                  <Trash2 size={16} aria-hidden /> הפסקת שיתוף
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
