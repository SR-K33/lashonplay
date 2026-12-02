import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { Users } from 'lucide-react';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { friendlyError, joinGroup, socialEnabled } from '@/social/api';
import { useSocial } from '@/social/useSocial';
import { clearPendingInvite, normalizeInviteCode, savePendingInvite } from '@/social/invite';
import { Logo } from '@/app/AppLayout';
import { Button } from '@/components/ui';
import { AccountForm } from './AccountForm';

/**
 * קישור הזמנה לקבוצה: /join/<קוד>.
 * מי שחדש לגמרי — עובר קודם במסך הפתיחה (הקוד נשמר וחוזרים לכאן),
 * מי שאין לו חשבון — יוצר חשבון כאן, ואז מצטרף בלחיצה (אף פעם לא אוטומטית מקישור).
 */
export function JoinGroupPage() {
  const params = useParams();
  const code = normalizeInviteCode(params.code);
  const onboarded = useProgress((s) => s.profile.onboarded);

  useEffect(() => {
    if (code) savePendingInvite(code);
  }, [code]);

  if (!code) return <Navigate to="/friends" replace />;
  if (!onboarded) return <Navigate to="/welcome" replace />;
  return <JoinFlow code={code} />;
}

function JoinFlow({ code }: { code: string }) {
  const g = useG();
  const nav = useNavigate();
  const userId = useSocial((s) => s.userId);
  const setActiveGroup = useSocial((s) => s.setActiveGroup);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // ההצטרפות רק בלחיצה — קישור לבד לא מצרף אף אחד לקבוצה (שם רואים את ההתקדמות שלו)
  const join = async () => {
    setBusy(true);
    setErr(null);
    try {
      const grp = await joinGroup(code);
      clearPendingInvite();
      setActiveGroup(grp.id);
      nav(`/group/${grp.id}`, { replace: true });
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-8 pt-8">
      <Logo />
      <div className="card mt-6 overflow-hidden">
        <div className="bg-ink p-6 text-bg">
          <Users size={32} className="text-marker" aria-hidden />
          <p className="mt-3 font-display text-[1.4rem] font-bold leading-tight">הוזמנת לקבוצת לימוד</p>
          <p className="mt-1 opacity-75">
            קוד הקבוצה: <bdi dir="ltr" className="font-display font-bold tracking-[0.2em]">{code}</bdi>
          </p>
        </div>

        <div className="p-5">
          {!socialEnabled ? (
            <p className="text-muted">התכונות החברתיות עדיין לא מחוברות לשרת.</p>
          ) : userId ? (
            <div>
              <p className="text-[0.95rem] text-muted">חברי הקבוצה יראו את הכינוי שלך ואת ההתקדמות שלך בתרגול.</p>
              {err && <p className="mt-3 rounded-[10px] bg-wrong-soft p-3 text-wrong">{err}</p>}
              <Button className="mt-4 w-full" disabled={busy} onClick={() => void join()}>
                {busy ? 'רגע…' : 'הצטרפות לקבוצה'}
              </Button>
              <Link
                to="/friends"
                onClick={clearPendingInvite}
                className="mt-3 grid min-h-11 place-items-center text-[0.95rem] font-semibold text-muted underline"
              >
                לא עכשיו
              </Link>
            </div>
          ) : (
            <>
              <p className="mb-4 text-[0.95rem] text-muted">
                {g([
                  'כדי להיות בקבוצה צריך שם משתמש וסיסמה (חצי דקה, בלי מייל). מיד אחרי זה אפשר להצטרף. אם כבר יש לך חשבון — בחר "כבר יש לי חשבון".',
                  'כדי להיות בקבוצה צריך שם משתמש וסיסמה (חצי דקה, בלי מייל). מיד אחרי זה אפשר להצטרף. אם כבר יש לך חשבון — בחרי "כבר יש לי חשבון".',
                ])}
              </p>
              <AccountForm />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
