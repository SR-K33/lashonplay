import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { ArrowLeft } from 'lucide-react';
import { pick, type AddressForm } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { pendingInvite } from '@/social/invite';
import { Logo } from '@/app/AppLayout';
import { Button } from '@/components/ui';

export function Onboarding() {
  const nav = useNavigate();
  const profile = useProgress((s) => s.profile);
  const setProfile = useProgress((s) => s.setProfile);
  const [name, setName] = useState(profile.name);
  const [form, setForm] = useState<AddressForm>(profile.addressForm);

  const start = (diagnostic: boolean) => {
    setProfile({ name: name.trim(), addressForm: form, onboarded: true });
    // הגיעו מקישור הזמנה לקבוצה — חוזרים להצטרפות (האבחון זמין גם אחר כך)
    const invite = pendingInvite();
    nav(invite ? `/join/${invite}` : diagnostic ? '/session?mode=diagnostic' : '/', { replace: true });
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pb-8 pt-10">
      <Logo />
      <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-10 font-display text-[2.2rem] font-bold leading-tight">
        מתכוננים לפטור בהבעה — <span className="marker">בצורה משחקית</span>.
      </motion.h1>
      <p className="mt-3 text-[1.05rem] text-muted">149 ניבים, שיבושי לשון, כתיב, פיסוק וחיבור — תרגול קצר כל יום, עם מקור לכל תשובה.</p>

      <label className="mt-8 font-semibold" htmlFor="name">
        איך לקרוא לך?
      </label>
      <input
        id="name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="שם פרטי"
        className="card mt-2 min-h-14 px-4 text-[1.1rem] outline-none focus:border-primary"
        autoComplete="given-name"
      />

      <p className="mt-6 font-semibold">איך לפנות אליך?</p>
      <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup">
        {(
          [
            ['m', 'אתה'],
            ['f', 'את'],
          ] as [AddressForm, string][]
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={form === v}
            onClick={() => setForm(v)}
            className={clsx('min-h-14 rounded-[14px] border-2 font-display text-[1.1rem] font-semibold', form === v ? 'border-primary bg-[color-mix(in_srgb,var(--primary)_10%,var(--surface))]' : 'border-line bg-surface')}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-auto grid gap-3 pt-10">
        <Button onClick={() => start(true)}>
          {pick(form, ['התחל במבחן מיפוי קצר', 'התחילי במבחן מיפוי קצר', 'התחילו במבחן מיפוי קצר'])} <ArrowLeft size={20} />
        </Button>
        <Button variant="secondary" onClick={() => start(false)}>
          {pick(form, ['דלג — ישר לתרגול', 'דלגי — ישר לתרגול', 'דלגו — ישר לתרגול'])}
        </Button>
        <Link to="/account?mode=login" className="mt-1 text-center font-semibold text-primary underline-offset-4 hover:underline">
          כבר יש לי חשבון — התחברות
        </Link>
      </div>
    </div>
  );
}
