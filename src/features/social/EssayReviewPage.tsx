import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import clsx from 'clsx';
import { Check, X } from 'lucide-react';
import { essayBank, getOfficialEssayPrompts } from '@/content';
import { useG } from '@/lib/gender';
import { groupByDomain, promptLabel, REVIEW_MAX, validateReview, type CheckMark } from '@/engine/peerReview';
import { he } from '@/copy/he';
import { friendlyError, socialEnabled } from '@/social/api';
import { getEssay, reviewEssay, type SharedEssay } from '@/social/essays';
import { useSocial } from '@/social/useSocial';
import { Button } from '@/components/ui';
import { ReviewsSummary } from '@/features/essay/ReviewsSummary';

const known = () => [...getOfficialEssayPrompts(), ...essayBank.prompts];
const MARKS: [CheckMark, string | readonly [string, string], string][] = [
  ['yes', 'כן', '✓'],
  ['no', 'לא', '✗'],
  ['unsure', ['לא בטוח', 'לא בטוחה'], '?'],
];
/** סימון שנבחר — רקע מלא (לא רק צבע מסגרת) */
const MARK_ON: Record<CheckMark, string> = {
  yes: 'border-correct bg-correct text-white',
  no: 'border-wrong bg-wrong text-white',
  unsure: 'border-ink bg-ink text-bg',
};

/** חיבור שחבר שיתף בקבוצה: קריאה, הביקורות שכבר נכתבו, וטופס ביקורת */
export function EssayReviewPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const g = useG();
  const userId = useSocial((s) => s.userId);
  const [essay, setEssay] = useState<SharedEssay | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, CheckMark>>({});
  const [good, setGood] = useState('');
  const [improve, setImprove] = useState('');
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    try {
      const e = await getEssay(id);
      setEssay(e);
      return e;
    } catch (e) {
      setErr(friendlyError(e));
      return null;
    }
  }, [id]);

  useEffect(() => {
    if (!userId || !socialEnabled) {
      nav('/friends', { replace: true });
      return;
    }
    // חיבור אחר — מתחילים טופס נקי, ואז ממלאים מהביקורת הקיימת שלי (אם יש)
    setEssay(null);
    setErr(null);
    setFormErr(null);
    setSaved(false);
    setChecks({});
    setGood('');
    setImprove('');
    let live = true;
    void load().then((e) => {
      const mine = e?.reviews.find((r) => r.is_me);
      if (live && mine) {
        setChecks(mine.checks ?? {});
        setGood(mine.good ?? '');
        setImprove(mine.improve ?? '');
      }
    });
    return () => {
      live = false;
    };
  }, [userId, load, nav]);

  const submit = async () => {
    const v = validateReview({ good, improve });
    if (v) {
      setFormErr(v);
      return;
    }
    setBusy(true);
    setFormErr(null);
    try {
      await reviewEssay(id, checks, good.trim(), improve.trim());
      setSaved(true);
      await load();
    } catch (e) {
      setFormErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const hadReview = !!essay?.reviews.some((r) => r.is_me);

  return (
    <div className="mx-auto min-h-dvh max-w-3xl px-4 pb-12">
      <header className="flex h-14 items-center gap-3">
        <button type="button" onClick={() => nav(-1)} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-surface-2" aria-label="יציאה">
          <X size={22} />
        </button>
        <span className="flex-1 font-display font-semibold">ביקורת על חיבור</span>
      </header>

      {err && (
        <div className="card mt-4 p-6 text-center">
          <p className="font-semibold">{err}</p>
          <Link to="/friends" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary">
            לחברים ולקבוצות
          </Link>
        </div>
      )}
      {!essay && !err && <p className="mt-6 text-center text-muted">טוען…</p>}

      {essay && (
        <>
          <p className="text-[0.9rem] text-muted">
            {essay.is_mine ? 'החיבור שלך' : essay.nickname} · <bdi>{essay.words}</bdi> מילים · <bdi>{new Date(essay.created_at).toLocaleDateString('he-IL')}</bdi>
          </p>
          <p className="card mt-2 p-4 font-semibold leading-relaxed">{promptLabel(essay.prompt_id, known())}</p>
          <article className="card mt-3 whitespace-pre-wrap p-4 text-[1.05rem] leading-[1.9]">{essay.body}</article>

          <section className="mt-6">
            <h2 className="font-display text-[1.2rem] font-bold">
              ביקורות {essay.reviews.length > 0 && <span className="text-muted">(<bdi>{essay.reviews.length}</bdi>)</span>}
            </h2>
            <div className="card mt-2 p-4">
              <ReviewsSummary reviews={essay.reviews} />
            </div>
          </section>

          {essay.is_mine ? (
            <p className="mt-6 text-center text-muted">זה החיבור שלך — חברי הקבוצה כותבים עליו ביקורת.</p>
          ) : (
            <section className="mt-6">
              <h2 className="font-display text-[1.2rem] font-bold">{hadReview ? 'עדכון הביקורת שלך' : 'הביקורת שלך'}</h2>
              <p className="text-[0.9rem] text-muted">
                {g(['סמן כל סעיף לפי מה שקראת. אין ציון — רק משוב לפי ההנחיות הרשמיות.', 'סמני כל סעיף לפי מה שקראת. אין ציון — רק משוב לפי ההנחיות הרשמיות.'])}
              </p>
              {groupByDomain(essayBank.selfCheck).map((grp) => (
                <section key={grp.domain} className="mt-3" aria-labelledby={`dom-${grp.domain}`}>
                  <h3 id={`dom-${grp.domain}`} className="font-display text-[1rem] font-bold text-muted">
                    {he.essayLearn.domains[grp.domain]}
                  </h3>
                  <ul className="card mt-1 divide-y divide-line">
                    {grp.items.map((c) => (
                      <li key={c.id} className="p-3">
                        <p id={`chk-${c.id}`}>
                          {c.text}
                          {c.source.tier === 'official' && <span className="ms-1 text-[0.75rem] text-muted">(רשמי)</span>}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-labelledby={`chk-${c.id}`}>
                          {MARKS.map(([m, label, sign]) => {
                            const on = checks[c.id] === m;
                            return (
                              <button
                                key={m}
                                type="button"
                                aria-pressed={on}
                                onClick={() => {
                                  setSaved(false);
                                  setChecks((cs) => {
                                    const next = { ...cs };
                                    if (on) delete next[c.id];
                                    else next[c.id] = m;
                                    return next;
                                  });
                                }}
                                className={clsx('min-h-11 min-w-16 rounded-full border-2 px-3 font-semibold', on ? MARK_ON[m] : 'border-line text-muted hover:bg-surface-2')}
                              >
                                {sign} {typeof label === 'string' ? label : g([label[0], label[1]])}
                              </button>
                            );
                          })}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}

              <Note id="good" label="דבר אחד טוב" value={good} onChange={(v) => { setGood(v); setSaved(false); }} />
              <Note id="improve" label="דבר אחד לשפר" value={improve} onChange={(v) => { setImprove(v); setSaved(false); }} />
              <p className="mt-1 text-[0.85rem] text-muted">לפחות אחד מהשניים. כל חברי הקבוצה יראו את הביקורת.</p>

              {formErr && <p className="mt-3 text-wrong">{formErr}</p>}
              {saved && !formErr && (
                <p className="mt-3 flex items-center gap-1 font-semibold text-correct" role="status">
                  <Check size={18} /> הביקורת נשמרה
                </p>
              )}
              <Button className="mt-4 w-full" disabled={busy} onClick={submit}>
                {busy ? 'שומר…' : hadReview ? 'לעדכן את הביקורת' : 'לשלוח ביקורת'}
              </Button>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Note({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="mt-4">
      <label htmlFor={`note-${id}`} className="font-semibold">
        {label}
      </label>
      <textarea
        id={`note-${id}`}
        value={value}
        maxLength={REVIEW_MAX}
        onChange={(e) => onChange(e.target.value)}
        dir="rtl"
        rows={3}
        className="card mt-1 w-full resize-y p-3 leading-relaxed outline-none focus:border-primary"
      />
      <p className="text-end text-[0.8rem] text-muted">
        <bdi>
          {value.length}/{REVIEW_MAX}
        </bdi>
      </p>
    </div>
  );
}
