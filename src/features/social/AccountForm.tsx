import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Check, Eye, EyeOff, LogIn, UserPlus, X } from 'lucide-react';
import { useG } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { createAccount, friendlyError, signInAccount, usernameAvailable } from '@/social/api';
import { useSocial, syncAfterLogin } from '@/social/useSocial';
import { normalizeUsername, validateUsername } from '@/social/username';
import { Button } from '@/components/ui';

type Mode = 'create' | 'login';

/**
 * יצירת חשבון / התחברות — שם משתמש + סיסמה, בלי מייל.
 * convert — כשיש כניסה בכינוי: יצירת חשבון שומרת את כל מה שכבר נצבר.
 */
export function AccountForm({ initialMode = 'create', convert = false, onDone }: { initialMode?: Mode; convert?: boolean; onDone?: () => void }) {
  const g = useG();
  const profileName = useProgress((s) => s.profile.name);
  const setProfile = useProgress((s) => s.setProfile);
  const setSignedIn = useSocial((s) => s.setSignedIn);
  const currentNick = useSocial((s) => s.nickname);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState(currentNick || profileName);
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [show, setShow] = useState(false);
  const [avail, setAvail] = useState<null | boolean>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const uErr = username ? validateUsername(username) : null;

  // בדיקת זמינות שם משתמש (בהרשמה)
  useEffect(() => {
    setAvail(null);
    if (mode !== 'create' || !username || uErr) return;
    const t = setTimeout(() => {
      usernameAvailable(normalizeUsername(username))
        .then(setAvail)
        .catch(() => setAvail(null));
    }, 400);
    return () => clearTimeout(t);
  }, [username, mode, uErr]);

  const canCreate = !uErr && username && avail !== false && nickname.trim().length >= 2 && password.length >= 6 && password === password2;
  const canLogin = username.trim().length >= 2 && password.length >= 1;

  const submit = async () => {
    setBusy(true);
    setErr(null);
    // של מי ההתקדמות שכרגע במכשיר — כדי לא להעביר התקדמות של חשבון אחר
    const prev = { userId: useSocial.getState().userId };
    try {
      if (mode === 'create') {
        const u = normalizeUsername(username);
        const uid = await createAccount(u, password, nickname.trim());
        await syncAfterLogin(uid, { mode: 'create', prev });
        setSignedIn(uid, nickname.trim(), u);
        setProfile({ name: nickname.trim() });
      } else {
        const u = normalizeUsername(username);
        const { uid, nickname: nick } = await signInAccount(u, password);
        await syncAfterLogin(uid, { mode: 'login', prev });
        setSignedIn(uid, nick, u);
        setProfile({ name: nick, onboarded: true });
      }
      onDone?.();
    } catch (e) {
      const msg = friendlyError(e);
      // הטעות הנפוצה: מי שאין לו עדיין חשבון לוחץ "כבר יש לי חשבון"
      setErr(
        mode === 'login' && msg === 'שם משתמש או סיסמה שגויים.'
          ? `${msg} ${g(['אין לך עדיין חשבון? עבור ל"חשבון חדש" — זה לוקח חצי דקה.', 'אין לך עדיין חשבון? עברי ל"חשבון חדש" — זה לוקח חצי דקה.'])}`
          : msg,
      );
    } finally {
      setBusy(false);
    }
  };

  const field = 'card mt-1 min-h-13 w-full px-4 py-3 text-[1.05rem] outline-none focus:border-primary';

  return (
    <div>
      {!convert && (
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-[14px] bg-surface-2 p-1" role="tablist">
          {(
            [
              ['create', 'חשבון חדש'],
              ['login', 'כבר יש לי חשבון'],
            ] as const
          ).map(([m, l]) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setErr(null);
              }}
              className={clsx('min-h-11 rounded-[10px] font-semibold transition-colors', mode === m ? 'bg-surface text-ink ring-1 ring-line' : 'text-muted')}
            >
              {l}
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (mode === 'create' ? canCreate : canLogin) void submit();
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="acc-user" className="font-semibold">
            שם משתמש
          </label>
          <div className="relative">
            <input
              id="acc-user"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              dir="auto"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={15}
              placeholder="לדוגמה: dana_22"
              className={field}
            />
            {mode === 'create' && username && !uErr && avail !== null && (
              <span className={clsx('absolute end-3 top-1/2 -translate-y-1/2', avail ? 'text-correct' : 'text-wrong')} aria-live="polite">
                {avail ? <Check size={20} aria-label="פנוי" /> : <X size={20} aria-label="תפוס" />}
              </span>
            )}
          </div>
          {mode === 'create' && (
            <p className={clsx('mt-1 text-[0.85rem]', uErr || avail === false ? 'text-wrong' : 'text-muted')}>
              {uErr ?? (avail === false ? 'השם הזה תפוס' : 'איתו מתחברים מכל מכשיר. אותיות, ספרות, נקודה, מקף או קו תחתון.')}
            </p>
          )}
        </div>

        {mode === 'create' && (
          <div>
            <label htmlFor="acc-nick" className="font-semibold">
              כינוי (מה שהחברים יראו)
            </label>
            <input id="acc-nick" value={nickname} onChange={(e) => setNickname(e.target.value)} maxLength={24} className={field} />
          </div>
        )}

        <div>
          <label htmlFor="acc-pass" className="font-semibold">
            סיסמה
          </label>
          <div className="relative">
            <input
              id="acc-pass"
              type={show ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
              className={field}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute end-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full text-muted"
              aria-label={show ? 'הסתרת הסיסמה' : 'הצגת הסיסמה'}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {mode === 'create' && <p className={clsx('mt-1 text-[0.85rem]', password && password.length < 6 ? 'text-wrong' : 'text-muted')}>לפחות 6 תווים</p>}
        </div>

        {mode === 'create' && (
          <div>
            <label htmlFor="acc-pass2" className="font-semibold">
              סיסמה שוב
            </label>
            <input id="acc-pass2" type={show ? 'text' : 'password'} value={password2} onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" className={field} />
            {password2 && password !== password2 && <p className="mt-1 text-[0.85rem] text-wrong">הסיסמאות לא זהות</p>}
          </div>
        )}

        {err && <p className="rounded-[10px] bg-wrong-soft p-3 text-wrong">{err}</p>}

        <Button type="submit" className="w-full" disabled={busy || !(mode === 'create' ? canCreate : canLogin)}>
          {mode === 'create' ? <UserPlus size={19} /> : <LogIn size={19} />}
          {busy ? 'רגע…' : mode === 'create' ? (convert ? 'שמירת החשבון' : 'יצירת חשבון') : 'התחברות'}
        </Button>

        <p className="text-[0.85rem] text-muted">
          {mode === 'create'
            ? g([
                'אין שחזור סיסמה במייל — שמור את שם המשתמש והסיסמה. ההתקדמות נשמרת בשרת ותחזור בכל התחברות.',
                'אין שחזור סיסמה במייל — שמרי את שם המשתמש והסיסמה. ההתקדמות נשמרת בשרת ותחזור בכל התחברות.',
              ])
            : 'ההתקדמות שלך תיטען מהשרת למכשיר הזה.'}
        </p>
      </form>
    </div>
  );
}
