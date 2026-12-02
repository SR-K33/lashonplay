import { useNavigate, useSearchParams } from 'react-router';
import { ArrowRight } from 'lucide-react';
import { Logo } from '@/app/AppLayout';
import { useG } from '@/lib/gender';
import { pendingInvite } from '@/social/invite';
import { AccountForm } from './AccountForm';

/** עמוד חשבון עצמאי — זמין גם לפני מסך הפתיחה (למי שחוזר ממכשיר חדש) */
export function AccountPage() {
  const nav = useNavigate();
  const g = useG();
  const [params] = useSearchParams();
  const mode = params.get('mode') === 'login' ? 'login' : 'create';
  return (
    <div className="mx-auto min-h-dvh max-w-md px-5 pb-10">
      <header className="flex h-14 items-center justify-between">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="חזרה">
          <ArrowRight size={22} />
        </button>
        <Logo />
      </header>
      <h1 className="mt-4 font-display text-[1.8rem] font-bold">{mode === 'login' ? g(['ברוך שובך', 'ברוכה השבה']) : 'חשבון LashonPlay'}</h1>
      <p className="mb-6 mt-1 text-muted">שם משתמש וסיסמה — וההתקדמות שלך שמורה בכל מכשיר.</p>
      <AccountForm
        initialMode={mode}
        onDone={() => {
          // הגיעו מקישור הזמנה — ממשיכים להצטרפות לקבוצה
          const invite = pendingInvite();
          nav(invite ? `/join/${invite}` : '/', { replace: true });
        }}
      />
    </div>
  );
}
