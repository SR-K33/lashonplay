import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { socialEnabled } from '@/social/api';
import { signOutAndClear, useSocial } from '@/social/useSocial';
import clsx from 'clsx';
import { Monitor, Moon, Sun } from 'lucide-react';
import { contentVersion, hasOfficialPack, idioms } from '@/content';
import { TOPICS, TOPIC_ORDER } from '@/content/topics';
import { LEVEL_TITLES } from '@/copy/he';
import { useG, type AddressForm } from '@/lib/gender';
import { useProgress } from '@/store/useProgress';
import { levelFromXp, weightedPartA } from '@/engine/scoring';
import { readiness, topicCells, topicProgress } from '@/engine/progress';
import { Button, PageHeader, ProgressBar, Ring, SectionTitle } from '@/components/ui';
import { MasteryLegend } from '@/components/Mastery';
import { Mosaic } from '@/components/Mosaic';
import { EssayCounter, SimLinks } from '@/features/home/StandingCard';

export function ProgressPage() {
  const g = useG();
  const s = useProgress();
  const progress = useMemo(() => TOPIC_ORDER.map((t) => topicProgress(t, s.items, s.attempts, s.essayStats)), [s.items, s.attempts, s.essayStats]);
  const lvl = levelFromXp(s.xp);
  const title = LEVEL_TITLES[Math.min(lvl.level - 1, LEVEL_TITLES.length - 1)]!;
  const [confirmReset, setConfirmReset] = useState(false);

  // כיול ביטחון: דיוק לפי רמת ביטחון
  const calib = ([3, 2, 1] as const).map((c) => {
    const a = s.attempts.filter((x) => x.confidence === c);
    return { c, n: a.length, acc: a.length ? a.filter((x) => x.correct).length / a.length : 0 };
  });
  const partA = progress.filter((p) => p.topic !== 'essay').reduce((a, p) => ({ total: a.total + p.total, green: a.green + p.mastered }), { total: 0, green: 0 });
  const essay = progress.find((p) => p.topic === 'essay');
  const verifiedIdioms = idioms.filter((i) => ['verified', 'source_verified'].includes(i.verification.status) && i.meaning).length;

  return (
    <div className="space-y-8">
      <PageHeader title={s.profile.name || 'הפרופיל שלי'} subtitle={`רמה ${lvl.level}, ${g(title)}`} />

      <section aria-labelledby="mosaic" className="space-y-4">
        <h2 id="mosaic" className="font-display text-[1.6rem] font-medium leading-snug text-balance">
          <bdi className="tabular">{partA.total}</bdi> פריטים בחלק א׳.{' '}
          <span className="marker">
            <bdi className="tabular">{partA.green}</bdi> כבר ירוקים.
          </span>
        </h2>
        {progress
          .filter((p) => p.topic !== 'essay')
          .map((p) => (
            <div key={p.topic} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 text-[0.9rem]">
                <span className="font-semibold">
                  {TOPICS[p.topic].label} <span className="font-normal text-muted">{TOPICS[p.topic].weight} נק׳</span>
                </span>
                <span className="text-[0.8rem] text-muted tabular">
                  {p.mastered}/{p.total}
                  {p.accuracy != null && `, דיוק ${Math.round(p.accuracy * 100)}%`}
                </span>
              </div>
              <Mosaic cells={topicCells(p.topic, s.items)} label={TOPICS[p.topic].label} />
            </div>
          ))}
        <MasteryLegend />
        {essay && (
          <div className="space-y-1.5 border-t border-line pt-3">
            <div className="flex items-baseline justify-between gap-3 text-[0.9rem]">
              <span className="font-semibold">
                {TOPICS.essay.label} <span className="font-normal text-muted">{TOPICS.essay.weight} נק׳</span>
              </span>
              <span className="text-[0.8rem] text-muted tabular">{Math.round(essay.ratio * 100)}%</span>
            </div>
            <ProgressBar value={essay.ratio} label={TOPICS.essay.label} />
          </div>
        )}
        <p className="text-[0.85rem] text-muted">
          מוכנות כללית, משוקללת לפי המבחן: <b className="text-ink tabular">{Math.round(readiness(progress) * 100)}%</b>
        </p>
        {s.diagnostic && (
          <p className="text-[0.9rem]">
            מבחן מיפוי ({new Date(s.diagnostic.at).toLocaleDateString('he-IL')}): הערכת חלק א׳ <b>{weightedPartA(s.diagnostic.scores)}/50</b>.{' '}
            <Link to="/session?mode=diagnostic" className="font-semibold underline underline-offset-4">
              לבצע שוב
            </Link>
          </p>
        )}
      </section>

      <section aria-labelledby="sims" className="space-y-2">
        <h2 id="sims" className="font-display text-[1.25rem] font-medium">
          סימולציות וחיבורים
        </h2>
        <SimLinks />
        <EssayCounter />
      </section>

      <section aria-labelledby="xp" className="flex items-center gap-5 border-y border-line py-4">
        <Ring value={lvl.progress} size={72} stroke={6} color="var(--ink)">
          <span className="font-display text-[1.5rem] font-medium">{lvl.level}</span>
        </Ring>
        <div className="flex-1">
          <h2 id="xp" className="font-display text-[1.3rem] font-medium tabular">
            <bdi>{s.xp.toLocaleString('he-IL')}</bdi> XP
          </h2>
          <p className="text-[0.85rem] text-muted">
            עוד <bdi>{lvl.next - s.xp}</bdi> XP לרמה {lvl.level + 1}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 text-[0.85rem] text-muted">
            <span>רצף שיא: {s.streak.best} ימים</span>
            <span>רצף תשובות שיא: {s.bestCombo}</span>
            <span>אתגר 60 שנ׳: {s.sprintBest}</span>
          </p>
        </div>
      </section>

      <SectionTitle>כיול ביטחון</SectionTitle>
      <div className="card p-5">
        <p className="text-[0.9rem] text-muted">כשאתה בטוח — כמה פעמים אתה באמת צודק? טעויות בביטחון הן הסימן החשוב ביותר לתיקון.</p>
        <div className="mt-3 grid grid-cols-3 gap-3 text-center">
          {calib.map(({ c, n, acc }) => (
            <div key={c} className="rounded-[14px] bg-surface-2 p-3">
              <div className="font-display text-[1.4rem] font-medium tabular">{n ? `${Math.round(acc * 100)}%` : '—'}</div>
              <div className="text-[0.85rem] text-muted">
                {c === 3 ? 'בטוח' : c === 2 ? 'מתלבט' : 'מנחש'} · <bdi>{n}</bdi>
              </div>
            </div>
          ))}
        </div>
      </div>

      <SectionTitle>הגדרות</SectionTitle>
      <div className="card divide-y divide-line">
        <Setting label="שם תצוגה">
          <input value={s.profile.name} onChange={(e) => s.setProfile({ name: e.target.value })} className="min-h-11 w-40 rounded-[10px] border border-line bg-surface px-3" />
        </Setting>
        <Setting label="פנייה">
          <Seg<AddressForm>
            value={s.profile.addressForm}
            onChange={(v) => s.setProfile({ addressForm: v })}
            options={[
              ['m', 'זכר'],
              ['f', 'נקבה'],
            ]}
          />
        </Setting>
        <Setting label="ערכת נושא">
          <Seg
            value={s.settings.theme}
            onChange={(v) => s.setSettings({ theme: v })}
            options={[
              ['light', <><Sun size={16} aria-hidden /><span className="sr-only">בהיר</span></>],
              ['dark', <><Moon size={16} aria-hidden /><span className="sr-only">כהה</span></>],
              ['system', <><Monitor size={16} aria-hidden /><span className="sr-only">לפי המערכת</span></>],
            ]}
          />
        </Setting>
        <Setting label="גודל טקסט">
          <Seg
            value={s.settings.textSize}
            onChange={(v) => s.setSettings({ textSize: v })}
            options={[
              ['md', 'רגיל'],
              ['lg', 'גדול'],
              ['xl', 'גדול מאוד'],
            ]}
          />
        </Setting>
        <Toggle label="בחירת רמת ביטחון לפני כל תשובה" on={s.settings.confidenceRequired} onChange={(v) => s.setSettings({ confidenceRequired: v })} />
        <Toggle label="צלילים (תשובה נכונה/שגויה, משחק חי)" on={s.settings.sound} onChange={(v) => s.setSettings({ sound: v })} />
        <Toggle label="להציג גם תוכן שטרם אומת סופית (עם תג אזהרה)" on={s.settings.showUnverified} onChange={(v) => s.setSettings({ showUnverified: v })} />
        {hasOfficialPack && <Toggle label="לכלול את השאלון הרשמי (זמין מקומית בלבד)" on={s.settings.includeOfficial} onChange={(v) => s.setSettings({ includeOfficial: v })} />}
      </div>

      <SectionTitle>חשבון</SectionTitle>
      <AccountSection />

      <SectionTitle>על התוכן</SectionTitle>
      <div className="card p-5 text-[0.95rem]">
        <p>
          כל פריט מסומן במקורו ובסטטוס האימות שלו. ניבים עם פירוש שאומת מול מקור: <b>{verifiedIdioms}</b> מתוך {idioms.length}.
        </p>
        <p className="mt-2 text-[0.8rem] text-muted">
          גרסת תוכן: <bdi dir="ltr">{contentVersion.slice(0, 16).replace('T', ' ')}</bdi> · הנתונים נשמרים במכשיר זה בלבד.
        </p>
        <Link to="/about" className="mt-2 inline-flex min-h-11 items-center font-semibold text-primary">
          אודות
        </Link>
        {!confirmReset ? (
          <Button variant="ghost" size="md" className="mt-3" onClick={() => setConfirmReset(true)}>
            איפוס התקדמות
          </Button>
        ) : (
          <div className="mt-3 flex gap-2">
            <Button
              size="md"
              className="bg-wrong"
              onClick={() => {
                s.resetAll();
                setConfirmReset(false);
              }}
            >
              כן, לאפס הכול
            </Button>
            <Button size="md" variant="secondary" onClick={() => setConfirmReset(false)}>
              ביטול
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function AccountSection() {
  const nav = useNavigate();
  const username = useSocial((s) => s.username);
  const nickname = useSocial((s) => s.nickname);
  const userId = useSocial((s) => s.userId);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!socialEnabled) return null;
  if (!userId || !username) {
    return (
      <div className="card p-5 text-[0.95rem]">
        <p>{userId ? 'נכנסת עם כינוי בלבד — ההתקדמות קשורה לדפדפן הזה.' : 'אין חשבון מחובר — ההתקדמות שמורה רק במכשיר הזה.'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to={userId ? '/friends' : '/account'} className="inline-flex min-h-11 items-center rounded-[12px] bg-primary px-4 font-semibold text-primary-ink">
            {userId ? 'שמירת חשבון' : 'יצירת חשבון'}
          </Link>
          {!userId && (
            <Link to="/account?mode=login" className="inline-flex min-h-11 items-center rounded-[12px] border border-line px-4 font-semibold">
              התחברות
            </Link>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="card p-5 text-[0.95rem]">
      <p>
        החשבון: <b>{nickname}</b> · <bdi dir="ltr">@{username}</bdi>
      </p>
      <p className="mt-1 text-muted">ההתקדמות נשמרת בשרת אוטומטית וחוזרת בכל התחברות.</p>
      {!confirm ? (
        <Button variant="secondary" size="md" className="mt-3" onClick={() => setConfirm(true)}>
          יציאה מהחשבון
        </Button>
      ) : (
        <div className="mt-3">
          <p className="text-[0.9rem]">ההתקדמות תישמר בשרת והמכשיר יתנקה. כדי לחזור — שם משתמש וסיסמה.</p>
          <div className="mt-2 flex gap-2">
            <Button
              size="md"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await signOutAndClear();
                nav('/welcome', { replace: true });
              }}
            >
              {busy ? 'שומר…' : 'כן, לצאת'}
            </Button>
            <Button size="md" variant="secondary" onClick={() => setConfirm(false)}>
              ביטול
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Setting({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2">
      <span className="font-semibold">{label}</span>
      {children}
    </div>
  );
}

function Seg<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: [T, React.ReactNode][] }) {
  return (
    <div className="inline-flex rounded-[12px] bg-surface-2 p-1" role="radiogroup">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={clsx('grid min-h-9 min-w-11 place-items-center rounded-[9px] px-3 text-[0.9rem] font-semibold transition-colors', value === v ? 'bg-surface text-ink shadow-sm' : 'text-muted')}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-16 cursor-pointer items-center justify-between gap-3 px-4 py-2">
      <span className="font-semibold">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={clsx('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-line')}
      >
        <span className={clsx('absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all', on ? 'start-6' : 'start-1')} />
      </button>
    </label>
  );
}
